# Sprint F1 — Repository, build, ambiente locale, immagini

**Obiettivo:** avere il repository applicativo strutturato secondo la suddivisione approvata, una build riproducibile (backend + frontend), un ambiente di sviluppo locale completo (PostgreSQL + Keycloak dev-only) e quattro immagini costruibili in locale.

**Durata proposta:** 2 settimane. **Design di riferimento:** §2 (stack e vincoli), §3.1–§3.2 (confini e routing per prefisso), §9 step 1.

**In scope:** struttura repository, toolchain, build/test locali, ambiente di sviluppo locale via Dev Services, Dockerfile, quality gate locale, smoke locale.
**Fuori scope:** persistenza/Liquibase (→ F2), OIDC (→ F3), deploy/CD (rinviati per vincolo §2), API di dominio (vertical slice successivi), CI remota con deploy (non autorizzata).

---

### F1-T01 — Struttura dei repository applicativi
- **Attività:** applicare la decisione raccolta (1 dicembre 2026): creare quattro repository dedicati (`axon-catalog`, `axon-release`, `axon-integrations`, `axon-web`), collegati come **git submodule** al repository ombrello `francescomuia/axon` (stesso pattern di `axon-poc`). Questo repository resta sede di design, sprint e orchestrazione locale.
- **Confini:** responsabilità di servizio come da §3.1 del design; nessun servizio accede ai dati di un altro; comunicazione solo via API (sincrona) o eventi (asincrona) secondo §3.
- **Decisione raccolta (1 dicembre 2026):** `axon-common` pubblicato su GitHub Packages Maven e consumato come dipendenza versionata (vedi F3-T05); configurare `~/.m2/settings.xml` con `read:packages` per lo sviluppo locale, mai nei repository.
- **Criteri di accettazione:** repository creati con permessi coerenti (push limitato al team); decisione registrata nel registro (§10, T-22); confini e mappa dei quattro repository documentati nel README di radice.
- **Dipende da:** —. **Stima:** S.

### F1-T02 — Scaffolding dei quattro repository e collegamento submodule
- **Attività:** in ciascun repository dedicato: progetto Quarkus con wrapper commitato (`mvnw`) per i tre servizi; `axon-web` come progetto Angular; `.gitignore` (target/, node_modules/, dist/, `.env`), `.editorconfig`, README con quickstart. Nel repository ombrello `axon`: aggiungere i quattro come submodule; `README.md` di radice con mappa dei submodule e comandi (`git submodule update --init --recursive`); `scripts/verify.sh` che itera i submodule ed esegue `./mvnw verify` per i servizi backend e `npm ci && npm run build && npm run lint` per il web.
- **Criteri di accettazione:** clone ricorsivo pulito da macchina nuova + `scripts/verify.sh` verde; i puntatori submodule nell'ombrello sono impegnati al commit di ogni repo; nessun file generato versionato.
- **Dipende da:** F1-T01. **Stima:** M.

### F1-T03 — Baseline toolchain e versioni
- **Attività:** fissare le baseline (decisione raccolta 1 dicembre 2026): Java 21 LTS, Node 22 LTS, Quarkus ultima versione stabile/LTS verificata con i sistemisti (il 4.0.1 del PoC **non** è baseline), Maven wrapper (ultima stabile). Registrare le versioni in un file di toolchain (`maven-enforcer-plugin` per Java/Maven, `engines` in `package.json`, prerequisito nel README).
- **Criteri di accettazione:** versioni diverse dalle baseline fanno fallire la build con messaggio chiaro; le scelte sono annotate nel README come decisione raccolta.
- **Dipende da:** —. **Stima:** S.

### F1-T04 — Build e test locale documentato
- **Attività:** documentare nel README i comandi di build/test/lint per ogni componente; script `scripts/verify.sh` che esegue `./mvnw verify` + build/lint frontend.
- **Criteri di accettazione:** un secondo sviluppatore esegue la build da pulito seguendo solo il README; lint Angular e check Java passano.
- **Dipende da:** F1-T02, F1-T03. **Stima:** S.

