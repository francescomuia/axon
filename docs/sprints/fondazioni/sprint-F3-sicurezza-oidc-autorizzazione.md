# Sprint F3 — Sicurezza OIDC e autorizzazione

**Obiettivo:** Angular autenticato end-to-end con Authorization Code + PKCE verso Keycloak (realm `axon`); i tre backend validano i token (firma, issuer, audience, scadenza) e applicano l'autorizzazione lato server sui ruoli applicativi `DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN`; errori RFC 9457 con `correlationId`; nessuna dispersione di token nei log.

**Durata proposta:** 2 settimane. **Design di riferimento:** §2 (ruoli e Keycloak), §5.1/§5.8 (convenzioni API e Problem Details), §6, T-17…T-28.

**In scope:** realm dev-only, Angular OIDC, validazione backend (audience inclusa), ruoli, autorizzazione server-side, Problem Details comuni, logging sicuro, test di sicurezza, handover.
**Fuori scope:** membership scoped per macro-app (vertical slice catalogo/membership), 3LO Jira e callback GitLab (gate T-08/T-16), Admin API per gestione gruppi (vertical slice catalogo), M2M di produzione (collaudo per-direzione resta con T-20), Ingress/CORS target (sistemisti, T-01).

Convenzione sotto-task: id `F3-Tmm.s`, ordine consigliato; *[verify]* = sintassi esatta da confermare alla versione pinned (Quarkus / libreria OIDC Angular).

---

### F3-T01 — Realm `axon` di sviluppo locale (importato dal Dev Service)
- **F3-T01.1** Realm dev: mantenere la copia di riferimento nell'ombrello in [`docs/dev/realm-axon.json`](../../dev/realm-axon.json), copiarla identica in `src/main/resources/dev/realm-axon.json` nei tre servizi e mantenere il `realm-path` locale a ciascun servizio. Scelta e procedura di sincronizzazione sono documentate in [`docs/dev/README.md`](../../dev/README.md).
- **F3-T01.2** Contenuto del realm di sviluppo: realm `axon`; `accessTokenLifespan` ridotto (proposta: 120 s) per testare refresh; ruoli realm `DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN`; client `axon-web-dev` (public, `standardFlowEnabled`, PKCE S256, redirect `http://localhost:4200/*`, web origins `http://localhost:4200`, protocol mapper **audience** `axon-api`, eventuale unmanaged attribute verification); client `axon-m2m-dev` (confidential, service accounts abilitati, mapper audience `axon-integrations-api`); utenti `dev-developer`, `dev-team-leader`, `dev-admin` con password dev-only (es. `dev-only-<ruolo>-password`, documentate nel README di servizio come **non-produzione**).
- **F3-T01.3** Verificare in modalità shared del Dev Service Keycloak (F1-T05.4): i tre servizi partono e validano token dello stesso emittente; un token ottenuto via `curl` sul token endpoint dev (grant password o device code, solo dev) apre le API su tutti e tre.
- **F3-T01.4** README di servizio sezione "Realm di sviluppo": come cambiare credenziali (edit `realm-axon.json` + restart), come aggiungere utenti/ruoli, come resettare (restart del container Dev Service), divieto assoluto di promuovere questo realm oltre l'uso locale.
- **Dipende da:** F1-T05. **Stima:** M.

### F3-T02 — Angular: OIDC Authorization Code + PKCE

**Modalità frontend concordate:** `npm start` avvia per default la modalità
mock, con API Axon simulate tramite MSW e sessione utente simulata, senza
Keycloak o backend. Un comando esplicito distinto avvia la modalità integrata
locale con Keycloak e backend reali; la produzione usa solo implementazioni
reali. La simulazione non riproduce il protocollo OIDC e non sostituisce prove
di sicurezza o end-to-end. Il service worker MSW è dedicato alle API mock: non
è un iframe di autenticazione e non deve intercettare richieste OIDC né gestire
credenziali o token reali.

