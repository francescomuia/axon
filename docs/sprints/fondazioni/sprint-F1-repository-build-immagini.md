# Sprint F1 — Repository, build, ambiente locale, immagini

**Obiettivo:** avere il repository applicativo strutturato secondo la suddivisione approvata, una build riproducibile (backend + frontend), un ambiente di sviluppo locale via Quarkus Dev Services e quattro immagini costruibili in locale.

**Durata proposta:** 2 settimane. **Design di riferimento:** §2 (stack e vincoli), §3.1–§3.2 (confini e routing per prefisso), §9 step 1. **Decisioni raccolte:** T-22…T-28 (§10 del design).

**In scope:** struttura repository, toolchain, build/test locali, ambiente di sviluppo locale via Dev Services, Dockerfile, quality gate locale, smoke locale.
**Fuori scope:** persistenza/Liquibase (→ F2), OIDC (→ F3), deploy/CD (rinviati per vincolo §2), API di dominio (vertical slice successivi).

Convenzione: ogni task elenca **Sotto-task** in ordine consigliato; gli id `Fn-Tmm.s` sono riferibili nelle PR. I frammenti di configurazione sono indicativi; la sintassi delle proprietà Dev Services è stata verificata alla baseline 4.0.1 (vedi `docs/toolchain.md`, F1-T03.4). Le proprietà non ancora provate sulla baseline sono segnalate come *[verify]*.

---

### F1-T01 — Struttura dei repository applicativi
- **F1-T01.1** Decidere nomi e proprietà dei quattro repository su GitHub: proposta `francescomuia/axon-catalog`, `axon-release`, `axon-integrations`, `axon-web`; visibilità privato; default branch `main`; nessun template.
- **F1-T01.2** Creare i quattro repository (es. `gh repo create francescomuia/axon-catalog --private --confirm` ×4) e impostare i permessi collaboratore (solo team coinvolto; niente accessi pubblici).
- **F1-T01.3** Nel repository ombrello `axon`: aggiungere i quattro come submodule (`git submodule add <url> axon-catalog` ecc.), commitare `.gitmodules`.
- **F1-T01.4** Convenzione puntatori submodule: allineare i puntatori a ogni tag di release applicativa (proposta); documentare nel README di radice: clone ricorsivo (`git submodule update --init --recursive`), aggiornamento puntatori dopo merge di release.
- **F1-T01.5** Registrare nel README di radice la mappa dei quattro repository e i confini dei servizi (§3.1: un dominio per servizio, nessun accesso diretto ai dati altrui).
- **Dipende da:** —. **Stima:** S.

### F1-T02 — Scaffolding dei quattro repository e collegamento submodule
- **F1-T02.1** In ciascun backend repo (`axon-catalog`, `axon-release`, `axon-integrations`): scaffolding Quarkus con Maven plugin alla versione pinned (F1-T03): `mvn io.quarkus.platform:quarkus-maven-plugin:<ver>:create -DprojectGroupId=it.fmuiapps.axon -DprojectArtifactId=axon-<nome>`; mantenere il wrapper generato.
  Dipendenze iniziali (nomi anchor alla piattaforma Quarkus pinned): REST, JDBC PostgreSQL, JDBC Liquibase, OIDC, SmallRye Health, Logging JSON; test: JUnit5, RestAssured, Testcontainers-PostgreSQL. *[verify nomi esatti]*
- **F1-T02.2** In `axon-web`: scaffold con Angular 22 (decisione T-29) — `npx @angular/cli@^22 new axon-web --routing --style=scss --ssr=false --skip-git=false` (o CLI installata `^22.3.0`); pin delle versioni `@angular/*`/`@angular/cli` a `^22.3.0` nel `package.json`; verificare `npm run build` e `npm test` (placeholder passano).
- **F1-T02.3** In ciascun repo: `.gitignore` adeguato (Java: `target/`, `.idea/`, `.env`; Angular: `node_modules/`, `dist/`, `.angular/`), `.editorconfig`, README di servizio con quickstart e confine del servizio (§3.1).
- **F1-T02.4** Nel repository ombrello: `scripts/verify.sh` che itera i submodule — per i tre backend `./mvnw -q verify`, per `axon-web` `npm ci && npm run build && npm run lint`; exit code aggregato con riepilogo per repo.
- **F1-T02.5** Cross-check da macchina pulita: `git clone --recursive`; `scripts/verify.sh` verde; nessun artefatto/generato versionato (`git status` pulito dopo build).
- **F1-T02.6** Fissare il `distributionManagement` di `axon-common` per GitHub Packages (decisione T-25) solo nel repo libreria; i tre servizi lo consumeranno da F3-T05 — qui solo documentare nel README ombrello come configurare `~/.m2/settings.xml` con `read:packages` (mai nel repo).
- **Dipende da:** F1-T01. **Stima:** M.

