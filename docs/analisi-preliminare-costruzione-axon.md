# Analisi architetturale e decisioni tecniche di Axon

**Stato:** analisi funzionale MVP consolidata e conclusa sulle decisioni condivise. Stack, piattaforma, SMTP, Keycloak, domini, permessi di base, flussi Jira/GitLab e principali regole di dominio sono concordati. L'utente ha verificato OAuth GitLab con PKCE e l'accesso/JQL Jira; per Jira è approvato OAuth 2.0 3LO in foreground, con API token personali solo come fallback. Restano dettagli implementativi e operativi da affrontare in progettazione tecnica e pre-deployment; i webhook GitLab sono opzionali.

**Riferimenti:** [Analisi del ciclo di vita](analisi-gestione-ciclo-vita-macro-applicazioni.md), [specifica MVP](specifica-mvp-scenari-criteri-accettazione.md), [inventario Tutor](tutor-inventario-iniziale.md).

## 1. Scopo e metodo

Axon non è ancora un'applicazione: nel repository sono presenti requisiti e documentazione, non codice applicativo. Lo stack concordato è Java/Quarkus, Angular e PostgreSQL, su Kubernetes con Nginx Ingress, TLS e registry aziendale. La direzione tecnica successiva concordata è articolare il backend in tre servizi per catalogo, Release e integrazioni, oltre al frontend; la suddivisione in immagini/deployment e i confini dei dati sono in progettazione tecnica. PostgreSQL risiederà nello stesso cluster e sarà gestito dai DBA; Liquibase eseguirà le migrazioni all'avvio dei servizi che possiedono i dati. È previsto un Keycloak dedicato ad Axon, amministrato dal team Axon. Il cluster cifra i Kubernetes Secret in etcd; SMTP aziendale sarà raggiungibile con TLS e autenticazione fornita dai sistemisti. Domini: `axon.fmuiapps.com` (frontend), `api.axon.fmuiapps.com` (API) e `auth.axon.fmuiapps.com` (Keycloak).

Metodo proposto:

1. chiarire i requisiti e i confini del primo rilascio;
2. discutere i punti aperti e scegliere le opzioni tecniche congiuntamente;
3. documentare le decisioni (incluse motivazioni e conseguenze);
4. solo dopo, realizzare una prima fetta end-to-end e verificarla con il caso Tutor.

## 2. Problema e risultato atteso

Axon deve fornire un registro affidabile e consultabile della composizione delle macro-applicazioni e delle Release, del target scelto e delle promozioni registrate manualmente. Non deve avviare pipeline o deployment nel perimetro iniziale.

Il risultato del primo MVP dovrebbe permettere di:

- censire macro-applicazioni, componenti, repository e ambienti;
- costruire una Release SemVer con base scelta esplicitamente e snapshot completo di un tag per ogni componente;
- evidenziare le differenze rispetto alla base selezionata;
- registrare promozioni manuali e mantenere un solo stato a livello Release;
- mostrare la provenienza e l'aggiornamento dei dati integrati;
- collegare incident Jira ai componenti, dopo aver definito e configurato l'accesso necessario.

Il manifest Tutor già concordato (Release `1.0.0`, senza base, target `TEST`) è un caso di collaudo e un dato di configurazione richiesto; non è una Release già creata in Axon o in un sistema aziendale.

## 3. Utenti, permessi e responsabilità

| Attore | Responsabilità/capacità previste | Configurazione o dettaglio residuo |
|---|---|---|
| Developer | Può creare una macro-applicazione (diventandone automaticamente membro); per quelle a cui è associato consulta e gestisce catalogo, JQL e configurazione Jira e crea/consulta Release | Gruppo Keycloak `DEVELOPER` scoped per macro-app |
| Team Leader | Opera come Developer; in esclusiva registra promozioni e completa la Release | Gruppo Keycloak `TEAM_LEADER` scoped per macro-app, con permessi Developer inclusi |
| Senior Developer | Valida inizialmente le dipendenze secondo processo | Attività fuori dal pilota Tutor; nessun permesso Axon dedicato nell'MVP |
| AXON_ADMIN | Gestisce utenti, configurazione Axon e associazioni utente–macro-app; senza permessi impliciti di Team Leader | Ruolo `AXON_ADMIN` in Keycloak; gestisce gruppi applicativi da Axon; accesso catalogo solo se associato esplicitamente come Developer/Team Leader |
| Amministratori Jira | Forniscono il token tecnico | Canale aziendale sicuro per consegna e rotazione |

