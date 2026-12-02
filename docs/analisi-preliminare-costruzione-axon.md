# Analisi preliminare per la costruzione di Axon

**Stato:** analisi in corso. Stack, deploy, database, Liquibase all'avvio, SMTP, Keycloak dedicato, cifratura dei Kubernetes Secret in etcd e domini sono stati indicati dall'utente. La proposta Keycloak/OIDC è approvata; restano da validare modalità OAuth GitLab, autenticazione Jira e alcuni dettagli di dominio/MVP.

**Riferimenti:** [Analisi del ciclo di vita](analisi-gestione-ciclo-vita-macro-applicazioni.md), [specifica MVP](specifica-mvp-scenari-criteri-accettazione.md), [inventario Tutor](tutor-inventario-iniziale.md).

## 1. Scopo e metodo

Axon non è ancora un'applicazione: nel repository sono presenti requisiti e documentazione, non codice applicativo. Questo documento organizza l'analisi necessaria per iniziare a costruirla. Sono stati indicati Java/Quarkus, Angular e PostgreSQL, deploy su Kubernetes con due immagini e standard aziendali di Ingress e registry. PostgreSQL risiederà nello stesso cluster e sarà gestito dai DBA; Liquibase eseguirà le migrazioni all'avvio dell'applicazione. È previsto un Keycloak dedicato ad Axon, amministrato dal team Axon. Il cluster cifra i Kubernetes Secret in etcd; SMTP aziendale sarà raggiungibile con TLS e autenticazione fornita dai sistemisti. Dominio Axon: `axon.fmuiapps.com`; Keycloak: `auth.axon.fmuiapps.com`.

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

| Attore | Responsabilità/capacità previste | Aspetto da definire |
|---|---|---|
| Developer | Configura e consulta il catalogo; crea e consulta Release | Fonte dell'identità e assegnazione alla macro-applicazione da definire |
| Team Leader | Opera come il Developer; in esclusiva registra promozioni e completa la Release | Come viene assegnato e revocato il ruolo da definire |
| Senior Developer | Valida inizialmente le dipendenze secondo processo | Se la validazione debba diventare un permesso/funzione in Axon nel primo MVP |
| Creatore della macro-applicazione | Configura il token tecnico Jira e la relativa scadenza | Se il ruolo è distinto o coincide con un ruolo già esistente |
| Amministratori Jira | Forniscono il token tecnico | Canale aziendale sicuro per consegna e rotazione |

Il controllo dei permessi deve essere applicato dal server, non soltanto nascosto nell'interfaccia. È previsto un Keycloak dedicato ad Axon e amministrato dal team Axon; la proposta architetturale OIDC è stata approvata e i dettagli implementativi sono nel §10.1.

## 4. Modello concettuale

### Entità principali

- **Macro-applicazione**: contenitore isolato dei componenti, ambienti, configurazioni Jira e Release.
- **Componente**: nome, repository GitLab, eventuale JQL e metadati di ownership/dipendenze quando inclusi nello scope.
- **Ambiente**: configurazione appartenente a una macro-applicazione; l'ordine consueto `SVILUPPO` → `TEST` → `PRODUZIONE` non rende la produzione obbligatoria.
- **Release**: versione SemVer univoca nella macro-applicazione, base opzionale scelta dal creatore, target esplicito, stato globale e autore/tempi di audit.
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
8. La versione SemVer della Release è immutabile. Componenti inclusi e tag sono modificabili solo in stato `PIANIFICATO`; da `IN CORSO` in poi lo snapshot è congelato. Le modifiche pre-avvio sono auditabili.
9. Axon registra il dato operativo ma non avvia o modifica pipeline/deployment.

### Questioni di dominio da decidere

- Le Release e i loro snapshot, una volta create, sono immutabili? Se sono modificabili, quali cambiamenti sono ammessi e come si conserva la storia?
- Quando si aggiunge un ambiente target a una Release completata, si registra solo il nuovo target oppure anche il percorso atteso degli ambienti intermedi?
- L'applicazione deve impedire una promozione fuori dall'ordine usuale degli ambienti, oppure l'ordine è solo informativo? Le decisioni correnti non autorizzano a imporre un percorso rigido.
- Le dipendenze dei componenti fanno parte del primo MVP, considerato che sono presenti nell'analisi generale ma non sono descritte come scenario centrale nella specifica MVP Tutor?

