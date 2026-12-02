# Progettazione tecnica MVP Axon — bozza per revisione

**Stato:** bozza tecnica, non ancora approvata. Traduce le decisioni funzionali condivise in una proposta implementabile; non avvia il coding e non rende vincolanti le proposte indicate come tali.

**Riferimenti:** [Analisi architetturale e decisioni](analisi-preliminare-costruzione-axon.md), [specifica MVP e criteri di accettazione](specifica-mvp-scenari-criteri-accettazione.md), [inventario Tutor](tutor-inventario-iniziale.md).

## 1. Scopo e regole della bozza

Questa bozza serve a concordare confini applicativi, modello dati, API, sicurezza, integrazioni e verifiche prima di implementare Axon. Le decisioni già approvate sono riportate come vincoli; le scelte non ancora approvate sono etichettate **Proposta** o inserite in §10.

Nessun segreto o token va riportato in questo documento, nel codice, nelle immagini, nei manifest versionati o nei log. La bozza non sceglie framework, servizi o strumenti diversi da quelli già concordati.

## 2. Vincoli tecnici già concordati

- Backend Java/Quarkus, frontend Angular, database PostgreSQL.
- Frontend e backend devono essere separati in immagini distinte. La bozza iniziale assumeva due immagini totali; l'utente ha chiesto di valutare più servizi backend, quindi il numero e la suddivisione delle immagini/deployment sono da riapprovare prima dell'implementazione. Deploy su Kubernetes nel namespace `tutor`.
- Keycloak dedicato, realm `axon`, OIDC Authorization Code + PKCE per Angular; Quarkus valida i token e applica le autorizzazioni lato server.
- Ruoli `DEVELOPER`, `TEAM_LEADER` e `AXON_ADMIN`. Il Team Leader include i permessi Developer; `AXON_ADMIN` gestisce utenti, configurazione e associazioni utente–macro-app, senza permessi Team Leader impliciti.
- Developer/Team Leader creano e gestiscono macro-app alle quali sono associati; chi crea una macro-app diventa automaticamente il primo membro. Solo Team Leader registra promozioni e completamento.
- PostgreSQL è nello stesso cluster ed è gestito dai DBA. Liquibase viene eseguito da Quarkus all'avvio; i changeset devono essere compatibili con i rollout.
- Le credenziali persistite in PostgreSQL sono cifrate applicativamente. La chiave di cifratura è separata dal DB e iniettata al workload tramite Kubernetes Secret cifrato in etcd. Nessun KMS/secret manager dedicato è previsto.
- Il primo deploy è manuale; l'automazione CD per Axon è rinviata. Non sono previsti pipeline o deploy avviati dal prodotto.
- GitLab non è raggiungibile dalle workstation degli sviluppatori; il workload Axon nel cluster lo raggiunge. Gli utenti accedono a GitLab dal browser. In locale si usano adapter simulati; le verifiche live si eseguono dall'ambiente applicativo.
- Jira foreground: OAuth 2.0 3LO approvato ma da verificare end-to-end prima di adottarlo nei flussi; API token personali solo fallback. Validazione JQL e query background usano il token tecnico della macro-app.
- SMTP aziendale TLS/autenticato; reminder giornaliero, finestra oraria configurabile e una sola notifica in-app/email per utente nella data a sette giorni dalla scadenza.

## 3. Confini applicativi proposti

### 3.1 Componenti logici

**Decisione raccolta:** l'utente vuole valutare più servizi backend. I seguenti sono confini logici, non ancora una mappa di servizi deployabili. La scelta del numero di servizi, immagini e deployment resta aperta; il precedente vincolo delle due immagini totali va rivalutato insieme alla suddivisione backend.

1. **API e sicurezza:** autenticazione OIDC, autorizzazione, validazione input e mapping richieste/risposte.
2. **Dominio e casi d'uso:** regole macro-app, membership, componenti, ambienti, Release, snapshot e promozioni.
3. **Persistenza:** repository PostgreSQL e migrazioni Liquibase.
4. **Integrazioni:** adapter Jira, GitLab e SMTP, separati dal dominio e sostituibili con mock nei test.
5. **Notifiche e audit:** registrazione eventi e reminder idempotenti.

L'utente preferisce valutare una suddivisione per domini funzionali. Due tagli concreti da confrontare, non ancora scelti:

