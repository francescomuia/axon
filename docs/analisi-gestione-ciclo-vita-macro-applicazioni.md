# Analisi: gestione del ciclo di vita di macro-applicazioni

**Stato:** bozza iniziale — da validare con gli stakeholder

**Data:** 1 dicembre 2026

## 1. Scopo del documento

Questo documento avvia l'analisi di un tool per gestire il ciclo di vita di più applicazioni composte da componenti distribuiti su repository e servizi distinti (frontend, backend, servizi, integrazioni e componenti infrastrutturali).

L'obiettivo non è sostituire gli strumenti aziendali già adottati. Il tool dovrà fornire una vista trasversale e coordinare le informazioni che oggi risultano frammentate, con particolare attenzione a:

- dipendenze tra componenti;
- responsabilità e ownership;
- pianificazione e coordinamento delle release;
- versioni effettivamente distribuite nei diversi ambienti;
- impatto operativo e collegamento agli incident.

Questa è una prima analisi: i dettagli non ancora confermati sono riportati come ipotesi o punti aperti, non come decisioni definitive.

## 2. Contesto e informazioni raccolte

Le informazioni iniziali condivise sono:

- esiste già un'applicazione concreta da gestire, ma il tool dovrà essere riutilizzabile per più applicazioni;
- ogni componente ha il proprio repository; il numero stimato è circa 40 repository per applicazione, da verificare;
- Jira è adottato per la gestione degli incident;
- GitLab è adottato per repository e pipeline di build e deployment;
- spesso le release richiedono coordinamento tra componenti, mentre alcuni interventi — per esempio bug fix — possono essere rilasciati indipendentemente;
- ogni macro-applicazione gestisce i propri ambienti, configurati manualmente; il percorso usuale è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma il target della singola Release può fermarsi prima o partire da un ambiente specifico. Gli ambienti vengono aggiunti alla Release man mano che avanza e non si mappano ambienti diversi alla stessa destinazione;
- una Release può essere promossa tra gli ambienti nel tempo, mantenendo la stessa versione;
- la versione della Release seguirà SemVer (`MAJOR.MINOR.PATCH`); chi crea la Release sceglie il numero e l'incremento appropriato;
- oggi è difficile sapere quale versione di ciascun componente è distribuita in quale ambiente;
- i deployment vengono eseguiti tramite pipeline e partono da un tag;
- l'ambiente target della prima promozione sarà selezionato manualmente durante la creazione della Release nella nuova piattaforma; le promozioni successive saranno registrate sulla stessa Release; la piattaforma conserverà questa informazione;
- dopo il deployment non è garantito che sia possibile estrarre automaticamente l'ambiente effettivo o l'esito: il tool non può assumere che una pipeline o un'altra fonte fornisca sempre questi dati;
- i tag sono protetti e immutabili; ogni correzione genera un nuovo tag;
- le dipendenze tra componenti non sono attualmente documentate. La validazione iniziale sarà svolta dai Senior Developer; gli aggiornamenti successivi saranno decisi dal team;
- in Jira gli incident includono già i campi componente e versione del componente;
- per la prima fase non si prevede che il nuovo tool avvii pipeline o deployment;
- gli utenti iniziali previsti sono Developer e Team Leader; entrambi possono operare nel tool, ma solo il Team Leader può promuovere una Release e registrare la promozione; il numero iniziale di applicazioni non è ancora stimabile;
- l'applicazione pilota è **Tutor**, con i componenti `tutor-anagrafiche`, `tutor-infrazioni`, `tutor-portali`, `admin-tutor` e `admin-ps`.

## 3. Problema da risolvere

Le informazioni necessarie per governare una macro-applicazione sono distribuite tra repository, pipeline, Jira e conoscenze dei team. Di conseguenza, risulta difficile rispondere con rapidità e affidabilità a domande quali:

1. Quali componenti costituiscono una determinata applicazione e chi ne è responsabile?
2. Quali componenti o applicazioni possono essere impattati da una modifica?
3. Quali versioni sono attualmente distribuite in ciascun ambiente?
4. Una release coordinata è stata completata e quali componenti ne fanno parte?
5. Quali incident aperti interessano un componente o un ambiente specifico?
6. Le informazioni visualizzate sono aggiornate e da quale fonte provengono?

