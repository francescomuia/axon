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

La proposta, ora **approvata dall'utente a livello architetturale**, è:

- Istanza/deployment Keycloak dedicata ad Axon, URL `https://auth.axon.fmuiapps.com`, realm `axon`, nel namespace `tutor` salvo vincoli infrastrutturali.
- Angular usa OIDC Authorization Code con PKCE come client pubblico; redirect URI e origin sono limitati ad `https://axon.fmuiapps.com`; nessun client secret nel browser.
- Quarkus opera come resource server OIDC e valida issuer, audience, firma e ruoli su ogni API; i controlli Angular sono solo presentazionali.
- Ruoli: `DEVELOPER`, `TEAM_LEADER` (include i permessi Developer e può registrare promozioni/completamento) e `AXON_ADMIN` (gestione utenti/configurazione, senza Team Leader implicito).
- Provisioning iniziale manuale, senza auto-registrazione pubblica; gruppi Keycloak assegnano i ruoli applicativi. Gli account amministrativi sono nominativi, MFA abilitata per amministratori, configurazione realm/client esportabile e backup/aggiornamenti in carico al team Axon.

Restano dettagli implementativi da definire durante l'architettura: client ID, redirect URI di sviluppo e produzione, URL issuer/realm, mapping claim ruoli e modalità di backup/aggiornamento. I domini forniti in HTTP saranno pubblicati in HTTPS tramite TLS/ClusterIssuer.

### 10.2 GitLab — API, token e webhook

**Accessibilità:** GitLab sarà raggiungibile dall'app Axon una volta eseguita nel cluster/ambiente Axon; non lo sarà dalle workstation locali degli sviluppatori. In locale si svilupperà contro un adapter/mock, con test d'integrazione live eseguiti dall'ambiente Axon. Attenzione: se si sceglie OAuth per il token utente, il browser dell'utente deve poter aprire la pagina GitLab e completare il redirect/login. Va quindi verificato l'accesso browser-to-GitLab degli utenti da rete/VPN aziendale; il solo accesso dal pod Axon non basta per un flusso OAuth interattivo.

**Proposta:**

- **Foreground:** OAuth utente GitLab, se supportato e accessibile agli utenti; il token OAuth delegato viene usato dal backend per leggere i tag secondo i permessi personali. Se OAuth non è abilitabile o il browser non raggiunge GitLab, usare un token personale read-only per utente, cifrato in Axon come descritto per Jira §10.3. L'utente non incolla token in chat.
- **Background:** nessun token di servizio finché non ci sono job schedulati che richiedono accesso indipendente dall'utente. In tal caso, token project/group access dedicato read-only, con permessi minimi, scadenza e rotazione.
- **Webhook:** usarlo per ricevere eventi tag-push e aggiornare/invalidare cache se GitLab può invocare l'endpoint HTTPS Axon. Segreto webhook distinto dal token API, progetto mittente verificato, payload validato, elaborazione idempotente e audit senza segreti.
- **Limite webhook:** notifica eventi ma non sostituisce l'API. Serve API per lettura iniziale, refresh dopo eventi eventualmente persi e controllo autorevole quando viene salvato lo snapshot.

**Come verificare il supporto OAuth (senza condividere segreti):**

1. Chiedere al GitLab administrator la versione/edizione dell'istanza e se la creazione di OAuth application è abilitata per utenti o solo amministratori.
2. Nell'interfaccia GitLab verificare se è disponibile la registrazione di un OAuth application (di solito nelle impostazioni profilo/applications o nell'Admin Area, secondo versione e policy). Non creare/configurare un'app di produzione senza coordinarsi con l'amministratore.
3. Chiedere se l'istanza consente scope read-only necessari per elencare repository e tag (in genere `read_api`, eventualmente `read_repository`), il flusso Authorization Code con PKCE e redirect URI HTTPS. Verificare anche policy di scadenza/revoca dei token.
4. Con un'app di test e un repository di prova, effettuare consenso/login e chiamare la GitLab API di lettura tag con un utente autorizzato; verificare che un utente senza accesso al repository non riceva dati.
5. Verificare separatamente se la policy consente webhook di tag-push e se il servizio GitLab può raggiungere `https://axon.fmuiapps.com` in ingresso (DNS, firewall/allowlist, TLS). Il fatto che Axon raggiunga GitLab in uscita non garantisce il percorso inverso.