## 5. Flussi principali

### 5.1 Configurazione di una macro-applicazione

1. Un utente autorizzato crea la macro-applicazione.
2. Registra componenti e repository; per ciascun componente può associare un filtro JQL.
3. Configura manualmente gli ambienti effettivamente disponibili per quella macro-applicazione.
4. Axon mostra i dati mancanti, la fonte e l'ultima sincronizzazione ove applicabile.

Da definire: quali ruoli possono creare/modificare macro-applicazioni, componenti, ambienti e JQL; come vengono registrate modifiche e disattivazioni.

### 5.2 Creazione e confronto di una Release

1. Il creatore seleziona macro-applicazione, versione SemVer, base (se presente) e target.
2. Il sistema recupera i tag disponibili per ogni repository da GitLab tramite integrazione in sola lettura.
3. Il creatore seleziona un tag per ogni componente; per una base selezionata può partire dai tag della base, senza che questo elimini la scelta esplicita.
4. Il sistema controlla completezza, appartenenza dei componenti, validità SemVer e unicità della versione.
5. Salva lo snapshot e lo stato iniziale `PIANIFICATO`; non avvia deployment.
6. La vista mostra manifest completo e differenze rispetto alla base selezionata.

Se l'integrazione GitLab non è configurata o non è raggiungibile, il sistema deve rendere esplicita la condizione e non spacciare dati statici o manuali per una lettura live. La regola esatta per consentire/bloccare la creazione in questo caso va decisa prima del rilascio.

### 5.3 Promozione e completamento

1. Il Team Leader registra manualmente Release e ambiente; Axon aggiunge evento, autore e timestamp.
2. Il primo avvio della promozione porta lo stato Release a `IN CORSO`.
3. La Release può diventare `COMPLETATO` quando è registrata la promozione al target corrente.
4. Se viene aggiunto un target a una Release completata, lo stato torna `IN CORSO`.

Da chiarire nell'interfaccia: se il completamento è un'azione esplicita del Team Leader o una transizione calcolata automaticamente quando la promozione al target viene registrata. La specifica parla sia di registrazione della promozione sia di marcatura del completamento, quindi serve un'unica regola coerente.

### 5.4 Incident Jira e token

- JQL: inserimento/modifica da parte del registrante del componente e validazione via Jira Cloud API.
- Foreground: le query usano il token personale Jira dell'utente attivo e rispettano i suoi permessi.
- Background: le query usano il token tecnico fornito dagli amministratori Jira e associato alla macro-applicazione.
- Protezione: token tecnico cifrato a riposo, mascherato dopo il salvataggio, mai esposto nei log; uso limitato a query background e API necessarie.
- Scadenza: il creatore registra la data; sette giorni prima Axon avvisa tutti gli utenti della macro-applicazione via in-app ed email.

Da definire: configurazione SMTP aziendale e canale sicuro per fornirla, cadenza del job di reminder, comportamento in caso di token scaduto/API indisponibile e cifratura dei token personali foreground.

## 6. Confini delle integrazioni

| Integrazione | Scopo | Modalità e decisioni da prendere |
|---|---|---|
| GitLab | Leggere repository e tag; eventuali pipeline solo in una fase futura | Accesso read-only, istanza GitLab, OAuth/token tecnico, permessi, limiti/rate limit e sincronizzazione |
| Jira Cloud | Validare JQL e leggere incident/campi richiesti | Token personale foreground; token tecnico background; scope minimi, endpoint, paginazione, gestione errori |
| Identity/SSO | Autenticazione e ruoli | Keycloak dedicato ad Axon, amministrato dal team Axon; definire configurazione OIDC, gruppi/ruoli e gestione utenti |
| Email | Reminder a tutti gli utenti macro-app | SMTP aziendale disponibile con TLS/autenticazione; impostazioni già in possesso dell'utente, da configurare via canale sicuro |
| Cifratura/secret store | Proteggere token e credenziali SMTP | Secret Kubernetes cifrati in etcd; definire RBAC/rotazione e cifratura applicativa dei token personali Jira |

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