| Variante | Backend services | Responsabilità candidate | Impatto |
|---|---:|---|---|
| **A — core + integrazioni** | 2 | `axon-core`: macro-app, membership, componenti, ambienti, Release e promozioni. `axon-integrations`: adapter GitLab/Jira/SMTP e job reminder. | Tre immagini totali includendo Angular; meno chiamate tra servizi. Il core deve definire un contratto per invocare le integrazioni; persistenza/ownership dati da chiarire. |
| **B — domini separati** | 3 | `axon-catalog`: macro-app, componenti, ambienti e membership. `axon-release`: Release, snapshot, promozioni e transizioni. `axon-integrations`: GitLab/Jira/SMTP e reminder. | Quattro immagini totali includendo Angular; confini più espliciti ma più API interne, coordinamento tra Catalogo/Release e più deploy da gestire. |

In entrambe le varianti resta da decidere se i servizi possiedono schemi/DB separati nello stesso cluster PostgreSQL o condividono uno schema. La condivisione semplifica il bootstrap ma crea accoppiamento; schemi distinti rendono più chiara la proprietà ma richiedono contratti e migrazioni coordinati. Nessun message broker è assunto in questa bozza.

Angular presenta i dati e guida i flussi, ma non è l'autorità per permessi o transizioni. Quarkus applica tutte le regole e registra autore e timestamp usando l'identità autenticata.

### 3.2 Comunicazione browser e ingress

**Decisione raccolta:** frontend e API avranno host distinti: `https://axon.fmuiapps.com` e `https://api.axon.fmuiapps.com`; Keycloak resta su `https://auth.axon.fmuiapps.com`.

Con origini browser distinte, il backend dovrà consentire CORS dall'origine Angular `https://axon.fmuiapps.com` e gli header/metodi necessari al bearer token OIDC. La policy precisa (preflight, header e uso/non uso di cookie) va concordata; niente wildcard in produzione. Nginx Ingress instrada ogni host verso i workload approvati.

La scelta dell'host non stabilisce immagini base, porte, path di health, regole di rewrite o valori Helm: sono dettagli di deploy. I sistemisti dovranno predisporre DNS, TLS e Ingress anche per `api.axon.fmuiapps.com`.

## 4. Modello dati proposto

I nomi sono indicativi e devono essere rivisti prima di scrivere changeset. Le entità costituiscono una possibile traduzione delle regole già approvate.

| Entità logica | Responsabilità e vincoli da rappresentare |
|---|---|
| `macro_application` | Identificativo e dati essenziali della macro-app; il creatore diventa primo membro. |
| Membership utente–macro-app | Keycloak è la fonte scelta e i gruppi rappresentano la membership; `AXON_ADMIN` la gestisce dall'interfaccia Axon. Restano da definire la struttura dei gruppi, il modo di codificare `DEVELOPER`/`TEAM_LEADER` per macro-app e se serve una cache locale. |
| `component` | Nome e repository GitLab, collegamento alla macro-app, JQL facoltativa; dipendenze/ownership fuori dallo scope Tutor. |
| `environment` | Ambienti configurati manualmente per una singola macro-app; nessun ordine rigido implicito. |
| `release` | Macro-app, SemVer univoca, base opzionale, target corrente, stato globale, note facoltative, autore e tempi di audit. La versione è immutabile; note/base/snapshot modificabili solo in `PIANIFICATO`. |
| `release_snapshot_item` | Una riga per ogni componente della macro-app e il tag selezionato; snapshot completo. Conservare anche la fonte del tag (`gitlab`/`manuale`), timestamp e autore dell'acquisizione/inserimento. |
| `promotion` | Evento manuale Release–ambiente con autore e timestamp; vincolo univoco Release+ambiente. Nessuna evidenza o stato autonomo. |
| `jira_macro_application_config` | Configurazione tecnica Jira per macro-app, inclusi token cifrato, scadenza e metadati non segreti. Il valore in chiaro non viene restituito dopo il salvataggio. |
| `user_jira_oauth_credential` | Eventuali credenziali OAuth utente persistite, segregate per soggetto; cifrate applicativamente e accessibili solo al backend. Persistenza e durata dipendono dalla verifica del flusso 3LO. |
| `audit_event` | Attore, macro-app, entità, operazione, timestamp e attributi non segreti necessari a ricostruire le modifiche. Non registrare token, header di autenticazione o payload sensibili. |
| `notification_delivery` | Destinatario, tipo, riferimento alla scadenza, canale, timestamp ed esito; chiave di idempotenza contro invii duplicati. |

### 4.1 Vincoli transazionali da preservare

