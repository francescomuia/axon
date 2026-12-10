# Modello fisico PostgreSQL — Axon

## Stato e fonte

Decisioni raccolte per F2-T01.3. L'utente ha confermato che i DBA hanno risposto
per iscritto sul canale interno; le risposte e le proposte sono riepilogate nella
[one-pager F2-T01](handover/F2-T01-one-pager-dba.md). I dettagli operativi e le
verifiche ancora aperti sono elencati sotto: il presente documento non dimostra
che schemi, permessi o migrazioni siano già stati implementati o testati.

## Database, schemi e identità

Negli ambienti applicativi concordati con i DBA, i tre schemi risiedono nello
**stesso database PostgreSQL**. I Dev Services locali di F1 restano separati per
servizio. Ogni servizio usa
esclusivamente il proprio schema, senza accesso diretto agli schemi altrui. I
nomi concordati sostituiscono le proposte iniziali `axon_catalog`,
`axon_release` e `axon_integrations`.

| Servizio | Schema | Identità migrazione e owner dello schema | Identità applicativa |
|---|---|---|---|
| `axon-catalog` | `catalog` | `ctla` | `ctlu` |
| `axon-release` | `release` | `rlsa` | `rlsu` |
| `axon-integrations` | `integrations` | `itga` | `itgu` |

Gli utenti applicativi non hanno privilegi DDL né accesso agli altri schemi;
operano sul proprio con i soli privilegi necessari. L'identità di migrazione
è separata e dispone dei privilegi DDL necessari. Il DBA ha indicato che gli
oggetti futuri devono essere grantati nel changeset che li crea e che il
`search_path` dell'utente applicativo includerà il proprio schema. Definire e
verificare i grant puntuali, incluse le sequenze e le esclusioni tramite ruoli
indiretti o `PUBLIC`.

## Liquibase e credenziali

Ogni servizio mantiene il proprio changelog, con tracciamento e lock Liquibase
separati nel proprio schema. Le migrazioni sono eseguite **all'avvio** con
l'identità di migrazione; il lock Liquibase coordina gli avvii concorrenti.
Credenziali applicative e di migrazione sono fornite in **due Secret Kubernetes
distinti**, con rotazione manuale. Verificare nell'implementazione che le due
identità siano effettivamente usate per i rispettivi scopi, che i registri e i
lock siano accessibili correttamente e che il coordinamento tra repliche funzioni.

## Encoding, collation e connessione

- Encoding: `UTF8`. Collation comunicata: `en_US.utf8`, provider `libc`
  (sistema operativo), versione effettiva `2.41`; `LC_COLLATE` e `LC_CTYPE`
  entrambi `en_US.utf8`. I DBA hanno confermato il punto per tutti gli ambienti;
  verificare i valori effettivi e monitorare eventuali variazioni di versione.
- Il DBA ha indicato **nessun TLS sulla connessione PostgreSQL in tutti gli
  ambienti**. La connessione DB non fornisce quindi protezione crittografica
  a livello di PostgreSQL. DBA e sistemisti devono documentare perimetro e
  protezioni di rete; questa scelta non modifica i requisiti TLS per le
  comunicazioni service-to-service.
- Naming: `snake_case` per tabelle e colonne; i DBA non hanno indicato ulteriori
  convenzioni obbligatorie per i vincoli.

## Proposte applicative e punti aperti

Le proposte seguenti sono accettate dal team applicativo, ma fattibilità e
aspetti operativi richiedono ancora conferma DBA/sistemisti:

- In dev/collaudo, una replica per servizio e pool min 0/max 4 per replica;
  misurare utilizzo, volumi e carico prima di dimensionare la produzione.
- In caso di errore di migrazione: servizio non pronto, allarme e intervento
  DBA, senza rollback automatico; usare migrazioni compatibili con rollout e
  rinviare operazioni distruttive a release successive.
- Obiettivi proposti: RPO massimo 15 minuti, RTO massimo 4 ore e una prova di
  restore almeno trimestrale. I DBA hanno descritto full settimanale,
  incrementale/differenziale giornaliero, WAL continuo e retention; devono
  confermare la fattibilità degli obiettivi e le prove, anche coordinate tra
  servizi. Backup/restore operativi restano a loro carico.
- Definire finestre operative, timeout e procedure di errore, regole di rete,
  responsabili e procedura per la rotazione manuale dei Secret. Verificare
  effettivamente isolamento, grant, lock e disponibilità della collation.

Il registro del design riporta questa decisione come **T-30**. Il precedente
riferimento del piano F2 a T-13 era errato: T-13 riguarda il contratto
Catalog → Release e rimane invariato.
