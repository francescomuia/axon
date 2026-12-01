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
- ogni macro-applicazione gestisce i propri ambienti, configurati manualmente, con il percorso di promozione `SVILUPPO` → `TEST` → `PRODUZIONE`; gli ambienti vengono aggiunti alla Release man mano che questa avanza e non si mappano ambienti diversi alla stessa destinazione;
- una Release può essere promossa tra gli ambienti nel tempo, mantenendo la stessa versione;
- la versione della Release seguirà la convenzione SemVer; il significato operativo degli incrementi MAJOR, MINOR e PATCH è da definire;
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
- **Componente:** unità gestibile, ad esempio frontend, servizio backend, job o integrazione. Appartiene a una o più applicazioni solo se tale relazione è confermata dal dominio.
- **Repository:** repository GitLab associato a uno o più componenti, secondo la struttura reale.
- **Team/owner:** gruppo responsabile di un'applicazione o componente. Per la mappa iniziale delle dipendenze, la validazione spetta ai Senior Developer; le modifiche successive sono decise dal team. Potrebbe essere necessario distinguere owner tecnico, team di supporto e referente di prodotto.
- **Dipendenza:** relazione direzionale tra componenti, con tipologia e stato di verifica.
- **Ambiente:** destinazione configurata manualmente per una macro-applicazione (per esempio test, staging o produzione). Ambienti distinti della stessa macro-applicazione non vengono mappati alla medesima destinazione condivisa.
- **Versione/artefatto:** build immutabile identificata dal tag protetto; il tag è sufficiente come identificativo funzionale della versione del componente.
- **Release:** snapshot completo e versionato della composizione di una macro-applicazione, con una versione/tag per ogni componente. La versione della Release segue SemVer; lo stesso numero identifica la stessa composizione in tutte le promozioni. Il confronto con la Release precedente evidenzia quali componenti hanno un tag modificato; se cambia la composizione, si crea una nuova Release versionata.
- **Stato della Release:** unico stato del ciclo di vita, con i valori `PIANIFICATO`, `IN CORSO`, `COMPLETATO`; non sono previsti stati separati per componente o promozione.
- **Promozione:** registrazione manuale che una Release è stata portata in un ambiente. Si conserva ambiente, timestamp e utente; non si definisce uno stato separato per la promozione.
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

1. Il team crea una Release per la macro-applicazione e assegna una versione SemVer (`MAJOR.MINOR.PATCH`).
2. Si associa alla Release la composizione dei componenti e dei relativi tag immutabili.
3. Alla creazione si seleziona manualmente `SVILUPPO` come primo ambiente; successivamente si aggiungono e registrano le promozioni verso `TEST` e `PRODUZIONE`, nell'ordine previsto.
4. La Release viene creata con stato `PIANIFICATO`.
5. La Release non avvia pipeline o deployment; il team continua a usare GitLab per l'esecuzione.

### 7.3 Rilascio indipendente e promozioni

1. Un bug fix o un'altra modifica indipendente genera una nuova Release versionata, senza richiedere che tutti i componenti siano nuovamente distribuiti.
2. La Release contiene uno snapshot completo dei tag di tutti i componenti. La vista di confronto con la Release precedente evidenzia i componenti modificati (tag cambiato) e quelli invariati.
3. La stessa Release può essere promossa progressivamente verso diversi ambienti; ogni promozione viene registrata sulla Release esistente, senza crearne una nuova solo per cambiare ambiente.
4. Lo stato resta unico a livello di Release e viene aggiornato tra `PIANIFICATO`, `IN CORSO` e `COMPLETATO`; non si assegnano stati separati ai singoli componenti o alle promozioni.

### 7.4 Consuntivazione delle promozioni

Il tag identifica la versione immutabile del componente, mentre il numero di versione della Release identifica la composizione coordinata. Nessuno dei due dimostra da solo che una promozione sia avvenuta: al momento il risultato non è garantito come dato estraibile automaticamente.

