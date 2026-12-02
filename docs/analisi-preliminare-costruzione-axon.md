# Analisi preliminare per la costruzione di Axon

**Stato:** analisi in corso. Stack, piattaforma, SMTP, Keycloak, domini e decisioni MVP sono stati indicati/approvati. OAuth GitLab legge `/api/v4/user` e i tag repository; il tentativo PKCE separato è fermato da un errore di scope, quindi PKCE non è ancora valutato. Jira OAuth, accesso alle risorse e query JQL sono riusciti (`HTTP 200`, risultati presenti). Automazione del deployment Axon rinviata; prima fase con deployment manuali.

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
8. La versione SemVer della Release è immutabile. Finché è `PIANIFICATO`, sono modificabili la base selezionata e i componenti/tag; una volta `IN CORSO`, base e snapshot sono congelati. Le modifiche pre-avvio sono auditabili.
9. Axon registra il dato operativo ma non avvia pipeline/deployment automatici nel primo pilota; il deploy iniziale può essere manuale.

### Questioni di dominio ancora da decidere

- Quali campi descrittivi della Release (es. note) sono modificabili dopo la creazione e in quali stati?
- Quando si aggiunge un ambiente target a una Release completata, si registra solo il nuovo target oppure anche il percorso atteso degli ambienti intermedi?
- L'applicazione deve impedire una promozione fuori dall'ordine usuale degli ambienti, oppure l'ordine è solo informativo? Le decisioni correnti non autorizzano a imporre un percorso rigido.
- Dipendenze e ownership sono fuori dal pilota Tutor; lo scope dopo il pilota resta da pianificare.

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

**Stato/proposta:**

- **Foreground:** OAuth utente GitLab è registrabile dagli utenti, con scope read-only e redirect HTTPS. L'utente ha verificato che il token OAuth legge `/api/v4/user` e i tag dei repository. Il tentativo PKCE separato è arrivato a GitLab ma l'autorizzazione ha risposto `The requested scope is invalid, unknown, or malformed`; questo indica un problema di scope richiesto/non abilitato, non prova che PKCE sia rifiutato. Il token delegato viene usato dal backend secondo i permessi personali. Preferire PKCE se il test S256 con uno scope valido riesce; se non è supportato, usare Authorization Code lato backend confidential/BFF, senza client secret nel browser. Token personale read-only cifrato resta fallback; mai token in chat.
- **Background:** nessun token di servizio finché non ci sono job schedulati che richiedono accesso indipendente dall'utente. In tal caso, token project/group access dedicato read-only, con permessi minimi, scadenza e rotazione.
- **Webhook:** usarlo per ricevere eventi tag-push e aggiornare/invalidare cache se GitLab può invocare l'endpoint HTTPS Axon. Segreto webhook distinto dal token API, progetto mittente verificato, payload validato, elaborazione idempotente e audit senza segreti.
- **Limite webhook:** notifica eventi ma non sostituisce l'API. Serve API per lettura iniziale, refresh dopo eventi eventualmente persi e controllo autorevole quando viene salvato lo snapshot.

**Come verificare il supporto OAuth (senza condividere segreti):**

1. È confermato che gli utenti possono registrare OAuth app e che il token OAuth già ottenuto legge `/api/v4/user` e i tag. Il tentativo PKCE ha invece riportato scope invalido; non dedurre da questo che PKCE sia rifiutato.
2. Nell'app OAuth di test controlla quali scope sono effettivamente selezionati/consentiti. Scope dei PAT e scope delle OAuth app possono differire; la richiesta di autorizzazione deve usare solo scope mostrati come disponibili nell'app. Per isolare il test PKCE prova un singolo scope read-only disponibile (ad esempio `read_repository` se selezionato), senza aggiungere `read_api` se l'interfaccia OAuth non lo offre.
3. Prendi il GitLab base URL dalla barra del browser; le URL OAuth/API assumono gli endpoint standard `/oauth/authorize`, `/oauth/token` e `/api/v4`. Ripeti l'autorizzazione con PKCE S256 e uno scope valido, poi scambia code/verifier. HTTP 200 al token endpoint dimostra il supporto PKCE.
4. Verificare separatamente se la policy consente webhook di tag-push e se il servizio GitLab può raggiungere `https://axon.fmuiapps.com` in ingresso (DNS, firewall/allowlist, TLS). Il fatto che Axon raggiunga GitLab in uscita non garantisce il percorso inverso.

