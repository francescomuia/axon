# Sprint Fondazioni — indice e piano

Scomposizione operativa della fase **1. Fondazioni** della sequenza di implementazione (§9 di [`../../progettazione-tecnica-mvp.md`](../../progettazione-tecnica-mvp.md), stato: approvata il 1 dicembre 2026):

> **Fondazioni:** repository applicativo, build degli artefatti secondo la suddivisione approvata, configurazione locale, connessione PostgreSQL, Liquibase, OIDC e autorizzazione.

Questi documenti non aprono issue tracker: sono la pianificazione di dettaglio per gli sprint. Quando il lavoro inizierà, ogni task va comunque registrato dove il team terrà il board.

## Vincoli di riferimento (dal documento di progettazione approvato)

- Backend Java/Quarkus, frontend Angular, PostgreSQL (§2).
- Tre servizi backend (`axon-catalog`, `axon-release`, `axon-integrations`) + frontend Angular: quattro immagini/deployment in totale; schema e changelog Liquibase separati per servizio (§2, T-03).
- Keycloak dedicato, realm `axon`, OIDC Authorization Code + PKCE per Angular; Quarkus valida i token e applica le autorizzazioni lato server (§2).
- Ruoli applicativi `DEVELOPER`, `TEAM_LEADER`, `AXON_ADMIN`; `AXON_ADMIN` non ha permessi Team Leader impliciti (§2).
- Deploy su Kubernetes, namespace `tutor`; primo deploy manuale; nessuna automazione CD e nessuna pipeline avviata dal prodotto (§2, §4.1, §9).
- In locale si usano adapter simulati per GitLab/Jira/SMTP; le verifiche live si eseguono dall'ambiente applicativo, mai dalle workstation (§2).
- Nessun segreto nel repository, nelle immagini o nei log (§1, §5.8).
- Registro delle decisioni: [`../../progettazione-tecnica-mvp.md` §10](../../progettazione-tecnica-mvp.md#10-registro-delle-decisioni-tecniche). Le verifiche con sistemisti/DBA restano prerequisiti di implementazione, non di approvazione.

## Sprint

| Sprint | Ambito | Task | Durata proposta | Stima totale |
|---|---|---|---|---|
| [F1](sprint-F1-repository-build-immagini.md) | Repository, build, ambiente locale, immagini | F1-T01 … F1-T09 | 2 settimane | ~20 giorni-uomo |
| [F2](sprint-F2-persistenza-liquibase.md) | PostgreSQL e Liquibase per i tre servizi | F2-T01 … F2-T07 | 2 settimane | ~16 giorni-uomo |
| [F3](sprint-F3-sicurezza-oidc-autorizzazione.md) | Sicurezza OIDC e autorizzazione | F3-T01 … F3-T09 | 2 settimane | ~18 giorni-uomo |

Totale indicativo: **6 settimane / ~54 giornate-uomo** per due sviluppatori in parallelo (stima da affinare a sprint, non impegnativa).

Scala di stima: **S** ≤ ½ giornata, **M** 1–3 giornate, **L** 3–5 giornate.

## Prerequisiti esterni (canali già attivati dall'utente; verificare prima dell'uscita dal F3)

Questi canali sono stati attivati dall'utente; qui si tracciano gli esiti attesi che la fase Fondazioni richiede:

| Riferimento | Atteso da | Serve entro | Note |
|---|---|---|---|
| T-13 | DBA | F2-T01 | Modello fisico: naming, isolamento (uno schema per servizio), privilegi minimi, charset/collation, ownership changelog |
| T-17 … T-20 | Sistemisti / team Keycloak | F3 | FGAP su `/Axon`, convenzione gruppi+ruoli e dimensione token, privilegio minimo ricerca utenti, lifespan e SPA refresh, audience `axon-api` su tutte le API e audience M2M per client |
| T-01 | Sistemisti | dopo Fondazioni | Ingress/CORS e origini dev/staging: non blocca il lavoro locale, serve per ambienti condivisi |
| T-11 | Sistemisti | non blocca | Approvazione broker RabbitMQ: necessaria solo per attivare il dispatcher outbox, che parte disattivato (§3.3) |
| T-06 | Sistemisti | non blocca | Custodia/rotazione chiave Secret del token Jira: serve dalla fase Integrations, non dalle Fondazioni |

Nessuna verifica è richiesta per **Dichiarazione di approvazione** (già data): le voci sopra sono prerequisiti di implementazione.

## Convenzioni dei task

- **ID:** `Fn-Tk` (sprint, task). **Owner:** da assegnare all'avvio dello sprint.
- Ogni task elenca: attività, criteri di accettazione (verificabili), dipendenze, stima.
- Le scelte non ancora approvate sono marcate **Decisione da prendere** con proposta associata; vanno registrate come decisioni raccolte nel registro (§10) quando chiuse.
- Nessun task può introdurre segreti nel repository, nelle immagini o nei log: i valori sensibili arrivano per configurazione (`.env` locale non versionato, placeholder in `.env.example`) o da Kubernetes Secret.
- DoR (Definition of Ready): dipendenze esterne disponibili o esplicitamente derogate; DoD (Definition of Done): vedi sotto.

## Definition of Done della fase Fondazioni

1. I tre servizi Quarkus compilano e i test sono verdi con un unico comando (`./mvnw verify` dalla radice); Angular compila/linta (`npm ci && npm run build && npm run lint` da `web/`).
2. Quattro immagini costruibili in locale (tre backend JVM + frontend statico servito da nginx), eseguibili non-root, con health check.
3. Ambiente locale riproducibile (compose): PostgreSQL + Keycloak dev-only; i tre servizi si avviano e rispondono a health check; nessun segreto versionato.
4. Changelog Liquibase per servizio, migrazione zero→baseline verificata automaticamente; strategia expand/contract documentata.
5. OIDC verificato end-to-end in locale: login Angular con Authorization Code + PKCE; i backend rifiutano i token con audience errata e applicano l'autorizzazione per ruolo (401/403 corretti).
6. Problem Details (RFC 9457) comuni con `correlationId`; logging strutturato senza segreti/token.
7. README di radice aggiornato con quickstart, comandi, confini dei servizi e puntatore al design approvato.

## Domande aperte di fase (da chiudere come decisioni raccolte)

1. Luogo del repository applicativo: estensione di questo repository vs. repository applicativo dedicato (proposta: dedicato, questo resta il repo di analisi/design; da confermare).
2. Struttura monorepo vs multi-repo (proposta: monorepo, vedi F1-T01).
3. Modalità immagini backend: JVM (proposta iniziale) vs native (ottimizzazione successiva, da decidere con i sistemisti in base ai vincoli di build).
4. Versioni baseline: Java LTS, Quarkus (il 4.0.1 del PoC non è baseline di produzione), Node LTS — vedi F1-T03.
