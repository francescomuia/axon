# Sprint F3 — Sicurezza OIDC e autorizzazione

**Obiettivo:** Angular autenticato end-to-end con Authorization Code + PKCE verso Keycloak (realm `axon`); i tre backend validano i token (firma, issuer, audience, scadenza) e applicano l'autorizzazione lato server sui ruoli applicativi `DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN`; errori RFC 9457 con `correlationId`; nessuna dispersione di token nei log.

**Durata proposta:** 2 settimane. **Design di riferimento:** §2 (ruoli e Keycloak), §5.1/§5.8 (convenzioni API e Problem Details), §6 (sicurezza/integrazioni), T-17…T-20 (Keycloak), §11.

**In scope:** realm di sviluppo locale, Angular OIDC, validazione backend (audience inclusa), mapping ruoli, autorizzazione server-side, Problem Details comuni, logging sicuro, test di sicurezza.
**Fuori scope:** membership scoped per macro-app via gruppi Keycloak (vertical slice catalogo/membership), 3LO Jira e callback GitLab (gate T-08/T-16), Admin API per gestione gruppi (vertical slice catalogo), M2M di produzione (da completare e collaudare per-direzione; vedi F3-T03), deploy su gateway (Ingress: sistemisti).

---

### F3-T01 — Realm `axon` di sviluppo locale
- **Attività:** definire il realm `axon` di sviluppo come **file JSON versionato e importato dal Dev Service Keycloak** (`quarkus.keycloak.devservices.realm-path`, con `shared=true` verificato in F1-T03): ruoli applicativi `DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN`, client dev (`axon-web-dev` pubblico con PKCE, client M2M di prova `axon-m2m-dev` privato) e utenti di sviluppo con credenziali **locali, documentate come dev-only** (mai password reali, mai account reali nei fixture versionati). Verificare che l'import del realm funzioni in modalità shared per i tre servizi contemporaneamente; il file di import non deve contenere segreti di produzione.
- **Criteri di accettazione:** ambiente riproducibile da clone pulito; il README spiega come rigenerare il realm e come cambiarne le credenziali locali; nessun segreto reale nel repository (scansione manuale + checklist F1-T09).
- **Dipende da:** F1-T05. **Stima:** M.

### F3-T02 — Angular: OIDC Authorization Code + PKCE
- **Attività:** integrare la libreria OIDC per Angular (decisione raccolta 1 dicembre 2026: `angular-oauth2-oidc`): flusso Authorization Code + PKCE verso `auth.axon.fmuiapps.com` in prod e Keycloak locale in dev; token in memoria (niente localStorage/sessionStorage/iframe/session cookie per i token — T-19); refresh in background; guard di rotta; interceptor che inietta `Authorization: Bearer`; logout pulito; gestione `401` (redirect login).
- **Criteri di accettazione:** login/logout funzionano su dev locale; rotta protetta non raggiungibile senza sessione; i token non compaiono in storage accessibile da script né in log della console (verificato); i claim aggiornati si riflettono dopo refresh (T-19).
- **Dipende da:** F3-T01. **Stima:** L.

### F3-T03 — Quarkus OIDC: validazione firma, issuer e audience
- **Attività:** per i tre backend: `quarkus-oidc` in modalità bearer; validazione issuer per ambiente (dev locale vs produzione, via env); **audience** obbligatoria: `axon-api` condivisa sui tre backend per i token utente browser (decisione T-20); configurabile per servizio. M2M: predisporre (non collaudare in produzione) la validazione audience unica per client su `axon-integrations` (client M2M dev in locale); il completamento per-direzione M2M resta in backlog con T-20.
- **Criteri di accettazione:** token con audience errata → `401`; token scaduti → `401`; token con issuer errato → `401`; chiavi/jwks gestite dalla cache OIDC con refresh; nessuna chiave privata/segreto in repo.
- **Dipende da:** F1-T05, F3-T01. **Stima:** M.

### F3-T04 — Mapping ruoli applicativi dai claim
- **Attività:** mappare i ruoli dal claim (realm roles in locale; verificare convenzione e path esatto `resource_access` vs `realm_access` su realm target, T-18) a un enum applicativo unico lato backend; definire la precedenza e il diniego di default (nessun ruolo → `403`). In questa fase solo ruoli globali; le membership scoped arriveranno col catalogo.
- **Criteri di accettazione:** tabella di mapping documentata; test unitari del mapper (claim → ruoli), incluso claim malformato (diniego); i test usano fixture sintetici, non token reali.
- **Dipende da:** F3-T03. **Stima:** S.