- **F3-T02.1** Modalità mock, integrata e produzione: `npm start` mock, comando dedicato per l'integrata. La configurazione iniziale con `angular-oauth2-oidc` è implementata; **è da sostituire** con `angular-auth-oidc-client` come candidata, previa verifica delle API della versione scelta e senza ritenere già completata l'integrazione. Conservare le impostazioni funzionali per l'integrata locale: issuer `http://localhost:8180/realms/axon`, client `axon-web-dev`, redirect `window.location.origin + '/'`, scope `openid profile email`, Authorization Code + PKCE e logging senza dati sensibili. In produzione issuer previsto `https://auth.axon.fmuiapps.com/realms/axon`, client `axon-web` e HTTPS obbligatorio; provisioning e valori effettivi restano da confermare. Nessun client secret nel browser.
- **F3-T02.2** Storage OIDC: access token, ID token e refresh token **solo in memoria**, senza memorizzare token o dati della transazione OIDC in `localStorage` né usare iframe nascosti. Per il redirect authorization code + PKCE è ammesso `sessionStorage` esclusivamente per dati temporanei strettamente necessari alla transazione, mai token; definire e verificare le chiavi effettive per la libreria e versione scelte. Rimuovere i dati temporanei dopo callback riuscito o fallito e gestire transazioni abbandonate. Il [PoC isolato](../../../experiments/oidc-storage-poc/README.md) con `angular-auth-oidc-client` 22.0.3 ha ricevuto conferma dall'utente per login, pulizia, perdita della sessione al reload, refresh senza iframe, assenza di token negli storage/cookie della SPA e rifiuto della firma con JWKS fittizia; non è un componente approvato per produzione. Parte storage accettata e conclusa su decisione dell’utente; evidenze e limiti nel [riepilogo](../../handover/F3-T02-verifica-storage.md). La rotazione è rinviata alla riprogettazione e verifica di T02.3. I cookie propri di Keycloak non sono token della SPA.
  - **Avanzamento integrazione:** su `axon-web` `19344881ce46081ad32b96f32bfad65a15607f7d`, l'utente conferma 58 test, lint e build produzione/integrated. Con Keycloak locale: login e pulizia URL, token assenti dagli storage e cookie SPA, perdita della sessione al reload, nuovo login e sessione non autenticata dopo scadenza. Callback di errore e transazione abbandonata simulati nel browser: stato non autenticato/errore e pulizia verificati. Con scrittura della transazione su `sessionStorage` simulata in errore: nessuna navigazione, errore avvio login, nessuna chiave in `localStorage` o dati sensibili in console; metodo ripristinato. JWKS sostituita localmente nel browser: login rifiutato, ripristinando la risposta login riuscito. Due schede indipendenti con login già avviati: la seconda ha completato automaticamente dopo la prima; entrambe autenticate, URL e transazioni ripuliti, verifica sessione e richiesta token osservate. La causa del completamento automatico non è accertata. Sono prove circoscritte, non coprono tutti gli errori storage, le interazioni tra schede o i log possibili.
  - **Vincoli residui:** la candidata usa temporaneamente `silentRenew: false`; alla scadenza occorre un nuovo login. Rinnovo e rotazione senza iframe, inclusi gli errori asincroni e la revoca, vanno riprogettati e verificati in T02.3; la disattivazione non è una decisione definitiva approvata. I consumer devono usare la facciata, non le API OIDC grezze; un controllo ESLint limita gli import diretti ma non impone un isolamento runtime. La parte storage di T02.2 è conclusa su decisione dell’utente; il deploy rimane bloccato.