### F1-T03 — Baseline toolchain e versioni
- **F1-T03.1** [x] `docs/toolchain.md` registra la baseline (1 dicembre 2026): Java 21 LTS, Node **22 LTS ≥ 22.22.3**, Angular **22.3.x**, **Quarkus 4.0.1 (baseline pinned del progetto, decisione raccolta 1 dicembre 2026)**, Maven wrapper **3.9.x**, npm ≥ 10; immagine Dev Services PostgreSQL `postgres:18`; esito verifica Dev Services in `docs/toolchain.md`.
- **F1-T03.2** `maven-enforcer-plugin` in ciascun backend: `requireJavaVersion` = 21, `requireMavenVersion` ≥ 3.9; in `axon-web/package.json`: `engines: { node: "^22.22.3 || ^24.15.0", npm: ">=10" }`; `.nvmrc`/`.node-version` = `22` (installazioni fresche risolvono a ≥ 22.22.3; annotare la versione patch esatta al primo scaffold).
- **F1-T03.3** Import BOM Quarkus pinned in tutti e tre i backend (`quarkus-bom` o platform properties); stessa versione ovunque.
- **F1-T03.4 — Eseguito (1 dicembre 2026)** Esito annotato in `docs/toolchain.md`:
  1. PostgreSQL Dev Services: immagine confermata **`postgres:18`** (datasource senza URL in `%dev`/`%test`).
  2. Proprietà Keycloak Dev Services verificate alla baseline 4.0.1: `shared` (**default `true`, solo dev mode**, riuso via label `quarkus-dev-service-keycloak`, `service-name` default `keycloak`), `realm-path` (lista; il primo valore inizializza il tenant di default), `realm-name` (da impostare sempre), `port` (random di default → fissare `8180` in dev se serve stabile), `access-token-lifespan` (default `10M`; con realm file usare quello del JSON), `image-name` default `quay.io/keycloak/keycloak:26.8.2`, `create-realm`/`create-client` (`true` di default solo in assenza di realm file), `disable-https` disponibile in dev.
  3. **Modalità shared adeguata** → niente compose; il fallback compose resta solo documentato (F1-T05.7); re-verifica al prossimo bump di Quarkus.
- **F1-T03.5** Elencare i prerequisiti macchina nel README: container runtime locale (Podman o Docker, compatibile con quarkus devservices/testcontainers), Java 21, Node 22, memoria minima consigliata.
- **Dipende da:** —. **Stima:** S.