Il problema non è solo raccogliere dati, ma collegarli in modo coerente e mantenerne visibile la provenienza e l'affidabilità.

## 4. Obiettivi e non-obiettivi

### 4.1 Obiettivi

Il tool dovrà mirare a:

- gestire più applicazioni attraverso un modello comune;
- offrire un catalogo di applicazioni, componenti, repository, ambienti, team e responsabilità;
- rappresentare dipendenze tra componenti e aiutare a valutare l'impatto delle modifiche;
- supportare sia release coordinate sia rilasci indipendenti;
- mostrare per ogni ambiente l'ultima Release registrata come promossa e la relativa composizione dei tag dei componenti, mantenendo la cronologia; lo stato di ciclo di vita è gestito solo a livello di Release;
- collegare le informazioni operative e gli incident Jira agli elementi del catalogo;
- integrare i dati già disponibili in GitLab e Jira, evitando duplicazioni non necessarie;
- evidenziare dati mancanti, non verificati o non aggiornati.

### 4.2 Non-obiettivi iniziali

Per la prima fase il tool non dovrà:

- sostituire Jira nella gestione degli incident;
- sostituire GitLab per repository, build o pipeline;
- avviare, modificare o bloccare pipeline e deployment;
- imporre una release unica a tutti i componenti;
- presumere che tutte le dipendenze possano essere ricostruite automaticamente;
- imporre una specifica tecnologia o piattaforma prima di aver definito integrazioni, vincoli e requisiti non funzionali.

## 5. Principi di progettazione

1. **Il tool è trasversale, non proprietario dei processi esistenti.** Jira e GitLab restano le fonti operative per le rispettive informazioni.
2. **Una Release non equivale a una promozione.** La Release identifica una composizione versionata; le promozioni registrano in quali ambienti la Release viene portata nel tempo. La piattaforma non deve presentare una Release pianificata come prova di avvenuta promozione.
3. **Coordinamento flessibile.** Un insieme di componenti può essere rilasciato come baseline coordinata, ma un singolo componente può essere aggiornato indipendentemente.
4. **Gli ambienti sono configurati per macro-applicazione.** I nomi possono differire tra progetti; nell'ambito di una macro-applicazione, ambienti distinti non rappresentano la stessa destinazione condivisa e non vanno quindi accorpati.
5. **La provenienza è esplicita.** Ogni informazione dovrebbe indicare la fonte, la data di aggiornamento e, ove necessario, il livello di verifica.
6. **Integrazione inizialmente in sola lettura.** Il tool importa o riceve eventi e presenta dati; non governa l'esecuzione dei rilasci.
7. **Automazione progressiva.** Si importano i dati già disponibili e si introducono input manuali solo dove non esiste una fonte affidabile.

## 6. Modello concettuale iniziale

Il modello seguente è una proposta da validare. Non implica ancora una scelta di database o implementazione.

### 6.1 Entità principali