Il controllo dei permessi deve essere applicato dal server, non soltanto nascosto nell'interfaccia. È previsto un Keycloak dedicato ad Axon e amministrato dal team Axon; la proposta architetturale OIDC è stata approvata e i dettagli implementativi sono nel §10.1.

## 4. Modello concettuale

### Entità principali

- **Macro-applicazione**: contenitore isolato dei componenti, ambienti, configurazioni Jira e Release.
- **Componente**: nome, repository GitLab, eventuale JQL e metadati di ownership/dipendenze quando inclusi nello scope.
- **Ambiente**: configurazione appartenente a una macro-applicazione; l'ordine consueto `SVILUPPO` → `TEST` → `PRODUZIONE` non rende la produzione obbligatoria.
- **Release**: versione SemVer univoca nella macro-applicazione, base opzionale scelta dal creatore, target esplicito, note descrittive facoltative modificabili solo in `PIANIFICATO`, stato globale e autore/tempi di audit.
- **Elemento di snapshot**: associa un componente a un tag letterale nella Release. Ogni snapshot deve comprendere tutti i componenti configurati per quella macro-applicazione.
- **Promozione**: evento storico che associa una Release e un ambiente all'utente e al timestamp; non ha uno stato autonomo e non richiede evidenze.
- **Configurazione di integrazione**: riferimenti e credenziali segregati per macro-applicazione e per utente, secondo il contesto foreground/background.
- **Notifica**: promemoria in-app e email per gli utenti della macro-applicazione.

### Invarianti di dominio già concordati

1. La versione della Release rispetta SemVer; l'incremento è scelto dall'utente, non dedotto dal sistema.
2. La versione è univoca all'interno della macro-applicazione.
3. La base è esplicita, opzionale per la prima Release e deve appartenere alla stessa macro-applicazione.
4. Lo snapshot è completo; il confronto usa esclusivamente la base selezionata e confronta i tag come stringhe, senza ordinarli numericamente.
5. Lo stato è uno solo per la Release: `PIANIFICATO`, `IN CORSO`, `COMPLETATO`.
6. Il completamento è relativo al target corrente; non richiede la produzione. Se si aggiunge un target dopo il completamento, la Release torna `IN CORSO`.
7. Solo il Team Leader registra una promozione; autore e timestamp sono generati dal sistema; nessuna evidenza è richiesta. Per una Release è consentita una sola registrazione per ambiente.
8. La versione SemVer della Release è immutabile. Finché è `PIANIFICATO`, sono modificabili la base selezionata e i componenti/tag; una volta `IN CORSO`, base e snapshot sono congelati. Le modifiche pre-avvio sono auditabili.
9. Axon registra il dato operativo ma non avvia pipeline/deployment automatici nel primo pilota; il deploy iniziale può essere manuale.

### Decisioni funzionali e confini del pilota

- **Campi descrittivi Release:** nel pilota sono previste note facoltative, modificabili solo mentre la Release è `PIANIFICATO`, con audit.
- **Ordine ambienti:** l'ordine usuale è solo informativo; Axon non impedisce promozioni fuori sequenza e non rende la produzione obbligatoria. Quando si estende il target dopo il completamento si registra solo il nuovo target; gli ambienti intermedi non sono obbligatori.
- Dipendenze e ownership sono fuori dal pilota Tutor; l'eventuale scope successivo resta da pianificare.

## 5. Flussi principali

### 5.1 Configurazione di una macro-applicazione

1. Un Developer o Team Leader abilitato crea una nuova macro-applicazione e viene associato automaticamente come primo membro.
2. Registra componenti e repository; per ciascun componente può associare/modificare un filtro JQL.
3. Configura manualmente gli ambienti effettivamente disponibili per quella macro-applicazione.
4. Configura o ruota il token tecnico Jira della macro-applicazione tramite flusso protetto.
5. Axon mostra i dati mancanti, la fonte e l'ultima sincronizzazione ove applicabile.

Developer e Team Leader possono leggere e gestire catalogo, JQL e configurazione Jira solo per le macro-applicazioni a cui sono associati; AXON_ADMIN assegna/revoca tali associazioni e gestisce utenti/configurazione Axon, ma non ottiene permessi Team Leader né accesso al catalogo per implicazione. Solo il Team Leader registra promozioni e completamento. Le operazioni di modifica sono auditate; la disattivazione di componenti non fa parte del pilota.

### 5.2 Creazione e confronto di una Release

