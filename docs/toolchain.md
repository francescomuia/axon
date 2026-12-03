# Toolchain & Requisiti di Sistema (Baseline)

Questo documento definisce la baseline ufficiale dei linguaggi, runtime, framework e strumenti di build adottati nel progetto. Gli ambienti di sviluppo locali — e, se in futuro verrà introdotta (decisione separata con i sistemisti), la CI di sola verifica build+test — devono allinearsi a queste versioni. Nessun deploy automatico esiste o è previsto per questo documento.

## Matrice delle Versioni

| Componente | Versione Baseline | Note / Vincoli |
| :--- | :--- | :--- |
| **Java** | `21` (LTS) | JDK standard per compilazione e runtime backend. |
| **Node.js** | `22 LTS` (≥ `22.22.3`) | **Obbligatorio**: Rispetta il vincolo `engines` di Angular 22 (Rif. task **T-29**). |
| **npm** | `≥ 10.x` | Fornito in bundle con Node 22 o aggiornato via npm. |
| **Angular** | `22.3.x` | Valido sia per `@angular/cli` che per il framework (`@angular/core`, ecc.). |
| **Quarkus** | `4.0.1` | **Baseline pinned del progetto** (decisione raccolta 1 dicembre 2026: dopo la verifica F1-T03.4, 4.0.1 è confermata per tutto il progetto, non più "solo PoC"). Qualsiasi bump di versione richiede una nuova decisione raccolta. |
| **Apache Maven** | `3.9.x` (wrapper) | Nessuna installazione globale richiesta: usare sempre il Maven wrapper incluso (`mvnw`), `requireMavenVersion ≥ 3.9` nell'enforcer. |

## Prerequisiti macchina

- Container runtime locale (Podman o Docker), compatibile con i Dev Services / Testcontainers di Quarkus.
- Java 21 (Temurin o equivalente).
- Node.js `≥ 22.22.3` e npm `≥ 10` (`.nvmrc` = `22` nel repo `axon-web`; le installazioni fresche risolvono a ≥ 22.22.3).
- Memoria: consigliata ≥ 8 GB per eseguire insieme i tre servizi in `dev` mode + Keycloak + PostgreSQL (proposta, non vincolo).
- I Dev Services richiedono che il container runtime sia attivo e raggiungibile prima di avviare `quarkus:dev` o i test.

## Dev Services — esito verifica (F1-T03.4, 1 dicembre 2026)

Verifica eseguita dall'implementatore alla baseline Quarkus `4.0.1`. Esito: **adeguato — nessuna azione su compose** (il fallback compose resta documentato come piano B, vedi sprint F1-T05.7).

### PostgreSQL

- Immagine Dev Services confermata: **`postgres:18`**.

### Keycloak (proprietà disponibili alla baseline, in ordine di rilevanza per F1-T05)

| Proprietà | Default | Note |
| :--- | :--- | :--- |
| `quarkus.keycloak.devservices.shared` | `true` | Solo in **dev mode**. Riuso/creazione del container Keycloak tramite label `quarkus-dev-service-keycloak` (valore da `service-name`, default `keycloak`). **Modalità shared adeguata** (verificato). |
| `quarkus.keycloak.devservices.realm-path` | — | Lista (separata da virgole) di path class/filesystem ai realm file; il **primo valore** inizializza la connessione del tenant di default. Usare `src/main/resources/dev/realm-axon.json` (o path condiviso, da decidere in F1-T05/F3-T01). |
| `quarkus.keycloak.devservices.realm-name` | — | **Impostare sempre**: permette a Dev Services di identificare il realm senza parsarne il file. |
| `quarkus.keycloak.devservices.port` | random | Fissare `8180` in dev se serve una porta stabile per il browser Angular (es. redirect URI fissa). |
| `quarkus.keycloak.devservices.access-token-lifespan` | `10M` | Rilevante solo per il realm default creato automaticamente; con il nostro realm file, il lifespan si imposta nel JSON (proposta: `120 s` in dev per testare il refresh). |
| `quarkus.keycloak.devservices.image-name` | `quay.io/keycloak/keycloak:26.8.2` | Immagine Keycloak-X Quarkus-based di default. |
| `quarkus.keycloak.devservices.create-realm` / `create-client` | `true` | Usate solo quando il `realm-path` **non** trova un file: con il nostro realm JSON **non** creano `quarkus-app`; irrilevanti in quel percorso. |
| `quarkus.keycloak.devservices.enabled` | `true` | Mettere a `false` (o per-estensione) in chi usa un'istanza Keycloak propria. |
| `quarkus.keycloak.devservices.disable-https` | `false` | Utile in dev locale se il container girasse senza HTTPS (master realm `sslRequired`); il default image gira in HTTP per uso dev. |

### Riferimenti operativi

- Reset ambiente dev: restart dei container Dev Services (procedura da documentare in F1-T05 con l'esito della re-verifica pratica in `quarkus:dev`).
- `quarkus.devservices.enabled=false` (e per-estensione, es. `quarkus.datasource.devservices.enabled`) per istanze proprie.
- Nessun fallback compose attivato: resta **solo** come fallback documentato; riattivarlo solo se la modalità shared diventasse inefficace a un bump di versione.
