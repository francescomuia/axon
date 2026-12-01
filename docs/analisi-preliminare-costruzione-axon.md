# Analisi preliminare per la costruzione di Axon

**Stato:** analisi in corso. Stack, modalità di deploy, database, Liquibase all'avvio, SMTP aziendale, uso di Keycloak dedicato e cifratura dei Kubernetes Secret in etcd sono stati indicati dall'utente. Restano da definire dettagli di configurazione, dominio e custodia dei token personali Jira.

**Riferimenti:** [Analisi del ciclo di vita](analisi-gestione-ciclo-vita-macro-applicazioni.md), [specifica MVP](specifica-mvp-scenari-criteri-accettazione.md), [inventario Tutor](tutor-inventario-iniziale.md).

## 1. Scopo e metodo

Axon non è ancora un'applicazione: nel repository sono presenti requisiti e documentazione, non codice applicativo. Questo documento organizza l'analisi necessaria per iniziare a costruirla. Sono stati indicati Java/Quarkus, Angular e PostgreSQL, deploy su Kubernetes con due immagini e standard aziendali di Ingress e registry. PostgreSQL risiederà nello stesso cluster e sarà gestito dai DBA; Liquibase eseguirà le migrazioni all'avvio dell'applicazione. È previsto un Keycloak dedicato ad Axon, amministrato dal team Axon. Il cluster cifra i Kubernetes Secret in etcd; SMTP aziendale sarà raggiungibile con TLS e autenticazione fornita dai sistemisti. Restano da definire il dominio e la custodia dei token Jira personali a livello applicativo.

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

Il controllo dei permessi deve essere applicato dal server, non soltanto nascosto nell'interfaccia. Al momento non è individuato un provider di identità; l'utente ha confermato che è accettabile introdurne uno. Restano da analizzare scelta dell'IdP, provisioning, associazione gruppi/ruoli, integrazione OIDC tra Angular e Quarkus e processo di gestione utenti.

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
| Deploy | Due immagini distinte; CD pubblica sul registry e il cluster scarica con autenticazione | Nginx Ingress, TLS tramite ClusterIssuer, namespace `tutor`; dominio ancora da definire |
| Identity provider | Istanza Keycloak dedicata ad Axon; amministrazione a carico del team Axon | Integrare Angular e Quarkus via OIDC; definire client, ruoli e gestione utenti |
| Email | SMTP aziendale raggiungibile dal cluster con TLS e autenticazione; impostazioni già disponibili all'utente | Fornire le configurazioni/credenziali ai workload solo tramite canale sicuro, mai nel repository o in chat |
| Segreti Kubernetes | Kubernetes cifra i Secret in etcd | Applicare RBAC least-privilege e non esporre i valori; progettare separatamente la cifratura dei token personali Jira persistiti da Axon |

La direzione è frontend e backend in due immagini distinte: Angular per la UI e Quarkus per le API. Il processo CD pubblica le immagini nel registry; il cluster le scarica autenticandosi. Il deploy usa Nginx Ingress, TLS con ClusterIssuer e namespace `tutor`; il dominio è ancora da definire. PostgreSQL sarà nello stesso cluster e la gestione operativa è a carico dei DBA. Liquibase con Quarkus eseguirà le migrazioni all'avvio; i changeset dovranno essere scritti per supportare il rollout.

### Analisi architetturale conseguente

- **Frontend Angular:** interfaccia per catalogo, manifest, confronto e cronologia; non deve contenere segreti né essere l'unico punto di enforcement dei permessi.
- **Backend Quarkus:** API e regole di dominio autorevoli, validazione server-side, autorizzazione, audit e adattatori GitLab/Jira.
- **PostgreSQL:** persistenza transazionale per catalogo, Release, snapshot, target, promozioni, audit applicativo e configurazioni non segrete.
- **Kubernetes:** CD pubblica le due immagini nel registry e i workload le scaricano con autenticazione. Nginx Ingress, TLS tramite ClusterIssuer e namespace `tutor` sono indicati; il dominio va ancora definito.
- **PostgreSQL:** database nello stesso cluster; i DBA sono responsabili della gestione operativa, inclusi gli aspetti di persistenza, backup/restore e aggiornamenti secondo le procedure aziendali.
- **Migrazioni:** Liquibase con Quarkus viene eseguito all'avvio dell'applicazione. I changeset devono essere scritti in modo compatibile con il rollout; i test di deploy dovranno coprire l'avvio concorrente delle repliche e la compatibilità schema/app.
- **Integrazioni:** client/adattatori backend separati per GitLab, Jira e SMTP aziendale, con timeout, retry controllati, audit senza segreti e test sostituibili con mock.
- **Autenticazione:** Keycloak dedicato ad Axon, amministrato dal team Axon, è una scelta coerente per Angular e Quarkus tramite OIDC. Definire i client, il mapping dei ruoli, la gestione utenti e i requisiti operativi dell'istanza.
- **Credenziali di servizio:** Kubernetes cifra i Secret in etcd. Usare Secret per le credenziali necessarie ai workload con accesso RBAC minimo; non inserirli nel repository, nelle immagini o nei log.
- **Token personali Jira:** poiché appartengono agli utenti e Axon deve riutilizzarli per query foreground, restano da definire cifratura applicativa nel database, protezione/rotazione della chiave e accesso circoscritto. L'encryption di etcd protegge i Kubernetes Secret, ma non cifra automaticamente i dati applicativi in PostgreSQL.