**Informazioni da riportare:** versione/edizione GitLab, OAuth apps abilitate sì/no e da chi, scope consentiti, PKCE supportato/policy, browser utente raggiunge GitLab sì/no, tag webhook supportato e raggiungibilità GitLab→Axon sì/no.

### 10.3 Jira — proposta per API e custodia token

- **Foreground:** ogni utente collega il proprio account Jira Cloud. Preferenza: OAuth 2.0 (3LO) se abilitato dagli amministratori Jira, così Axon non custodisce API token personali. Se 3LO non è disponibile e si usano API token Atlassian, conservarli cifrati applicativamente in PostgreSQL con AES-256-GCM (nonce univoco per valore, autenticazione/tag verificato, key version/key id); la chiave di cifratura è separata dal database, iniettata al workload tramite Kubernetes Secret cifrato in etcd e RBAC ristretto. Il valore è mostrato solo al momento dell'inserimento, mai restituito dopo; sono previsti sostituzione e revoca.
- **Background:** token tecnico Jira dedicato alla macro-app, fornito dagli amministratori Jira, con permessi minimi di lettura sugli issue/campi necessari e scadenza registrata. Cifrarlo nello stesso modo se salvato in PostgreSQL; conservare solo metadati non segreti in chiaro. Uso esclusivo per query background e API necessarie; mai loggare token o header di autenticazione.
- Key version in ogni ciphertext consente rotazione controllata: decifrare con la vecchia chiave e ricifrare con la nuova, verificando prima il backup e senza scrivere segreti nei log. Le API Jira sono chiamate dal backend; i token non arrivano mai al browser.
- La validazione JQL al momento della configurazione usa il token tecnico della macro-applicazione, come stabilito nella specifica; le query incident foreground usano invece il token personale dell'utente attivo e rispettano i suoi permessi; le query background usano il token tecnico. Ogni contesto richiede permessi Jira minimi. I risultati mostrano fonte/ultimo aggiornamento.

**Cosa verificare con gli amministratori Jira (nessuna credenziale in chat):**

1. Jira Cloud consente un'integrazione OAuth 2.0 (3LO) per Axon? L'amministratore deve autorizzare l'app/scopes? Sono ammessi i redirect HTTPS verso `https://axon.fmuiapps.com`?
2. L'utente vuole usare OAuth 3LO per foreground? Se non consentito, quale API token è approvato (scoped o classico), quanto dura, e come l'utente lo crea/revoca? I permessi devono essere quelli dell'utente.
3. Per il background, è ammesso un account tecnico Jira dedicato? Confermare accesso in lettura al progetto `TUT`, issue Bug e campi/componenti/versione necessari; chiedere permessi minimi, tipo/scadenza token e procedura di rotazione.
4. Quale meccanismo/API è autorizzato per validare la JQL e cercare gli incident? Confermare che le query foreground rispettano i permessi utente e quelle background il contesto tecnico. Le JQL già verificate dall'utente non vanno ricopiate o modificate.
5. L'approccio di cifratura applicativa AES-256-GCM con chiave in Kubernetes Secret cifrato in etcd e accessibile solo al backend è accettabile per token persistiti? Se esistono requisiti di sicurezza superiori, chiedere ai responsabili sicurezza se serve KMS/secret store, envelope encryption o escludere la persistenza dei token personali.
6. Gli utenti possono raggiungere `axon.fmuiapps.com` e il flusso Atlassian di consenso/login dai browser di lavoro? Quarkus nel cluster deve poter raggiungere Jira Cloud via HTTPS/proxy/allowlist?

Questa è una proposta tecnica da validare con gli amministratori Jira e con sicurezza prima dell'uso di dati reali.

### 10.4 Informazioni di dominio/MVP richieste

Le decisioni raccolte sono riportate come approvate dall'utente; l'unico dettaglio di modifica Release ancora da chiarire è la base.

1. **Dipendenze — approvato:** escluse dal pilota Tutor, da considerare dopo.
2. **Ownership — approvato:** esclusa dal pilota Tutor.
3. **Bootstrap GitLab — approvato:** consentire il bootstrap manuale dello snapshot, marcandone chiaramente fonte e data e registrando l'autore; non rappresentarlo come verifica live GitLab. Gli altri tag potranno poi essere letti dall'integrazione quando sarà disponibile.
4. **Completamento — approvato:** il Team Leader registra la promozione al target e poi compie esplicitamente l'azione di completamento; nessun completamento automatico.
5. **Modifiche Release — approvato in parte:** la versione SemVer è immutabile. Componenti inclusi e tag dei componenti possono essere aggiunti/rimossi/modificati solo finché lo stato è `PIANIFICATO`; quando passa a `IN CORSO` o oltre, snapshot e componenti sono congelati. Ogni modifica pre-avvio deve essere auditata. **Da chiarire:** la Release di base può essere cambiata mentre la Release è ancora `PIANIFICATO`? Quali campi descrittivi sono modificabili? Il target segue la regola già concordata: può essere esteso dopo il completamento e questo riporta lo stato a `IN CORSO`.
6. **Promozioni — approvato:** una sola registrazione per ambiente per Release; non si creano eventi duplicati dello stesso ambiente. Se serve un nuovo ciclo di rilascio/redeploy, va chiarito il processo senza introdurre stati separati per promozione.