- Creazione Release e snapshot devono avvenire atomicamente: nessuna Release `PIANIFICATO` con snapshot incompleto.
- SemVer univoca per macro-app; versione immutabile dopo la creazione.
- Una sola promozione per ambiente per Release.
- Passaggio a `IN CORSO` al primo avvio della promozione; completamento esplicito del Team Leader solo dopo la promozione al target corrente.
- L'aggiunta di un target a una Release `COMPLETATO` la riporta a `IN CORSO`; non impone promozioni negli ambienti intermedi.
- Modifica di base, snapshot e note consentita solo in `PIANIFICATO`, con audit.
- La membership viene controllata sul server a ogni richiesta che opera su una macro-app.

L'uso di vincoli DB specifici, strategia d'isolamento e forma esatta delle transazioni resta da concordare con i DBA e nella progettazione implementativa.

## 5. API applicativa — bozza

**Proposta:** API HTTP JSON sotto `/api`, protetta da bearer token OIDC. I percorsi sono esempi per discutere il contratto; non sono ancora approvati.

| Area | Operazioni indicative |
|---|---|
| Sessione/utente | `GET /api/me`: identità, ruoli e macro-app associate, senza token esterni. |
| Macro-app | `GET/POST /api/macro-applications`; `GET/PATCH /api/macro-applications/{id}`. Creazione consentita ai Developer/Team Leader abilitati e associa automaticamente il creatore. |
| Membership | `AXON_ADMIN` assegna/revoca dall'interfaccia Axon; il backend aggiorna i gruppi Keycloak. Autorizzazioni Admin API, mapping dei ruoli nel token ed errori di sincronizzazione vanno definiti. |
| Catalogo | CRUD essenziale di componenti e ambienti nel perimetro della macro-app; disattivazione componenti fuori MVP. |
| GitLab | Lettura tag live e registrazione manuale esplicitamente marcata; mai presentare input manuale come verifica live. |
| Release | Creazione, dettaglio, modifica in `PIANIFICATO`, manifest e confronto con base esplicita. |
| Promozioni | Registrazione ambiente e azione esplicita di completamento, entrambe server-authoritative e autorizzate per Team Leader. |
| Jira | Gestione JQL, validazione via token tecnico, ricerca incident foreground via OAuth 3LO; configurazione tecnica Jira autorizzata ai membri della macro-app. |
| Notifiche | Consultazione notifiche in-app; nessuna API deve esporre credenziali SMTP o Jira. |

Gli errori devono avere codici applicativi stabili e messaggi privi di segreti. Paginazione, convenzioni esatte dei DTO, versionamento API e schema degli errori sono decisioni ancora da approvare.

## 6. Flussi di integrazione

### 6.1 Autenticazione Axon

1. Angular avvia OIDC Authorization Code + PKCE verso Keycloak.
2. Il browser presenta a Quarkus il token di accesso per le chiamate API.
3. Quarkus valida issuer, audience, firma, scadenza e ruoli; poi verifica l'associazione alla macro-app richiesta tramite i gruppi Keycloak nel token o una lettura server-side autorizzata.
4. Il backend usa l'identificativo stabile del soggetto Keycloak per l'audit e non accetta dal client l'identità dell'autore come dato autorevole.

`AXON_ADMIN` gestisce le associazioni dall'interfaccia Axon; ciò richiede al backend di aggiornare i gruppi Keycloak con un client tecnico a privilegi minimi. Il client, le operazioni ammesse e la gestione degli errori/revoche devono essere concordati e provati. Il mapping dei gruppi/ruoli nei claim e i dettagli dei client/redirect URI restano configurazione tecnica Keycloak, senza cambiare i ruoli funzionali concordati.

### Modello dei ruoli scoped alle macro-app

Keycloak groups è la fonte scelta per la membership; resta da stabilire come combinarla con i ruoli applicativi:

| Modello | Esempio concettuale | Effetto |
|---|---|---|
| Ruolo realm globale + gruppo per macro-app | Ruolo realm `TEAM_LEADER` più membership nel gruppo della macro-app | Semplice; ogni utente Team Leader ottiene i permessi da Team Leader in tutte le macro-app a cui appartiene. |
| Gruppo per macro-app e per ruolo | Membership in un gruppo Developer o Team Leader specifico della macro-app | Permette ruoli diversi per macro-app; richiede claim/gruppi nel token e provisioning più articolati. |

