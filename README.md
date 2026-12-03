# axon
## Gestione dei Git Submodule

Questo repository utilizza Git Submodule. Di seguito le istruzioni per la gestione corretta dei moduli.

### 1. Primo Clone del Repository
Se cloni il repository per la prima volta, usa il flag `--recurse-submodules`:
```bash
git clone --recurse-submodules <URL_DEL_REPO>

## Mappa dei Repository e Architettura del Sistema

Il progetto adotta un'architettura modulare gestita tramite Git Submodules. La mappa dei componenti è così definita:

| Repository | Percorso Relativo | Tipologia | Dominio e Responsabilità Principali | Datastore |
| :--- | :--- | :--- | :--- | :--- |
| **`axon-web`** | `axon-web/` | Frontend / UI | Livello di presentazione, interfaccia utente e gestione sessione web. | N/D (Stateless o Storage Locale) |
| **`axon-catalog`** | `axon-catalog/` | Backend Service | Gestione del catalogo, schede prodotto, tassonomia e relative logiche di dominio. | Database dedicato del Catalogo |
| **`axon-integrations`** | `axon-integrations/` | Backend Service | Gestione delle integrazioni verso servizi terzi, sync dati esterni, webhook e connettori. | Database/State dedicato alle integrazioni |
| **`axon-release`** | `axon-release/` | Tooling / Deploy | Gestione del ciclo di vita delle release, configurazioni di deployment, pipeline o manifest. | N/D |
| **`axon-common`** | `axon-common/` | Shared Library | Contratti comuni, DTO condivisi, costanti e utilità trasversali (non contiene logica di business). | N/D |

*(Nota: Il repository di radice funge da **orchestratore/superproject**, gestendo la coerenza delle versioni tra i vari moduli).*

---

### Regole sui Confini dei Servizi (§3.1)

In conformità alle specifiche architetturali (**§3.1**), lo sviluppo e l'interazione tra i moduli devono rispettare tassativamente i seguenti vincoli:

#### 1. Un Dominio per Servizio
* Ciascun servizio (`axon-catalog`, `axon-integrations`, ecc.) è l'**unico proprietario del proprio dominio**.
* Nessuna logica di business appartenente al dominio del Catalogo deve risiedere all'interno del servizio Integrazioni (o viceversa).
* `axon-common` deve contenere esclusivamente codice agnostico (interfacce, classi base, utilità) e non deve mai diventare un modo per accoppiare logicamente domini differenti.

#### 2. Isolamento dei Dati (Nessun accesso diretto)
* **Database-per-Service:** Ciascun servizio backend possiede e governa in modo esclusivo il proprio schema dati/database.
* È **severamente vietato l'accesso diretto ai dati altrui**: `axon-integrations` non può effettuare query SQL, leggere viste o manipolare direttamente le tabelle gestite da `axon-catalog` (e viceversa).
* L'accesso o la manipolazione dei dati di un altro dominio deve avvenire **unicamente tramite contratti di interfaccia espliciti**:
    * Chiamate API sincrone (REST / gRPC).
    * Scambio asincrono di eventi/messaggi (se previsto dal sistema).