Dopo ogni promozione, il Team Leader la registra manualmente nella piattaforma. Il record contiene ambiente di destinazione, numero di versione della Release e data/ora/utente della registrazione. Non è richiesta un'evidenza allegata né un riferimento obbligatorio alla pipeline.

Lo stato `PIANIFICATO`, `IN CORSO` o `COMPLETATO` appartiene esclusivamente alla Release. La cronologia delle promozioni conserva i passaggi nei diversi ambienti, ma non introduce stati di workflow per singola promozione o componente. Interpretazione iniziale da validare: `PIANIFICATO` prima della prima promozione; `IN CORSO` dopo la prima promozione e fino alla produzione; `COMPLETATO` quando il Team Leader registra la promozione in `PRODUZIONE`.

In futuro si potrà automatizzare la registrazione delle promozioni se viene individuata una fonte affidabile di eventi runtime. Il solo `.gitlab-ci.yml` non fornisce a priori l'ambiente target; l'integrazione automatica non è un prerequisito per l'MVP.

### 7.5 Gestione operativa e incident

- Jira resta il sistema di registrazione e gestione dell'incident; la piattaforma interroga Jira tramite API.
- Il tool associa l'incident agli elementi del catalogo usando i campi `component` e versione del componente già presenti.
- La vista operativa può mostrare incident per applicazione, componente e ambiente e collegare l'elemento originale Jira.
- La correlazione automatica con versioni distribuite o dipendenze è un obiettivo da valutare; non va presunta senza dati sufficienti.

## 8. Requisiti funzionali iniziali

| ID | Requisito | Priorità iniziale |
|---|---|---|
| RF-01 | Gestire più applicazioni con un catalogo condiviso di componenti e repository | MVP |
| RF-02 | Associare uno o più repository GitLab ai componenti | MVP |
| RF-03 | Registrare owner/team e rendere visibili le responsabilità mancanti | MVP |
| RF-04 | Rappresentare dipendenze direzionali con tipo e stato di verifica, con validazione iniziale dei Senior Developer e aggiornamento deciso dal team | MVP, inizialmente con inserimento/conferma controllati |
| RF-05 | Distinguere Release coordinate e indipendenti, assegnare una versione alla Release e consentirne promozioni successive tra ambienti | MVP |
| RF-06 | Gestire esclusivamente lo stato della Release (`PIANIFICATO`, `IN CORSO`, `COMPLETATO`) e registrare manualmente le promozioni effettuate | MVP |
| RF-07 | Conservare composizione/tag della Release e cronologia delle promozioni per ambiente, senza stati separati per componente o promozione | MVP |
| RF-08 | Collegare incident Jira al catalogo usando i campi componente e versione già presenti, senza duplicarne la gestione | MVP, da verificare il metodo di integrazione Jira |
| RF-09 | Mostrare fonte, data di aggiornamento e qualità/completezza dei dati | MVP |
| RF-10 | Avviare o modificare pipeline/deployment | Fuori ambito iniziale |

## 9. Integrazioni e fonti di dato

| Informazione | Fonte prevista | Note da verificare |
|---|---|---|
| Repository, branch/tag e pipeline | GitLab | Definire modalità di accesso e permessi in sola lettura |
| Tag/versione costruita | Tag immutabile in GitLab; selezione del tag nella Release | Il tag è sufficiente come identificativo della versione del componente; ogni correzione genera un nuovo tag |
| Ambiente target e promozioni | Nuova piattaforma, inserimento manuale alla creazione e per le promozioni successive | Percorso previsto: `SVILUPPO` → `TEST` → `PRODUZIONE`; gli ambienti successivi vengono aggiunti man mano |
| Versione della Release e tag componenti | Versione SemVer assegnata nella piattaforma e tag GitLab immutabili | Il tag è l'identificativo di versione sufficiente per i componenti; definire le regole di incremento MAJOR/MINOR/PATCH |
| Promozioni effettuate | Registrazione manuale del Team Leader nella piattaforma | Nessuna evidenza allegata; si registrano Release, ambiente e timestamp, senza stato separato per la promozione |
| Incident | Jira tramite API Jira | Sono già presenti i campi componente e versione del componente; definire endpoint/permessi e mappatura dei campi |
| Dipendenze | Catalogo curato nella piattaforma dai team | Validazione iniziale dei Senior Developer; aggiornamenti decisi dal team |
| Owner e team | Da definire nel catalogo e/o integrare da fonti aziendali | Developer e Team Leader operano nel tool; soltanto il Team Leader può registrare/promuovere una Release |

