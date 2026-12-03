# axon
## Gestione dei Git Submodule

Questo repository utilizza Git Submodule. Di seguito le istruzioni per la gestione corretta dei moduli.

### 1. Primo Clone del Repository
Se cloni il repository per la prima volta, usa il flag `--recurse-submodules`:

```bash
git clone --recurse-submodules https://github.com/francescomuia/axon.git
```

Se hai già clonato senza il flag, inizializza i moduli con:

```bash
git submodule update --init --recursive
```

### 2. Aggiornare i puntatori dei submodule
I puntatori ai submodule in questo repository vanno avanzati **solo a ogni tag/release applicativa**, tramite commit dedicato sull'ombrello (proposta di convenzione, F1-T01.4):

```bash
# portare il submodule a un commit/tag specifico (es. dopo un merge nella release)
git -C axon-catalog fetch origin --tags
git -C axon-catalog checkout <sha-o-tag>
git add axon-catalog
git commit -m "chore(submodules): bump axon-catalog to <sha-o-tag>"
```

Oppure, per allineare tutti i submodule ai branch di default dei loro repository (azione da usare con cautela, mai a fine giornata senza review):

```bash
git submodule update --remote --merge
```

Regole:
- Non committare mai un puntatore a un commit locale non pushato nel repository del submodule (il superproject va sempre allineato a stati pubblici del modulo).
- Ogni avanzamento dei puntatori va accompagnato dal messaggio esplicito del motivo (tag/release) e dalla verifica che `git submodule status` mostri i moduli sincronizzati.
- I puntatori correnti sono registrati nel tree del commit; in caso di dubbio confronta `.gitmodules` e `git ls-tree HEAD`.
- I URL dei submodule usano SSH (`git@github.com:...`): richiedono una chiave SSH GitHub configurata, oppure sostituisci l'URL con `https://` in `.gitmodules` se necessario.

## Mappa dei Repository e Architettura del Sistema

Il progetto adotta un'architettura modulare gestita tramite Git Submodules. La mappa dei componenti è così definita:

| Repository | Percorso Relativo | Tipologia | Dominio e Responsabilità Principali | Datastore |
| :--- | :--- | :--- | :--- | :--- |
| **`axon-web`** | `axon-web/` | Frontend / UI | Applicazione web di Axon (Angular): catalogo, Release, membership, notifiche. Sessione OIDC Authorization Code + PKCE verso Keycloak; token in memoria, mai in `localStorage`. | N/D (stateless; token in memoria) |
| **`axon-catalog`** | `axon-catalog/` | Backend Service | Macro-applicazioni, componenti e ambienti per macro-app, membership amministrata da `AXON_ADMIN`, release-context con reservation/fencing per la creazione Release. | PostgreSQL, schema dedicato (`axon_catalog`) |
| **`axon-integrations`** | `axon-integrations/` | Backend Service | Adapter verso servizi esterni: Jira (token tecnico background, validazione JQL, reminder), GitLab (lettura tag live), SMTP/Mailpit per le email. Nessuna logica di dominio. | PostgreSQL, schema dedicato (`axon_integrations`) |
| **`axon-release`** | `axon-release/` | Backend Service | Dominio Release: creazione/dettaglio/modifica, snapshot componenti e tag, SemVer, base e confronto on-read, target/promozioni, completamento. Non avvia pipeline né deployment (A-08). | PostgreSQL, schema dedicato (`axon_release`) |
| **`axon-common`** | `axon-common/` | Shared Library | Dipendenze build-time condivise: sicurezza (mapping ruoli, filtro Problem Details RFC 9457 con `correlationId`), logging strutturato. **Niente DTO né contratti di dominio condivisi**, niente logica di business. | N/D |
| **`axon-poc`** | `axon-poc/` | PoC | Proof-of-concept locale sul broker (candidato RabbitMQ); non è parte del prodotto né delle release applicative. | N/D |

*(Nota: Il repository di radice funge da **orchestratore/superproject**, gestendo la coerenza delle versioni tra i vari moduli).*

## Build & test

Tutti i comandi vanno eseguiti dalla directory del repository indicato. I tempi sono indicativi, misurati sullo scaffold attuale con dipendenze già in cache; la prima esecuzione può richiedere 1–3 minuti in più per il download delle dipendenze e delle immagini container.