**Prova pratica guidata (da eseguire tu; non condividere client secret o access token):**

1. Prendi la base URL effettiva dalla barra del browser GitLab (nell'inventario i repository usano `tch-gitlab01.gruppo.autostrade.it`; usa l'host web effettivo).
2. Registra un'app OAuth temporanea, ad esempio `axon-oauth-test`, nella pagina Applications del tuo profilo. Imposta callback `https://oauth.pstmn.io/v1/callback` (oppure la callback aziendale/Postman approvata) e seleziona gli scope read-only effettivamente offerti dall'interfaccia OAuth. Non dare per scontato che `read_api` dei PAT sia valido anche per OAuth. Non selezionare “trusted”/skip consent. Se l'interfaccia richiede un client secret, salvalo solo nel vault locale/Postman, non in chat o repository.
3. In Postman crea una richiesta GET a `<GITLAB_BASE_URL>/api/v4/user`, sezione Authorization → OAuth 2.0 → Authorization Code. Authorization URL `<GITLAB_BASE_URL>/oauth/authorize`; Access Token URL `<GITLAB_BASE_URL>/oauth/token`; inserisci Client ID e (solo localmente) eventuale secret, callback identica a quella registrata, scope e PKCE S256. Avvia “Get New Access Token”, accedi con l'account GitLab e approva il consenso. La risposta `200` a `/api/v4/user` verifica emissione/uso del token utente.
4. Riusa il token solo in Postman e invia GET `<GITLAB_BASE_URL>/api/v4/projects/sistemi-tech%2Ftutor%2Ftutor-be%2Ftutor-portali/repository/tags?per_page=100`. `200` con l'elenco tag verifica scope e accesso API al repository. Se Postman dalla workstation non raggiunge l'API, non è un fallimento OAuth: il test API va ripetuto da un runner/rete autorizzata o dall'ambiente Axon quando disponibile; il flusso interattivo nel browser resta verificabile subito.
5. Annota soltanto esito, scope, se PKCE è riuscito e status HTTP (non il body se contiene dati interni); revoca il token/app di test al termine. Non inviare screenshot con ID/secret/token.

Questa prova mostra che OAuth funziona per un utente e repository; non sostituisce la verifica di webhook o rete pod→GitLab. Per il webhook chiedere supporto evento tag-push e testare GitLab→Axon dopo che l'endpoint sarà deployato.

**PKCE se Postman non espone l'opzione:**

1. Crea un'app OAuth temporanea con redirect URI esatta `http://localhost:8765/callback`, scope read-only e, se consentito, client pubblico/non-confidential. Non riusare il client di produzione.
2. Sul tuo PC con Python 3 genera localmente verifier, challenge e URL di autorizzazione (non inviare i valori a nessuno):

```python
from urllib.parse import urlencode
import base64, hashlib, secrets
base = input("GitLab base URL: ").rstrip("/")
client_id = input("Client ID: ")
scope = input("Scope exactly as enabled on the OAuth app (e.g. read_repository): ")
redirect = "http://localhost:8765/callback"
verifier = secrets.token_urlsafe(64)
challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
state = secrets.token_urlsafe(24)
params = {"client_id": client_id, "redirect_uri": redirect, "response_type": "code",
          "scope": scope, "state": state,
          "code_challenge": challenge, "code_challenge_method": "S256"}
print("CODE_VERIFIER (keep local):", verifier)
print("STATE (keep local):", state)
print("OPEN THIS URL:", base + "/oauth/authorize?" + urlencode(params))
```

3. Apri nel browser la URL stampata, autentica GitLab e approva. Il browser tenterà il redirect a localhost; anche se non c'è un server locale e mostra una pagina di connessione fallita, la barra URL contiene `code` e `state`. Controlla che `state` sia quello stampato e copia il `code` solo localmente.
4. In Postman crea `POST <GITLAB_BASE_URL>/oauth/token`, Body → `x-www-form-urlencoded`: `client_id`, `grant_type=authorization_code`, `code` copiato, `redirect_uri=http://localhost:8765/callback`, `code_verifier` stampato. Se l'app è confidential aggiungi il `client_secret` solo in Postman. Un token response HTTP 200 dimostra che il server ha accettato il PKCE verifier; non mostrare/salvare il token in una richiesta condivisa.
5. Se vuoi completare il test API, usa il token localmente come Bearer su `GET <GITLAB_BASE_URL>/api/v4/user`; poi revoca l'app/token temporanei. Non condividere URL completa con `code`, verifier, state o token.