Il principio è mantenere una fonte autorevole per ciascun dato: GitLab per repository, tag e pipeline; Jira per gli incident; la nuova piattaforma per catalogo/dipendenze e per ambiente target e composizione pianificata della Release. La piattaforma dovrà inoltre registrare il consuntivo manuale quando non esiste una fonte automatica affidabile. Per dipendenze e responsabilità vanno definite ownership, audit e frequenza di revisione.

## 10. Viste utente iniziali

1. **Panoramica applicazione:** componenti, team, stato delle informazioni e release rilevanti.
2. **Catalogo componenti:** repository, owner, pipeline e collegamenti correlati.
3. **Grafo dipendenze:** componenti a monte/a valle, tipologia e stato di verifica.
4. **Matrice ambiente/versione:** per ciascun ambiente della macro-applicazione, mostrare l'ultima Release promossa e la relativa composizione di tag.
5. **Vista Release:** versione SemVer, confronto con la Release precedente (componenti modificati/invariati), stato globale e cronologia delle promozioni.
6. **Vista operativa:** incident Jira aperti e componenti/ambienti associati.

## 11. Requisiti non funzionali da approfondire

- **Autenticazione e autorizzazione:** Developer e Team Leader possono operare nel tool; la promozione e la registrazione delle promozioni sono riservate al Team Leader. La validazione iniziale delle dipendenze è svolta dai Senior Developer come responsabilità di processo.
- **Sicurezza delle integrazioni:** credenziali/API token custoditi in modo sicuro e con privilegi minimi; nessuna credenziale deve essere salvata nel catalogo o nei log.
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
4. creazione di Release SemVer con snapshot completo dei tag e confronto che evidenzia i componenti modificati;
5. promozione progressiva `SVILUPPO` → `TEST` → `PRODUZIONE`, registrata manualmente dal Team Leader senza allegare evidenze;
6. unico stato di Release (`PIANIFICATO`, `IN CORSO`, `COMPLETATO`), senza stati per componente o singola promozione;
7. collegamento a Jira tramite API per leggere gli incident e i campi componente/versione, senza replicare il workflow incident;
8. avvio/configurazione dell'applicazione pilota Tutor e indicatori di provenienza e aggiornamento dei dati.

La dipendenza critica per l'MVP è definire un flusso di promozione manuale semplice, riservato al Team Leader. Come interpretazione iniziale, la Release diventa `COMPLETATO` quando la promozione in `PRODUZIONE` viene registrata; il criterio va validato dal team. L'eventuale registrazione automatica tramite pipeline o altri sistemi resta un'evoluzione futura.

## 13. Rischi e mitigazioni