### F1-T04 — Build e test locale documentato
- **F1-T04.1** Sezione "Build & test" nel README di radice: per ciascun repo il comando di build, test, lint; aspettative (tempo indicativo); mappa delle porte di sviluppo (proposta: catalog 8080, release 8081, integrations 8082, web 4200) — verificare che non collidano col PoC.
- **F1-T04.2** Errori comuni in troubleshooting: porta in uso, container runtime non raggiungibile, `~/.m2/settings.xml` mancante per `read:packages`, Node version errata (nvm mismatch).
- **F1-T04.3** Handover: un collega (o l'implementatore) esegue la build da clone pulito seguendo solo il README; ogni frizione scoperta → fix di documentazione nello stesso PR.
- **Dipende da:** F1-T02, F1-T03. **Stima:** S.

### F1-T05 — Ambiente di sviluppo locale (Quarkus Dev Services, opzione primaria)
- **F1-T05.1** In ciascun backend repo: `application.properties` **senza** `quarkus.datasource.jdbc.url` per `%dev` e `%test` (il default Dev Services attiva il container). Opzionale esplicito: `quarkus.datasource.devservices.db-name=axon_<servizio>` se supportato dalla versione pinned — altrimenti accettare il default e documentarlo. *[verify]*
- **F1-T05.2** Verificare che `./mvnw quarkus:dev` e i `@QuarkusTest` avviino/fermino il container PostgreSQL da soli; documentare nel README di servizio: reset dati = riavvio con recreate (procedura esatta verificata alla versione pinned: flag devservices / rimozione container / volume). *[verify]*
- **F1-T05.3** Creare `src/main/resources/dev/realm-axon.json` (importato dal Dev Service Keycloak): realm `axon`; ruoli `DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN` (realm roles); client pubblico `axon-web-dev` (Auth Code + PKCE S256, `redirectUris: ["http://localhost:4200/*"]`, `webOrigins: ["http://localhost:4200"]`, `standardFlowEnabled: true`, audience mapper `axon-api` via protocol mapper); client confidential `axon-m2m-dev` (service accounts, audience `axon-integrations-api` via mapper); utenti dev-only `dev-developer`, `dev-team-leader`, `dev-admin` con password dev-only documentate nel README di servizio come **non-produzione**.
- **F1-T05.4** In `%dev` di ciascun backend: `quarkus.oidc.auth-server-url` lasciata al Dev Service (auto-config) oppure esplicita in modalità shared; proprietà confermate in F1-T03.4 (matrice in `docs/toolchain.md`): `quarkus.keycloak.devservices.shared=true` (default, dev-only, label `quarkus-dev-service-keycloak`), `quarkus.keycloak.devservices.realm-path=src/main/resources/dev/realm-axon.json`, `quarkus.keycloak.devservices.realm-name=axon` (sempre), `quarkus.keycloak.devservices.port=8180` (porta stabile per il browser, collision-free).
- **F1-T05.5** Dipendenza `quarkus-mailer` in `axon-integrations` (placeholder Mailer in F1, uso reale in §6.4); in `%dev` il Dev Service Mailpit avvia automaticamente; annotare nel README l'URL della UI Mailpit (porta *[verify]*, default esplorato da quarkus). Nessuna dipendenza da SMTP aziendale in dev.
- **F1-T05.6** Comando di disattivazione documentato: `quarkus.devservices.enabled=false` (o per-estensione, es. `quarkus.datasource.devservices.enabled`) per chi usa un'istanza propria.
- **F1-T05.7** Fallback compose: se la verifica di F1-T03.4 è negativa, **creare** `compose.yaml` nell'ombrello (PostgreSQL per servizio + Keycloak con `realm-axon.json` montato) e documentarlo come fallback; nessuna "variante ibrida" ad-hoc.
- **F1-T05.8** Aggiornare il README di radice: sezione "Ambiente locale" completa (avvio, porte, reset, devservices=false, fallback).
- **Dipende da:** F1-T02, F1-T03. **Stima:** M.

### F1-T06 — Adapter simulati per sviluppo e test
- **F1-T06.1** In `axon-integrations`: definire le porte SPI `GitLabPort` (lettura progetti/tag), `JiraPort` (validazione JQL, ricerca), `MailPort` (invio) come interfacce del dominio. Gli adapter HTTP possono chiamare WireMock in locale; nessuna attivazione dei flussi live subordinati a T-08/T-16 prima dei rispettivi gate.
- **F1-T06.2** Profili `dev`/`test`: implementare gli adapter HTTP delle porte GitLab e Jira e configurarli per chiamare WireMock locale, senza richiedere stub Java separati. Predisporre fixture deterministiche: GitLab progetti/tag fittizi (2–3 progetti); Jira validazione JQL valida, invalida e non disponibile e ricerca incident vuota o con fixture. Selezionare scenari tramite mapping/configurazione di test documentati e ripetibili, anche per esercitare la UI; errori e liste vuote devono restare distinti. Usare solo credenziali fittizie, nessuna rete esterna o fallback live. `MailPort` in dev → Quarkus Mailer/Mailpit (invio reale locale). Verificare l’avvio di WireMock, l’iniezione degli adapter nei profili dev/test e i casi delle tre porte; un mapping da solo non realizza l’adapter.
- **F1-T06.3** Profilo `prod`: all'avvio verificare le configurazioni obbligatorie (endpoint GitLab/Jira/SMTP + credenziali via env/Secret); se mancanti → **errore esplicito di avvio** (fail-fast), nessun fallback silenzioso a WireMock o mock. Non attivare i flussi subordinati ai gate T-08/T-16 finché non sono superati.
- **F1-T06.4** Test: nessun accesso a rete esterna; usare WireMock per simulare le API upstream GitLab e Jira e testare gli adapter HTTP. Coprire tag, progetti se usati, paginazione, codifica path, validazione JQL, ricerca incident, autenticazione fittizia ed errori; endpoint e criteri in [`docs/wiremock-gitlab.md`](../../wiremock-gitlab.md) e [`docs/wiremock-jira.md`](../../wiremock-jira.md). Documentare avvio, selezione scenari, fixture e matrice adapter per profilo nel README di `axon-integrations`. I test simulati non superano T-08/T-16; nessun fallback a mock in `prod`.
- **F1-T06.5** Il token tecnico Jira in dev: **non** configurare token reali; il flusso token tecnico (§5.9) si testa in ambiente applicativo (constraint §2).
- **Dipende da:** F1-T02. **Stima:** M.

### F1-T07 — Immagini container per i quattro artefatti
- **F1-T07.1** Backend Dockerfile per servizio (esempio per `axon-catalog`): stage build `maven:3.9-eclipse-temurin-21` (o versione pinned) con cache `dependency:go-offline`; stage runtime `eclipse-temurin:21-jre` (proposta) con utente non-root `1001`; copia di `target/quarkus-app/` (fast-jar) e `target/quarkus-app/lib`, config `ENV JAVA_OPTS_APPEND="-Dquarkus.http.host=0.0.0.0"`; `EXPOSE 8080`; `HEALTHCHECK` curl su `/q/health/ready` (install `curl` minimal nel runtime).
- **F1-T07.2** `.dockerignore` in ciascun backend: `target/`, `.git/`, `.env*`, `*.md` opzionale.
- **F1-T07.3** `axon-web` multi-stage: `node:22` build (tag specifico ≥ 22.22.3 alla data della build, es. `node:22.22.3-alpine` o equivalente) (`npm ci && npm run build`) → runtime `nginxinc/nginx-unprivileged:alpine` (proposta; coerente col vincolo non-root); config nginx SPA fallback (`try_files $uri $uri/ /index.html`); `EXPOSE 8080` (image unprivileged usa 8080).
- **F1-T07.4** Tagging: `<repo>:<git-sha>` locale; documentare il flusso di build manuale (comandi `podman build` per i quattro) in `docs/immagini.md` (proposta) o README.
- **F1-T07.5** Verifica end-to-end locale: avviare i quattro container, verificare `quarkus.http.host=0.0.0.0` raggiungibile, healthcheck verdi, nessun segreto in layer (`podman history`/ispezione env).
- **Dipende da:** F1-T02, F1-T05. **Stima:** M.

### F1-T08 — Smoke end-to-end locale
- **F1-T08.1** `scripts/dev-smoke.sh`: check prerequisiti (java/node/container runtime + `git submodule status`); avvio dei tre servizi in background (`./mvnw quarkus:dev` per repo) o, se già avviati, solo verifica; attesa attiva su `http://localhost:8080/q/health/ready`, `:8081`, `:8082` con timeout 120 s; poi `curl -fsS http://localhost:4200` atteso 200; output riepilogativo; trap di cleanup dei processi lanciati.
- **F1-T08.2** Distinzione tra verifica "servizi partiti" e "check semantici" (401 senza token, ecc. — quelli in F3-T08).
- **F1-T08.3** Esecuzione su macchina pulita seguendo il README; correzioni di documentazione prima della chiusura sprint.
- **Dipende da:** F1-T05, F1-T07. **Stima:** M.

### F1-T09 — Quality gate locale (nessun deploy)
- **F1-T09.1** Formatter/linter Java: `fmt-maven-plugin` (google-java-format, proposta) o checkstyle in `validate` di ogni backend; fallimento = build rossa in `verify`.
- **F1-T09.2** Angular: lint già scaffoldato (`ng lint` dopo `ng add @angular-eslint/schematics` se non presente); `npm run lint` in `verify.sh`.
- **F1-T09.3** Specifica "prima del push" nel README: `git diff --check`; `scripts/verify.sh`; nessun segreto (review visuale + euristica `grep -nE '(password|secret|token|api[_-]?key)\s*[:=]'` sui sorgenti con whitelist dei placeholder `dev-only`).
- **F1-T09.4** Annotare esplicitamente: nessuna CI remota ora; se in futuro servirà CI di sola verifica (build+test), decisione separata con sistemisti; **mai** deploy automatico dal repository (vincolo §2).
- **Dipende da:** F1-T02, F1-T04. **Stima:** S.

## Definition of Done dello sprint

1. F1-T01…F1-T09 completi; handover verificabile da un collega non coinvolto.
2. `scripts/verify.sh` verde da clone ricorsivo pulito.
3. Quattro immagini costruibili e avviabili in locale con health check.
4. Ambiente Dev Services riproducibile (PostgreSQL per servizio, Keycloak shared con realm importato, Mailpit).
5. README ombrello completo (quickstart, comandi, mappa submodule, confini §3.1, nessuna CD).

## Rischi e note

- Baseline Quarkus 4.0.1 confermata (1 dicembre 2026); qualsiasi bump richiede una nuova decisione raccolta (nessun cambio silenzioso al primo deploy).
- Dev Services: il comportamento shared/realm-import di Keycloak varia tra versioni — F1-T03.4 è un gate; esito negativo ⇒ fallback compose (F1-T05.7), non soluzioni ad-hoc.
- Orchestrazione submodule: puntatori allineati tra i quattro repo e l'ombrello; `scripts/verify.sh` deve funzionare da clone ricorsivo; convenzione proposta: puntatore aggiornato a ogni tag/release applicativa.
- Le credenziali di sviluppo in realm-axon.json/`.env.example` devono restare etichettate dev-only; valore reale in repo ⇒ blocco merge (vincolo §1).