1. Il creatore seleziona macro-applicazione, versione SemVer, base (se presente) e target.
2. Quando l'integrazione è disponibile, il sistema recupera i tag dei repository GitLab in sola lettura.
3. Per il bootstrap iniziale Tutor è consentito inserire manualmente i tag; Axon registra fonte `manuale`, data e autore e non li presenta come letti live. Successivamente, il creatore seleziona i tag disponibili; può partire dalla composizione della base, mantenendo scelta esplicita.
4. Il sistema controlla completezza, appartenenza dei componenti, validità SemVer e unicità della versione.
5. Salva lo snapshot e lo stato iniziale `PIANIFICATO`; non avvia deployment.
6. La vista mostra manifest completo e differenze rispetto alla base selezionata.

Se l'integrazione GitLab non è configurata o non è raggiungibile, è consentito inserire i tag manualmente anche per le Release successive, marcando fonte `manuale`, data e autore. La provenienza deve rimanere visibile e Axon non deve dichiarare una lettura live. Quando GitLab è disponibile, si usano i tag letti dall'integrazione.

### 5.3 Promozione e completamento

1. Il Team Leader registra manualmente Release e ambiente; Axon aggiunge autore e timestamp. È consentita una sola registrazione per ambiente per Release.
2. Il primo avvio della promozione porta lo stato Release a `IN CORSO`.
3. Dopo la promozione registrata al target corrente, il Team Leader marca esplicitamente la Release `COMPLETATO`; non avviene completamento automatico.
4. Se viene aggiunto un target a una Release completata, lo stato torna `IN CORSO`.

### 5.4 Incident Jira e token

- JQL: inserimento/modifica da parte del registrante del componente e validazione via Jira Cloud API usando il token tecnico della macro-applicazione.
- Foreground: OAuth 2.0 3LO dell'utente attivo; le query rispettano i suoi permessi e Axon non custodisce API token personali se il flusso OAuth resta disponibile.
- Background: token tecnico fornito dagli amministratori Jira e associato alla macro-applicazione.
- Protezione: token tecnico e ogni eventuale token di refresh persistito sono cifrati applicativamente a riposo, mascherati e mai esposti nei log; uso limitato alle query e API necessarie.
- Scadenza: un Developer o Team Leader associato registra la data del token tecnico; sette giorni prima Axon crea una notifica in-app per tutti gli utenti associati e invia email solo a chi ha un indirizzo presente e verificato in Keycloak. L'email mancante/non verificata viene auditata.

Da definire in progettazione: gestione errori/API indisponibili, rotazione/revoca e trattamento dei token refresh secondo la politica OAuth Atlassian.

## 6. Confini delle integrazioni

| Integrazione | Scopo | Modalità e decisioni da prendere |
|---|---|---|
| GitLab | Leggere repository e tag; eventuali pipeline solo in una fase futura | OAuth utente PKCE per accesso foreground read-only, confermato dall'utente; inserimento manuale consentito quando l'integrazione non è disponibile, sempre marcato con provenienza/audit; rate limit da definire |
| Jira Cloud | Validare JQL e leggere incident/campi richiesti | OAuth 2.0 3LO foreground; token tecnico per validazione JQL e background; endpoint, paginazione e gestione errori da dettagliare |
| Identity/SSO | Autenticazione, ruoli e membership scoped | Keycloak dedicato, realm `axon`, OIDC Authorization Code + PKCE; gruppi per macro-app con ruoli `DEVELOPER`/`TEAM_LEADER` scoped e `AXON_ADMIN`; provisioning iniziale manuale |
| Email | Reminder via email solo agli utenti con indirizzo presente e verificato in Keycloak; notifica in-app per tutti | SMTP aziendale TLS/autenticato; reminder giornaliero, finestra configurabile, una volta nella data a sette giorni dalla scadenza; mancato invio email auditato se recapito assente/non verificato |
| Cifratura/secret store | Proteggere token e credenziali SMTP | Kubernetes Secret cifrati in etcd; token Jira persistiti in PostgreSQL cifrati a livello applicativo; RBAC e rotazione secondo procedure aziendali |

Le integrazioni vanno isolate dietro interfacce/adattatori, in modo che logica Release e test di dominio non dipendano da chiamate live. Le simulazioni sono utili in sviluppo, ma devono essere chiaramente distinguibili dai dati verificati dai sistemi reali.

## 7. Sicurezza, audit e affidabilità

- Autorizzazione server-side per ruoli e appartenenza alla macro-applicazione.
- Segregazione dei dati e delle credenziali tra macro-applicazioni e utenti.
- Cifratura dei segreti a riposo tramite meccanismo approvato; non basta la sola mascheratura UI.
- Redazione dei segreti in log, errori, tracing, backup esportati e interfacce amministrative.
- Audit degli eventi di configurazione, creazione Release, modifiche ammesse, promozioni e aggiornamenti dei token (mai del valore segreto).
- Tracciamento di origine, timestamp e risultato delle sincronizzazioni GitLab/Jira.
- Gestione di errori, timeout, rate limit e retry senza duplicare promozioni o notifiche.
- Backup, retention, ripristino e ambiente di deploy da definire con gli owner aziendali.