Le impostazioni SMTP sono già disponibili all'utente; le credenziali effettive vanno inserite tramite il canale sicuro aziendale, non condivise in chat.

## 10. Questioni ancora aperte prima del coding

### Decisioni di piattaforma già raccolte

- CD pubblica le due immagini nel registry; il cluster le scarica autenticandosi.
- Nginx Ingress, TLS tramite ClusterIssuer e namespace `tutor`; il dominio è ancora da definire.
- PostgreSQL è nello stesso cluster; i DBA ne curano la gestione operativa.
- Liquibase esegue le migrazioni Quarkus all'avvio; i changeset saranno scritti per supportare il rollout.
- Keycloak dedicato ad Axon, con amministrazione in carico al team Axon.
- Kubernetes cifra i Secret in etcd; per le credenziali SMTP e di servizio si applicherà accesso minimo via RBAC.
- SMTP aziendale raggiungibile con TLS/autenticazione; l'utente possiede già le impostazioni. Non serve inviare valori segreti in chat.

### Informazioni/decisioni ancora necessarie

1. **Dominio e URL:** definire il dominio Axon e gli URL dell'istanza Keycloak dedicata, necessari per Nginx Ingress e gli URL di redirect OIDC Angular.
2. **Keycloak:** definire deployment e URL dell'istanza dedicata, client OIDC, gruppi/ruoli Developer e Team Leader e provisioning utenti. L'amministrazione applicativa è a carico del team Axon; restano da pianificare aggiornamenti, backup e disponibilità dell'istanza.
3. **GitLab:** decidere metodo di autenticazione read-only per leggere repository/tag e chi fornisce/ruota il relativo segreto.
4. **Jira:** definire scope/API per validazione JQL e query incident; progettare cifratura applicativa dei token personali foreground salvati in PostgreSQL e accesso al token tecnico background. L'encryption dei Kubernetes Secret in etcd non cifra i record già salvati nel database.
5. **Specifiche residue di dominio/MVP:** dipendenze e ownership nel primo rilascio o dopo il pilota; bootstrap manuale o obbligo di lettura GitLab live; completamento esplicito o automatico al raggiungimento del target; modifiche ammesse a una Release già creata.
6. **Parametri runtime non funzionali:** raccogliere dagli standard CD/Kubernetes le probe, richieste/limiti risorse, health check e logging/metriche per i due workload. Non serve inventare un nuovo processo CD.

Le procedure di backup, restore, persistenza e aggiornamento del database sono responsabilità dei DBA: Axon dovrà rispettare le loro procedure e richiederne i parametri d'integrazione, non gestire direttamente l'operatività del database.

## 11. Prossimi passi proposti

1. Definire il dominio Axon e il perimetro del Keycloak dedicato (istanza o realm), poi specificare client OIDC e mapping ruoli.
2. Concordare con i sistemisti le modalità sicure per fornire le impostazioni SMTP già disponibili e i Secret runtime; non condividere credenziali in chat.
3. Decidere la cifratura a livello applicativo dei token Jira personali prima di abilitare le query foreground reali.
4. Chiudere metodo di accesso GitLab/Jira e i punti di dominio/MVP ancora aperti.
5. Aggiornare la specifica e redigere le decisioni architetturali finali per API, sicurezza e deploy.
6. Iniziare il coding solo dopo l'approvazione congiunta dell'analisi e delle decisioni tecniche necessarie.