**Informazioni da riportare:** esito `/api/v4/user`, esito lettura tag se provata, PKCE sì/no e status HTTP, webhook tag-push supportato e raggiungibilità GitLab→Axon sì/no.

### 10.3 Jira — proposta per API e custodia token

- **Foreground:** OAuth 2.0 (3LO) per Jira Cloud è stato provato dall'utente: autenticazione, `accessible-resources` e ricerca JQL riusciti; la query ha restituito `HTTP 200` e risultati. Preferire questo flusso per evitare di custodire API token personali. Se emerge la necessità di API token Atlassian, cifrarli applicativamente in PostgreSQL con AES-256-GCM (nonce univoco per valore, autenticazione/tag verificato, key version/key id); la chiave separata dal database è iniettata al workload tramite Kubernetes Secret cifrato in etcd e RBAC ristretto. Il token è mostrato solo al momento dell'inserimento, mai restituito dopo; sostituzione e revoca supportate.
- **Background:** token tecnico Jira dedicato alla macro-app, fornito dagli amministratori Jira, con permessi minimi di lettura sugli issue/campi necessari e scadenza registrata. Cifrarlo nello stesso modo se salvato in PostgreSQL; conservare solo metadati non segreti in chiaro. Uso esclusivo per query background e API necessarie; mai loggare token o header di autenticazione.
- Key version in ogni ciphertext consente rotazione controllata: decifrare con la vecchia chiave e ricifrare con la nuova, verificando prima il backup e senza scrivere segreti nei log. Le API Jira sono chiamate dal backend; i token non arrivano mai al browser.
- La validazione JQL al momento della configurazione usa il token tecnico della macro-applicazione, come stabilito nella specifica; le query incident foreground usano invece il token personale dell'utente attivo e rispettano i suoi permessi; le query background usano il token tecnico. Ogni contesto richiede permessi Jira minimi. I risultati mostrano fonte/ultimo aggiornamento.

**Verifiche personali Jira (nessuna credenziale in chat):**

1. **OAuth 3LO già verificato:** l'utente ha completato l'autenticazione e `GET https://api.atlassian.com/oauth/token/accessible-resources` con successo. Non serve creare una nuova app per ripetere questi passaggi. Mantieni token e Client Secret solo in Postman/localmente.
2. **Prova punto 4 — ricerca issue con JQL:** in Postman crea `GET https://api.atlassian.com/ex/jira/<cloudId>/rest/api/3/search/jql`, dove `<cloudId>` è l'id restituito da `accessible-resources`. Nella tab Params aggiungi `jql` con questo filtro già verificato per `tutor-portali`: `project = TUT AND issuetype = Bug AND "component[select list (cascading)]" IN cascadeOption(22178, 22179)`; aggiungi `fields` = `summary,components,fixVersions` e `maxResults` = `5`. Authorization: Bearer Token, usando il token OAuth ottenuto nel test. Premi Send. Postman codifica i parametri, quindi non comporre a mano l'URL-encoding.
3. **Interpretazione:** `200` significa che token/scope permettono la ricerca; `issues` con elementi mostra i dati letti, mentre `issues: []` significa solo che in quel momento non ci sono issue corrispondenti e la query è stata comunque accettata. `400` indica sintassi/parametri/endpoint da controllare; `401` token/refresh scaduto; `403` scope o permessi insufficienti. Non inviare risposta o dati issue in chat. Se `fields` fallisce, riprova prima con solo `summary` e poi aggiungi `components` e `fixVersions` per individuare il permesso/campo mancante. L'API dal runtime Axon e il browser utenti verso Jira sono confermati disponibili.
3. **API token utente come fallback:** nella gestione sicurezza del tuo account Atlassian controlla se puoi creare un API token scoped, quali scope e scadenze offre la UI e se il token può essere revocato. Se vuoi verificarne l'uso, crea un token temporaneo con il minimo scope read-only, testalo in Postman con Basic Auth (email Atlassian + token) su una richiesta di sola lettura, poi revocalo. Non riusare token esistenti e non copiarli in chat.
4. **Background:** è confermato che un account tecnico dedicato è ammesso. Quando gli amministratori lo predisporranno, verificare con quell'account accesso in sola lettura a `TUT`, issue Bug, componenti/versioni necessari, tipo/scadenza token e procedura di rotazione.
5. **JQL:** la verifica iniziale via Jira API usa il token tecnico della macro-app; le query foreground usano l'identità/token utente e il background il token tecnico. Le JQL già verificate dall'utente non vanno ricopiate o modificate.
6. **Cifratura:** l'utente approva la proposta di cifratura applicativa dei token in PostgreSQL con chiave separata fornita al backend via Kubernetes Secret cifrato in etcd e RBAC ristretto. Resta un controllo tecnico di implementazione/rotazione, non un punto di approvazione architetturale.

