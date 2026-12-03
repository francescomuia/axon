# Sprint F2 — Persistenza PostgreSQL e Liquibase

**Obiettivo:** ogni servizio dispone del proprio schema PostgreSQL, di changelog Liquibase separato e versionato, della connessione Quarkus verificata e di una strategia di migrazione compatibile con i rollout, validata da test automatici.

**Durata proposta:** 2 settimane. **Design di riferimento:** §2 (PostgreSQL + Liquibase per servizio, rollout compatibili), §4 schema dati, T-13 (modello fisico con i DBA), §11 (verifiche residue).

**In scope:** progettazione fisica con DBA, changelog per servizio, connessione Datasource, strategie migrazione, test con Testcontainers, health check.
**Fuori scope:** tabelle di dominio (arrivano nei vertical slice, con changeset dedicati), outbox/inbox (attivate solo con consumer approvato, §3.3), restore/backup operations (DBA), replica salti di versione non banali (si documenta il limite, non si implementa).

---

### F2-T01 — Modello fisico con i DBA (prerequisito esterno)
- **Attività:** chiudere con i DBA (canale già attivato): naming di schemi/tabelle per servizio (`axon_catalog`, `axon_release`, `axon_integrations` o convenzione aziendale equivalente), charset/collation, privilegi minimi per i tre utenti applicativi, strategia di isolamento (schema per servizio vs database per servizio), ownership dei changeset.
- **Output:** documento breve (o sezione nel README di `db/`) con le scelte fisiche e i riferimenti DBA; aggiornare il registro (§10) come decisione raccolta.
- **Criteri di accettazione:** le scelte sono scritte e non lasciano "si vedrà" sui punti sopra; il DBA conferma per iscritto (mail/documento) l'isolamento e i privilegi.
- **Dipende da:** canale DBA (T-13). **Stima:** M (solo lavoro di finalizzazione; l'attesa esterna non rientra nella stima).

### F2-T02 — Struttura changelog Liquibase per servizio
- **Attività:** in ogni servizio, `src/main/resources/db/changelog/db.changelog-master.yaml` con `includeAll` (o inclusioni ordinarie) per `changesets/NNNN-descrizione.yaml`; convenzioni: id univoci per servizio, autore, commento per ogni changeset; nessun changeset condiviso tra servizi; nessuna changelog Liquibase monolitico.
- **Criteri di accettazione:** `mvn liquibase:validate` passa; le tre master changelog sono indipendenti; le convenzioni sono nel README con un esempio valido.
- **Dipende da:** F2-T01. **Stima:** S.

### F2-T03 — Connessione Quarkus ↔ PostgreSQL
- **Attività:** per ciascun servizio: dipendenze `quarkus-jdbc-postgresql`, `quarkus-agroal`, `quarkus-jdbc-liquibase`; `quarkus.datasource.*` da configurazione (URL, utente, password via env, nessun valore in `application.properties` versionato con segreti); pool size iniziale condiviso coi DBA (o default con nota); health check DB attivi (`quarkus.datasource.health.enabled`).
- **Criteri di accettazione:** in locale (Dev Services F1-T05, `quarkus:dev` con container effimero) i servizi partono con DB irraggiungibile mostrando readiness non vero (non crash con stacktrace illeggibile) e partono regolarmente con DB raggiungibile; `mvn verify` passa.
- **Dipende da:** F1-T05, F2-T02. **Stima:** M.

### F2-T04 — Strategia expand/contract per i rollout
- **Attività:** documentare in `docs/migrazioni-expand-contract.md` la regola: ogni migrazione deve essere compatibile con le versioni N e N+1 in esecuzione simultanea durante il rollout (es. aggiungere colonna nullable prima di dropparla; rinomine in due passi; nessuna modifica destructiva nello stesso changeset che introduce l'alternativa). Includere 2–3 esempi realistici (rename colonna, aggiunta indice) mappati sui changeset Liquibase.
- **Criteri di accettazione:** documento presente con esempi; ogni futura migrazione nel repo viene rifiutata in review se viola la regola; nessuna migrazione "destructiva immediata" presente nella baseline.
- **Dipende da:** —. **Stima:** S.

### F2-T05 — Baseline changelog per i tre servizi
- **Attività:** changeset baseline per ogni servizio: solo meta-tabelle tecniche necessarie subito (es. tabella `schema_version` marker se scelta, tabelle Quartz non ora, audit rimandato al vertical slice che la introduce); nessun dato seed di dominio; eventualmente tabella tecnica `outbox_event`? **No**: l'outbox va attivata solo con consumer approvato — rimanda ai vertical slice/decisione §3.3.
- **Criteri di accettazione:** `Liquibase update` da database vuoto crea la baseline per ogni schema; `update` è idempotente su re-run; lock Liquibase gestito (nessun lock sporco nel flusso locale).
- **Dipende da:** F2-T02. **Stima:** M.

### F2-T06 — Test di migrazione automatici
- **Attività:** test di integrazione con Testcontainers PostgreSQL: (a) migrate da zero → schema atteso; (b) migrazione N→N+1 con un changeset di prova aggiunto e poi rimosso (verifica automatica della coesistenza rollout, allineata a F2-T04); (c) `liquibase validate` in `verify` per i tre servizi.
- **Criteri di accettazione:** i test girano in `./mvnw verify` senza Docker/Colima? (richiede runtime container locale, documentato nel README F1); falliscono rumorosamente su drift; nessuna credenziale nei test.
- **Dipende da:** F2-T05. **Stima:** M.

### F2-T07 — Fitness complessiva della fase dati
- **Attività:** verificare e documentare: naming coerente con F2-T01; schemi vuoti ma integri dopo baseline; health/readiness; note operative per il primo deploy manuale (ordine: migrazione → avvio servizi; rollback manuale = ripristino backup DBA).
- **Criteri di accettazione:** checklist di bootstrap ambiente scritta in `docs/` (assumendo Kubernetes namespace `tutor`, migrazione eseguita come init-container/job manuale); nessuna automazione di deploy introdotta.
- **Dipende da:** F2-T03, F2-T05, F2-T06. **Stima:** S.

## Definition of Done dello sprint

1. F2-T01 … F2-T07 completati; scelte fisiche scritte e confermate dai DBA.
2. Migrazione zero→baseline automatizzata e verde in `verify` per i tre servizi.
3. Nessun changeset condiviso tra servizi; strategia expand/contract documentata e applicata.
4. Readiness non verde con DB irraggiungibile; verde con DB ok.
5. README aggiornato: bootstrap dati locale e in Kubernetes (manuale).

## Rischi e note

- Latenza DBA su F2-T01: se non chiudere entro metà sprint, procedere con una convenzione provvisoria *scritta e marcata provvisoria*, da confermare prima del primo deploy (mai prima della produzione).
- Liquibase non garantisce rollback automatici: il piano di ripristino è backup/restore del DBA; non introdurre logiche di "undo" speculative.
- Nessuna outbox/inbox nella baseline: l'attivazione è subordinata a consumer approvato e checklist (§3.3) — non anticiparla qui.