In entrambi i casi l'interfaccia Axon di `AXON_ADMIN` deve aggiornare Keycloak; il backend necessita di un client tecnico con privilegi minimi sui gruppi pertinenti. Va deciso se il ruolo globale `TEAM_LEADER` già approvato rappresenta l'eleggibilità generale e il gruppo la sua scope, o se lo scope del ruolo è codificato nel gruppo.

### 6.2 GitLab

- Il frontend usa il flusso OAuth utente PKCE già verificato dall'utente; l'accesso API resta read-only.
- Quarkus chiama GitLab da cluster, non dalla workstation locale.
- In locale il client GitLab è sostituito da un adapter simulato.
- Se GitLab non è configurato o raggiungibile, l'inserimento manuale dei tag è ammesso e l'origine è registrata e mostrata.
- Cache, TTL, gestione rate limit e webhook sono scelte implementative ancora da valutare; il webhook è opzionale e non sostituisce il recupero tramite API.

### 6.3 Jira

**Gate di verifica prima di implementare il flusso foreground:** provare OAuth 2.0 3LO end-to-end con l'app/client Jira, callback autorizzata, query issue con permessi utente e comportamento di refresh/revoca. L'utente ha verificato l'accesso Jira e le JQL pilota, ma ciò non viene assunto come prova del flusso 3LO.

Flussi approvati:

- foreground: identità Jira dell'utente tramite 3LO; API token personale soltanto come fallback se 3LO non è utilizzabile;
- validazione JQL e background: token tecnico read-only associato alla macro-app;
- token tecnico e qualunque refresh token persistito: cifratura applicativa, chiave separata dal DB e mai esposti a browser/log;
- JQL fornito dal registrante e validato via Jira API con il token tecnico.

**Da concordare dopo il gate:** dove avviene il callback 3LO e quale componente conserva eventuali token refresh. Non richiedere o inserire segreti nel repository o in chat; le credenziali di test vanno gestite dall'utente nei canali previsti.

### 6.4 SMTP e reminder

Quarkus invia l'email usando SMTP aziendale con TLS e autenticazione. Host, porta, modalità TLS e mittente sono configurazioni non segrete; credenziali solo in Kubernetes Secret tramite il canale concordato. Il job giornaliero seleziona le scadenze nella finestra a sette giorni e crea notifica in-app/email per tutti gli utenti associati.

**Proposta implementativa da approvare:** registrare prima la consegna prevista con chiave univoca (macro-app, scadenza, utente, canale), poi inviare; retry solo sugli errori transitori, mantenendo l'idempotenza. L'orario e il fuso sono configurabili per ambiente. Il meccanismo di coordinamento tra repliche va concordato prima di aumentare oltre la replica iniziale.

## 7. Sicurezza, audit e gestione degli errori

- Autorizzazione backend: ruolo Keycloak più associazione utente–macro-app; negare per default.
- Separare credenziali Jira per utente (foreground) e per macro-app (background).
- Cifrare i token Jira persistiti in PostgreSQL a livello applicativo; non confondere con encryption dei Kubernetes Secret in etcd.
- Non registrare segreti o token in log, eccezioni, audit, trace, analytics o risposte API.
- Auditare creazione/modifica di catalogo e Release, associazioni membership, cambi credenziali (senza valore), promozioni, completamenti e notifiche.
- Errori GitLab/Jira/SMTP devono essere distinti da risultati vuoti: timeout, indisponibilità, 401/403, rate limit e risposta malformata non vanno mostrati come “nessun tag/nessun incident”.
- Retry limitati e solo dove l'operazione è idempotente; per scritture di dominio proteggere da doppio invio.
- I dettagli di mascheramento, retention audit e policy di lockout vanno concordati con i responsabili applicativi e di piattaforma.

## 8. Strategia di test proposta

### 8.1 Test automatici

- **Dominio:** SemVer, unicità, completezza snapshot, confronto letterale dei tag, transizioni Release, immutabilità, target aggiuntivi, ruoli e membership.
- **Persistenza:** migrazioni Liquibase da schema vuoto e da versione precedente; vincoli univoci; rollback solo dove previsto e concordato.
- **API:** autorizzazione per ruolo e macro-app, validazioni, audit e assenza di segreti nelle risposte.
- **Adapter:** test con mock per GitLab/Jira/SMTP, inclusi 401/403, timeout, rate limit e payload invalido.
- **Notifiche:** reminder sette giorni prima, destinatari corretti, deduplicazione, sostituzione scadenza e retry senza doppio invio.
- **End-to-end:** casi della specifica MVP sul manifest Tutor, senza creare tag o modificare sistemi esterni.

