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
- sono presenti più ambienti, potenzialmente condivisi tra applicazioni, ma i nomi degli ambienti variano da progetto a progetto;
- oggi è difficile sapere quale versione di ciascun componente è distribuita in quale ambiente;
- i deployment vengono eseguiti tramite pipeline e partono da un tag;
- l'ambiente target sarà selezionato manualmente durante la creazione della Release nella nuova piattaforma; questa piattaforma diventerà quindi il sistema che conserva tale informazione;
- dopo il deployment non è garantito che sia possibile estrarre automaticamente l'ambiente effettivo o l'esito: il tool non può assumere che una pipeline o un'altra fonte fornisca sempre questi dati;
- i tag sono protetti e immutabili; ogni correzione genera un nuovo tag;
- le dipendenze tra componenti non sono attualmente documentate. La validazione iniziale sarà svolta dai Senior Developer; gli aggiornamenti successivi saranno decisi dal team;
- in Jira gli incident includono già i campi componente e versione del componente;
- per la prima fase non si prevede che il nuovo tool avvii pipeline o deployment;
- gli utenti iniziali previsti sono Developer e Team Leader; l'applicazione pilota sarà quella attualmente gestita dal richiedente nel ruolo di Senior Developer/Team Leader; il numero iniziale di applicazioni non è ancora stimabile.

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
- mostrare per ambiente e componente lo stato pianificato e il consuntivo del deployment (manuale o automatizzato se disponibile), mantenendone lo storico e indicando il livello di verifica;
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
2. **Una Release non equivale a un deployment.** La Release registra ambiente target e composizione pianificata; il consuntivo registra quanto dichiarato o verificato dopo il deployment. La piattaforma non deve presentare un dato pianificato come prova di avvenuta installazione.
3. **Coordinamento flessibile.** Un insieme di componenti può essere rilasciato come baseline coordinata, ma un singolo componente può essere aggiornato indipendentemente.
4. **Gli ambienti sono condivisibili, ma non si presumono omonimi.** Un ambiente deve essere identificato nel contesto del progetto/applicazione che lo usa; nomi uguali tra progetti non implicano necessariamente la stessa destinazione fisica, mentre ambienti differenti possono eventualmente puntare alla stessa risorsa condivisa.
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
- **Ambiente:** destinazione scelta per un rilascio (per esempio test, staging o produzione). Il nome/identificativo va gestito nel contesto del progetto; un eventuale collegamento tra ambienti di progetti diversi deve essere esplicito.
- **Versione/artefatto:** build immutabile identificata dal tag protetto; ove disponibile, anche da commit e digest dell'artefatto.
- **Release:** insieme nominato e tracciabile di versioni/componenti, con ambiente target selezionato manualmente alla creazione. Può coordinare più componenti senza imporre che ogni cambiamento sia coordinato.
- **Deployment/consuntivo di rilascio:** registrazione che una versione di un componente è stata effettivamente distribuita in un ambiente, con esito e riferimento alla pipeline quando disponibili. Poiché questi dati potrebbero non essere estraibili automaticamente, il consuntivo dovrà poter essere confermato/inserito manualmente, distinguendolo dalla pianificazione della Release.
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

### 7.2 Pianificazione di una release coordinata

1. Si crea una Release/baseline per un'applicazione o per un ambito concordato.
2. In creazione si seleziona manualmente l'ambiente target, scegliendolo tra quelli configurati per il progetto/applicazione.
3. Si associano componenti e tag/versioni previsti, indicando eventuali dipendenze o vincoli di compatibilità.
4. Si visualizzano componenti mancanti, modifiche bloccanti e responsabilità.
5. I team continuano a utilizzare i processi GitLab e Jira esistenti; la Release non avvia il deployment.
6. Dopo il deployment, un utente autorizzato registra/conferma l'esito per i componenti, salvo futura disponibilità di una fonte automatica affidabile. La pianificazione e il consuntivo restano distinti.

### 7.3 Rilascio indipendente di un componente

1. Si crea una Release che contiene il solo componente (o il sottoinsieme interessato), senza richiedere una nuova baseline coordinata dell'intera applicazione.
2. Si seleziona manualmente l'ambiente target e si indica il tag immutabile da distribuire.
3. Dopo il deployment si registra/conferma il risultato per il componente; in assenza di fonte automatica non si presume che la sola creazione della Release equivalga a un deployment riuscito.
4. Il tool evidenzia eventuali dipendenze o baseline che potrebbero essere impattate, senza bloccare il rilascio.