### 10.5 Parametri runtime: checklist esatta da raccogliere

Già confermati: CD pubblica le immagini e Kubernetes le scarica autenticandosi; namespace `tutor`; Nginx Ingress; ClusterIssuer disponibile; host `axon.fmuiapps.com` e `auth.axon.fmuiapps.com`; PostgreSQL nello stesso cluster gestito dai DBA; Secret cifrati in etcd; SMTP TLS/autenticazione con impostazioni già disponibili. Non raccogliere password/token in chat. Dai referenti CD/Kubernetes/DBA servono solo i dettagli operativi seguenti:

1. **Ingress/DNS/TLS:** nome esatto della IngressClass e del ClusterIssuer; conferma DNS/HTTPS e redirect HTTP→HTTPS per entrambi gli host; path e porte dei Service; eventuali annotazioni Nginx o limiti/timeouts richiesti.
2. **Immagini/registry:** hostname/path di registry, convenzione nomi/tag immagini Angular, Quarkus e Keycloak, e conferma di come CD gestisce l'autenticazione pull (solo nome/procedura dell'imagePullSecret, mai il valore).
3. **Pipeline e rollout:** riferimento alla pipeline CD esistente, come vengono aggiornati i manifest/chart, strategia/parametri di rolling update e rollback dell'immagine, repliche iniziali e autoscaling se previsto.
4. **Probes:** per ogni workload, path e porta di startup/readiness/liveness, ritardo iniziale, intervallo, timeout e soglia. Chiedere quali endpoint standard Quarkus sono consentiti e come controllare la UI Angular servita dal container.
5. **Risorse:** CPU/memoria `requests` e `limits` per Angular, Quarkus e Keycloak; numero minimo/massimo repliche e quota namespace `tutor`.
6. **Connessione DB (ai DBA):** hostname/porta/database/schema, TLS e CA, ruoli/permessi applicativi e Liquibase, limite connessioni/pool e modalità di consegna delle credenziali tramite Secret. Backup/restore/operatività restano ai DBA: non servono ulteriori dettagli se non richiesti per l'integrazione.
7. **Secret runtime:** nomi e processo per creare/ruotare Secret di DB, client Quarkus-Keycloak se necessario, SMTP, token tecnico GitLab/Jira e chiave di cifratura applicativa. Verificare RBAC minimo per i pod; non trasmettere i valori.
8. **Rete:** host/porte e allowlist/proxy per egress pod verso DB, Keycloak, GitLab, Jira Cloud e SMTP; ingress da GitLab verso l'endpoint webhook Axon. Confermare inoltre se i browser degli utenti possono raggiungere il sito GitLab per il redirect OAuth, anche se le workstation non hanno connettività diretta usata dall'app locale.
9. **Osservabilità:** formato e raccolta log (stdout/stderr o agente), label obbligatorie e regole di redazione; sistema metriche e scraping/endpoint da esporre; tracing/APM richiesto o escluso.
10. **SMTP:** non occorre che tu raccolga di nuovo le impostazioni, che hai già. Resta solo da concordare con i sistemisti la consegna sicura delle credenziali e verificare dal pod la connessione TLS/autenticata; nessun segreto in chat.

## 11. Prossimi passi proposti

1. Validare o modificare le proposte Keycloak/OIDC (§10.1), GitLab/webhook (§10.2) e Jira/token (§10.3).
2. Rispondere alle sei decisioni di dominio/MVP (§10.4).
3. Raccogliere la checklist runtime (§10.5) dai referenti CD/Kubernetes/DBA; per i dati già noti, marcarli come confermati e non richiederli nuovamente.
4. Consolidare le risposte nella specifica MVP e nell'architettura tecnica decisionale.
5. Solo dopo l'approvazione congiunta dell'analisi e dei contratti di integrazione, iniziare il coding.