### 8.2 Verifiche d'ambiente

- GitLab live dal runtime Axon nel cluster; browser per OAuth, nessuna chiamata browser→localhost.
- Jira 3LO live solo dopo il gate del §6.3; query background con token tecnico consegnato tramite canale sicuro.
- SMTP verificato da pod con TLS validato, senza stampare credenziali.
- Keycloak OIDC testato con account/ruoli di test; nessun account o token incluso nei fixture versionati.

I framework di test e le convenzioni precise di fixture non sono scelti in questa bozza.

## 9. Sequenza di realizzazione proposta

Dopo l'approvazione della progettazione e il gate Jira 3LO:

1. **Fondazioni:** repository applicativo, build degli artefatti secondo la suddivisione approvata, configurazione locale, connessione PostgreSQL, Liquibase, OIDC e autorizzazione.
2. **Vertical slice catalogo:** creare macro-app, associare il creatore, componenti, ambienti e membership amministrata da `AXON_ADMIN`.
3. **Vertical slice Release:** snapshot completo, fonte tag GitLab/manuale, SemVer, base, confronto e note in stato ammesso.
4. **Promozione:** audit, unicità ambiente, `IN CORSO` e completamento esplicito del Team Leader.
5. **Jira:** collegamento 3LO foreground, token tecnico background, JQL e incident; rispettare il gate 3LO.
6. **Reminder:** scheduler, notifica in-app/email e deduplicazione.
7. **Collaudo Tutor:** eseguire criteri della specifica e preparare solo successivamente il primo deploy manuale.

Questa sequenza è una proposta, non un'autorizzazione a iniziare lo sviluppo.

## 10. Decisioni tecniche da rivedere insieme

| ID | Tema | Proposta contenuta in questa bozza | Decisione richiesta |
|---|---|---|---|
| T-01 | Frontend/API routing | Frontend `axon.fmuiapps.com`; API `api.axon.fmuiapps.com`; Keycloak `auth.axon.fmuiapps.com` | Host approvati; confermare la policy CORS e i dettagli d'Ingress/TLS in fase di deploy. |
| T-02 | API | HTTP JSON REST; percorsi e DTO della §5 | Confermare convenzioni, versionamento e formato errori. |
| T-03 | Struttura backend | L'utente preferisce una suddivisione per domini; varianti A e B sono confrontate in §3.1 | Scegliere confini, numero di servizi e immagini/deployment, proprietà dei dati e API interne; tenere conto delle due immagini concordate in origine. |
| T-04 | Membership | Gruppi Keycloak come fonte; `AXON_ADMIN` gestisce le associazioni dall'interfaccia Axon | Scegliere tra ruolo realm globale + membership per app e gruppi app-specifici per ruolo; definire claim, Admin API a privilegi minimi, lettura/cache e revoche. |
| T-05 | Tag snapshot | Fonte, timestamp e autore registrati per ogni componente/tag | Decisione raccolta: granularità per item confermata. |
| T-06 | Token Jira | Token tecnici e refresh token cifrati lato applicazione in PostgreSQL; chiave via Kubernetes Secret | Confermare lifecycle/rotazione dopo la verifica Jira 3LO; scelta del formato/schema e versionamento chiavi in progettazione. |
| T-07 | Reminder | Tabella consegne idempotenti e retry limitati | Confermare semantica di retry e coordinamento quando si introducono più repliche. |
| T-08 | Jira 3LO | Verifica end-to-end prima dell'implementazione foreground | Eseguire e registrare l'esito; non presumere che la verifica Jira JQL precedente convalidi OAuth 3LO. |
| T-09 | Errori integrazioni | Distinguere errore/indisponibilità da risultato vuoto; retry selettivi | Confermare comportamento UI e criteri di retry per ogni integrazione. |
| T-10 | Test | Test di dominio, API, adapter e end-to-end Tutor | Concordare framework/convenzioni durante la progettazione implementativa, senza cambiare lo stack già scelto. |

## 11. Criterio di approvazione

La progettazione è pronta per il coding quando:

1. l'utente ha approvato o modificato le proposte T-01–T-07 e T-09–T-10;
2. il gate T-08 Jira 3LO è superato o l'utente ha esplicitamente scelto il fallback API token per l'MVP;
3. modello dati e API sono allineati con i criteri di accettazione della specifica MVP;
4. nessun segreto è necessario nel repository per build o test.

Fino a quel momento questa resta una bozza di analisi tecnica; non contiene codice applicativo e non autorizza il coding.