L'utente ha confermato che il cluster cifra i Kubernetes Secret in etcd; questi Secret possono quindi essere valutati per credenziali di servizio iniettate nei workload, con RBAC minimo e modalità di rotazione da definire. Non è presente un secret manager/KMS dedicato. Questa protezione non cifra automaticamente i token personali Jira salvati nei dati applicativi PostgreSQL: per quelli Axon dovrà cifrare i valori prima della persistenza e proteggere separatamente la chiave. I token non devono finire in chat, codice, immagini, manifest versionati o log. Nessuna credenziale va fornita per questa analisi.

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
| Backend | Java con Quarkus | Definire moduli applicativi, API e strategia di test in questo stack |
| Frontend | Angular | Axon avrà un frontend SPA e un backend HTTP/API; concordare contratto API e autenticazione browser/API |
| Database | PostgreSQL nello stesso cluster Kubernetes; gestione operativa a carico dei DBA | Axon definisce schema/connessioni e migrazioni; procedure infrastrutturali e operative sono responsabilità dei DBA |
| Migrazioni DB | Liquibase con Quarkus, eseguito dall'applicazione all'avvio | Changeset scritti per supportare rollout; verificare il comportamento nei test di deploy multi-replica |
| Deploy | Due immagini distinte; CD pubblica sul registry e il cluster scarica con autenticazione | Nginx Ingress, TLS tramite ClusterIssuer, namespace `tutor`; `axon.fmuiapps.com` e `auth.axon.fmuiapps.com` |
| Identity provider | Istanza Keycloak dedicata ad Axon; amministrazione a carico del team Axon | Integrare Angular e Quarkus via OIDC; definire client, ruoli e gestione utenti |
| Email | SMTP aziendale raggiungibile dal cluster con TLS e autenticazione; impostazioni già disponibili all'utente | Fornire le configurazioni/credenziali ai workload solo tramite canale sicuro, mai nel repository o in chat |
| Segreti Kubernetes | Kubernetes cifra i Secret in etcd | Applicare RBAC least-privilege e non esporre i valori; progettare separatamente la cifratura dei token personali Jira persistiti da Axon |

La direzione è frontend e backend in due immagini distinte: Angular per la UI e Quarkus per le API. Il processo CD pubblica le immagini nel registry; il cluster le scarica autenticandosi. Il deploy usa Nginx Ingress, TLS con ClusterIssuer e namespace `tutor`; i domini sono `axon.fmuiapps.com` e `auth.axon.fmuiapps.com`. PostgreSQL sarà nello stesso cluster e la gestione operativa è a carico dei DBA. Liquibase con Quarkus eseguirà le migrazioni all'avvio; i changeset dovranno essere scritti per supportare il rollout.

### Analisi architetturale conseguente