### 7.4 Acquisizione dello stato di deployment

Il tag identifica la versione scelta per la Release, ma non prova che quella versione sia stata effettivamente distribuita, né che il deployment sia terminato con successo. L'ambiente target viene inserito manualmente in fase di creazione della Release; la piattaforma diventa la fonte autorevole per l'ambiente pianificato.

Dato che dopo il deployment non è garantito di poter estrarre automaticamente l'ambiente effettivo o l'esito, il flusso iniziale deve prevedere una conferma/consuntivazione da parte di un utente autorizzato. Per ogni componente della Release il record dovrebbe distinguere almeno:

- applicazione e componente;
- ambiente target selezionato nella Release;
- tag immutabile previsto e, se diverso o verificabile, tag effettivamente distribuito;
- stato del componente nella Release (ad esempio pianificato, completato, fallito, non verificato), da finalizzare;
- data/ora e utente della conferma;
- riferimento alla pipeline GitLab, se disponibile.

Lo stato complessivo della Release dovrebbe rappresentare anche deployment parziali: non segnare come completata una Release se alcuni componenti sono falliti o non sono ancora stati verificati. Un rollback va registrato come una nuova Release/deployment verso il tag precedente, mantenendo lo storico.

In una fase successiva si potrà automatizzare la consuntivazione se viene individuata una fonte affidabile di eventi runtime. Il solo `.gitlab-ci.yml` non fornisce a priori l'ambiente target; anche eventuali record GitLab sono utilizzabili solo se l'ambiente effettivo viene comunicato durante l'esecuzione. L'integrazione automatica è un'opzione futura, non un prerequisito per avviare l'MVP.

### 7.5 Gestione operativa e incident

- Jira resta il sistema di registrazione e gestione dell'incident.
- Il tool associa l'incident agli elementi del catalogo quando i riferimenti sono disponibili.
- La vista operativa può mostrare incident per applicazione, componente e ambiente e collegare l'elemento originale Jira.
- La correlazione automatica con versioni distribuite o dipendenze è un obiettivo da valutare; non va presunta senza dati sufficienti.

## 8. Requisiti funzionali iniziali

| ID | Requisito | Priorità iniziale |
|---|---|---|
| RF-01 | Gestire più applicazioni con un catalogo condiviso di componenti e repository | MVP |
| RF-02 | Associare uno o più repository GitLab ai componenti | MVP |
| RF-03 | Registrare owner/team e rendere visibili le responsabilità mancanti | MVP |
| RF-04 | Rappresentare dipendenze direzionali con tipo e stato di verifica, con validazione iniziale dei Senior Developer e aggiornamento deciso dal team | MVP, inizialmente con inserimento/conferma controllati |
| RF-05 | Distinguere release coordinate e rilascio indipendente di un componente; selezionare manualmente l'ambiente target alla creazione della Release | MVP |
| RF-06 | Mostrare versione prevista e consuntivo/stato dichiarato per componente e ambiente, distinguendo chiaramente i dati pianificati da quelli confermati | MVP, con consuntivazione manuale in assenza di fonte automatica |
| RF-07 | Conservare lo storico delle Release e dei consuntivi di deployment, non solo lo stato corrente | MVP |
| RF-08 | Collegare incident Jira al catalogo usando i campi componente e versione già presenti, senza duplicarne la gestione | MVP, da verificare il metodo di integrazione Jira |
| RF-09 | Mostrare fonte, data di aggiornamento e qualità/completezza dei dati | MVP |
| RF-10 | Avviare o modificare pipeline/deployment | Fuori ambito iniziale |

## 9. Integrazioni e fonti di dato

| Informazione | Fonte prevista | Note da verificare |
|---|---|---|
| Repository, branch/tag e pipeline | GitLab | Definire modalità di accesso e permessi in sola lettura |
| Tag/versione costruita | Tag immutabile in GitLab; selezione del tag nella Release | Ogni correzione genera un nuovo tag; eventuale commit/digest può essere acquisito come dato aggiuntivo |
| Ambiente target della Release | Nuova piattaforma, inserimento manuale durante la creazione della Release | I nomi variano tra progetti; configurare ambienti nel relativo contesto e non considerarli globalmente equivalenti per nome |
| Esito e versione effettiva del deployment | Consuntivo manuale nella piattaforma; eventuale integrazione automatica futura | Dopo il deployment non è garantito che i dati siano estraibili; distinguere stato dichiarato e stato verificato automaticamente |
| Incident | Jira | Sono già presenti i campi componente e versione del componente; verificare API e modalità di collegamento |
| Dipendenze | Catalogo curato nella piattaforma dai team | Validazione iniziale dei Senior Developer; aggiornamenti decisi dal team |
| Owner e team | Da definire nel catalogo e/o integrare da fonti aziendali | Utenti iniziali: Developer e Team Leader; responsabilità specifiche da assegnare |