### Chiarimento: secret manager e KMS

Axon dovrà usare credenziali che non sono configurazioni pubbliche: almeno il token tecnico Jira e le credenziali SMTP, e in futuro eventuali credenziali GitLab. **Secret manager** indica il servizio/strumento che conserva e consegna questi valori ai workload autorizzati; **KMS** (Key Management Service) gestisce le chiavi crittografiche usate per cifrare e decifrare i segreti. Possono essere servizi integrati o componenti distinti.

L'utente ha confermato che il cluster cifra i Kubernetes Secret in etcd; questi Secret possono quindi essere valutati per credenziali di servizio iniettate nei workload, con RBAC minimo e modalità di rotazione da definire. Non è presente un secret manager/KMS dedicato. Questa protezione non cifra automaticamente le credenziali Jira persistite nei dati applicativi PostgreSQL: i token tecnici e gli eventuali token OAuth di refresh o API token personali di fallback dovranno essere cifrati applicativamente prima della persistenza e la chiave protetta separatamente. I token non devono finire in chat, codice, immagini, manifest versionati o log. Nessuna credenziale va fornita per questa analisi.

## 8. Qualità e criteri di verifica

Prima di un pilota reale, i test dovrebbero coprire almeno:

- SemVer valida/non valida e unicità per macro-applicazione;
- prima Release senza base e Release derivata da base scelta esplicitamente;
- snapshot incompleto rifiutato; snapshot completo persistito;
- confronto tag corretto, senza ordinamento semantico implicito;
- ruoli: Developer non promuove, Team Leader sì;
- stato iniziale pianificato, stato in corso, completamento rispetto al target e riapertura quando cambia il target;
- cronologia promozioni con autore e timestamp;
- token assenti/scaduti, JQL non valida e API esterne indisponibili;
- reminder a sette giorni e destinatari corretti;
- segregazione tra macro-applicazioni e non esposizione dei segreti.

Il collaudo funzionale iniziale usa il manifest Tutor già documentato. La verifica reale di tag/JQL è stata dichiarata dall'utente; l'app dovrà comunque acquisire lo stato corrente dalle integrazioni al momento previsto dal flusso.

## 9. Decisioni tecniche raccolte e conseguenze

### Decisioni confermate dall'utente

| Area | Decisione | Conseguenza per l'analisi |
|---|---|---|
| Backend | Tre servizi Java con Quarkus per catalogo, Release e integrazioni | Confini, API interne, ownership dati e strategie di test nella progettazione tecnica |
| Frontend | Angular | Axon avrà un frontend SPA; host distinto per API e autenticazione OIDC da configurare |
| Database | PostgreSQL nello stesso cluster Kubernetes; gestione operativa a carico dei DBA | Uno schema per servizio; procedure infrastrutturali e operative restano responsabilità dei DBA |
| Migrazioni DB | Liquibase con Quarkus, changelog separato per servizio ed esecuzione all'avvio | Changeset compatibili con rollout; coordinare dipendenze fra schemi e servizi nei test di deploy |
| Comunicazione inter-servizio | Modello ibrido: query/validazioni interattive sincrone; propagazione e processi durevoli con eventi asincroni | Broker, contratti eventi, outbox/inbox, retry, idempotenza e mapping dettagliato dei flussi da definire |
| Deploy | Direzione approvata per l'approfondimento: un'immagine frontend più tre immagini backend per catalogo, Release e integrazioni (quattro totali); deployment e chart da definire | Nginx Ingress, TLS tramite ClusterIssuer, namespace `tutor`; `axon.fmuiapps.com`, `api.axon.fmuiapps.com` e `auth.axon.fmuiapps.com` |
| Identity provider | Istanza Keycloak dedicata ad Axon; amministrazione a carico del team Axon | Integrare Angular e i servizi Quarkus via OIDC; gruppi scoped per macro-app, mapping claim e gestione Admin API da definire |
| Email | SMTP aziendale raggiungibile dal cluster con TLS e autenticazione; impostazioni già disponibili all'utente | Fornire le configurazioni/credenziali ai workload solo tramite canale sicuro, mai nel repository o in chat |
| Segreti Kubernetes | Kubernetes cifra i Secret in etcd | Applicare RBAC least-privilege e non esporre i valori; progettare separatamente la cifratura applicativa dei token Jira persistiti da Axon |