| Rischio | Possibile effetto | Mitigazione iniziale |
|---|---|---|
| Promozione manuale non registrata o associata alla Release/ambiente errati | La matrice degli ambienti non riflette le Release effettivamente promosse | Registrare ogni promozione con Release, ambiente, utente e timestamp; separare cronologia promozioni dallo stato globale della Release |
| Dipendenze non documentate | Analisi d'impatto incompleta | Rendere visibili copertura e stato di verifica; assegnare la validazione ai team |
| Owner non definiti o obsoleti | Incident e modifiche senza referente chiaro | Owner obbligatorio o stato “non assegnato”; revisione periodica |
| Tag errato selezionato nella composizione di una Release | Viene pianificata o promossa una versione diversa da quella voluta | Selezionare i tag disponibili da GitLab e rendere visibile il manifest completo prima di confermare la Release |
| Duplicazione delle informazioni tra Jira, GitLab e nuovo tool | Incoerenze e costo di manutenzione | Definire una fonte autorevole per ogni dato e conservare riferimenti invece di copiare workflow |
| Promozioni parziali o rollback | Vista semplificata della composizione presente negli ambienti | Conservare la composizione dei tag della Release e lo storico delle promozioni; modellare un rollback come nuova Release versionata |

## 14. Decisioni raccolte e punti da approfondire

### 14.1 Decisioni e informazioni confermate

- La piattaforma sarà multi-applicazione; il numero iniziale di applicazioni non è stimabile.
- Applicazione pilota: **Tutor**. Componenti iniziali: `tutor-anagrafiche`, `tutor-infrazioni`, `tutor-portali`, `admin-tutor`, `admin-ps`.
- Utenti iniziali: Developer e Team Leader. Entrambi operano nel tool; la promozione e la registrazione delle promozioni sono riservate al Team Leader. Non è richiesta alcuna evidenza allegata.
- Ambienti configurati manualmente per ogni macro-applicazione e promossi nell'ordine `SVILUPPO` → `TEST` → `PRODUZIONE`, aggiungendoli progressivamente alla Release.
- La Release usa SemVer (`MAJOR.MINOR.PATCH`), contiene lo snapshot completo dei tag dei componenti e mantiene lo stesso numero durante le promozioni.
- Il confronto con la Release precedente deve evidenziare i componenti il cui tag è cambiato.
- Lo stato esiste solo a livello di Release: `PIANIFICATO`, `IN CORSO`, `COMPLETATO`. Proposta: Planned prima della prima promozione, In corso dopo la prima promozione e fino a produzione, Completed quando il Team Leader registra la promozione in produzione.
- I tag dei componenti sono protetti e immutabili; ogni correzione genera un nuovo tag. Il tag è sufficiente come identificativo della versione del componente.
- Jira viene interrogato tramite API Jira; gli incident hanno già i campi componente e versione del componente.
- Le Release e le dipendenze sono decise/condivise dal team; le dipendenze oggi non sono documentate e la prima validazione è svolta dai Senior Developer.

### 14.2 Punti da approfondire

1. Quali regole interne determinano l'incremento MAJOR, MINOR o PATCH e la numerazione è univoca per macro-applicazione?
2. In presenza di Release parallele, quale Release/versione usare come confronto per evidenziare i componenti modificati?
3. Per l'integrazione Jira API, quali progetti/chiavi Jira e filtri (ad esempio JQL) definiscono gli incident da importare? Quali permessi di sola lettura e modalità di autenticazione usare? Non servono credenziali condivise in chat: andranno configurate in modo sicuro nell'ambiente applicativo.
4. Confermare che il passaggio a `COMPLETATO` avvenga alla registrazione della promozione in `PRODUZIONE`.

## 15. Glossario

- **Applicazione:** sistema composto da più componenti gestiti con una vista di prodotto o servizio.
- **Componente:** unità architetturale e/o distribuibile, come un frontend o un servizio backend.
- **Release:** snapshot versionato della composizione di una macro-applicazione, con stato globale e cronologia delle promozioni tra ambienti.
- **Promozione:** registrazione manuale del passaggio di una Release in un ambiente, senza stato separato dalla Release.
- **Ambiente:** destinazione configurata manualmente per una macro-applicazione; ambienti diversi della stessa macro-applicazione non sono alias della stessa destinazione.
- **Baseline:** insieme esplicito di versioni compatibili o concordate per una release.
- **Fonte autorevole:** sistema nel quale un dato viene creato e mantenuto come riferimento primario.