- **Frontend Angular:** interfaccia per catalogo, manifest, confronto e cronologia; non deve contenere segreti né essere l'unico punto di enforcement dei permessi.
- **Backend Quarkus:** API e regole di dominio autorevoli, validazione server-side, autorizzazione, audit e adattatori GitLab/Jira.
- **PostgreSQL:** persistenza transazionale per catalogo, Release, snapshot, target, promozioni, audit applicativo e configurazioni non segrete.
- **Kubernetes/Helm:** CD pubblica le immagini, il cluster le scarica con il pull secret già presente. Namespace `tutor`, Nginx Ingress, ClusterIssuer e host `axon.fmuiapps.com` / `auth.axon.fmuiapps.com` sono indicati. Proposta: chart Helm Axon per frontend/backend con un'Ingress sul dominio Axon; Keycloak dedicato con release Helm separata, stesso namespace salvo vincoli piattaforma.
- **Registry/tag:** path backend `k8s.registry/tutor/sistemi-tech/tutor/tutor-be/<nome>` e frontend `k8s.registry/tutor/sistemi-tech/tutor/tutor-fe/<nome>`. La build applica tag corrispondente al codice e anche `latest`; proposta: Helm usa il tag immutabile del codice o un digest, mai `latest` come versione deployata.
- **PostgreSQL:** database nello stesso cluster; i DBA sono responsabili della gestione operativa, inclusi gli aspetti di persistenza, backup/restore e aggiornamenti secondo le procedure aziendali.
- **Migrazioni:** Liquibase con Quarkus viene eseguito all'avvio dell'applicazione. I changeset devono essere scritti in modo compatibile con il rollout; i test di deploy dovranno coprire l'avvio concorrente delle repliche e la compatibilità schema/app.
- **Integrazioni:** client/adattatori backend separati per GitLab, Jira e SMTP aziendale, con timeout, retry controllati, audit senza segreti e test sostituibili con mock.
- **Autenticazione:** Keycloak dedicato ad Axon, amministrato dal team Axon, è una scelta coerente per Angular e Quarkus tramite OIDC. Definire i client, il mapping dei ruoli, la gestione utenti e i requisiti operativi dell'istanza.
- **Credenziali di servizio:** Kubernetes cifra i Secret in etcd. Usare Secret per le credenziali necessarie ai workload con accesso RBAC minimo; non inserirli nel repository, nelle immagini o nei log.
- **Token personali Jira:** poiché appartengono agli utenti e Axon deve riutilizzarli per query foreground, restano da definire cifratura applicativa nel database, protezione/rotazione della chiave e accesso circoscritto. L'encryption di etcd protegge i Kubernetes Secret, ma non cifra automaticamente i dati applicativi in PostgreSQL.

Le impostazioni SMTP sono già disponibili all'utente; le credenziali effettive vanno inserite tramite il canale sicuro aziendale, non condivise in chat.

## 10. Proposte da validare e informazioni ancora richieste

### 10.1 Keycloak/OIDC — proposta

La proposta, ora **approvata dall'utente a livello architetturale**, è:

- Istanza/deployment Keycloak dedicata ad Axon, URL `https://auth.axon.fmuiapps.com`, realm `axon`, nel namespace `tutor` salvo vincoli infrastrutturali.
- Angular usa OIDC Authorization Code con PKCE come client pubblico; redirect URI e origin sono limitati ad `https://axon.fmuiapps.com`; nessun client secret nel browser.
- Quarkus opera come resource server OIDC e valida issuer, audience, firma e ruoli su ogni API; i controlli Angular sono solo presentazionali.
- Ruoli: `DEVELOPER`, `TEAM_LEADER` (include i permessi Developer e può registrare promozioni/completamento) e `AXON_ADMIN` (gestione utenti/configurazione, senza Team Leader implicito).
- Provisioning iniziale manuale, senza auto-registrazione pubblica; gruppi Keycloak assegnano i ruoli applicativi. Gli account amministrativi sono nominativi, MFA abilitata per amministratori, configurazione realm/client esportabile e backup/aggiornamenti in carico al team Axon.

Restano dettagli implementativi da definire durante l'architettura: client ID, redirect URI di sviluppo e produzione, URL issuer/realm, mapping claim ruoli e modalità di backup/aggiornamento. I domini forniti in HTTP saranno pubblicati in HTTPS tramite TLS/ClusterIssuer.

### 10.2 GitLab — API, token e webhook

**Accessibilità:** GitLab è raggiungibile dal runtime Axon nel cluster, ma non dall'applicazione eseguita sulle workstation locali; gli utenti Axon possono raggiungerlo dal browser. In locale si sviluppa contro un adapter/mock, con test d'integrazione live dall'ambiente Axon. Il browser-to-GitLab necessario per il consenso OAuth è confermato.

**Proposta:**