- **Applicazione:** sistema/prodotto gestito. Contiene o raggruppa i componenti che concorrono a uno scopo funzionale.
- **Componente:** unità gestibile, ad esempio frontend, servizio backend, job o integrazione. Appartiene a una o più applicazioni solo se tale relazione è confermata dal dominio. Chi registra il componente fornisce anche il filtro Jira (ad esempio JQL) da usare per collegare gli incident pertinenti.
- **Repository:** repository GitLab associato a uno o più componenti, secondo la struttura reale.
- **Team/owner:** gruppo responsabile di un'applicazione o componente. Per la mappa iniziale delle dipendenze, la validazione spetta ai Senior Developer; le modifiche successive sono decise dal team. Potrebbe essere necessario distinguere owner tecnico, team di supporto e referente di prodotto.
- **Dipendenza:** relazione direzionale tra componenti, con tipologia e stato di verifica.
- **Ambiente:** destinazione configurata manualmente per una macro-applicazione (per esempio test, staging o produzione). Ambienti distinti della stessa macro-applicazione non vengono mappati alla medesima destinazione condivisa.
- **Versione/artefatto:** build immutabile identificata dal tag protetto; il tag è sufficiente come identificativo funzionale della versione del componente.
- **Release:** snapshot completo e versionato della composizione di una macro-applicazione, con una versione/tag per ogni componente, una Release di base opzionale (assente per la prima Release) e un target di promozione. Chi crea la Release sceglie il numero SemVer, la base per il confronto e l'ambito/target iniziale. Lo stesso numero identifica la stessa composizione in tutte le promozioni; il confronto con la base evidenzia i componenti con tag modificato.
- **Stato della Release:** unico stato del ciclo di vita, con i valori `PIANIFICATO`, `IN CORSO`, `COMPLETATO`; non sono previsti stati separati per componente o promozione. Il completamento dipende dagli ambienti/obiettivi definiti per quella Release: può essere completata anche in `TEST` e non è imposto il raggiungimento della produzione. Se dopo il completamento si aggiunge un nuovo target, lo stato torna `IN CORSO`.
- **Promozione:** registrazione manuale del Team Leader che una Release è stata portata in un ambiente. Si conserva ambiente, timestamp e utente; non si richiede un'evidenza né si definisce uno stato separato per la promozione.
- **Connessione Jira utente:** token personale Jira Cloud usato per le query foreground, mentre l'utente sta usando la piattaforma; il segreto è custodito cifrato e l'utente può aggiornarlo o revocarlo.
- **Connessione Jira amministrativa:** token tecnico fornito dagli amministratori Jira, assegnato alla singola macro-applicazione e usato esclusivamente per le query background. Il Developer/Team Leader che crea il macro-progetto inserisce il token e la sua data di scadenza. La piattaforma avvisa tutti gli utenti della macro-applicazione sette giorni prima della scadenza, sia con notifica in-app sia via email.
- **Incident:** elemento Jira collegato, quando possibile, ad applicazione, componente e ambiente interessati.

### 6.2 Tipologie di dipendenza

La mappa dovrà distinguere almeno le seguenti categorie, da finalizzare:

- runtime: un componente chiama o richiede un altro componente durante l'esecuzione;
- API/contratto: dipendenza da un'interfaccia, schema o contratto;
- eventi/dati: pubblicazione, sottoscrizione o condivisione di dati;
- build/artefatto: un componente usa una libreria, immagine o artefatto prodotto da un altro;
- infrastrutturale/esterna: dipendenza da piattaforme o servizi esterni al perimetro applicativo.

Una dipendenza dovrebbe poter includere versione/compatibilità, ambiente o contesto applicabile, team referente, fonte, data di verifica e stato (ad esempio proposta, da verificare, confermata, deprecata).

Poiché oggi le dipendenze non sono documentate, la loro assenza dal catalogo non dovrà essere interpretata automaticamente come assenza di dipendenze reali.

## 7. Flussi principali da supportare

### 7.1 Registrazione di un'applicazione e dei suoi componenti

1. Un owner registra l'applicazione e i componenti principali.
2. I repository GitLab vengono associati ai componenti.
3. Si indicano team e referenti.
4. Le dipendenze vengono inserite o confermate progressivamente.
5. Gli elementi non ancora verificati sono visibili come tali.

### 7.2 Creazione di una Release coordinata

1. Chi crea la Release sceglie il numero SemVer (`MAJOR.MINOR.PATCH`) e decide quale parte incrementare in base al cambiamento; se esiste, seleziona anche la Release di base. La prima Release dell'applicazione non ha una base precedente.
2. La Release contiene lo snapshot completo dei componenti e dei rispettivi tag immutabili.
3. Il creatore definisce l'ambiente o il percorso target della Release. Il flusso abituale è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma gli ambienti possono essere aggiunti man mano e la Release può avere un target che si ferma, per esempio, a `TEST`.
4. La Release nasce sempre `PIANIFICATO`, anche se il target iniziale è `PRODUZIONE`; lo stato non è dedotto automaticamente dall'ambiente.
5. La Release non avvia pipeline o deployment; il team continua a usare GitLab per l'esecuzione.

### 7.3 Rilascio indipendente e promozioni