La prova JQL è stata eseguita con `HTTP 200` e risultati presenti. Non registrare i dati delle issue nel documento. La disponibilità degli API token scoped e le relative scadenze si possono verificare separatamente nella pagina sicurezza dell'account Atlassian, senza creare o condividere credenziali se non necessario.

### 10.4 Informazioni di dominio/MVP richieste

Le decisioni raccolte sono approvate dall'utente; la Release di base è modificabile finché la Release resta `PIANIFICATO` e si congela al passaggio a `IN CORSO`.

1. **Dipendenze — approvato:** escluse dal pilota Tutor, da considerare dopo.
2. **Ownership — approvato:** esclusa dal pilota Tutor.
3. **Bootstrap GitLab — approvato:** consentire il bootstrap manuale dello snapshot, marcandone chiaramente fonte e data e registrando l'autore; non rappresentarlo come verifica live GitLab. Gli altri tag potranno poi essere letti dall'integrazione quando sarà disponibile.
4. **Completamento — approvato:** il Team Leader registra la promozione al target e poi compie esplicitamente l'azione di completamento; nessun completamento automatico.
5. **Modifiche Release — approvato:** la versione SemVer è immutabile. Release di base, componenti inclusi e tag possono essere modificati solo finché lo stato è `PIANIFICATO`; quando passa a `IN CORSO` o oltre, base e snapshot sono congelati. Ogni modifica pre-avvio deve essere auditata. Restano da chiarire solo eventuali campi descrittivi modificabili. Il target segue la regola già concordata: può essere esteso dopo il completamento e questo riporta lo stato a `IN CORSO`.
6. **Promozioni — approvato:** una sola registrazione per ambiente per Release; non si creano eventi duplicati dello stesso ambiente. Se serve un nuovo ciclo di rilascio/redeploy, va chiarito il processo senza introdurre stati separati per promozione.

### 10.5 Parametri runtime: stato e dati da raccogliere più avanti

**Confermati:** namespace `tutor`; Nginx Ingress (`ingressClassName: nginx`), ClusterIssuer disponibile e TLS; domini Axon/Keycloak definiti; CD pubblica le immagini e il cluster le scarica con il pull secret già esistente; Helm è lo strumento desiderato, ma l'automazione CD per Axon è rinviata e i primi deployment saranno manuali; una replica per workload inizialmente; Quarkus espone già endpoint health; PostgreSQL e relative procedure operative sono dei DBA; Secret cifrati in etcd; rete Axon→GitLab/Jira raggiungibile dai runtime e Jira direttamente; browser utenti raggiunge GitLab e Jira.

L'Ingress `tutor-portali` fornito è un riferimento utile: usa `pathType: ImplementationSpecific`, Nginx e rewrite regex verso un Service `http`, TLS su secret. Per Axon propongo di non copiare le regole CORS `localhost`/IP del Tutor esistente: usare un solo host `axon.fmuiapps.com`, Angular su `/` e API Quarkus su `/api` per mantenere same-origin e non richiedere CORS. `auth.axon.fmuiapps.com` resta separato per Keycloak. Path/porte e necessità di rewrite si definiscono col chart, evitando rewrite se i servizi possono esporre direttamente i path previsti.

