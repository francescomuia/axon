# Axon — proposta PostgreSQL per confronto con i DBA

**Stato:** risposte DBA parziali e chiarimenti raccolti; i punti ancora aperti
richiedono conferma prima dell’esito definitivo. **Obiettivo:** concordare isolamento, identità,
migrazioni e requisiti operativi prima di predisporre gli schemi applicativi.

## Proposta e punti da concordare

| Tema                 | Proposta / domanda ai DBA                                                                                                                                                                                                                                                                                                                                                                                                                                     | Risposta DBA                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Isolamento           | Uno schema per servizio: `axon_catalog`, `axon_release`, `axon_integrations`, oppure nomi conformi alla convenzione aziendale. Confermare se siano nello stesso database o in database separati. Ogni servizio accede solo ai propri dati; nessun accesso diretto agli schemi altrui.                                                                                                                                                                         | Gli schemi si chiameranno rispettivamente:<br/>catalog,release,integrations.<br/>Saranno sullo stesso database |
| Identità e privilegi | Un'identità applicativa distinta per servizio, con i soli privilegi necessari sul proprio schema e **senza privilegi DDL**. Concordare ruoli, ownership, `search_path`, privilegi sugli oggetti futuri e gestione delle credenziali secondo le policy aziendali.                                                                                                                                                                                              | Identità applicativa distinta -> [Ruoli](#identità--ruoli).<br> Gli ogetti futuri devono essere grantati tramite il changeset che li crea. All'utente *u verrà aggiunto il proprio schema al search_path. Le credenziali saranno inserite all'interno dei secrets di kubernates                                                     |
| Liquibase e DDL      | Proposta: un'identità di migrazione separata da quella applicativa, con i privilegi DDL necessari sullo schema del servizio. Ogni servizio mantiene il proprio changelog e la propria tracciatura Liquibase. Concordare identità e privilegi per servizio, ownership di schemi e oggetti, accesso a registri e lock Liquibase e assegnazione dei privilegi agli oggetti creati. Definire se le migrazioni siano eseguite all'avvio o tramite job controllato. | Per l'identità vedi tabella sotto, Ogni servizio mantiene il proprio changelog. La migrazione sono eseguite all'avvio                                                                                                               |
| Encoding e collation | Proposta: database con encoding `UTF8`; collation aziendale oppure, se disponibile e appropriata, `en_US.UTF-8`. Confermare locale/provider disponibili, comportamento di ordinamento e confronto e livello di applicazione; encoding e collation non sono proprietà dello schema PostgreSQL.                                                                                                                                                                 | encoding UTF8 collation en_US_UTF-8                                                                                                               |
| Dimensionamento      | Da definire insieme: numero di utenti e transazioni, volumi iniziali, crescita, retention, picchi, spazio, connessioni/pool, ambienti e margine. Il piano propone pool massimo 16 e minimo 0 per servizio come valori iniziali da valutare, non come dimensionamento approvato.                                                                                                                                                                               |                                                                                                                |
| Backup e restore     | A cura DBA: concordare responsabilità, frequenza, retention, obiettivi RPO/RTO, modalità e periodicità delle prove di ripristino. Valutare il ripristino coordinato dei dati dei tre servizi.                                                                                                                                                                                                                                                                 | Frequenza e Conservazione: Frequenza: Backup completo (Full) settimanale + Incrementale/Differenziale giornaliero + Archiviazione continua dei file WAL (Write-Ahead Logging). Conservazione: Ultimi 7 giorni mantenuti su disco veloce; 4 settimane mantenute su storage secondario (es. S3/Cloud Storage); 1 backup mensile conservato per 12 mesi per fini legali/fiscali. RPO: ochi minuti o secondi (si ripristina fino all'ultimo secondo prima del guasto). RTO: Dipende dalla dimensione del database e dalla velocità del disco/rete.                                                                                                               |
| Connessione          | Quale policy aziendale si applica a TLS, verifica dell'identità del server, rete privata e gestione e rotazione delle credenziali? Confermare i requisiti con DBA e sistemisti.                                                                                                                                                                                                                                                                               | No TLS. Rotazione manuale dei secrets                                                                                                               |
| Naming e vincoli     | Proposta: nomi in `snake_case` per tabelle e colonne; concordare convenzioni per chiavi primarie, foreign key, indici, vincoli e lunghezza dei nomi. Nessuna dipendenza diretta tra schemi di servizi diversi.                                                                                                                                                                                                                                                | OK per snake_case. Nessuna convenzione                                                                                                               |
| Rollout              | Le migrazioni devono essere compatibili con versioni applicative contemporanee; concordare finestre operative, gestione di indici e modifiche potenzialmente bloccanti e procedura in caso di errore.                                                                                                                                                                                                                                                         |                                                                                                                |

## Identità / ruoli

| Servizio             | Identità Migrazione | Identità Applicativa | Schema        | Ower  |
| -------------------- | ------------------- | -------------------- | ------------- | ----- |
| axon-catalog         | ctla                | ctlu                 | catalog       | ctla  |
| axon-release         | rlsa                | rlsu                 | release       | rlsa  |
| axon-integrations    | itga                | itgu                 | integrations  | itga  |

## Chiarimenti raccolti successivamente

- **Identità:** gli utenti applicativi `ctlu`, `rlsu` e `itgu` non hanno privilegi
  DDL né accesso agli schemi degli altri servizi. I privilegi operativi e i
  grant necessari a tabelle, sequenze e altri oggetti vanno definiti e verificati.
- **Credenziali:** ogni servizio riceverà le credenziali applicative e quelle di
  migrazione da due Secret distinti. L'identità di migrazione esegue Liquibase
  all'avvio; verificare l'uso dei Secret separati nell'implementazione.
- **Avvii concorrenti:** il coordinamento delle migrazioni tra repliche è affidato
  al lock Liquibase; verificare il comportamento e la gestione di eventuali errori.
- **Collation:** dati comunicati: nome `en_US.utf8`, provider libc (sistema
  operativo), versione effettiva `2.41`, `LC_COLLATE=en_US.utf8` e
  `LC_CTYPE=en_US.utf8`. Verificare che questi dati corrispondano a ogni
  ambiente previsto e monitorare eventuali variazioni di versione.
- **Connessione:** l'indicazione dei DBA è **senza TLS in tutti gli ambienti**;
  la rotazione dei Secret è manuale. Restano da documentare il perimetro e le
  protezioni della rete privata applicabili.

## Proposte accettate dal team applicativo

Da concordare e verificare con DBA e sistemisti; l'accettazione applicativa non
certifica da sola che l'infrastruttura possa rispettare questi obiettivi.

- **Dimensionamento iniziale dev/collaudo:** una replica per servizio, pool
  minimo 0 e massimo 4 connessioni per replica; con tre repliche complessive,
  massimo teorico 12 connessioni applicative, oltre a migrazioni e gestione.
  Misurare carico, attese, volumi e crescita prima del dimensionamento prod.
- **Rollout:** migrazioni Liquibase all'avvio con identità dedicata e lock;
  servizio non pronto, allarme e intervento DBA in caso di errore, senza
  rollback automatico. Migrazioni compatibili con versioni concorrenti e
  operazioni distruttive in release successive. Verificare timeout e gestione
  degli avvii concorrenti.
- **Backup e restore:** obiettivi proposti RPO massimo 15 minuti e RTO massimo
  4 ore, con prova di ripristino almeno trimestrale; i DBA devono confermare
  fattibilità e capacità della strategia full/incrementale/WAL e valutare una
  prova coordinata sui tre servizi.
- **Grant:** assegnare nei changeset solo i privilegi applicativi necessari agli
  oggetti creati; definire i grant per sequenze secondo l'uso. Verificare con
  test l'accesso al proprio schema e l'assenza di DDL e accesso agli altri;
  verificare anche i privilegi di migrazione e il lock Liquibase.
- **Rete e Secret:** DBA e sistemisti provvederanno a definire le protezioni
  della rete e la procedura di rotazione manuale; senza TLS non è fornita
  protezione crittografica dalla connessione PostgreSQL stessa.

## Punti ancora aperti

- Conferma DBA/sistemisti delle proposte e documentazione delle protezioni di
  rete, dei responsabili e della procedura di rotazione dei Secret.
- Misurazione e dimensionamento di produzione; finestre operative, operazioni
  bloccanti, timeout e gestione degli errori di migrazione.
- Fattibilità degli obiettivi RPO/RTO e prove di restore, inclusa la coerenza
  fra servizi; verifica effettiva di grant, isolamento, lock e Secret separati.
- Confermare collation/provider/versione in ciascun ambiente e monitorarne le
  variazioni.
- Le conferme scritte dei DBA sono state riferite dal team; l'esito è registrato
  in `docs/db-modello-fisico.md` e nella nuova voce T-30. T-13 resta assegnato
  al contratto Catalog → Release.

## Esito richiesto

Conferma scritta di schemi/database, isolamento, identità e privilegi, encoding e
collation, ownership ed esecuzione dei changelog; registrare anche le deroghe e
gli altri punti aperti. Se sono richieste migrazioni tramite job controllato,
aggiornare il piano F2-T03/T07 e la relativa procedura prima dell'implementazione.
Le decisioni approvate saranno riportate in `docs/db-modello-fisico.md` e nel
registro delle decisioni del design.

**Esclusi da questa pagina:** definizione delle tabelle di dominio, backup/restore
operativi e implementazione di job o configurazioni di produzione.