| Repository | Build | Test | Lint | Tempi indicativi (cache calda) |
| :--- | :--- | :--- | :--- | :--- |
| **`axon-catalog`** | `./mvnw clean package -DskipTests` | `./mvnw test` | Non configurato | build ~10 s; test ~5 s |
| **`axon-release`** | `./mvnw clean package -DskipTests` | `./mvnw test` | Non configurato | build ~10 s; test ~6 s |
| **`axon-integrations`** | `./mvnw clean package -DskipTests` | `./mvnw test` | Non configurato | build ~10 s; test ~6 s |
| **`axon-common`** | `./mvnw clean install -DskipTests` | `./mvnw test` | Non configurato | build ~2 s; test ~2 s |
| **`axon-poc`** | `./mvnw clean package -DskipTests` | `./mvnw test` | Non configurato | build ~10 s; test ~5 s |
| **`axon-web`** | `npm run build` | `npm test -- --watch=false` | `npm run lint` | build ~3 s; test ~3 s; lint ~1 s |

Note:

- **Lint Java:** nessun plugin Checkstyle, Spotless o PMD è configurato nei POM dei moduli backend; il lint non è quindi disponibile. Il frontend usa ESLint tramite `npm run lint`.
- **Test backend:** i moduli sono ancora privi di test; la suite crescerà con l'implementazione. Per la verifica completa usare `./mvnw clean verify`; gli integration test restano disattivati di default da `skipITs=true` e si abilitano con `-DskipITs=false`.
- **Web:** eseguire `npm ci` una volta (o dopo modifiche a `package-lock.json`) prima della prima build. `npm test` entra in watch mode quando eseguito in un terminale interattivo; in CI usare `--watch=false`.

### Porte di sviluppo

| Servizio | Porta | URL locale | Avvio |
| :--- | ---: | :--- | :--- |
| `axon-catalog` | 8080 | <http://localhost:8080> | `./mvnw quarkus:dev` |
| `axon-release` | 8081 | <http://localhost:8081> | `./mvnw quarkus:dev -Dquarkus.http.port=8081` |
| `axon-integrations` | 8082 | <http://localhost:8082> | `./mvnw quarkus:dev -Dquarkus.http.port=8082` |
| `axon-web` | 4200 | <http://localhost:4200> | `npm start` |

> [!NOTE]
> La mappa è una convenzione di sviluppo. I backend non hanno ancora `quarkus.http.port` nei rispettivi `application.properties`: per release e integrations la porta diversa da 8080 è ottenuta con l'override indicato. `axon-poc` non fa parte della mappa; se avviato insieme agli altri servizi, usare un override, ad esempio `-Dquarkus.http.port=8083`. In dev mode il Dev UI è disponibile su `http://localhost:<porta>/q/dev/`.

## Troubleshooting

Errori comuni in fase di build e avvio locale.

### Porta già in uso

Sintomo: `Address already in use` oppure `Port 8080 is already in use`.

```bash
ss -ltnp | grep -E ':(8080|8081|8082|4200)'
# oppure, se disponibile:
lsof -nP -iTCP:8080 -sTCP:LISTEN
```

Terminare il processo che occupa la porta (`kill <PID>`) oppure avviare il servizio su un'altra porta:

```bash
./mvnw quarkus:dev -Dquarkus.http.port=8084
npm start -- --port 4201
```

### Container runtime non raggiungibile

Sintomo: Quarkus Dev Services o Testcontainers non partono, con errori come `Could not find a valid Docker environment`, `Cannot connect to the Docker daemon` o `Is the docker daemon running?`.

Verificare il runtime:

```bash
docker info
# oppure
podman info
```

- **Docker:** avviare il daemon (`sudo systemctl start docker`) e verificare che l'utente corrente possa usarlo (`docker run --rm hello-world`).
- **Podman rootless:** avviare il socket e puntare Testcontainers/Quarkus al socket compatibile Docker:

```bash
systemctl --user start podman.socket
export DOCKER_HOST="unix://${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/podman/podman.sock"
ls -l "${DOCKER_HOST#unix://}"
podman info
```

### `~/.m2/settings.xml` mancante o PAT non valido

Sintomo: Maven non riesce a scaricare `axon-common` da GitHub Packages con `401 Unauthorized` o `403 Forbidden`, oppure non trova il server `github`.

Rimedio: creare o aggiornare `~/.m2/settings.xml` con il server `github` e un Personal Access Token con scope `read:packages`. La procedura completa è nella sezione **"Come utilizzare axon-common (Maven Dependency)"** più sotto. Verificare che il token non sia scaduto e che il file resti fuori dal repository.

