# Analisi preliminare per la costruzione di Axon

**Stato:** analisi in corso. Stack, modalità di deploy, database, Liquibase all'avvio, SMTP aziendale sono stati indicati dall'utente. Keycloak è il candidato IdP preferito, da valutare/confermare; il cluster non dispone oggi di un sistema di secret management.

**Riferimenti:** [Analisi del ciclo di vita](analisi-gestione-ciclo-vita-macro-applicazioni.md), [specifica MVP](specifica-mvp-scenari-criteri-accettazione.md), [inventario Tutor](tutor-inventario-iniziale.md).

## 1. Scopo e metodo

Axon non è ancora un'applicazione: nel repository sono presenti requisiti e documentazione, non codice applicativo. Questo documento organizza l'analisi necessaria per iniziare a costruirla. Sono stati indicati Java/Quarkus, Angular e PostgreSQL, deploy su Kubernetes con due immagini e uso degli standard aziendali di Ingress e registry. PostgreSQL risiederà nello stesso cluster; Liquibase eseguirà le migrazioni all'avvio dell'applicazione. Keycloak è il candidato IdP preferito, da valutare/confermare; SMTP aziendale sarà raggiungibile dal cluster con TLS e autenticazione fornita dai sistemisti. Al momento il cluster non dispone di un sistema per conservare/proteggere i segreti: va analizzata una soluzione.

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
| Identity/SSO | Autenticazione e ruoli | IdP da scegliere; l'introduzione è accettabile, restano provisioning e gruppi |
| Email | Reminder a tutti gli utenti macro-app | SMTP aziendale; endpoint, TLS, autenticazione e mittente da configurare |
| Cifratura/secret store | Proteggere token e credenziali SMTP | Soluzione KMS/secret manager da individuare, rotazione chiavi e ripristino da definire |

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

Kubernetes può esporre valori ai pod tramite Secret, ma bisogna verificare come il cluster li cifra a riposo (per esempio nel datastore etcd), chi può leggerli, come avvengono rotazione e audit e se è previsto un KMS/secret store esterno. Il requisito non implica necessariamente un prodotto già esistente: serve capire quali controlli offre il cluster e, se insufficienti, concordare una soluzione. I token non devono finire in chat, codice, immagini, manifest versionati o log. Nessuna credenziale va fornita per questa analisi.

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
| Database | PostgreSQL nello stesso cluster Kubernetes | Definire schema relazionale, migrazioni, transazioni, backup, gestione connessioni e responsabilità operativa del database nel cluster |
| Migrazioni DB | Liquibase con Quarkus, eseguito dall'applicazione all'avvio | Coordinare il run con le repliche durante rollout e validare strategia di rollback compatibile |
| Deploy | Due immagini distinte su Kubernetes | Usare gli standard aziendali esistenti per Ingress e registry; restano configurazioni specifiche da documentare |
| Identity provider | Keycloak è il candidato preferito dall'utente, da valutare/confermare | Verificare supporto operativo, disponibilità, backup, integrazione OIDC e gestione gruppi/ruoli |
| Email | SMTP aziendale raggiungibile dal cluster, TLS e autenticazione fornita dai sistemisti | Definire configurazione applicativa e consegna credenziali tramite canale sicuro |
| Secret manager/KMS | Nessun sistema disponibile nel cluster al momento | Confrontare una soluzione dedicata con Kubernetes Secret protetti da cifratura etcd/RBAC, verificando adeguatezza soprattutto per token personali Jira |

La direzione indicata è frontend e backend in due immagini distinte: Angular per la UI e Quarkus per le API. Il deploy avverrà sul cluster Kubernetes aziendale usando gli standard già adottati per Ingress e registry; andranno raccolti i dettagli concreti di tali standard. PostgreSQL sarà ospitato nello stesso cluster. Liquibase con Quarkus eseguirà le migrazioni all'avvio dell'applicazione; resta da valutare il coordinamento quando più repliche partono insieme durante un rollout.

### Analisi architetturale conseguente

- **Frontend Angular:** interfaccia per catalogo, manifest, confronto e cronologia; non deve contenere segreti né essere l'unico punto di enforcement dei permessi.
- **Backend Quarkus:** API e regole di dominio autorevoli, validazione server-side, autorizzazione, audit e adattatori GitLab/Jira.
- **PostgreSQL:** persistenza transazionale per catalogo, Release, snapshot, target, promozioni, audit applicativo e configurazioni non segrete.
- **Kubernetes:** esecuzione di due immagini/workload e configurazione runtime, usando Ingress e registry aziendali. PostgreSQL è previsto nello stesso cluster: vanno analizzati persistenza, backup, restore, aggiornamenti, disponibilità e responsabilità operative.
- **Migrazioni:** Liquibase con Quarkus viene eseguito all'avvio dell'applicazione. Il lock di Liquibase coordina l'applicazione delle changeset; va comunque verificato come gestire compatibilità tra versione schema e versioni app durante rollout/rollback multi-replica.
- **Integrazioni:** client/adattatori backend separati per GitLab, Jira e SMTP aziendale, con timeout, retry controllati, audit senza segreti e test sostituibili con mock.
- **Autenticazione:** Keycloak è un candidato coerente da valutare: supporta OIDC e può fungere da IdP per Angular e Quarkus. La scelta non è ancora definitiva; occorre considerare gestione operativa, disponibilità, backup, aggiornamenti, gruppi/ruoli e flussi utenti.
- **Credenziali:** SMTP e token Jira devono arrivare ai workload senza essere inseriti nel repository, nelle immagini o nei log. Il cluster non ha oggi un secret manager/KMS: prima delle integrazioni reali va concordata la custodia e cifratura dei segreti.
- **Token personali Jira:** a differenza delle credenziali tecniche di servizio, i token foreground appartengono ai singoli utenti e potrebbero dover essere conservati per le query; la soluzione deve prevedere cifratura applicativa/gestione chiavi e accesso rigorosamente circoscritto, oppure escludere questa funzione finché non c'è una custodia approvata.