1. Un bug fix o un'altra modifica indipendente genera una nuova Release versionata, senza richiedere che tutti i componenti siano nuovamente distribuiti.
2. Chi crea la Release seleziona la Release di base da cui deriva. La nuova Release contiene uno snapshot completo dei tag di tutti i componenti e confronta il proprio manifest con quello della base, evidenziando i tag modificati e quelli invariati.
3. La stessa Release può essere promossa progressivamente verso diversi ambienti; ogni promozione viene registrata sulla Release esistente, senza crearne una nuova solo per cambiare ambiente.
4. Lo stato resta unico a livello di Release e viene aggiornato tra `PIANIFICATO`, `IN CORSO` e `COMPLETATO`; non si assegnano stati separati ai singoli componenti o alle promozioni.

### 7.4 Consuntivazione delle promozioni

Il tag identifica la versione immutabile del componente, mentre il numero di versione della Release identifica la composizione coordinata. Nessuno dei due dimostra da solo che una promozione sia avvenuta: al momento il risultato non è garantito come dato estraibile automaticamente.

Dopo ogni promozione, il Team Leader la registra manualmente nella piattaforma. Il record contiene ambiente di destinazione, numero di versione della Release e data/ora/utente della registrazione. Non è richiesta un'evidenza allegata né un riferimento obbligatorio alla pipeline.

Lo stato `PIANIFICATO`, `IN CORSO` o `COMPLETATO` appartiene esclusivamente alla Release. La cronologia delle promozioni conserva i passaggi nei diversi ambienti, ma non introduce stati di workflow per singola promozione o componente. Regola proposta: `PIANIFICATO` alla creazione; `IN CORSO` quando inizia il percorso di promozione; `COMPLETATO` quando il target o l'ambito scelto dal creatore è raggiunto e il Team Leader lo registra. Il target può fermarsi a `TEST`, oppure essere direttamente `PRODUZIONE`: l'ambiente non determina da solo lo stato. Se dopo il completamento viene aggiunto un nuovo target, lo stato torna `IN CORSO`.

In futuro si potrà automatizzare la registrazione delle promozioni se viene individuata una fonte affidabile di eventi runtime. Il solo `.gitlab-ci.yml` non fornisce a priori l'ambiente target; l'integrazione automatica non è un prerequisito per l'MVP.

### 7.5 Gestione operativa e incident

- Jira resta il sistema di registrazione e gestione dell'incident; la piattaforma interroga Jira tramite API.
- Chi registra un componente fornisce il filtro JQL che identifica gli incident da associare a quel componente; la piattaforma lo valida tramite Jira Cloud API e legge i campi `component` e versione del componente.
- Le query foreground, eseguite mentre l'utente usa l'applicazione, usano il token Jira personale di quell'utente e rispettano i suoi permessi.
- Le query background usano un token amministrativo separato, con accesso a tutti i componenti della macro-applicazione. Gli amministratori Jira forniscono il token e la sua scadenza; il creatore del macro-progetto li registra/sostituisce nella piattaforma. Il token è mascherato dopo il salvataggio.
- La piattaforma avvisa tutti gli utenti associati alla macro-applicazione sette giorni prima della scadenza, sia in-app sia via email.
- La vista operativa può mostrare incident per applicazione, componente e ambiente e collegare l'elemento originale Jira.
- La correlazione automatica con versioni distribuite o dipendenze è un obiettivo da valutare; non va presunta senza dati sufficienti.

## 8. Requisiti funzionali iniziali