### F3-T05 — Autorizzazione server-side e modulo comune
- **Attività:** creare `axon-common` (libreria di build condivisa, non servizio): filtro/annotation per ruoli (es. JAX-RS `@RolesAllowed` con mapper F3-T04), catturatore di `SecurityException` → Problem Details; config di default `deny all` in assenza di annotazioni esplicite; ogni servizio dichiara la propria policy sugli endpoint.
- **Decisione raccolta (1 dicembre 2026):** modulo comune `axon-common` come unica fonte per sicurezza/Problem Details (evita drift tra i tre servizi). Con i quattro repository dedicati, `axon-common` è un repository libreria pubblicato su GitHub Packages Maven e consumato come dipendenza versionata (decisione raccolta 1 dicembre 2026).
- **Criteri di accettazione:** endpoint di prova protetto per ogni ruolo; 401 senza token, 403 con ruolo insufficiente, 200/2xx con ruolo corretto per i tre ruoli; nessuna autorizzazione "solo frontend" (il guard Angular è UX, non sicurezza).
- **Dipende da:** F3-T04. **Stima:** L.

### F3-T06 — Problem Details (RFC 9457) e `correlationId` comuni
- **Attività:** in `axon-common`: modello `ProblemDetail` con `type` (URI stabile per slug), `title`, `status`, `detail` (sanificato), `code` stabile e `correlationId` (header `X-Correlation-Id` propagatore: se presente in ingresso lo si rispetta, altrimenti generato; sempre esposto in risposta); mapping errori applicativi/validazione/auth → contratti §5.8; `Retry-After` su 429; nessun dettaglio interno (stacktrace, SQL) in `detail`.
- **Criteri di accettazione:** tutti gli errori dei tre servizi hanno la forma §5.8; test per 400/401/403/404/409/422/429/500; `correlationId` presente in log e risposta per ogni richiesta; errori di validazione con `invalidParams` dove applicabile.
- **Dipende da:** F3-T05. **Stima:** M.

### F3-T07 — Logging strutturato sicuro e tracciabilità
- **Attività:** logging JSON nei tre servizi (in dev, opzionale testo); campi minimi: timestamp, livello, servizio, correlationId, esito; **mai** Authorization header, corpo con credenziali, token o JQL in chiaro (§5.9/§6); sanitizzazione/elaborazione per log di integrazione; test o review checklist che i filtri non logghino header sensibili.
- **Criteri di accettazione:** login/401/403/500 loggati senza token; log di esempio nel README con `correlationId`; checklist di review "segreti nei log" aggiunta a F1-T09.
- **Dipende da:** F3-T03, F3-T06. **Stima:** S.

### F3-T08 — Verifiche di sicurezza end-to-end locale
- **Attività:** test integrati contro Keycloak dev: login Angular reale (o flusso headless dove possibile), chiamate ai tre backend con token utente con ruoli diversi; audience errata rifiutata; token scaduto rifiutato; refresh dopo scadenza; CORS non necessario in locale (Ingress è livello sistemista; per dev locale Angular usa proxy verso i servizi).
- **Criteri di accettazione:** matrice di test (ruolo × endpoint × atteso) automatizzata dove possibile; report breve allegato alla PR di chiusura sprint; nessun test richiede rete esterna.
- **Dipende da:** F3-T02, F3-T03, F3-T05. **Stima:** M.

### F3-T09 — Chiusura fase e handover
- **Attività:** aggiornare README (sezione sicurezza: come avviare Keycloak dev, come creare utenti di test, come verificare audience); aggiornare §10 del design con le decisioni di sprint (libreria OIDC Angular, convenzione audience, `axon-common`); elencare nel registro le verifiche target residue (FGAP, convenzione gruppi, lifespan) con owner sistemisti.
- **Criteri di accettazione:** checklist DoD di fase spuntata (vedi README `fondazioni/`); handover scritto per il vertical slice catalogo.
- **Dipende da:** F3-T01 … F3-T08. **Stima:** S.

## Definition of Done dello sprint

1. Login Angular + chiamata autenticata ai tre backend verificata da capo a capo in locale.
2. Token con audience/issuer errati o scaduti rifiutati (401); enforcement ruoli verificato (401/403/200).
3. Problem Details §5.8 su tutti gli errori; `correlationId` in risposta e log; zero segreti nei log (verificato a campione).
4. `axon-common` pubblicato nel reactor e usato dai tre servizi.
5. README e registro decisioni aggiornati.

## Rischi e note

- **Differenze dev/prod sul realm:** la parità dev↔target (lifespan, claim, audience) va confermata su realm di destinazione prima del primo deploy: non certificarla partendo solo dalla dev-mode.
- **Audience browser `axon-api` su tutte le API:** configurare su tutti e tre i backend e collaudare il rifiuto dell'audience sbagliata (T-20): fino ad allora, il controllo esiste ma non è collaudato sull'intero perimetro.
- **M2M per-direzione:** F3 predispone la validazione, ma il collaudo completo (audience unica, scope, rotazione credenziali) resta aperto con T-20 — non dichiarare M2M "chiuso".
- **Gate T-08/T-16:** fuori scope; i flussi subordinati non si implementano qui.