- **Foreground:** OAuth utente GitLab è registrabile dagli utenti; l'utente conferma gli scope read-only, Authorization Code/PKCE e redirect HTTPS come supportati. Il token delegato viene usato dal backend per leggere i tag secondo i permessi personali. È pending il test end-to-end guidato sotto. Se la prova pratica smentisce una parte della policy, valutare token personale read-only cifrato come fallback; mai token in chat.
- **Background:** nessun token di servizio finché non ci sono job schedulati che richiedono accesso indipendente dall'utente. In tal caso, token project/group access dedicato read-only, con permessi minimi, scadenza e rotazione.
- **Webhook:** usarlo per ricevere eventi tag-push e aggiornare/invalidare cache se GitLab può invocare l'endpoint HTTPS Axon. Segreto webhook distinto dal token API, progetto mittente verificato, payload validato, elaborazione idempotente e audit senza segreti.
- **Limite webhook:** notifica eventi ma non sostituisce l'API. Serve API per lettura iniziale, refresh dopo eventi eventualmente persi e controllo autorevole quando viene salvato lo snapshot.

**Come verificare il supporto OAuth (senza condividere segreti):**

1. La registrazione di OAuth application da parte degli utenti e il supporto a scope read-only/Authorization Code con PKCE/redirect HTTPS sono stati confermati dall'utente; per la prova usa una app temporanea e non quella definitiva di Axon.
2. Prendi il GitLab base URL dalla barra del browser; le URL OAuth/API mostrate nella prova assumono gli endpoint standard `/oauth/authorize`, `/oauth/token` e `/api/v4`.
3. Completa il consenso e i due GET di verifica descritti nella prova pratica. Il successo della richiesta `/api/v4/user` verifica token utente; la lettura del tag verifica lo scope e i permessi sul repository.
4. Verificare separatamente se la policy consente webhook di tag-push e se il servizio GitLab può raggiungere `https://axon.fmuiapps.com` in ingresso (DNS, firewall/allowlist, TLS). Il fatto che Axon raggiunga GitLab in uscita non garantisce il percorso inverso.

**Prova pratica guidata (da eseguire tu; non condividere client secret o access token):**

1. Prendi la base URL effettiva dalla barra del browser GitLab (nell'inventario i repository usano `tch-gitlab01.gruppo.autostrade.it`; usa l'host web effettivo).
2. Registra un'app OAuth temporanea, ad esempio `axon-oauth-test`, nella pagina Applications del tuo profilo. Imposta callback `https://oauth.pstmn.io/v1/callback` (oppure la callback aziendale/Postman approvata) e scope `read_api read_repository`. Non selezionare “trusted”/skip consent; usa PKCE S256 se Postman e l'istanza lo permettono. Se l'interfaccia richiede un client secret, salvalo solo nel vault locale/Postman, non in chat o repository.
3. In Postman crea una richiesta GET a `<GITLAB_BASE_URL>/api/v4/user`, sezione Authorization → OAuth 2.0 → Authorization Code. Authorization URL `<GITLAB_BASE_URL>/oauth/authorize`; Access Token URL `<GITLAB_BASE_URL>/oauth/token`; inserisci Client ID e (solo localmente) eventuale secret, callback identica a quella registrata, scope e PKCE S256. Avvia “Get New Access Token”, accedi con l'account GitLab e approva il consenso. La risposta `200` a `/api/v4/user` verifica emissione/uso del token utente.
4. Riusa il token solo in Postman e invia GET `<GITLAB_BASE_URL>/api/v4/projects/sistemi-tech%2Ftutor%2Ftutor-be%2Ftutor-portali/repository/tags?per_page=100`. `200` con l'elenco tag verifica scope e accesso API al repository. Se Postman dalla workstation non raggiunge l'API, non è un fallimento OAuth: il test API va ripetuto da un runner/rete autorizzata o dall'ambiente Axon quando disponibile; il flusso interattivo nel browser resta verificabile subito.
5. Annota soltanto esito, scope, se PKCE è riuscito e status HTTP (non il body se contiene dati interni); revoca il token/app di test al termine. Non inviare screenshot con ID/secret/token.

Questa prova mostra che OAuth funziona per un utente e repository; non sostituisce la verifica di webhook o rete pod→GitLab. Per il webhook chiedere supporto evento tag-push e testare GitLab→Axon dopo che l'endpoint sarà deployato.

**Informazioni da riportare:** esito `/api/v4/user`, esito lettura tag, PKCE sì/no, browser utente raggiunge GitLab sì/no, tag webhook supportato e raggiungibilità GitLab→Axon sì/no.

