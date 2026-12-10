# Sprint F2 — Persistenza PostgreSQL e Liquibase

**Obiettivo:** ogni servizio dispone del proprio schema PostgreSQL, di changelog Liquibase separato e versionato, della connessione Quarkus verificata e di una strategia di migrazione compatibile con i rollout, validata da test automatici.

**Durata proposta:** 2 settimane. **Design di riferimento:** §2 (PostgreSQL + Liquibase per servizio, rollout compatibili), §4 schema dati, T-30 (modello fisico con i DBA).

**In scope:** progettazione fisica con DBA, changelog per servizio, connessione Datasource, strategie migrazione, test di migrazione, fitness della fase dati.
**Fuori scope:** tabelle di dominio (arrivano nei vertical slice), outbox/inbox (attivate solo con consumer approvato, §3.3), backup/restore operativi (DBA), migrazioni separate come job (valutate solo se richieste dai sistemisti, vedi F2-T07).

Convenzione sotto-task: id `F2-Tmm.s`, ordine consigliato; *[verify]* = sintassi esatta da confermare alla versione pinned.

---

### F2-T01 — Modello fisico con i DBA (prerequisito esterno)
- **F2-T01.1** Predisporre una one-pager per i DBA con: uno schema per servizio (`axon_catalog`, `axon_release`, `axon_integrations` o convenzione aziendale), un utente applicativo per servizio con privilegi minimi sul solo proprio schema, charset `UTF8`/collation (proposta: `en_US.UTF-8` o aziendale), dimensionamento iniziale, strategia backup/restore (a cura DBA), connessione TLS o solo rete privata, naming tabelle (`snake_case`) e vincoli.
- **F2-T01.2** Sessione con i DBA (canale già attivato); raccogliere conferma scritta su isolamento, privilegi, collation e ownership dei changelog (i changeset sono tracciati per servizio; nessuno schema owner DBA-only? chiarire).
- **F2-T01.3** Registrare l'esito in `docs/db-modello-fisico.md` (repo ombrello) **e** nel registro delle decisioni del design (§10, T-30): schema/utente per servizio confermati o deroghe esplicite.
- **F2-T01.4** Se i DBA richiedono migrazioni eseguite come job controllato (non all'avvio dei servizi), aggiornare F2-T03/T07 con `migrate-at-start=false` e procedura di job nello stesso documento.
- **Dipende da:** canale DBA. **Stima:** M (lavoro di finalizzazione; l'attesa esterna non rientra).

### F2-T02 — Struttura changelog Liquibase per servizio
- **F2-T02.1** In ciascun servizio: `src/main/resources/db/changelog/db.changelog-master.xml` con inclusi i changeset per release (es. `v1.0.0.xml` che include `v1.0.0/001-....xml` …); formato XML confermato; mai una changelog monolitica unica per sempre.
- **F2-T02.2** Convenzioni (documentate in `db/README.md` del servizio): id changeset `<servizio>-<NNN>-<slug>` univoci per schema; `author`; `comment` descrittivo; ogni changeset inserisce anche il proprio `tagDatabase` solo nei milestone di release (proposta); nessuna modifica a changeset già applicati (solo aggiunte o nuovi changeset).
- **F2-T02.3** Nessun changeset condiviso tra servizi; nessuna dipendenza di ordine tra gli schemi dei tre servizi.
- **F2-T02.4** Validazione locale: aggiungere goal `liquibase:validate` (plugin Maven diretto) **oppure** rimandarla a F2-T06 e annotare nel README la scelta.
- **Dipende da:** F2-T01. **Stima:** S.

### F2-T03 — Connessione Quarkus ↔ PostgreSQL
- **F2-T03.1** `application.properties` dei tre servizi: `quarkus.datasource.db-kind=postgresql`; in `%prod`: `quarkus.datasource.username=${AXON_DB_USER}`, `quarkus.datasource.password=${AXON_DB_PASSWORD}`, `quarkus.datasource.jdbc.url=${AXON_DB_JDBC_URL}`; in `%dev`/`%test` nessuna URL (Dev Services, F1-T05).
- **F2-T03.2** Health: `quarkus.datasource.health.enabled=true` ⇒ readiness non verde senza DB raggiungibile.
- **F2-T03.3** Pool agroal: `quarkus.datasource.jdbc.max-size` proposta 16 iniziale (da rivedere con DBA/carico in fase di collaudo); `min-size=0`; timeout acquire default — annotare ogni deviazione.
- **F2-T03.4** Verifica locale manuale: con DB disponibile readiness `200`; se il DB diventa indisponibile durante l'esecuzione readiness `503` e, al ripristino dello stesso endpoint, ritorno a `200`. Se il DB è già indisponibile all'avvio, con migrazione Liquibase obbligatoria è accettato il fallimento esplicito dello startup invece di un servizio avviato con readiness `503`. Annotare gli esiti. Verifica riferita dall'implementatore: `200 → 503 → 200` sui tre servizi con PostgreSQL sospeso e riattivato; startup fallita con DB inizialmente indisponibile. Il riavvio di un container Dev Services può cambiare la porta host e non prova da solo il recupero sullo stesso endpoint.
- **Dipende da:** F1-T05, F2-T02. **Stima:** M.

### F2-T04 — Strategia expand/contract per i rollout
- **F2-T04.1** Scrivere `docs/migrazioni-expand-contract.md` (repo ombrello) con le regole vincolanti:
  1. ogni migrazione compatibile con versione N e N+1 simultanee;
  2. rinomine in due passi (aggiungi nuovo → doppia-scrittura/app compatibile → drop solo in release successiva);
  3. `DROP`/`ALTER` distruttivi solo in changeset separato, in release successiva, mai nello stesso deploy dell'introduzione;
  4. indici su tabelle esistenti: `CREATE INDEX CONCURRENTLY` (Postgres) ⇒ `runInTransaction: false` in Liquibase;
  5. backfill di dati in batch idempotenti, mai in un singolo changeset bloccanti.
- **F2-T04.2** Due esempi concreti mappati su changeset Liquibase (rename colonna in 2 release; aggiunta indice concorrente).
- **F2-T04.3** Regola di review: PR con migrazione distruttiva nello stesso deploy dell'introduzione ⇒ rifiuto; aggiunta alla checklist di review (F1-T09.3).
- **F2-T04.4** Nota ripristino: niente rollback Liquibase automatico; recupero = backup/restore DBA; documentare l'escalation (DBA on-call) — nessun runbook speculativo inventato qui.
- **Dipende da:** —. **Stima:** M.

### F2-T05 — Baseline changelog per i tre servizi
- **F2-T05.1** Baseline minima senza dominio: per ogni servizio un changeset `001-baseline-marker.xml` con change `tagDatabase` (tag `v1.0.0-baseline`) e commento esplicativo (nessuna tabella di dominio ancora).
- **F2-T05.2** Verificare `Liquibase update` da database vuoto (in `%dev` e in test) crea solo il marker e aggiorna `DATABASECHANGELOG`.
- **F2-T05.3** Verifica idempotenza: avvii/esecuzioni ripetute non riapplicano changeset; nessun lock sporco nel flusso locale (se lock resta, procedura di sblocco documentata: verificare nessun processo attivo → `liquibase release-locks` o rimozione manuale motivata).
- **F2-T05.4** **Non** creare tabelle outbox/inbox/audit/membership qui: introduzione nei vertical slice con le relative decisioni (§3.3).
- **Dipende da:** F2-T02. **Stima:** M.

### F2-T06 — Test di migrazione automatici
- **F2-T06.1** Test `@QuarkusTest` per servizio (`MigrationIT`): contro Dev Services/Testcontainers, dopo migrazione da zero, verificare via JDBC `DatabaseMetaData` la presenza delle meta-tabelle (es. `DATABASECHANGELOG` con marker v1.0.0-baseline).
- **F2-T06.2** Test N→N+1 senza toccare la baseline: procedura documentata — branch effimero, aggiunta changeset `099-test-col.xml` (colonna di prova), eseguire migrazione, verificarne la presenza, eliminare branch. Includere il test come guida nel README (non come test CI permanente se il team preferisce evitarlo).
- **F2-T06.3** Drift check (opzionale ma raccomandato): **rimandato e non bloccante**; non è attualmente implementato. In una futura CI valutare il confronto di `pg_dump --schema-only` dello schema da verificare con uno schema di riferimento ottenuto applicando i changelog, definendo ambienti, normalizzazione e differenze da escludere. I test attuali non garantiscono l'assenza di drift. Anche il criterio di fallimento in caso di drift di F2-T06.4 è rinviato insieme al controllo.
- **F2-T06.4** Criteri di accettazione: `./mvnw verify` esegue i test di migrazione senza rete esterna; nessuna credenziale nei test (Dev Services). Il team conferma `./mvnw -o clean verify` riuscito sui tre servizi con rete esterna disconnessa. Il criterio di fallimento rumoroso in caso di drift è **rinviato** insieme al drift check F2-T06.3 e non blocca la chiusura; i test attuali non rilevano ogni drift.
- **Dipende da:** F2-T05. **Stima:** M.

### F2-T07 — Fitness complessiva e bootstrap ambiente
- **F2-T07.1** Checklist di bootstrap ambiente (doc in ombrello): ordine primo deploy manuale — (1) DBA crea schemi/utenti e applica baseline o delega; (2) servizi avviati (migrazioni `migrate-at-start` all'avvio, verificate compatibili expand/contract) **oppure** job di migrazione manuale se richiesto dai sistemisti (F2-T01.4); (3) health/readiness verdi; (4) smoke F1-T08 adattato all'ambiente applicativo.
- **F2-T07.2** Naming/privilegi coerenti con F2-T01 su tutti e tre gli schemi: predisposti [script `psql` di sola lettura](../../../scripts/verifica-privilegi-db.sql) e [istruzioni](../../bootstrap-ambiente.md#report-di-verifica-postgresql-f2-t072). Su decisione del team, l'esecuzione e validazione dello script e la verifica effettiva di naming, isolamento e privilegi nell'ambiente applicativo con i DBA sono **rinviate** e non bloccano la chiusura di F2-T07. Non sono ancora verificate né approvate; rimangono attività aperte prima del deploy nell'ambiente interessato.
- **F2-T07.3** Nota su `quarkus.liquibase.migrate-at-start=true` di default di Quarkus: confermare col team che la migrazione all'avvio è accettata (compatibile con expand/contract); altrimenti disattivare e usare job manuale — documentare la scelta in §10.
- **F2-T07.4** Handover ai vertical slice: convenzione per ogni nuova migrazione (migrazione riconoscibile e review esplicita nella PR, changelog per servizio, criteri F2-T04, nessuna eccezione). La PR può includere anche codice applicativo e test collegati; una PR separata per la migrazione è facoltativa. Expand e contract incompatibili richiedono comunque deploy distinti. Dettagli in [handover migrazioni](../../handover/F2-T07-migrazioni-vertical-slice.md).
- **Dipende da:** F2-T03, F2-T05, F2-T06. **Stima:** S.

## Definition of Done dello sprint

1. F2-T01…F2-T07 completi; scelte fisiche scritte e confermate dai DBA.
2. Migrazione zero→baseline automatizzata e verde in `verify` per i tre servizi.
3. Migrazioni expand/contract documentate; nessun changeset condiviso; nessun rollback automatico.
4. Readiness non verde con DB irraggiungibile; verde con DB ok.
5. README/doc aggiornati: bootstrap dati locale e in Kubernetes (manuale).

## Rischi e note

- Latenza DBA su F2-T01: procedere con una convenzione provvisoria **scritta e marcata provvisoria** se servisse sbloccare; mai in produzione; da confermare prima del primo deploy.
- Lock Liquibase sporadici in locale con re-run rapido: documentare la procedura di sblocco sicuro; mai sbloccare senza verificare processi attivi.
- Niente outbox/inbox nella baseline: l'attivazione è subordinata a consumer approvato e checklist (§3.3) — non anticiparla qui con tabelle "per dopo".