- **F3-T02.3** Refresh: riprogettare e verificare prima l’attivazione sicura del refresh automatico in background della libreria, inclusi revoca e gestione degli errori, e testarlo (token dev a 120 s ⇒ entro un paio di minuti il refresh deve rinnovarlo senza interazione); disattivare silent-refresh via iframe se l'opzione confliggesse col vincolo "no iframe" (T-19) — documentare la configurazione risultante.
  - **Stato: aperto, deploy bloccato.** `silentRenew:false`; refresh sperimentale off in default app. Policy approvate: coordinatore applicativo, niente retry su errore/risposta ambigua, `expires_in` finita e >0 a login/rinnovo, incertezza clock → negare sessione; soglia `durata - min(20%, 30s)`, tolleranza 5s, durata <30s senza refresh automatico.
  - La candidata no-retry intercetta i retry interni della libreria sia sul POST refresh sia sul GET discovery (`retry(2)`); test con OIDC library reale e backend controllato, storage/teardown e durata già caratterizzati. L’utente ha pushato `axon-web` `9677bad82902c8ca96d77c9a049bf30b68c071d4` e riferisce controlli verdi. Le prove browser precedenti comprendono 2 rinnovi HTTP 200 su candidata più vecchia e una prova di errore rete/token selettiva con esito atteso; il precedente Offline globale ha fallito prima del token POST (discovery GET). Non attribuire la prova browser della nuova guardia discovery senza conferma esplicita.
  - **Residuo per chiudere:** prova browser sulla candidata discovery aggiornata (un solo GET discovery nel caso offline, nessun POST refresh né ripartenza online), sospensione/ripresa sulla candidata attuale; prova Keycloak controllata di rotazione e replay del refresh token, durata e revoca/errori reali. La review di Keycloak `26.8.2` conferma nel codice che il controllo reuse è condizionato a `revokeRefreshToken=true`; col realm corrente riferito `Disabled` non si può concludere che il vecchio token sia rifiutato. Preparato realm effimero indipendente, procedura e patch locale in `docs/handover/F3-T02-3-candidata-no-retry-discovery/`; la sandbox non raggiunge il Keycloak locale. Le prove automatiche simulano rotazione e replay; non provano comportamento server Keycloak. Non modificare realm persistente e non dichiarare revoca lato server.
  - Review sandbox ha inoltre osservato che letture concorrenti di `getAccessToken()` alla soglia rendono vuoto il token durante il refresh; fail-closed ma possibile fallimento di richieste API concorrenti. Semantica va allineata al disegno di serializzazione prima di dichiarare T02.3 concluso.
- **F3-T02.4** `HttpInterceptor` (o `withInterceptors` functional) che aggiunge `Authorization: Bearer <token>` **solo** per le chiamate agli host API (dev: `http://localhost:8080|8081|8082`; prod: `https://api.axon.fmuiapps.com`); mai verso host esterni; nessuna logica in assenza di token.
- **F3-T02.5** Guard di rotta `canActivate` per le aree protette dell'app; redirect post-login alla rotta originaria; pagina/stato "Accesso richiesto" per non autenticati e "Non autorizzato" per 403.
- **F3-T02.6** Gestione errori API nel client: 401 → logout + redirect login (una sola volta, niente loop); 403 → pagina non autorizzato; 409 → messaggio di dominio (lasciando alle feature successive).
- **F3-T02.7** Test unitari: guard (autenticato/non autenticato), interceptor (header presente solo per host API), con il servizio di autenticazione simulato; verificare la selezione delle modalità e che la build di produzione non includa né possa attivare handler/worker MSW o sessione simulata. Nessun test e2e qui (arriva con il collaudo Tutor).
- **F3-T02.8** Modalità mock frontend: integrare MSW per le richieste API dei tre servizi, con fixture locali e scenari essenziali, senza container o credenziali reali. Definire un'interfaccia applicativa per la sessione con implementazioni reale OIDC e simulata; nella simulazione consentire la selezione dei ruoli senza fabbricare JWT né imitare Keycloak. Documentare avvio, comportamento e limiti; coprire con test i percorsi mock e l'isolamento dalla produzione. I ruoli simulati non sostituiscono l'autorizzazione server-side.
- **Dipende da:** F3-T01. **Stima:** L; valutare la stima alla luce della modalità mock aggiunta.