### 10.3 Jira — proposta per API e custodia token

- **Foreground:** ogni utente collega il proprio account Jira Cloud. Preferenza: OAuth 2.0 (3LO) se abilitato dagli amministratori Jira, così Axon non custodisce API token personali. Se 3LO non è disponibile e si usano API token Atlassian, conservarli cifrati applicativamente in PostgreSQL con AES-256-GCM (nonce univoco per valore, autenticazione/tag verificato, key version/key id); la chiave di cifratura è separata dal database, iniettata al workload tramite Kubernetes Secret cifrato in etcd e RBAC ristretto. Il valore è mostrato solo al momento dell'inserimento, mai restituito dopo; sono previsti sostituzione e revoca.
- **Background:** token tecnico Jira dedicato alla macro-app, fornito dagli amministratori Jira, con permessi minimi di lettura sugli issue/campi necessari e scadenza registrata. Cifrarlo nello stesso modo se salvato in PostgreSQL; conservare solo metadati non segreti in chiaro. Uso esclusivo per query background e API necessarie; mai loggare token o header di autenticazione.
- Key version in ogni ciphertext consente rotazione controllata: decifrare con la vecchia chiave e ricifrare con la nuova, verificando prima il backup e senza scrivere segreti nei log. Le API Jira sono chiamate dal backend; i token non arrivano mai al browser.
- La validazione JQL al momento della configurazione usa il token tecnico della macro-applicazione, come stabilito nella specifica; le query incident foreground usano invece il token personale dell'utente attivo e rispettano i suoi permessi; le query background usano il token tecnico. Ogni contesto richiede permessi Jira minimi. I risultati mostrano fonte/ultimo aggiornamento.

**Verifiche personali Jira (nessuna credenziale in chat):**

1. **OAuth 3LO:** apri Atlassian Developer Console e crea un'integrazione OAuth 2.0 temporanea di test. Aggiungi Jira API e scope di sola lettura; per una prova iniziale usa `read:jira-work` (aggiungi `offline_access` solo se vuoi verificare il refresh token). Registra la callback Postman `https://oauth.pstmn.io/v1/callback` o la callback del client scelto. In Postman imposta Authorization Code, authorize URL `https://auth.atlassian.com/authorize`, token URL `https://auth.atlassian.com/oauth/token`, audience `api.atlassian.com`, Client ID/Secret solo localmente e la callback registrata. Se la creazione/consenso richiede approvazione admin, annota il messaggio. Non condividere Client ID/Secret.
2. Dopo il consenso, GET `https://api.atlassian.com/oauth/token/accessible-resources` con Bearer token restituisce le risorse accessibili: annota il `cloudId` senza inviare dati sensibili. Poi fai una query GET sul site gateway `https://api.atlassian.com/ex/jira/<cloudId>/rest/api/3/search/jql` con una JQL verificata (URL-encoded) e `fields=summary,components,fixVersions`. `200` con risultati o zero risultati e campi leggibili dimostra che OAuth e gli scope bastano per quel caso. API dal runtime Axon e browser utenti verso Jira sono confermati disponibili.
3. **API token utente come fallback:** nella gestione sicurezza del tuo account Atlassian controlla se puoi creare un API token scoped, quali scope e scadenze offre la UI e se il token può essere revocato. Se vuoi verificarne l'uso, crea un token temporaneo con il minimo scope read-only, testalo in Postman con Basic Auth (email Atlassian + token) su una richiesta di sola lettura, poi revocalo. Non riusare token esistenti e non copiarli in chat.
4. **Background:** è confermato che un account tecnico dedicato è ammesso. Quando gli amministratori lo predisporranno, verificare con quell'account accesso in sola lettura a `TUT`, issue Bug, componenti/versioni necessari, tipo/scadenza token e procedura di rotazione.
5. **JQL:** la verifica iniziale via Jira API usa il token tecnico della macro-app; le query foreground usano l'identità/token utente e il background il token tecnico. Le JQL già verificate dall'utente non vanno ricopiate o modificate.
6. **Cifratura:** l'utente approva la proposta di cifratura applicativa dei token in PostgreSQL con chiave separata fornita al backend via Kubernetes Secret cifrato in etcd e RBAC ristretto. Resta un controllo tecnico di implementazione/rotazione, non un punto di approvazione architetturale.