Il principio è mantenere una fonte autorevole per ciascun dato: GitLab per repository, tag e pipeline; Jira per gli incident; la nuova piattaforma per catalogo/dipendenze e per ambiente target e composizione pianificata della Release. La piattaforma dovrà inoltre registrare il consuntivo manuale quando non esiste una fonte automatica affidabile. Per dipendenze e responsabilità vanno definite ownership, audit e frequenza di revisione.

## 10. Viste utente iniziali

1. **Panoramica applicazione:** componenti, team, stato delle informazioni e release rilevanti.
2. **Catalogo componenti:** repository, owner, pipeline e collegamenti correlati.
3. **Grafo dipendenze:** componenti a monte/a valle, tipologia e stato di verifica.
4. **Matrice ambiente/versione:** per ciascun ambiente configurato nel contesto del progetto, mostrare tag pianificato dalla Release e versione/esito consuntivati, indicando quando e da chi sono stati confermati.
5. **Vista release:** composizione prevista, stato dei componenti e differenze rispetto agli ambienti.
6. **Vista operativa:** incident Jira aperti e componenti/ambienti associati.

## 11. Requisiti non funzionali da approfondire

- **Autenticazione e autorizzazione:** utenti iniziali Developer e Team Leader; definire permessi puntuali per catalogo, dipendenze, creazione Release e consuntivazione. La validazione iniziale delle dipendenze è assegnata ai Senior Developer.
- **Sicurezza delle integrazioni:** credenziali/API token custoditi in modo sicuro e con privilegi minimi; nessuna credenziale deve essere salvata nel catalogo o nei log.
- **Auditabilità:** tracciare modifiche manuali a dipendenze, ownership, release e configurazione delle integrazioni.
- **Affidabilità dei dati:** esporre errori di sincronizzazione e timestamp dell'ultimo aggiornamento.
- **Scalabilità:** il numero iniziale stimato di circa 40 repository per applicazione deve essere verificato; il modello deve comunque supportare più applicazioni senza assunzioni sul numero fisso di componenti.
- **Manutenibilità:** integrare progressivamente nuove fonti senza vincolare il modello a un singolo provider.
- **Osservabilità del tool:** monitorare sincronizzazioni e aggiornamenti senza confonderli con lo stato operativo dei sistemi censiti.

## 12. Proposta di perimetro MVP

Un MVP utile dovrebbe concentrarsi sulle lacune con maggiore impatto e minor dipendenza da processi non ancora definiti:

1. catalogo multi-applicazione di componenti, repository, team e ambienti configurati nel contesto del progetto;
2. integrazione in sola lettura con GitLab per repository, tag e pipeline;
3. definizione e visualizzazione controllata delle dipendenze, con validazione iniziale dei Senior Developer e aggiornamenti governati dal team;
4. creazione di Release con selezione manuale dell'ambiente target e composizione/versioni previste;
5. consuntivazione manuale per componente dell'esito dopo il deployment, con storico e chiara distinzione tra pianificato, dichiarato e automaticamente verificato;
6. vista di release che supporti composizioni coordinate e modifiche indipendenti;
7. collegamenti agli incident Jira tramite i campi componente e versione già presenti, senza replicare il workflow incident;
8. indicatori di completezza, provenienza e aggiornamento dei dati.

La dipendenza critica per l'MVP non è l'automazione dell'acquisizione del deployment: è definire un flusso di consuntivazione manuale semplice e una chiara responsabilità di aggiornamento, dato che non è garantito di poter estrarre informazioni dopo il deployment. L'eventuale registrazione automatica tramite pipeline o altri sistemi resta un'evoluzione futura.

## 13. Rischi e mitigazioni