La direzione tecnica concordata è Angular per la UI e tre servizi Quarkus per catalogo, Release e integrazioni, per un totale di quattro immagini. È stato scelto uno schema PostgreSQL per servizio e un modello ibrido: query/validazioni interattive sincrone, propagazione e processi durevoli tramite eventi asincroni. Broker, ownership dettagliata, contratti/eventi, retry e comportamento dei singoli flussi restano da definire. CD pubblica le immagini nel registry e il cluster le scarica autenticandosi. Il deploy usa Nginx Ingress, TLS con ClusterIssuer e namespace `tutor`; i domini sono `axon.fmuiapps.com`, `api.axon.fmuiapps.com` e `auth.axon.fmuiapps.com`. PostgreSQL sarà nello stesso cluster e la gestione operativa è a carico dei DBA. Liquibase sarà eseguito dai servizi proprietari dei dati all'avvio; i changeset dovranno essere compatibili con rollout e ownership concordati.

### Analisi architetturale conseguente

- **Frontend Angular:** interfaccia per catalogo, manifest, confronto e cronologia; non deve contenere segreti né essere l'unico punto di enforcement dei permessi.
- **Backend Quarkus:** API e regole di dominio autorevoli, validazione server-side, autorizzazione, audit e adattatori GitLab/Jira.
- **PostgreSQL:** persistenza transazionale per catalogo, Release, snapshot, target, promozioni, audit applicativo e configurazioni non segrete.
- **Kubernetes/Helm:** CD pubblica le immagini, il cluster le scarica con il pull secret già presente. Namespace `tutor`, Nginx Ingress, ClusterIssuer e host `axon.fmuiapps.com`, `api.axon.fmuiapps.com` e `auth.axon.fmuiapps.com` sono indicati. Direzione: frontend e tre servizi backend, con chart/deployment e routing Ingress da definire; Keycloak dedicato con release Helm separata, stesso namespace salvo vincoli piattaforma.
- **Registry/tag:** path backend `k8s.registry/tutor/sistemi-tech/tutor/tutor-be/<nome-servizio>` e frontend `k8s.registry/tutor/sistemi-tech/tutor/tutor-fe/<nome>`. Nomi candidati backend: `axon-catalog`, `axon-release`, `axon-integrations`; frontend `axon-web`. La build applica tag corrispondente al codice e anche `latest`; proposta: Helm usa il tag immutabile del codice o un digest, mai `latest` come versione deployata.
- **PostgreSQL:** database nello stesso cluster; i DBA sono responsabili della gestione operativa, inclusi gli aspetti di persistenza, backup/restore e aggiornamenti secondo le procedure aziendali.
- **Migrazioni:** Liquibase con Quarkus viene eseguito all'avvio dell'applicazione. I changeset devono essere scritti in modo compatibile con il rollout; i test di deploy dovranno coprire l'avvio concorrente delle repliche e la compatibilità schema/app.
- **Integrazioni:** client/adattatori backend separati per GitLab, Jira e SMTP aziendale, con timeout, retry controllati, audit senza segreti e test sostituibili con mock.
- **Autenticazione:** Keycloak dedicato ad Axon, amministrato dal team Axon, è una scelta coerente per Angular e Quarkus tramite OIDC. Definire i client, il mapping dei ruoli, la gestione utenti e i requisiti operativi dell'istanza.
- **Credenziali di servizio:** Kubernetes cifra i Secret in etcd. Usare Secret per le credenziali necessarie ai workload con accesso RBAC minimo; non inserirli nel repository, nelle immagini o nei log.
- **Credenziali Jira persistite:** OAuth 3LO è il flusso foreground approvato; gli eventuali token di refresh, il token tecnico background e gli API token personali solo come fallback, se persistiti in PostgreSQL, richiedono cifratura applicativa e protezione/rotazione della chiave. L'encryption di etcd protegge i Kubernetes Secret, ma non cifra automaticamente i dati applicativi in PostgreSQL.

Le impostazioni SMTP sono già disponibili all'utente; le credenziali effettive vanno inserite tramite il canale sicuro aziendale, non condivise in chat.

## 10. Decisioni architetturali e punti aperti

### 10.1 Keycloak/OIDC — decisione approvata

La proposta, ora **approvata dall'utente a livello architetturale**, è:

- Istanza/deployment Keycloak dedicata ad Axon, URL `https://auth.axon.fmuiapps.com`, realm `axon`, nel namespace `tutor` salvo vincoli infrastrutturali.
- Angular usa OIDC Authorization Code con PKCE come client pubblico; redirect URI e origin sono limitati ad `https://axon.fmuiapps.com`; nessun client secret nel browser.
- Ogni servizio Quarkus opera come resource server OIDC e valida issuer, audience, firma e ruoli/gruppi scoped per macro-app su ogni API; i controlli Angular sono solo presentazionali.
- Ruoli applicativi: `DEVELOPER`, `TEAM_LEADER` (include i permessi Developer nella stessa macro-app e può registrare promozioni/completamento) e `AXON_ADMIN` (gestione utenti/configurazione, senza Team Leader implicito).
- Provisioning iniziale manuale, senza auto-registrazione pubblica. Gruppi Keycloak per macro-app codificano membership e ruolo `DEVELOPER`/`TEAM_LEADER`; struttura e mapping dei gruppi nei claim restano da definire. `AXON_ADMIN` assegna/revoca i gruppi dall'interfaccia Axon tramite backend e client tecnico Keycloak a privilegi minimi. Gli account amministrativi sono nominativi, MFA abilitata per amministratori, configurazione realm/client esportabile e backup/aggiornamenti in carico al team Axon.

Restano dettagli implementativi da definire durante l'architettura: client ID, redirect URI di sviluppo e produzione, URL issuer/realm, mapping claim ruoli e modalità di backup/aggiornamento. I domini forniti in HTTP saranno pubblicati in HTTPS tramite TLS/ClusterIssuer.

### 10.2 GitLab — accesso e sincronizzazione

- **Foreground:** OAuth utente GitLab con Authorization Code + PKCE S256 e scope `read_api`; il token delegato rispetta i permessi dell’utente. L’utente ha confermato che il flusso consente la lettura del profilo e dei tag. Decisione raccolta: `axon-integrations` custodisce server-side il token cifrato per utente; Angular non riceve né memorizza il token. Callback backend, refresh e revoca sono ancora da verificare end-to-end.
- **Sviluppo locale:** GitLab non è raggiungibile dall’applicazione sulle workstation; lo sviluppo locale usa un adapter simulato. Le chiamate live avvengono dal runtime Axon nel cluster. Gli utenti possono raggiungere GitLab dal browser per autenticarsi.
- **Background:** nessun token tecnico finché non esistono job che devono leggere GitLab senza un utente. Se servirà, si userà un token di servizio dedicato, read-only, con scadenza e rotazione.
- **Webhook:** possibile evoluzione per aggiornare la cache sui tag-push, ma non sostituisce l’API per caricamento iniziale, recupero dopo eventi persi e verifica del tag alla creazione dello snapshot. Resta da decidere se abilitarlo e confermare che GitLab possa raggiungere l’endpoint Axon via HTTPS. Se adottato: secret dedicato, mittente verificato e gestione idempotente.

### 10.3 Jira — accesso e custodia credenziali

- **Foreground:** OAuth 2.0 3LO è il flusso approvato. L’utente ha confermato l’accesso Jira e la ricerca issue con le JQL pilota; l’integrazione rispetta i permessi dell’utente e Axon non deve custodire API token personali salvo fallback.
- **Background e validazione JQL:** usare l’account tecnico dedicato alla macro-applicazione, ammesso dagli amministratori. La validazione JQL usa il token tecnico; le query foreground usano l’identità OAuth dell’utente e quelle background il token tecnico. I permessi del servizio restano di sola lettura su progetto `TUT` e sui campi necessari.
- **Rete:** il runtime Axon raggiunge Jira Cloud direttamente; gli utenti possono raggiungerlo dal browser.
- **Token tecnico:** registrare scadenza e reminder già concordato. Se un token viene persistito in PostgreSQL, cifrarlo a livello applicativo con AES-256-GCM, nonce univoco e versione della chiave. La chiave è separata dal database e iniettata al backend tramite Kubernetes Secret cifrato in etcd, con RBAC minimo. Token e header di autenticazione non vanno nei log né nel browser.
- **API token personali:** fallback solo se OAuth 3LO non fosse utilizzabile; applicare la stessa cifratura, mascheramento, rotazione e revoca. La politica di scadenza degli API token personali non è un prerequisito per l’MVP OAuth.

### 10.4 Decisioni di dominio/MVP consolidate

Le decisioni raccolte sono approvate dall'utente; la Release di base è modificabile finché la Release resta `PIANIFICATO` e si congela al passaggio a `IN CORSO`.