| ID | Requisito | Priorità iniziale |
|---|---|---|
| RF-01 | Gestire più applicazioni con un catalogo condiviso di componenti e repository | MVP |
| RF-02 | Associare uno o più repository GitLab ai componenti | MVP |
| RF-03 | Registrare owner/team e rendere visibili le responsabilità mancanti | MVP |
| RF-04 | Rappresentare dipendenze direzionali con tipo e stato di verifica, con validazione iniziale dei Senior Developer e aggiornamento deciso dal team | MVP, inizialmente con inserimento/conferma controllati |
| RF-05 | Distinguere Release coordinate e indipendenti, assegnare una versione SemVer, registrare base e target della Release e consentirne promozioni successive | MVP |
| RF-06 | Gestire esclusivamente lo stato della Release (`PIANIFICATO`, `IN CORSO`, `COMPLETATO`) in base al target/ambito scelto, senza imporre la produzione | MVP |
| RF-07 | Conservare composizione/tag della Release e cronologia delle promozioni per ambiente, senza stati separati per componente o promozione | MVP |
| RF-08 | Collegare gli incident Jira al catalogo usando i campi componente e versione e il filtro Jira associato al componente | MVP, tramite API Jira |
| RF-09 | Mostrare fonte, data di aggiornamento e qualità/completezza dei dati | MVP |
| RF-10 | Avviare o modificare pipeline/deployment | Fuori ambito iniziale |
| RF-11 | Consentire a chi registra un componente di fornire/modificare il filtro JQL per trovare i relativi incident e validarlo tramite Jira API | MVP |
| RF-12 | Consentire a ogni utente di aggiungere, gestire, ruotare e revocare il proprio token Jira Cloud per le query foreground | Requisito |
| RF-13 | Usare per le query background un token tecnico fornito dagli amministratori Jira e associato alla macro-applicazione; il creatore registra token e scadenza | Requisito; definire custodia, mascheramento e aggiornamento |
| RF-14 | Avvisare tutti gli utenti della macro-applicazione sette giorni prima della scadenza del token background, con notifica in-app ed email | MVP |

## 9. Integrazioni e fonti di dato

| Informazione | Fonte prevista | Note da verificare |
|---|---|---|
| Repository, branch/tag e pipeline | GitLab | Definire modalità di accesso e permessi in sola lettura |
| Tag/versione costruita | Tag immutabile in GitLab; selezione del tag nella Release | Il tag è sufficiente come identificativo della versione del componente; ogni correzione genera un nuovo tag |
| Ambiente target e promozioni | Nuova piattaforma, inserimento manuale alla creazione e per le promozioni successive | Percorso usuale `SVILUPPO` → `TEST` → `PRODUZIONE`, non vincolante: il creatore definisce il target della Release e può aggiungere ambienti in seguito |
| Versione della Release e tag componenti | Versione SemVer scelta dal creatore e tag GitLab immutabili | Il creatore sceglie l'incremento MAJOR/MINOR/PATCH; il tag è sufficiente per identificare la versione del componente |
| Promozioni effettuate | Registrazione manuale del Team Leader nella piattaforma | Nessuna evidenza allegata; si registrano Release, ambiente e timestamp, senza stato separato per la promozione |
| Incident e filtri per componente | Jira Cloud API; filtro JQL fornito da chi registra il componente | Validare il JQL tramite API e leggere i campi `component` e versione, rispettando i permessi dell'utente |
| Token Jira foreground | Token personale Jira Cloud dell'utente attivo | Ogni utente può configurare, ruotare e revocare il proprio token; la query rispetta i suoi permessi |
| Token Jira background | Token tecnico fornito dagli amministratori Jira e associato alla macro-applicazione dal suo creatore | Conservare in modo sicuro la data di scadenza; avvisare tutti gli utenti sette giorni prima, via in-app ed email; il token deve vedere tutti i componenti e usare solo le API necessarie |
| Dipendenze | Catalogo curato nella piattaforma dai team | Validazione iniziale dei Senior Developer; aggiornamenti decisi dal team |
| Owner e team | Da definire nel catalogo e/o integrare da fonti aziendali | Developer e Team Leader operano nel tool; soltanto il Team Leader può registrare/promuovere una Release |

Il principio è mantenere una fonte autorevole per ciascun dato: GitLab per repository, tag e pipeline; Jira per gli incident; la nuova piattaforma per catalogo/dipendenze e per ambiente target e composizione pianificata della Release. La piattaforma dovrà inoltre registrare il consuntivo manuale quando non esiste una fonte automatica affidabile. Per dipendenze e responsabilità vanno definite ownership, audit e frequenza di revisione.

## 10. Viste utente iniziali

1. **Panoramica applicazione:** componenti, team, stato delle informazioni e release rilevanti.
2. **Catalogo componenti:** repository, owner, pipeline e collegamenti correlati.
3. **Grafo dipendenze:** componenti a monte/a valle, tipologia e stato di verifica.
4. **Matrice ambiente/versione:** per ciascun ambiente della macro-applicazione, mostrare l'ultima Release promossa e la relativa composizione di tag.
5. **Vista Release:** versione SemVer, confronto con la Release di base scelta dal creatore (componenti modificati/invariati), target, stato globale e cronologia delle promozioni.
6. **Vista operativa:** incident Jira aperti e componenti/ambienti associati.