### F3-T03 — Quarkus OIDC: firma, issuer e audience
- **F3-T03.1** Nei tre servizi: `quarkus-oidc`; `%dev`: nessuna config (Dev Services); `%prod`: `quarkus.oidc.auth-server-url=${OIDC_ISSUER_URL}`, `quarkus.oidc.client-id=${OIDC_CLIENT_ID}`, `quarkus.oidc.credentials.secret` solo per client confidential M2M (mai per browser); `quarkus.oidc.application-type=service` (API bearer-only, niente login interattivo).
- **F3-T03.2** Audience browser: richiedere `axon-api` (T-20) — *[verify sintassi versione pinned]* es. `quarkus.oidc.token.audience=axon-api` o `quarkus.oidc.token.audiences[0]=axon-api` su ciascun servizio; comportamento: token senza `axon-api` in `aud` ⇒ 401.
- **F3-T03.3** M2M (predisposizione, non collaudo prod): in `axon-integrations`, audience unica `axon-integrations-api` accettata per client `axon-catalog-service` (T-20); verificare in dev il rifiuto di un token `aud=axon-web-dev` (deve dare 401 sulla direzione M2M).
- **F3-T03.4** Issuer validation sempre attiva; JWKS: cache con refresh automatico (default); nessun `verify` disabilitato in nessun profilo.
- **F3-T03.5** Test automatici: con `@TestSecurity(user="t", roles={"DEVELOPER"})` coprire 200/401/403 per almeno un endpoint protetto per servizio; per il percorso audience-errata usare token firmati con chiave di test dedicata (SmallRye JWT) o, se più semplice, verifica manuale documentata via `curl` con token dev modificato (mai in test suite persistente).
- **F3-T03.6** Comandi di verifica manuale nel README (placeholder): ottenere token via token endpoint dev → `curl -H "Authorization: Bearer ***" …/q/health/ready` e su un endpoint protetto; verificare 401 con token audience sbagliata.
- **Dipende da:** F1-T05, F3-T01. **Stima:** M.

### F3-T04 — Mapping ruoli applicativi dai claim
- **F3-T04.1** Scelta primaria (proposta, coerente con §2/T-18): i ruoli applicativi vivono come **realm roles** in dev; sul realm target la convenzione gruppi→ruoli via claim mapper va confermata (T-18) — mantenere il codice indipendente dalla sorgente esatta del claim leggendoo attraverso una sola astrazione.
- **F3-T04.2** Configurare l'estrazione dei ruoli dall'OIDC per `@RolesAllowed`: *[verify proprietà versione pinned]* tipicamente `quarkus.oidc.roles.role-claim-path=realm_access/roles` (o mapping equivalente), così `@RolesAllowed("DEVELOPER")` funziona senza codice custom.
- **F3-T04.3** In `axon-common` (F3-T05): `AppRole` enum (`DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN`), helper `hasAnyRole(SecurityIdentity, ...)`, nessuna logica di "Team Leader include Developer" in questa fase (la membership scoped arriva col catalogo; qui solo ruoli globali; documentare il confine nel README).
- **F3-T04.4** Claim malformato/assente ruoli ⇒ nessun ruolo ⇒ 403 (default deny); mai errori di parsing visibili all'utente (Problem Details).
- **F3-T04.5** Unit test del mapping (claim presente/assente/malformato); fixture sintetiche, mai token reali.
- **Dipende da:** F3-T03. **Stima:** M.

### F3-T05 — `axon-common` e autorizzazione server-side
- **F3-T05.1** Creare il repository `axon-common` (F1-T02.6 regola GitHub Packages): Maven library Java 21; `distributionManagement` a `https://maven.pkg.github.com/francescomuia/axon-common`; goal `mvn deploy` con token `write:packages` (solo locale/secret, mai nel repo); versione iniziale `0.1.0-SNAPSHOT`.
- **F3-T05.2** Contenuti `0.1.0`: `AppRole`, helper ruoli, filtro `CorrelationIdFilter` (vedi F3-T06), model `Problem` + jackson annotations, `ProblemException` (status + code §5.8), `ExceptionMapper<Exception>` di fallback (500 sanificato), mapper Problem per errori OIDC/401/403, MDC helper `LogCorrelation`.
- **F3-T05.3** Pubblicare `0.1.0`; nei tre servizi: aggiungere `axon-common` come dipendenza e il repository GitHub Packages in `settings.xml` locale (mai nel `pom.xml` versionato con token); build verificata con credenziali `read:packages`.
- **F3-T05.4** Enforcement applicativo: ogni endpoint dei tre servizi annota `@RolesAllowed` (o eccezione motivata documentata, es. health pubblici); default-deny per path non annotati — verificare la possibilità di deny-by-default (es. `quarkus.http.auth.permission` *[verify]*) o coprire con un filtro `AuthorizationFilter` che nega se la risorsa non ha annotazione; almeno un test che dimostri il diniego su endpoint non annotato.
- **F3-T05.5** Health/liveness/readiness restano pubbliche read-only (nessuna informazione sensibile); nessun altro endpoint pubblico.
- **F3-T05.6** Endpoint diagnostico solo in profilo `dev`: `GET /dev/whoami` (ruoli visti dal backend) protetto e documentato come dev-only; escluso dal profilo `prod` (annotazione `@IfBuildProfile("dev")` o `%dev.` filter) *[verify]*.
- **F3-T05.7** Smoke ruoli: matrice minima nei tre servizi — token `dev-admin` accede a endpoint AXON_ADMIN-only; `dev-developer` ottiene 403 su quello stesso endpoint; anonimo 401.
- **Dipende da:** F3-T04, F1-T02. **Stima:** L.