Dopo la prova, riportami solo: 3LO creabile sì/no, autorizzazione Jira riuscita sì/no, query read-only riuscita sì/no, token scoped disponibile sì/no e scadenze offerte. Non riportare token, secret, email personali o dati degli issue.

### 10.4 Informazioni di dominio/MVP richieste

Le decisioni raccolte sono riportate come approvate dall'utente; l'unico dettaglio di modifica Release ancora da chiarire è la base.

1. **Dipendenze — approvato:** escluse dal pilota Tutor, da considerare dopo.
2. **Ownership — approvato:** esclusa dal pilota Tutor.
3. **Bootstrap GitLab — approvato:** consentire il bootstrap manuale dello snapshot, marcandone chiaramente fonte e data e registrando l'autore; non rappresentarlo come verifica live GitLab. Gli altri tag potranno poi essere letti dall'integrazione quando sarà disponibile.
4. **Completamento — approvato:** il Team Leader registra la promozione al target e poi compie esplicitamente l'azione di completamento; nessun completamento automatico.
5. **Modifiche Release — approvato in parte:** la versione SemVer è immutabile. Componenti inclusi e tag dei componenti possono essere aggiunti/rimossi/modificati solo finché lo stato è `PIANIFICATO`; quando passa a `IN CORSO` o oltre, snapshot e componenti sono congelati. Ogni modifica pre-avvio deve essere auditata. **Da chiarire:** la Release di base può essere cambiata mentre la Release è ancora `PIANIFICATO`? Quali campi descrittivi sono modificabili? Il target segue la regola già concordata: può essere esteso dopo il completamento e questo riporta lo stato a `IN CORSO`.
6. **Promozioni — approvato:** una sola registrazione per ambiente per Release; non si creano eventi duplicati dello stesso ambiente. Se serve un nuovo ciclo di rilascio/redeploy, va chiarito il processo senza introdurre stati separati per promozione.

### 10.5 Parametri runtime: stato e dati da raccogliere più avanti

**Confermati:** namespace `tutor`; Nginx Ingress (`ingressClassName: nginx`), ClusterIssuer disponibile e TLS; domini Axon/Keycloak definiti; CD pubblica le immagini e il cluster le scarica con il pull secret già esistente; Helm è lo strumento desiderato per i deployment; una replica per workload inizialmente; Quarkus espone già endpoint health; PostgreSQL e relative procedure operative sono dei DBA; Secret cifrati in etcd; rete Axon→GitLab/Jira raggiungibile dai runtime e Jira direttamente; browser utenti raggiunge GitLab e Jira.

L'Ingress `tutor-portali` fornito è un riferimento utile: usa `pathType: ImplementationSpecific`, Nginx e rewrite regex verso un Service `http`, TLS su secret. Per Axon propongo di non copiare le regole CORS `localhost`/IP del Tutor esistente: usare un solo host `axon.fmuiapps.com`, Angular su `/` e API Quarkus su `/api` per mantenere same-origin e non richiedere CORS. `auth.axon.fmuiapps.com` resta separato per Keycloak. Path/porte e necessità di rewrite si definiscono col chart, evitando rewrite se i servizi possono esporre direttamente i path previsti.