### F1-T05 — Ambiente di sviluppo locale (Quarkus Dev Services, opzione primaria)
- **Attività (decisione raccolta 1 dicembre 2026):** nessuno strumento di orchestrazione locale da mantenere: usare i **Dev Services** di Quarkus, che avviano i container automaticamente in `quarkus:dev` e in `@QuarkusTest` (Testcontainers sotto il cofano):
  - **PostgreSQL:** datasource non configurata in profilo `dev` → Quarkus avvia un container PostgreSQL effimero per servizio (coerente con l'isolamento per schema/servizio, F2); in test lo stesso accade per le suite `@QuarkusTest`.
  - **Keycloak:** Dev Service OIDC con `quarkus.keycloak.devservices.shared=true` e import del realm da file (`quarkus.keycloak.devservices.realm-path=<file realm JSON>`), così i tre servizi e la web locale condividono lo stesso emittente; credenziali e utenti dev-only documentati (F3-T01). **Da verificare alla versione di Quarkus scelta (F1-T03):** esatta sintassi `shared`/`realm-path`, porta stabile in modalità shared, dimensionamento del token.
  - **SMTP:** Dev Service del mailer (Mailpit) per l'invio in locale/test, con eventuale in-app notification come osservatore (nessuna dipendenza da SMTP aziendale in dev).
  - Documentare `quarkus.devservices.enabled=false` per chi preferisce un'istanza propria; documentare il **fallback compose** (PostgreSQL + Keycloak dev-only) e quando usarlo (solo se la verifica shared Keycloak fallisce alla versione scelta).
- **Vincolo:** credenziali di sviluppo chiaramente etichettate "dev-only, non usare altrove"; nessun segreto reale; le verifiche live restano nell'ambiente applicativo (§2).
- **Criteri di accettazione:** da clone ricorsivo, `./mvnw quarkus:dev` per ciascun servizio avvia automaticamente DB e dipendenze senza passaggi manuali; la web Angular in locale si autentica contro lo stesso Keycloak dei backend; nessun file di ambiente reale necessario; il README spiega la modalità shared, il reset dei dati e il fallback.
- **Dipende da:** F1-T02. **Stima:** S.

### F1-T06 — Adapter simulati per sviluppo e test
- **Attività:** predisporre gli adapter simulati (o il profilo `dev` che li attiva) per GitLab (tag/progetti), Jira (validazione JQL, ricerca, SMTP in invio) coerenti con i confini di §3.1 (integrazioni separate dal dominio, sostituibili); nessun adapter simulato deve effettuare chiamate di rete reali.
- **Criteri di accettazione:** in profilo `dev` i servizi non richiedono Jira/GitLab/SMTP raggiungibili; i test usano adapter mock senza rete; il profilo `prod` fallisce in modo esplicito se i riferimenti esterni mancano (fail-fast, non fallback silenzioso).
- **Dipende da:** F1-T02. **Stima:** M.

### F1-T07 — Immagini container per i quattro artefatti
- **Attività:** Dockerfile per ogni servizio Quarkus (decisione raccolta: modalità JVM iniziale, con `ubi-minimal`/equivalente, utente non-root, health check via `curl` su endpoint di health; modalità native valutata in seguito con i sistemisti); Dockerfile multi-stage per Angular → build statica servita da nginx (configurazione SPA fallback); tag immagine coerente col commit; `.dockerignore`.
- **Criteri di accettazione:** `podman build` produce quattro immagini da sorgente pulito; i container si avviano e superano gli health check; nessun segreto in layer né in variabili `ENV` statiche nel Dockerfile; `.env.example` non viene copiato in immagine.
- **Dipende da:** F1-T02, F1-T05. **Stima:** M.

### F1-T08 — Smoke end-to-end locale
- **Attività:** script `scripts/dev-smoke.sh`: avvio dei tre servizi in dev mode (`./mvnw quarkus:dev`, Dev Services attivi) → verifica `/q/health` (o path health scelto) → verifica web app raggiungibile su `http://localhost:4200` (Angular dev server con proxy verso i backend locali) oppure dalla immagine nginx su porta documentata.
- **Criteri di accettazione:** smoke verde su macchina pulita seguendo il README; output comprensibile con hint in caso di errore; nessuna chiamata a host esterni.
- **Dipende da:** F1-T05, F1-T07. **Stima:** M.

### F1-T09 — Quality gate locale (nessun deploy)
- **Attività:** lint/format check (es. `google-java-format` o checkstyle; `eslint` per Angular) eseguibili via `./mvnw verify` e `npm run lint`; `git diff --check` nel flusso di review; documentare nel README che CI remota di sola verifica (build+test) è ammessa, **nessun deploy automatico** (vincolo §2: primo deploy manuale, CD rinviata).
- **Criteri di accettazione:** le verifiche girano localmente con un comando; un README checklist "prima del push" è presente; nessuna automazione di deploy viene introdotta.
- **Dipende da:** F1-T02, F1-T04. **Stima:** S.

## Definition of Done dello sprint

1. F1-T01 … F1-T09 completati e verificabili da un collega non coinvolto (handover pulito).
2. `./mvnw verify` e build/lint Angular verdi da clone pulito.
3. Quattro immagini costruibili e avviabili in locale con health check.
4. Ambiente di sviluppo locale riproducibile via Dev Services (PostgreSQL per servizio, Keycloak shared con realm importato, SMTP Mailpit).
5. README di radice completo (quickstart, comandi, mappa dei servizi, confini §3.1, nessuna CD).

## Rischi e note

- Versione Quarkus di produzione da confermare con i sistemisti prima del primo deploy (F1-T03).
- Orchestrazione submodule: tenere i puntatori allineati tra i quattro repo dedicati e l'ombrello; `scripts/verify.sh` deve funzionare da clone ricorsivo; fissare la convenzione di aggiornamento dei submodule (proposta: puntatore aggiornato a ogni tag/release applicativa).
- Dev Services: il comportamento shared/realm-import di Keycloak varia tra versioni di Quarkus — la verifica di F1-T03 è un prerequisito reale di F1-T05 e F3; in caso di esito negativo si attiva il fallback compose (documentato), non "aggiustamenti" ad-hoc.
- Le credenziali di sviluppo in `.env.example` devono restare etichettate dev-only; qualsiasi valore reale in repo blocca il merge (vincolo §1).