**Da raccogliere quando si prepara il chart/deploy (non blocca l'analisi funzionale):**

1. **Ingress/TLS:** nome effettivo del ClusterIssuer, Service/porte Angular e Quarkus, path finali, redirect HTTP→HTTPS, annotazioni richieste e secret TLS creato dal controller. Confermare se Keycloak ha un Ingress/release separato.
2. **Registry/immagini:** confermare nome immagini, propongo `.../tutor-be/axon-api` e `.../tutor-fe/axon-web`; la build può pubblicare sia tag versione/codice sia `latest`, ma il chart Helm dovrebbe fissare il tag immutabile della release (o digest), non `latest`. Pull secret esistente: annotare solo il nome Kubernetes, non il valore.
3. **Deployment manuale/Helm:** l'automazione CD per Axon è rinviata. Prima del deployment definire come il team esegue manualmente Helm install/upgrade e rollback, da quale repository/versione chart e con quali `values`/tag immagine; i parametri dettagliati si possono concordare quando si prepara il primo ambiente.
4. **Repliche:** partire da 1 replica come indicato; decidere aumento dopo test di carico/affidabilità. Tenere Liquibase all'avvio Quarkus e changeset compatibili con rollout.
5. **Probes:** endpoint health Quarkus già disponibili. In fase di chart scegliere path/porta e `initialDelaySeconds`, `periodSeconds`, `timeoutSeconds`, `failureThreshold`/`successThreshold`; per Angular definire un endpoint HTTP di readiness/startup. Come suggerito, i numeri sono rinviati finché non si dimensiona il deployment.
6. **CPU/memoria:** `requests`/`limits` e autoscaling rinviati a dopo il primo test, come indicato; servono prima del deployment stabile/prod, non per completare l'analisi corrente.
7. **DB:** endpoint/ruolo applicativo e Liquibase, TLS/CA e limite pool saranno raccolti dai DBA quando predisporranno l'ambiente; backup/restore restano interamente loro responsabilità.
8. **Secret:** in dev i Developer creano i Secret; negli altri ambienti il team fa richiesta ai sistemisti usando nome/chiave concordati, e loro li creano. Mantenere i valori fuori da Git/Helm values versionati. Segreti attesi: DB, credenziali SMTP, eventuali client/service tokens e chiave di cifratura applicativa.
9. **Rete/monitoring:** allowlist/route sono in carico ai sistemisti. Logging, metriche, tracing e regole di redazione restano da definire più avanti, prima del deployment stabile, come indicato.
10. **SMTP:** le impostazioni esistono già; i valori si inseriscono nel Secret concordato e si verifica connessione dal pod in ambiente. La proposta applicativa è nel §10.6.

### 10.6 SMTP e reminder — proposta approvata

- Quarkus invia email dal backend tramite SMTP aziendale; configurazione non segreta (host, porta, modalità TLS, mittente) in ConfigMap/Helm values non sensibili e credenziali in Kubernetes Secret. Mai in Angular, Git, log o immagini.
- TLS obbligatorio con validazione del certificato. Preferenza per STARTTLS con verifica obbligatoria se è il profilo fornito dai sistemisti; se le impostazioni già in possesso prevedono TLS implicito, usare quello senza downgrade. Non disabilitare la verifica TLS per risolvere problemi di certificato.
- Il mittente è un indirizzo approvato dai sistemisti; retry con backoff solo per errori transitori. Salvare audit di invio (destinatari, template/tipo, timestamp, esito) senza credenziali né token Jira.
- Reminder: job giornaliero backend che individua i token tecnici in scadenza tra sette giorni; crea notifica in-app e invia email a tutti gli utenti associati alla macro-applicazione. Usare vincolo/idempotency key per evitare duplicati; con più repliche, esecuzione schedulata protetta da lock DB/outbox. La singola replica iniziale non cambia il requisito di idempotenza.
- La proposta è approvata: controllare ogni giorno a un orario configurato e inviare una sola notifica nella data di scadenza meno sette giorni, con fuso orario esplicito. L'orario e il fuso si configureranno per ambiente durante il deployment.

## 11. Prossimi passi proposti

1. Ripetere il test PKCE GitLab §10.2 usando uno scope OAuth effettivamente selezionato nell'app (il test API utente/tag è già riuscito); verificare ancora webhook tag-push e raggiungibilità GitLab→Axon.
2. La ricerca Jira OAuth/JQL è stata verificata con `HTTP 200` e risultati; non richiede ulteriori prove per questo caso.
3. Definire i soli dettagli di dominio ancora aperti: campi descrittivi modificabili e ordine/promozioni ambienti, se necessario.
4. Confermare se per i primi deploy manuali Axon userà Helm con un chart nel repository Axon; automazione CD rimandata.
4. Raccogliere i dettagli runtime (§10.5) in fase di preparazione deployment senza anticipare dimensionamenti/procedure prematuri.
5. Consolidare le decisioni approvate nella specifica MVP e nell'architettura tecnica prima del coding.