**Da raccogliere quando si prepara il chart/deploy (non blocca l'analisi funzionale):**

1. **Ingress/TLS:** nome effettivo del ClusterIssuer, Service/porte Angular e Quarkus, path finali, redirect HTTP→HTTPS, annotazioni richieste e secret TLS creato dal controller. Confermare se Keycloak ha un Ingress/release separato.
2. **Registry/immagini:** confermare nome immagini, propongo `.../tutor-be/axon-api` e `.../tutor-fe/axon-web`; la build può pubblicare sia tag versione/codice sia `latest`, ma il chart Helm dovrebbe fissare il tag immutabile della release (o digest), non `latest`. Pull secret esistente: annotare solo il nome Kubernetes, non il valore.
3. **CD/Helm:** indicare repo/percorso chart e come CD seleziona values/namespace/tag immagine. La richiesta di “riferimento pipeline” intendeva sapere dove il CD prende il chart/values e quale versione applica, non chiedere di cambiare il processo aziendale. Raccogliere poi strategia di rollout/rollback.
4. **Repliche:** partire da 1 replica come indicato; decidere aumento dopo test di carico/affidabilità. Tenere Liquibase all'avvio Quarkus e changeset compatibili con rollout.
5. **Probes:** endpoint health Quarkus già disponibili. In fase di chart scegliere path/porta e `initialDelaySeconds`, `periodSeconds`, `timeoutSeconds`, `failureThreshold`/`successThreshold`; per Angular definire un endpoint HTTP di readiness/startup. Come suggerito, i numeri sono rinviati finché non si dimensiona il deployment.
6. **CPU/memoria:** `requests`/`limits` e autoscaling rinviati a dopo il primo test, come indicato; servono prima del deployment stabile/prod, non per completare l'analisi corrente.
7. **DB:** endpoint/ruolo applicativo e Liquibase, TLS/CA e limite pool saranno raccolti dai DBA quando predisporranno l'ambiente; backup/restore restano interamente loro responsabilità.
8. **Secret:** in dev i Developer creano i Secret; negli altri ambienti il team fa richiesta ai sistemisti usando nome/chiave concordati, e loro li creano. Mantenere i valori fuori da Git/Helm values versionati. Segreti attesi: DB, credenziali SMTP, eventuali client/service tokens e chiave di cifratura applicativa.
9. **Rete/monitoring:** allowlist/route sono in carico ai sistemisti. Logging, metriche, tracing e regole di redazione restano da definire più avanti, prima del deployment stabile, come indicato.
10. **SMTP:** le impostazioni esistono già; i valori si inseriscono nel Secret concordato e si verifica connessione dal pod in ambiente. La proposta applicativa è nel §10.6.

### 10.6 SMTP e reminder — proposta da validare

- Quarkus invia email dal backend tramite SMTP aziendale; configurazione non segreta (host, porta, modalità TLS, mittente) in ConfigMap/Helm values non sensibili e credenziali in Kubernetes Secret. Mai in Angular, Git, log o immagini.
- TLS obbligatorio con validazione del certificato. Preferenza per STARTTLS con verifica obbligatoria se è il profilo fornito dai sistemisti; se le impostazioni già in possesso prevedono TLS implicito, usare quello senza downgrade. Non disabilitare la verifica TLS per risolvere problemi di certificato.
- Il mittente è un indirizzo approvato dai sistemisti; retry con backoff solo per errori transitori. Salvare audit di invio (destinatari, template/tipo, timestamp, esito) senza credenziali né token Jira.
- Reminder: job giornaliero backend che individua i token tecnici in scadenza tra sette giorni; crea notifica in-app e invia email a tutti gli utenti associati alla macro-applicazione. Usare vincolo/idempotency key per evitare duplicati; con più repliche, esecuzione schedulata protetta da lock DB/outbox. La singola replica iniziale non cambia il requisito di idempotenza.
- **Da validare:** preferisci l'invio in una finestra giornaliera configurabile (es. orario lavorativo locale) o un invio esattamente a 7×24 ore dalla scadenza? La specifica attuale dice “sette giorni prima”; proposta: controllare ogni giorno a un orario configurato e inviare una sola notifica nella data di scadenza meno sette giorni, con fuso orario esplicito.

## 11. Prossimi passi proposti

1. Validare o modificare le proposte Keycloak/OIDC (§10.1), GitLab/webhook (§10.2) e Jira/token (§10.3).
2. Rispondere alle sei decisioni di dominio/MVP (§10.4).
3. Raccogliere la checklist runtime (§10.5) dai referenti CD/Kubernetes/DBA; per i dati già noti, marcarli come confermati e non richiederli nuovamente.
4. Consolidare le risposte nella specifica MVP e nell'architettura tecnica decisionale.
5. Solo dopo l'approvazione congiunta dell'analisi e dei contratti di integrazione, iniziare il coding.