1. **Dipendenze — approvato:** escluse dal pilota Tutor, da considerare dopo.
2. **Ownership — approvato:** esclusa dal pilota Tutor.
3. **Tag GitLab — approvato:** usare i tag letti dall'integrazione quando disponibile; consentire inserimento manuale se GitLab non è configurato o raggiungibile, anche per Release successive al bootstrap iniziale. In ogni caso registrare fonte, data e autore e non rappresentare l'inserimento manuale come verifica live GitLab.
4. **Completamento — approvato:** il Team Leader registra la promozione al target e poi compie esplicitamente l'azione di completamento; nessun completamento automatico.
5. **Modifiche Release — approvato:** la versione SemVer è immutabile. Release di base, componenti inclusi, tag e note descrittive facoltative sono modificabili solo finché lo stato è `PIANIFICATO`; ogni modifica pre-avvio è auditata. Da `IN CORSO` in poi base e snapshot sono congelati. Il target può essere esteso dopo il completamento e questo riporta lo stato a `IN CORSO`; si registra solo il nuovo target, senza obbligo di ambienti intermedi.
6. **Promozioni — approvato:** una sola registrazione per ambiente per Release; non si creano eventi duplicati dello stesso ambiente. Se serve un nuovo ciclo di rilascio/redeploy, va chiarito il processo senza introdurre stati separati per promozione.

### 10.5 Parametri runtime: stato e dati da raccogliere più avanti

**Confermati:** namespace `tutor`; Nginx Ingress (`ingressClassName: nginx`), ClusterIssuer disponibile e TLS; domini Axon/Keycloak definiti; CD pubblica le immagini e il cluster le scarica con il pull secret già esistente; Helm è lo strumento desiderato, ma l'automazione CD per Axon è rinviata e i primi deployment saranno manuali; una replica per workload inizialmente; Quarkus espone già endpoint health; PostgreSQL e relative procedure operative sono dei DBA; Secret cifrati in etcd; rete Axon→GitLab/Jira raggiungibile dai runtime e Jira direttamente; browser utenti raggiunge GitLab e Jira.

L'Ingress `tutor-portali` fornito è un riferimento utile: usa `pathType: ImplementationSpecific`, Nginx e rewrite regex verso un Service `http`, TLS su secret. Per Axon non si copieranno le regole CORS `localhost`/IP del Tutor esistente. Decisione raccolta: Angular su `axon.fmuiapps.com`, API su `api.axon.fmuiapps.com` e Keycloak su `auth.axon.fmuiapps.com`. Il backend autorizzerà CORS dall'origine Angular soltanto; path, porte, routing verso i tre servizi e necessità di rewrite si definiscono col chart, evitando rewrite se i servizi possono esporre direttamente i path previsti.