## 11. Requisiti non funzionali da approfondire

- **Autenticazione e autorizzazione:** Developer e Team Leader possono operare nel tool; la promozione e la registrazione delle promozioni sono riservate al Team Leader. La validazione iniziale delle dipendenze è svolta dai Senior Developer come responsabilità di processo.
- **Sicurezza delle integrazioni:** token personali Jira Cloud per le query foreground e token tecnico per-macro-applicazione fornito dagli amministratori Jira per il background. Il creatore registra token e scadenza; cifrare il segreto a riposo, mascherarlo dopo il salvataggio, consentire aggiornamento/revoca e non registrarlo nei log. Limitare l'uso alle query background e alle API necessarie. Inviare a tutti gli utenti un reminder sette giorni prima della scadenza, sia in-app sia via email.
- **Auditabilità:** tracciare modifiche manuali a dipendenze, ownership, release e configurazione delle integrazioni.
- **Affidabilità dei dati:** esporre errori di sincronizzazione e timestamp dell'ultimo aggiornamento.
- **Scalabilità:** il numero iniziale stimato di circa 40 repository per applicazione deve essere verificato; il modello deve comunque supportare più applicazioni senza assunzioni sul numero fisso di componenti.
- **Manutenibilità:** integrare progressivamente nuove fonti senza vincolare il modello a un singolo provider.
- **Osservabilità del tool:** monitorare sincronizzazioni e aggiornamenti senza confonderli con lo stato operativo dei sistemi censiti.

## 12. Proposta di perimetro MVP

Un MVP utile dovrebbe concentrarsi sulle lacune con maggiore impatto e minor dipendenza da processi non ancora definiti:

1. catalogo multi-applicazione di componenti, repository, team e ambienti configurati per macro-applicazione;
2. integrazione in sola lettura con GitLab per repository, tag e pipeline;
3. definizione e visualizzazione controllata delle dipendenze, con validazione iniziale dei Senior Developer e aggiornamenti governati dal team;
4. creazione di Release SemVer con snapshot completo dei tag, Release di base esplicita e confronto che evidenzia i componenti modificati;
5. promozioni registrate manualmente dal Team Leader senza evidenze; il percorso usuale è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma ogni Release può definire un target specifico;
6. unico stato di Release (`PIANIFICATO`, `IN CORSO`, `COMPLETATO`), senza stati per componente o singola promozione;
7. collegamento a Jira tramite API per leggere gli incident e i campi componente/versione, senza replicare il workflow incident;
8. avvio/configurazione dell'applicazione pilota Tutor e indicatori di provenienza e aggiornamento dei dati.

La dipendenza critica per l'MVP è definire un flusso di promozione manuale semplice, riservato al Team Leader, e registrare per ogni Release il target/ambito atteso. Lo stato `COMPLETATO` dipende dal raggiungimento di tale target, che può essere anche `TEST`; non è vincolato alla produzione. L'eventuale registrazione automatica tramite pipeline o altri sistemi resta un'evoluzione futura.

## 13. Rischi e mitigazioni

| Rischio | Possibile effetto | Mitigazione iniziale |
|---|---|---|
| Promozione manuale non registrata o associata alla Release/ambiente errati | La matrice degli ambienti non riflette le Release effettivamente promosse | Registrare ogni promozione con Release, ambiente, utente e timestamp; separare cronologia promozioni dallo stato globale della Release |
| Dipendenze non documentate | Analisi d'impatto incompleta | Rendere visibili copertura e stato di verifica; assegnare la validazione ai team |
| Owner non definiti o obsoleti | Incident e modifiche senza referente chiaro | Owner obbligatorio o stato “non assegnato”; revisione periodica |
| Tag errato selezionato nella composizione di una Release | Viene pianificata o promossa una versione diversa da quella voluta | Selezionare i tag disponibili da GitLab e rendere visibile il manifest completo prima di confermare la Release |
| Duplicazione delle informazioni tra Jira, GitLab e nuovo tool | Incoerenze e costo di manutenzione | Definire una fonte autorevole per ogni dato e conservare riferimenti invece di copiare workflow |
| Esposizione o uso improprio del token Jira amministrativo | Accesso non autorizzato agli incident di tutti i componenti della macro-applicazione | Custodire il token come segreto di servizio, limitarne l'uso al background, applicare audit e rotazione e non esporlo via UI/log |
| Token tecnico background scaduto, revocato o con permessi insufficienti | Le query background falliscono o perdono visibilità su alcuni componenti | Registrare la scadenza, avvisare tutti gli utenti sette giorni prima in-app e via email e consentire al creatore di sostituirlo quando gli amministratori Jira forniscono un nuovo token |
| Promozioni parziali o rollback | Vista semplificata della composizione presente negli ambienti | Conservare la composizione dei tag della Release e lo storico delle promozioni; modellare un rollback come nuova Release versionata |

