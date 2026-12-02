# Analisi preliminare per la costruzione di Axon

**Stato:** analisi in corso. Stack, deploy, database, Liquibase all'avvio, SMTP, Keycloak dedicato e cifratura dei Kubernetes Secret in etcd sono stati indicati dall'utente. Dominio Axon e URL Keycloak definiti; le proposte per IdP, token GitLab/Jira e decisioni residue MVP sono in attesa di validazione dell'utente.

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

Il controllo dei permessi deve essere applicato dal server, non soltanto nascosto nell'interfaccia. È previsto un Keycloak dedicato ad Axon e amministrato dal team Axon; la proposta di realm, client OIDC, gruppi e provisioning è descritta nel §10.1 ed è in attesa di validazione.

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
7. Solo il Team Leader registra una promozione; autore e timestamp sono generati dal sistema; nessuna evidenza è richiesta.
8. Axon registra il dato operativo ma non avvia o modifica pipeline/deployment.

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
- **Kubernetes:** CD pubblica le due immagini nel registry e i workload le scaricano con autenticazione. Nginx Ingress, TLS tramite ClusterIssuer, namespace `tutor` e host `axon.fmuiapps.com` / `auth.axon.fmuiapps.com` sono indicati.
- **PostgreSQL:** database nello stesso cluster; i DBA sono responsabili della gestione operativa, inclusi gli aspetti di persistenza, backup/restore e aggiornamenti secondo le procedure aziendali.
- **Migrazioni:** Liquibase con Quarkus viene eseguito all'avvio dell'applicazione. I changeset devono essere scritti in modo compatibile con il rollout; i test di deploy dovranno coprire l'avvio concorrente delle repliche e la compatibilità schema/app.
- **Integrazioni:** client/adattatori backend separati per GitLab, Jira e SMTP aziendale, con timeout, retry controllati, audit senza segreti e test sostituibili con mock.
- **Autenticazione:** Keycloak dedicato ad Axon, amministrato dal team Axon, è una scelta coerente per Angular e Quarkus tramite OIDC. Definire i client, il mapping dei ruoli, la gestione utenti e i requisiti operativi dell'istanza.
- **Credenziali di servizio:** Kubernetes cifra i Secret in etcd. Usare Secret per le credenziali necessarie ai workload con accesso RBAC minimo; non inserirli nel repository, nelle immagini o nei log.
- **Token personali Jira:** poiché appartengono agli utenti e Axon deve riutilizzarli per query foreground, restano da definire cifratura applicativa nel database, protezione/rotazione della chiave e accesso circoscritto. L'encryption di etcd protegge i Kubernetes Secret, ma non cifra automaticamente i dati applicativi in PostgreSQL.

Le impostazioni SMTP sono già disponibili all'utente; le credenziali effettive vanno inserite tramite il canale sicuro aziendale, non condivise in chat.

## 10. Proposte da validare e informazioni ancora richieste

### 10.1 Keycloak/OIDC — proposta

La proposta iniziale è la seguente, **non ancora approvata**:

- Keycloak dedicato ad Axon all'URL `https://auth.axon.fmuiapps.com`, con realm dedicato `axon` (se per “istanza dedicata” intendi un cluster Keycloak separato, lo si può predisporre; per il deployment iniziale il realm isolato riduce l'onere operativo).
- Angular usa OIDC Authorization Code con PKCE come client pubblico, redirect URI e origin rigidamente limitati ai domini Axon; nessun client secret nel browser.
- Quarkus è resource server OIDC e valida issuer, audience, firma e ruoli su ogni API; non si affida ai controlli di visibilità Angular.
- Due ruoli applicativi: `DEVELOPER` e `TEAM_LEADER`; il secondo include i permessi del primo e può registrare promozioni/completamento. Ruolo separato `AXON_ADMIN` per amministrare utenti/configurazione, senza concedere automaticamente il ruolo Team Leader.
- Membership e ruolo sono assegnati nel realm (gruppi di team e ruolo macro-app, oppure ruoli per utente nella prima versione). Provisioning iniziale manuale da parte degli amministratori Axon; niente auto-registrazione pubblica.
- Configurazione realm/client/ruoli versionata o esportata in modo riproducibile; account amministrativi nominativi, MFA per gli amministratori e backup/restore gestiti dal team Axon.

**Da validare:** preferisci Keycloak con realm isolato `axon` nell'istanza dedicata o un deployment/cluster Keycloak separato? Confermi i tre ruoli e provisioning manuale iniziale? I due URL sono raggiunti via HTTPS anche se forniti inizialmente come link HTTP.

### 10.2 GitLab — API, token e webhook

Proposta:

- **Foreground:** ogni utente autorizza Axon con la propria identità GitLab (preferibilmente OAuth/OIDC Authorization Code con PKCE, se l'istanza GitLab aziendale lo consente); niente token personale inserito in chiaro nei form se il flusso OAuth è disponibile. In alternativa, token personale read-only cifrato nel vault applicativo secondo la strategia Jira §10.3.
- **Background:** non introdurre subito un token di servizio se non ci sono job che devono leggere GitLab senza un utente attivo. Quando serve sincronizzazione programmata, usare un service/project/group access token dedicato, con permesso minimo di lettura API/repository e scadenza/rotazione registrate. Non usare un token personale di un dipendente come identità tecnica.
- **Webhook:** sì, può essere utile per ricevere eventi di creazione/eliminazione tag e aggiornare o invalidare la cache Axon quasi in tempo reale, se la versione/configurazione GitLab emette l'evento tag-push richiesto e può raggiungere un endpoint HTTPS Axon. Validare il secret del webhook, limitare l'endpoint, verificare i progetti attesi e rendere l'elaborazione idempotente.
- Il webhook **non sostituisce l'API**: serve una lettura iniziale dell'elenco tag, una nuova lettura per recuperare lo stato completo dopo eventi mancati e una verifica autorevole del tag al momento della creazione dello snapshot. La Release salva il tag come stringa e lo snapshot resta riproducibile anche se in seguito il tag sparisce.

**Da validare:** la vostra istanza GitLab supporta OAuth per l'applicazione e webhook di tag-push? Il runner/servizio GitLab può raggiungere `https://axon.fmuiapps.com`? Gli eventi webhook possono arrivare direttamente a questo endpoint, oppure è richiesta una allowlist/rete interna? Preferite token utente OAuth oppure token personale read-only se OAuth non è disponibile?

### 10.3 Jira — proposta per API e custodia token

- **Foreground:** ogni utente collega il proprio account Jira Cloud. Preferenza: OAuth 2.0 (3LO) se abilitato dagli amministratori Jira, così Axon non custodisce API token personali. Se 3LO non è disponibile e si usano API token Atlassian, conservarli cifrati applicativamente in PostgreSQL con AES-256-GCM (nonce univoco per valore, autenticazione/tag verificato, key version/key id); la chiave di cifratura è separata dal database, iniettata al workload tramite Kubernetes Secret cifrato in etcd e RBAC ristretto. Il valore è mostrato solo al momento dell'inserimento, mai restituito dopo; sono previsti sostituzione e revoca.
- **Background:** token tecnico Jira dedicato alla macro-app, fornito dagli amministratori Jira, con permessi minimi di lettura sugli issue/campi necessari e scadenza registrata. Cifrarlo nello stesso modo se salvato in PostgreSQL; conservare solo metadati non segreti in chiaro. Uso esclusivo per query background e API necessarie; mai loggare token o header di autenticazione.
- Key version in ogni ciphertext consente rotazione controllata: decifrare con la vecchia chiave e ricifrare con la nuova, verificando prima il backup e senza scrivere segreti nei log. Le API Jira sono chiamate dal backend; i token non arrivano mai al browser.
- La validazione JQL e la lettura incident usano l'identità/contesto previsto (utente foreground per la query foreground; token tecnico nel background), con permessi Jira minimi. La query rimane quella del componente, e i risultati mostrano fonte/ultimo aggiornamento.

**Da validare con gli amministratori Jira:** OAuth 2.0 3LO è consentito? Se no, quale tipo di API token usano (scoped o classico), quali permessi/account tecnico sono ammessi e come avvengono scadenza/rotazione? È accettabile proteggere la chiave applicativa come Kubernetes Secret cifrato in etcd e accessibile solo al backend Quarkus, o è richiesta una cifratura/KMS distinta? Questa proposta va sottoposta a revisione sicurezza prima di usarla con dati reali.

### 10.4 Informazioni di dominio/MVP richieste

Per chiudere i punti aperti, mi servono le seguenti decisioni. Puoi rispondere mantenendo i numeri e indicando la scelta; dove ti propongo una default, puoi accettarla o correggerla.

1. **Dipendenze:** le dipendenze tra componenti servono nel primo MVP Tutor? Se sì: quali dati per relazione (componente sorgente/dipendente, tipo/descrizione), chi può inserirle/modificarle e Senior Developer approva ogni modifica o solo la baseline iniziale? Default suggerito: rinviare dipendenze al post-pilota.
2. **Ownership:** l'owner è persona, team o entrambi? È obbligatorio alla creazione componente? Quale ruolo mantiene il dato e serve una cronologia? Default suggerito: ownership fuori dal primo flusso Release se non è necessaria per il pilota.
3. **Bootstrap GitLab:** se la connessione GitLab non è pronta, si può creare lo snapshot iniziale dai tag/JQL già verificati dall'utente, marcando fonte e data come “inserimento manuale”, oppure la creazione Release deve essere bloccata finché Axon non legge i tag live? Default suggerito: consentire solo bootstrap esplicito/auditato, poi richiedere verifica live per le Release successive.
4. **Completamento:** dopo che il Team Leader registra la promozione al target, lo stato diventa automaticamente `COMPLETATO`, o il Team Leader deve premere un'azione esplicita “Completa”? Default suggerito: azione esplicita, per mantenere chiara la responsabilità dell'atto di completamento.
5. **Modifiche Release:** dopo la creazione lo snapshot/versione/base devono essere immutabili? Quali campi restano modificabili (target, descrizione, note)? Se cambia la composizione, si crea una nuova Release invece di editare la precedente? Default suggerito: versione/base/snapshot immutabili; estensione target consentita e auditata; correzione di errori tramite nuova Release, non sovrascrittura.
6. **Promozioni/target:** una stessa Release può essere promossa più volte allo stesso ambiente (es. rollback/redeploy) e tali eventi si aggiungono alla cronologia, o ogni ambiente può comparire una sola volta? Default suggerito: consentire eventi ripetuti, senza stati separati per promozione.

### 10.5 Parametri runtime: checklist esatta da raccogliere

Non servono password/token. Chiedi al team CD/Kubernetes i valori o il riferimento ai manifest standard per ciascuna voce:

1. **Ingress/DNS:** conferma host `axon.fmuiapps.com` e `auth.axon.fmuiapps.com`, IngressClass Nginx, nome del ClusterIssuer, redirect HTTP→HTTPS, path, porte dei servizi e annotazioni Nginx richieste.
2. **Namespace e registry:** conferma namespace `tutor` per tutti i workload Axon/Keycloak oppure specifica namespaces separati; nome/URL del registry e convenzione per path immagini/tag. Conferma che CD crea/aggiorna l'imagePullSecret o l'equivalente (non inviare il valore segreto).
3. **CD/deploy:** nome o riferimento alla pipeline CD esistente, metodo con cui aggiorna i manifest/chart e strategia di rollout (rolling update), numero minimo/massimo repliche e gestione rollback immagine.
4. **Probes:** per ogni immagine, path/porta di startup, readiness e liveness, ritardi iniziali e frequenza/timeout/soglia; quali endpoint health Quarkus/Angular sono già ammessi dallo standard.
5. **Risorse:** CPU e memoria `requests`/`limits` iniziali per Angular, Quarkus e Keycloak (Keycloak può avere risorse proprie); limiti di replica/autoscaling e quota namespace.
6. **Storage/database:** indirizzo DNS/porta/database/schema PostgreSQL forniti dai DBA; TLS richiesto e CA, ruolo DB per l'app, ruolo Liquibase, limite connessioni/pool. Le password si configurano solo via Secret e i backup restano a carico DBA.
7. **Configurazione/Secret (solo nomi e modalità, mai valori):** come iniettare URL DB, client secret Keycloak di Quarkus se previsto, credenziali SMTP, token tecnico GitLab/Jira e chiave di cifratura; chi crea/ruota i Secret e con quale procedura.
8. **Rete egress/ingress:** conferma connettività dei pod verso PostgreSQL, Keycloak, GitLab, Jira Cloud e SMTP (DNS, host/porte e allowlist/proxy necessari); endpoint webhook GitLab deve essere raggiungibile in ingresso.
9. **Osservabilità:** formato log (preferibilmente stdout/stderr e raccolta cluster), campi/label obbligatori e redazione dati sensibili; piattaforma di metriche (es. Prometheus) e se va esposto endpoint metrics; tracing/APM richiesto o escluso.
10. **TLS e certificati:** chi crea/ruota i certificati via ClusterIssuer, issuer name, policy per host SAN e comportamento di rinnovo; confermare se Keycloak usa lo stesso Ingress/ClusterIssuer.
11. **SMTP:** dato che possiedi già le impostazioni, basta confermare che sono disponibili in un formato configurabile (host, porta, STARTTLS o TLS implicito, mittente, modalità autenticazione). I valori segreti vanno trasferiti ai workload tramite il processo sicuro concordato.

## 11. Prossimi passi proposti

1. Validare o modificare le proposte Keycloak/OIDC (§10.1), GitLab/webhook (§10.2) e Jira/token (§10.3).
2. Rispondere alle sei decisioni di dominio/MVP (§10.4).
3. Raccogliere la checklist runtime (§10.5) dai referenti CD/Kubernetes/DBA; per i dati già noti, marcarli come confermati e non richiederli nuovamente.
4. Consolidare le risposte nella specifica MVP e nell'architettura tecnica decisionale.
5. Solo dopo l'approvazione congiunta dell'analisi e dei contratti di integrazione, iniziare il coding.