**Da raccogliere quando si prepara il chart/deploy (non blocca l'analisi funzionale):**

1. **Ingress/TLS:** nome effettivo del ClusterIssuer, Service/porte del frontend e dei tre servizi Quarkus, host/path di routing, redirect HTTP→HTTPS, annotazioni richieste e secret TLS creati dal controller. Confermare se Keycloak ha un Ingress/release separato.
2. **Registry/immagini:** confermare i nomi finali delle quattro immagini; candidati: `.../tutor-fe/axon-web`, `.../tutor-be/axon-catalog`, `.../tutor-be/axon-release`, `.../tutor-be/axon-integrations`. La build può pubblicare sia tag versione/codice sia `latest`, ma il chart Helm dovrebbe fissare il tag immutabile della release (o digest), non `latest`. Pull secret esistente: annotare solo il nome Kubernetes, non il valore.
3. **Deployment manuale/Helm:** l'automazione CD per Axon è rinviata. Prima del deployment definire come il team esegue manualmente Helm install/upgrade e rollback, da quale repository/versione chart e con quali `values`/tag immagine; i parametri dettagliati si possono concordare quando si prepara il primo ambiente.
4. **Repliche:** partire da 1 replica come indicato; decidere aumento dopo test di carico/affidabilità. Tenere Liquibase all'avvio Quarkus e changeset compatibili con rollout.
5. **Probes:** Quarkus espone endpoint health; verificare configurazione per ciascuno dei tre servizi. In fase di chart scegliere path/porta e `initialDelaySeconds`, `periodSeconds`, `timeoutSeconds`, `failureThreshold`/`successThreshold`; per Angular definire un endpoint HTTP di readiness/startup. I numeri sono rinviati finché non si dimensiona il deployment.
6. **CPU/memoria:** `requests`/`limits` e autoscaling rinviati a dopo il primo test, come indicato; servono prima del deployment stabile/prod, non per completare l'analisi corrente.
7. **DB:** endpoint/ruolo applicativo e Liquibase, TLS/CA e limite pool saranno raccolti dai DBA quando predisporranno l'ambiente; backup/restore restano interamente loro responsabilità.
8. **Secret:** in dev i Developer creano i Secret; negli altri ambienti il team fa richiesta ai sistemisti usando nome/chiave concordati, e loro li creano. Mantenere i valori fuori da Git/Helm values versionati. Segreti attesi: DB, credenziali SMTP, eventuali client/service tokens e chiave di cifratura applicativa.
9. **Rete/monitoring:** allowlist/route sono in carico ai sistemisti. Logging, metriche, tracing e regole di redazione restano da definire più avanti, prima del deployment stabile, come indicato.
10. **SMTP:** le impostazioni esistono già; i valori si inseriscono nel Secret concordato e si verifica connessione dal pod in ambiente. La proposta applicativa è nel §10.6.

### 10.6 SMTP e reminder — proposta approvata

- Quarkus invia email dal backend tramite SMTP aziendale; configurazione non segreta (host, porta, modalità TLS, mittente) in ConfigMap/Helm values non sensibili e credenziali in Kubernetes Secret. Mai in Angular, Git, log o immagini.
- TLS obbligatorio con validazione del certificato. Preferenza per STARTTLS con verifica obbligatoria se è il profilo fornito dai sistemisti; se le impostazioni già in possesso prevedono TLS implicito, usare quello senza downgrade. Non disabilitare la verifica TLS per risolvere problemi di certificato.
- Il mittente è un indirizzo approvato dai sistemisti; retry con backoff solo per errori transitori. Salvare audit di invio (destinatari, template/tipo, timestamp, esito) senza credenziali né token Jira.
- Reminder: job giornaliero backend che individua i token tecnici in scadenza tra sette giorni; crea notifica in-app per tutti gli utenti associati e invia email solo a quelli con indirizzo presente e verificato in Keycloak. Se manca o non è verificato, mantiene l'in-app e registra il mancato invio email. Usare vincolo/idempotency key per evitare duplicati; con più repliche, esecuzione schedulata protetta da lock DB/outbox. La singola replica iniziale non cambia il requisito di idempotenza.
- La proposta è approvata: controllare ogni giorno a un orario configurato e inviare una sola notifica nella data di scadenza meno sette giorni, con fuso orario esplicito. L'orario e il fuso si configureranno per ambiente durante il deployment.
- I destinatari si leggono dai gruppi Keycloak tramite Admin API, senza copia locale. Se non è possibile risolvere la lista completa di una macro-app, non si invia parzialmente: retry con backoff solo nella finestra di quella data; al termine si registra il fallimento e si richiede intervento.

## 11. Decisioni funzionali concordate e rinvii tecnici

### Decisioni confermate

- Se GitLab non è disponibile, Axon consente l'inserimento manuale dei tag anche per le Release successive al bootstrap, con fonte, data e autore visibili; non li presenta come lettura live.
- Developer e Team Leader possono gestire catalogo, JQL e credenziali Jira solo per le macro-applicazioni a cui sono associati; `AXON_ADMIN` assegna/revoca le associazioni e gestisce utenti/configurazione Axon, senza permessi Team Leader impliciti e senza accesso al catalogo salvo associazione esplicita come Developer/Team Leader.
- I campi descrittivi del pilota sono note facoltative, modificabili e auditate solo mentre la Release è `PIANIFICATO`.
- L'ordine consueto degli ambienti è informativo: non si bloccano promozioni fuori sequenza e `PRODUZIONE` non è obbligatoria. Se il target viene esteso dopo `COMPLETATO`, si registra solo il nuovo target; gli ambienti intermedi non sono obbligatori.

### Opzionali o rinviabili senza bloccare la chiusura dell'analisi MVP

- Webhook GitLab tag-push, da valutare come ottimizzazione rispetto al recupero tramite API.
- Broker per gli eventi asincroni: RabbitMQ è il primo candidato per la prova di fattibilità, Artemis l'alternativa; verificare con sistemisti compatibilità Quarkus, persistenza/HA e gestione operativa. Confronto nella [bozza di progettazione tecnica](progettazione-tecnica-mvp.md) §3.3.
- Chart Helm, valori, risorse, probe, parametri database e procedure operative del deployment manuale, da raccogliere in fase pre-deployment con sistemisti e DBA (§10.5).
- Dettagli di gestione degli errori/retry delle API e rotazione/revoca dei token, da specificare nella progettazione tecnica senza cambiare i flussi approvati.

Con le decisioni funzionali concordate e la specifica MVP allineata, l'analisi funzionale può considerarsi conclusa. Chart/valori Helm, risorse, parametri runtime e procedure di deployment restano attività pre-deployment; dettagli implementativi delle integrazioni e l'eventuale webhook sono rinviati alla progettazione tecnica. Questo documento non avvia da solo il coding: si passerà allo sviluppo solo dopo aver concordato l'analisi e la progettazione necessaria.