| Rischio | Possibile effetto | Mitigazione iniziale |
|---|---|---|
| Consuntivo manuale di deployment non aggiornato o inserito erroneamente | La piattaforma mostra una versione pianificata come se fosse effettivamente distribuita | Separare pianificazione e consuntivo; richiedere stato per componente, autore e timestamp; evidenziare elementi non verificati e valutare automazione in futuro |
| Dipendenze non documentate | Analisi d'impatto incompleta | Rendere visibili copertura e stato di verifica; assegnare la validazione ai team |
| Owner non definiti o obsoleti | Incident e modifiche senza referente chiaro | Owner obbligatorio o stato “non assegnato”; revisione periodica |
| Il tag registrato non è collegato in modo sufficiente alla build/artefatto esatto | Difficoltà di audit o ricostruzione della versione | Usare il tag protetto come identificativo primario e conservare commit SHA/digest quando disponibili |
| Duplicazione delle informazioni tra Jira, GitLab e nuovo tool | Incoerenze e costo di manutenzione | Definire una fonte autorevole per ogni dato e conservare riferimenti invece di copiare workflow |
| Deployment parziali o rollback | Vista semplificata non rappresentativa dell'ambiente | Conservare lo storico e lo stato consuntivato per componente; non dedurre completamento complessivo dalla sola Release pianificata |

## 14. Decisioni raccolte e punti da approfondire

### 14.1 Decisioni e informazioni confermate

- La piattaforma è multi-applicazione; il numero di applicazioni iniziali non è ancora stimabile.
- Come pilota si userà l'applicazione attualmente gestita dal richiedente nel ruolo di Senior Developer/Team Leader.
- Gli utenti iniziali sono Developer e Team Leader.
- Gli ambienti hanno nomi differenti tra progetti e possono essere condivisi; dovranno essere configurati nel contesto appropriato, evitando di equiparare destinazioni solo perché hanno lo stesso nome.
- L'ambiente target viene selezionato manualmente alla creazione della Release e la piattaforma conserva questa informazione.
- Non è garantito che dopo il deployment sia possibile recuperare automaticamente ambiente ed esito. L'MVP deve quindi supportare la consuntivazione manuale, distinguendola chiaramente dalla pianificazione.
- I tag GitLab sono protetti e immutabili; ogni correzione genera un nuovo tag.
- Jira contiene già i campi `component` e versione del componente per gli incident.
- Le dipendenze non sono oggi documentate. La validazione iniziale spetta ai Senior Developer; gli aggiornamenti sono decisioni del team.
- La definizione di una Release è una decisione che coinvolge tutto il team di sviluppo.

### 14.2 Punti da approfondire

1. Chi, tra Developer e Team Leader, è autorizzato e responsabile di consuntivare l'esito del deployment e lo stato per ciascun componente?
2. Quali stati sono necessari per Release e componenti (per esempio pianificato, in corso, completato, fallito, non verificato) e come si determina il completamento parziale o totale?
3. Una Release ha un solo ambiente target oppure può essere promossa attraverso più ambienti nel tempo? Come registrare promozioni successive della stessa versione?
4. Come vengono configurati e distinti gli ambienti per progetto? Esistono casi in cui ambienti con nomi diversi rappresentano la stessa destinazione condivisa?
5. Quale integrazione Jira è disponibile per leggere gli incident e i campi componente/versione?
6. Quali sono nome e perimetro dell'applicazione pilota (componenti, repository e team)?
7. Quali informazioni di versione oltre al tag (commit SHA o digest) sono necessarie per audit e ricostruzione?
8. Quali permessi avranno Developer e Team Leader per modificare catalogo, dipendenze, Release e consuntivi?

## 15. Glossario

- **Applicazione:** sistema composto da più componenti gestiti con una vista di prodotto o servizio.
- **Componente:** unità architetturale e/o distribuibile, come un frontend o un servizio backend.
- **Release:** composizione/versione coordinata o indipendente di componenti, con ambiente target scelto manualmente; non implica che il deployment sia stato completato.
- **Deployment/consuntivo:** registrazione dell'esito e delle versioni dichiarate come effettivamente distribuite in un ambiente; nell'MVP può richiedere conferma manuale.
- **Ambiente:** destinazione configurata nel contesto del progetto; può essere condivisa, ma la corrispondenza tra ambienti di progetti diversi deve essere esplicita.
- **Baseline:** insieme esplicito di versioni compatibili o concordate per una release.
- **Fonte autorevole:** sistema nel quale un dato viene creato e mantenuto come riferimento primario.