La configurazione SMTP verrà fornita dai sistemisti tramite un canale sicuro e non va chiesta o trasmessa in chat.

## 10. Questioni da risolvere congiuntamente prima del coding

### Architettura e piattaforma — informazioni da raccogliere

Le decisioni già fornite sono: due immagini, Kubernetes con standard aziendali Ingress/registry, PostgreSQL nello stesso cluster, Liquibase all'avvio, IdP introducibile e SMTP aziendale con TLS/autenticazione. Per completare l'analisi tecnica non servono password o token in chat; servono solo informazioni di piattaforma e decisioni operative:

1. **Kubernetes/Ingress/registry:** qual è il processo aziendale di deploy (CI/CD/GitOps)? Come si pubblica un'immagine nel registry e come il cluster la scarica? Quale Ingress/TLS/dominio/namespace va usato? Quali probe, limiti risorse, logging e metriche sono obbligatori?
2. **PostgreSQL operativo:** quando chiedevo persistenza/backup/restore/aggiornamenti intendevo: quale storage persistente/operatore gestirà il database, se è prevista replica/alta disponibilità, chi esegue e monitora i backup, per quanto tempo si conservano, come si prova un restore e chi pianifica gli aggiornamenti major/minor. Non intendevo chiedere di scegliere il modello dati: serve capire se il cluster ha già una modalità aziendale standard e chi ne è owner.
3. **Liquibase:** è stato deciso che Quarkus esegue le migrazioni all'avvio. Per l'analisi basta verificare che le changeset siano compatibili con rollout a più repliche e che ci sia una strategia di rollback applicativo (preferibilmente migrazioni forward-fix per cambi schema non reversibili).
4. **Keycloak:** è il candidato proposto. Serve sapere se i sistemisti lo gestiscono già altrove o se Axon deve ospitare un'istanza dedicata nel cluster; chi amministra realm/client/utenti, come si associano i gruppi ai ruoli e quali requisiti di MFA/backup/alta disponibilità sono richiesti. La mia valutazione: è una scelta ragionevole per Angular + Quarkus grazie a OIDC, purché l'organizzazione accetti anche l'operatività e gli aggiornamenti di Keycloak.
5. **Secret management:** il cluster non ha oggi un sistema dedicato. La verifica richiesta è se Kubernetes cifra i Secret in etcd e limita/audita l'accesso via RBAC. Se sì, i Secret nativi possono essere una soluzione iniziale per credenziali di servizio con accesso strettamente limitato; per token Jira personali conservati per utente occorre comunque progettare cifratura applicativa e protezione della chiave. Se no, va valutato un secret manager/KMS (per esempio Vault/OpenBao o servizio approvato dall'organizzazione) prima di abilitare i token reali.
6. **SMTP:** è confermato che sarà raggiungibile con TLS e autenticazione. Da raccogliere dai sistemisti solo nel canale tecnico autorizzato: modalità/protocollo richiesto (STARTTLS o TLS implicito), identità mittente consentita, eventuali allowlist e modalità sicura di fornire username/password o credenziali equivalenti. Nessun valore segreto va condiviso in chat.

### Integrazioni

6. Come si autenticherà Axon all'istanza GitLab per leggere i tag: OAuth, token di progetto/gruppo o altro meccanismo approvato?
7. Quali permessi Jira e quali endpoint/campi sono necessari? Come vengono forniti e ruotati i token tecnici in sicurezza?
8. Per le JQL, quale operazione/API Jira determina la validità e quale identità/contesto deve essere usato?

### Confini del primo MVP

9. Dipendenze, ownership e matrice ambiente/versione sono nel primo rilascio o dopo il pilota Tutor?
10. La prima Release Tutor deve richiedere una lettura GitLab live oppure è ammessa una modalità di bootstrap esplicitamente marcata come manuale?
11. Il completamento avviene con azione esplicita del Team Leader dopo la promozione al target, oppure automaticamente alla registrazione della promozione al target?
12. Quali modifiche sono ammesse su una Release già creata e quale storia deve conservarsi?

## 11. Prossimi passi proposti

1. Completare la checklist di piattaforma del §10 con i referenti Kubernetes/database (senza condividere segreti): Ingress/registry/pipeline, gestione PostgreSQL e protezione dei Secret.
2. Valutare Keycloak come IdP e confermare se Axon lo userà come servizio esistente o ne richiederà un'istanza gestita.
3. Definire i dettagli Liquibase per deploy multi-replica e il flusso SMTP sicuro con i sistemisti.
4. Concordare la custodia dei token Jira, in particolare la cifratura dei token personali foreground, prima di abilitare l'integrazione Jira reale.
4. Decidere i punti ancora aperti di dominio e il perimetro del primo incremento Tutor.
5. Aggiornare la specifica e redigere decisioni architetturali concise (API, moduli, identità, dati, sicurezza e deploy) sulla base delle scelte approvate.
6. Iniziare il coding solo dopo l'approvazione congiunta dell'analisi e delle decisioni tecniche necessarie.