### F3-T06 — Problem Details (RFC 9457) e `correlationId` comuni
- **F3-T06.1** `Problem` (record) in axon-common: `type` (URI stabile: `https://axon.fmuiapps.com/problems/<CODE>`, slug §5.8), `title`, `status`, `detail` (sanificato), `code` (slug stabile §5.8 — usare **solo** codici esistenti, niente codici inventati), `correlationId`, `retryable` (solo 409/503/504 come da §5.8), `invalidParams?` per errori di validazione.
- **F3-T06.2** Content type `application/problem+json` su ogni errore; body coerente con §5.8 del design; nessun dettaglio interno/SQL/stacktrace in `detail`.
- **F3-T06.3** Filtro `CorrelationIdFilter`: legge `X-Correlation-Id` (se presente, max 128 char, altrimenti rigenerato), lo mette in MDC (`correlationId`), lo echo in risposta su success e error; generazione `UUID` lowercase.
- **F3-T06.4** Mapping standard: `ConstraintViolationException`/validazione → 400 (invalidParams `{name,reason}`); OIDC unauthorized → 401 `UNAUTHORIZED` (o slug §5.8 esistente per 401); forbidden → 403 `FORBIDDEN` (o slug §5.8); JAX-RS NotFound → 404 `RESOURCE_NOT_FOUND`; mapping riservato a 409/503/504 per codici di dominio quando arriveranno.
- **F3-T06.5** `Retry-After`: predisposto solo dove contrattualizzato (429); qui solo test del mapper se un'eccezione rate-limit viene sollevata — nessuna implementazione di rate limiting in questa fase.
- **F3-T06.6** Test di contratto: per ogni mapping, asserzioni su campi obbligatori (`type,title,status,code,correlationId`), uguaglianza `correlationId` header↔body, assenza di `stacktrace`.
- **Dipende da:** F3-T05. **Stima:** M.

### F3-T07 — Logging strutturato sicuro e tracciabilità
- **F3-T07.1** `quarkus-logging-json` nei tre servizi; profili: `dev` → testo leggibile con `%X{correlationId}` (classic patterns), `prod` → JSON (`message`, `timestamp`, `level`, `loggerName`, `service`, `correlationId`).
- **F3-T07.2** `service` da `quarkus.application.name`; MDC popolato dal filtro F3-T06; log di avvio con versione servizio/commit (info build via `quarkus.package.*`/manifest *[verify]* — utile per handover, non richiesta da §5.8).
- **F3-T07.3** Regola "non loggare mai": header `Authorization`, `Cookie`, corpo con password/token/JQL in chiaro; helper `LogSanitizer` per i casi edge (es. dettagli errore upstream troncati a 240 char, sanificati da SQL bind values).
- **F3-T07.4** Test di sicurezza log (unit test su sanitizer; review checklist in F1-T09): `grep` in CI futura/manuale del flusso login+401+500 non deve stampare token — verifica manuale documentata.
- **Dipende da:** F3-T03, F3-T06. **Stima:** S.