## 14. Decisioni raccolte

### 14.1 Decisioni e informazioni confermate

- La piattaforma sarà multi-applicazione; il numero iniziale di applicazioni non è stimabile.
- Applicazione pilota: **Tutor**. Componenti iniziali: `tutor-anagrafiche`, `tutor-infrazioni`, `tutor-portali`, `admin-tutor`, `admin-ps`.
- Utenti iniziali: Developer e Team Leader. Entrambi operano nel tool; solo il Team Leader può promuovere e registrare una promozione. Non è richiesta evidenza allegata.
- Gli ambienti sono configurati manualmente per macro-applicazione. Il percorso usuale è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma il creatore definisce il target della singola Release e può aggiungere ulteriori ambienti man mano.
- La Release usa SemVer (`MAJOR.MINOR.PATCH`); chi la crea sceglie numero/incremento e Release di base.
- Ogni Release contiene uno snapshot completo dei tag dei componenti; il confronto è fatto con la Release di base scelta, non automaticamente con la più recente.
- Lo stato esiste solo a livello di Release: `PIANIFICATO`, `IN CORSO`, `COMPLETATO`. Il completamento dipende dal target e può avvenire anche in `TEST`; se in seguito viene aggiunto un altro ambiente target, la Release torna `IN CORSO`.
- I tag dei componenti sono protetti e immutabili; ogni correzione genera un nuovo tag. Il tag è sufficiente come identificativo della versione del componente.
- Jira è in versione Cloud. Chi registra un componente fornisce il filtro JQL per gli incident e la piattaforma lo valida tramite API Jira; gli incident includono i campi componente e versione.
- Le query foreground usano il token personale Jira Cloud dell'utente attivo. Per il background gli amministratori Jira forniscono un token tecnico con visibilità su tutti i componenti; il creatore del macro-progetto ne registra il valore e la scadenza nella piattaforma.
- La piattaforma avvisa tutti gli utenti della macro-applicazione sette giorni prima della scadenza del token tecnico, con notifica in-app ed email.
- Le dipendenze sono decise dal team e oggi non sono documentate; la validazione iniziale è svolta dai Senior Developer.

## 15. Glossario

- **Applicazione:** sistema composto da più componenti gestiti con una vista di prodotto o servizio.
- **Componente:** unità architetturale e/o distribuibile, come un frontend o un servizio backend.
- **Release:** snapshot SemVer della composizione di una macro-applicazione, con stato globale e cronologia delle promozioni tra ambienti.
- **Release di base:** Release scelta come origine della nuova Release e riferimento per evidenziare i componenti/tag modificati.
- **Promozione:** registrazione manuale del passaggio di una Release in un ambiente, senza stato separato dalla Release.
- **Ambiente:** destinazione configurata manualmente per una macro-applicazione; ambienti diversi della stessa macro-applicazione non sono alias della stessa destinazione.
- **Baseline:** insieme esplicito di versioni compatibili o concordate per una release.
- **Fonte autorevole:** sistema nel quale un dato viene creato e mantenuto come riferimento primario.

## Documenti collegati

- [Analisi architetturale e decisioni tecniche Axon](analisi-preliminare-costruzione-axon.md)
- [Specificazione MVP: scenari d'uso e criteri di accettazione](specifica-mvp-scenari-criteri-accettazione.md)
- [Inventario iniziale dei componenti Tutor](tutor-inventario-iniziale.md)
