# Axon — proposta PostgreSQL per confronto con i DBA

**Stato:** bozza per F2-T01.1; nessuna proposta seguente è approvata finché non
confermata per iscritto dai DBA. **Obiettivo:** concordare isolamento, identità,
migrazioni e requisiti operativi prima di predisporre gli schemi applicativi.

## Proposta e punti da concordare

| Tema | Proposta / domanda ai DBA |
|---|---|
| Isolamento | Uno schema per servizio: `axon_catalog`, `axon_release`, `axon_integrations`, oppure nomi conformi alla convenzione aziendale. Confermare se siano nello stesso database o in database separati. Ogni servizio accede solo ai propri dati; nessun accesso diretto agli schemi altrui. |
| Identità e privilegi | Un'identità applicativa distinta per servizio, con i soli privilegi necessari sul proprio schema e **senza privilegi DDL**. Concordare ruoli, ownership, `search_path`, privilegi sugli oggetti futuri e gestione delle credenziali secondo le policy aziendali. |
| Liquibase e DDL | Proposta: un'identità di migrazione separata da quella applicativa, con i privilegi DDL necessari sullo schema del servizio. Ogni servizio mantiene il proprio changelog e la propria tracciatura Liquibase. Concordare identità e privilegi per servizio, ownership di schemi e oggetti, accesso a registri e lock Liquibase e assegnazione dei privilegi agli oggetti creati. Definire se le migrazioni siano eseguite all'avvio o tramite job controllato. |
| Encoding e collation | Proposta: database con encoding `UTF8`; collation aziendale oppure, se disponibile e appropriata, `en_US.UTF-8`. Confermare locale/provider disponibili, comportamento di ordinamento e confronto e livello di applicazione; encoding e collation non sono proprietà dello schema PostgreSQL. |
| Dimensionamento | Da definire insieme: numero di utenti e transazioni, volumi iniziali, crescita, retention, picchi, spazio, connessioni/pool, ambienti e margine. Il piano propone pool massimo 16 e minimo 0 per servizio come valori iniziali da valutare, non come dimensionamento approvato. |
| Backup e restore | A cura DBA: concordare responsabilità, frequenza, retention, obiettivi RPO/RTO, modalità e periodicità delle prove di ripristino. Valutare il ripristino coordinato dei dati dei tre servizi. |
| Connessione | Quale policy aziendale si applica a TLS, verifica dell'identità del server, rete privata e gestione e rotazione delle credenziali? Confermare i requisiti con DBA e sistemisti. |
| Naming e vincoli | Proposta: nomi in `snake_case` per tabelle e colonne; concordare convenzioni per chiavi primarie, foreign key, indici, vincoli e lunghezza dei nomi. Nessuna dipendenza diretta tra schemi di servizi diversi. |
| Rollout | Le migrazioni devono essere compatibili con versioni applicative contemporanee; concordare finestre operative, gestione di indici e modifiche potenzialmente bloccanti e procedura in caso di errore. |

## Esito richiesto

Conferma scritta di schemi/database, isolamento, identità e privilegi, encoding e
collation, ownership ed esecuzione dei changelog; registrare anche le deroghe e
gli altri punti aperti. Se sono richieste migrazioni tramite job controllato,
aggiornare il piano F2-T03/T07 e la relativa procedura prima dell'implementazione.
Le decisioni approvate saranno riportate in `docs/db-modello-fisico.md` e nel
registro delle decisioni del design.

**Esclusi da questa pagina:** definizione delle tabelle di dominio, backup/restore
operativi e implementazione di job o configurazioni di produzione.