### F3-T08 — Verifiche di sicurezza end-to-end locale
- **F3-T08.1** Matrice (ruolo × servizio × endpoint di prova): anonimo → 401; `dev-developer` → 403 sull'endpoint AXON_ADMIN, 200 sul proprio; `dev-team-leader` → come developer in questa fase; `dev-admin` → 200 ovunque previsto; token audience `axon-web-dev` su endpoint M2M (dove predisposto, es. integrations) → 401.
- **F3-T08.2** Token con audience errata: `curl` con token `aud` manipolato (chiave di test) o token M2M usato come utente → 401; documentare il comando nel PR.
- **F3-T08.3** Refresh Angular in prassi: con lifespan dev 120 s, osservare in devtools l'uso di `token` rinnovato dopo ~2 min su chiamate successive; nessun 401 persistente; nessun token in storage (verificato in T02.2).
- **F3-T08.4** Nessuna chiamata a Jira/GitLab/SMTP reali in tutto F3 (vincolo §2); stub/Mailpit soli.
- **F3-T08.5** Report breve (matrice risultati + screenshot/devtools indicativi) allegato al PR di chiusura sprint; decisioni tecniche emerse → registro §10.
- **Dipende da:** F3-T02, F3-T03, F3-T05, F3-T06. **Stima:** M.

### F3-T09 — Chiusura fase e handover
- **F3-T09.1** README (ombrello + servizi) aggiornato: sezioni sicurezza (realm dev, utenti dev-only, reset, audience `axon-api`, `axon-common` come pubblicare 0.x), checklist DoD Fondazioni con spunte.
- **F3-T09.2** Registro decisioni §10: aggiungere voci di sprint (es. `role-claim-path`, distribuzione `realm-axon.json`, endpoint dev-only) come decisioni raccolte/residuali.
- **F3-T09.3** Elencare nel registro le verifiche **ufficiali** residue (owner sistemisti/Keycloak): T-17 (privilegio minimo ricerca utenti), T-18 (claim/gruppi target + dimensione token), T-19 (lifespan target + refresh), T-20 (audience su tutte le API + M2M per-direzione) — con stato "in attesa", non "fatto".
- **F3-T09.4** Handover al vertical slice catalogo (Fase 2, §9): prerequisiti pronti (realm, axon-common, health, logging, Problem Details), decisioni aperte residue elencate (nessuna implicita), punti di attenzione (endpoint dev-only da escludere dai profili prod).
- **Dipende da:** F3-T01 … F3-T08. **Stima:** S.

## Definition of Done dello sprint

1. Login Angular + chiamata autenticata ai tre backend verificata da capo a capo in locale **in modalità integrata**, con Keycloak e backend reali; la modalità mock non soddisfa questo criterio.
2. Token con audience/issuer errati o scaduti rifiutati (401); enforcement ruoli verificato (401/403/200).
3. Problem Details §5.8 su tutti gli errori; `correlationId` in risposta e log; zero segreti nei log (verificato a campione).
4. `axon-common` pubblicato su GitHub Packages (0.1.0) e usato dai tre servizi.
5. README e registro decisioni aggiornati; handover al vertical slice catalogo consegnato.

## Rischi e note

- **Parità dev/prod del realm:** la parità va confermata sul realm di destinazione prima del primo deploy (lifespan, claim, audience, FGAP): non certificarla partendo solo dalla dev-mode.
- **Audience browser `axon-api`:** configurare su tutti e tre i backend e collaudare il rifiuto dell'audience sbagliata (T-20); fino ad allora il controllo esiste ma non è collaudato su tutto il perimetro.
- **M2M per-direzione:** predisposto, collaudo completo (audience unica, scope, rotazione credenziali) resta aperto con T-20; non dichiarare M2M "chiuso".
- **`angular-auth-oidc-client`**: candidata in sostituzione di `angular-oauth2-oidc`; storage, callback e refresh vanno verificati sulla versione effettivamente installata. Il PoC non sostituisce i test di sicurezza e integrazione in `axon-web`.
- **Gate T-08/T-16:** fuori scope; i flussi subordinati non si implementano qui.
