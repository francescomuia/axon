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