### Versione Node errata / mismatch nvm

Sintomo: Angular CLI fallisce con `The Angular CLI requires a minimum Node.js version of v22.22.3`, oppure `node -v` mostra una versione diversa da quella attesa.

```bash
cd axon-web
cat .nvmrc          # 22
nvm install 22.22.3
nvm use
node -v             # deve essere >= 22.22.3
npm -v              # deve essere >= 10
which node npm      # deve puntare al Node gestito da nvm
```

Se terminale o IDE continuano a usare un Node di sistema, riaprirli dopo `nvm use` e verificare `nvm current`. Dopo il cambio di versione, rieseguire `npm ci`.

---

### Regole sui Confini dei Servizi (§3.1 del design approvato)

In conformità alle specifiche architetturali (**§3.1**), lo sviluppo e l'interazione tra i moduli devono rispettare tassativamente i seguenti vincoli:

#### 1. Un Dominio per Servizio
* Ciascun servizio (`axon-catalog`, `axon-release`, `axon-integrations`) è l'**unico proprietario del proprio dominio**.
* Nessuna logica di business appartenente al dominio del Catalogo deve risiedere all'interno del servizio Release o Integrazioni (e viceversa).
* `axon-common` deve contenere esclusivamente codice agnostico (interfacce, classi base, utilità) e non deve mai diventare un modo per accoppiare logicamente domini differenti; non contiene contratti di dominio.

#### 2. Isolamento dei Dati (Nessun accesso diretto)
* **Database-per-Service:** ciascun servizio backend possiede e governa in modo esclusivo il proprio schema PostgreSQL (`axon_catalog`, `axon_release`, `axon_integrations`).
* È **severamente vietato l'accesso diretto ai dati altrui**: `axon-integrations` non può effettuare query SQL, leggere viste o manipolare direttamente le tabelle gestite da `axon-catalog` (e viceversa).
* L'accesso o la manipolazione dei dati di un altro dominio deve avvenire **unicamente tramite contratti di interfaccia espliciti**:
    * Chiamate API sincrone (REST / HTTP interna su rete privata).
    * Scambio asincrono di eventi/messaggi (se previsto dal sistema, vincolato alla policy outbox e all'approvazione del broker).

## 📦 Come utilizzare axon-common (Maven Dependency)

Questo progetto è pubblicato su **GitHub Packages**. Per poter scaricare la dipendenza, Maven deve essere autenticato tramite un Personal Access Token (PAT).

> [!CAUTION]
> ### ⚠️ NOTA DI SICUREZZA FONDAMENTALE
> **NON committare MAI le tue credenziali o il file `settings.xml` nel repository Git.**  
> Il file `settings.xml` deve risiedere **esclusivamente** nella tua cartella utente locale (`~/.m2/settings.xml`) e contiene dati sensibili (Token). Assicurati che non venga mai aggiunto al controllo versione.

---

### 1. Genera un Personal Access Token (PAT)
Per scaricare i pacchetti è necessario un token con permessi di sola lettura:

1. Su GitHub, vai su: **Settings** > **Developer settings** > **Personal access tokens** > **Tokens (classic)** (oppure [clicca qui](https://github.com/settings/tokens)).
2. Clicca su **Generate new token (classic)**.
3. Assegna una nota (es. `Maven GitHub Packages (Read)`).
4. Seleziona **SOLO** lo scope:
    - [x] `read:packages` (Download packages from GitHub Package Registry)
5. Clicca su **Generate token** e copia il valore generato.

---

### 2. Configura Maven sul tuo computer (`~/.m2/settings.xml`)

Apri (o crea se non esiste) il file:
- **Linux / macOS:** `~/.m2/settings.xml`
- **Windows:** `C:\Users\<TuoNomeUtente>\.m2\settings.xml`

Aggiungi la configurazione del server inserendo il tuo username GitHub e il Token generato al punto precedente:

```xml
<settings xmlns="http://maven.apache.org/SETTINGS/1.0.0"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://maven.apache.org/SETTINGS/1.0.0
                      http://maven.apache.org/xsd/settings-1.0.0.xsd">

  <servers>
    <server>
      <id>github</id>
      <username>IL_TUO_USERNAME_GITHUB</username>
      <password>IL_TUO_PERSONAL_ACCESS_TOKEN</password>
    </server>
  </servers>

</settings>
```
