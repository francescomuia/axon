# Simulazione GitLab con WireMock — F1-T06

## Scopo e confini

GitLab aziendale non è raggiungibile dalle workstation. In `axon-integrations`, F1-T06 mantiene `GitLabPort` e uno stub deterministico `dev`/`test` per sviluppare senza rete; WireMock simula invece **le API HTTP upstream GitLab** per i test del client/adapter e, se utile, per un profilo locale esplicitamente selezionato. I mapping e i dati di esempio sotto sono una specifica di lavoro: non implicano che WireMock o l'adapter siano già implementati.

Il servizio Axon espone un contratto distinto, `GET /integrations/v1/gitlab/tags?repositoryRef=...` (§5.9 del [design](progettazione-tecnica-mvp.md#59-contratti-requestresponse-integrations)). **Non** configurare quel percorso come endpoint GitLab in WireMock. L'autorizzazione utente/membership è responsabilità di Axon, non dei mapping GitLab.

Il gate **T-16 resta aperto**: stub e test locali HTTP non abilitano né sostituiscono l'implementazione del callback/custodia OAuth e della lettura live, subordinate al gate. Nessuna credenziale reale o URL aziendale nei mapping o nei log; usare solo valori fittizi. Niente fallback silenzioso a WireMock o stub in `prod` e nessuna rete esterna nei test. L'integrazione live si verifica dal runtime applicativo dopo il gate.

## Endpoint da simulare

Riferimento: OpenAPI GitLab 19.5 (`swagger: 2.0`) dal branch `19-5-stable-ee`, file originale `doc/api/openapi/openapi_v2.yaml`; copia nel repository: [`gitlab-19.5-openapi_v2.yaml`](gitlab-19.5-openapi_v2.yaml). Riferimenti documentali: [progetti](https://github.com/gitlabhq/gitlabhq/blob/19-5-stable/doc/api/projects.md), [tag](https://github.com/gitlabhq/gitlabhq/blob/19-5-stable/doc/api/tags.md), [paginazione](https://github.com/gitlabhq/gitlabhq/blob/19-5-stable/doc/api/rest/_index.md#pagination) e [autenticazione OAuth](https://github.com/gitlabhq/gitlabhq/blob/19-5-stable/doc/api/rest/authentication.md#oauth-20-tokens). I percorsi includono il prefisso `/api/v4`.

| Priorità | Metodo e percorso upstream | Parametri (OpenAPI 19.5) | Risposte OpenAPI 19.5 | Scopo e comportamento da simulare |
|---|---|---|---|---|
| MVP | `GET /api/v4/projects/{id}/repository/tags` | `id` path string **required**; query opzionali: `sort`, `order_by`, `search`, `page_token`, `page` integer, `per_page` integer | `200` array di `API_Entities_Tag`; `403` Unauthenticated; `404` Not found; `422` Unprocessable entity; `503` Service unavailable | Elenco tag di un progetto: `200` con array JSON, anche vuoto. `{id}` è ID numerico o percorso completo del progetto codificato come **un unico parametro** (`gruppo/progetto` → `gruppo%2Fprogetto`). Supportare almeno la paginazione offset con `page`/`per_page`; `page_token`/keyset è opzionale solo se usata dall'adapter. |
| Per la SPI lettura progetti | `GET /api/v4/projects/{id}` | `id` path string **required**; query opzionali: `statistics` boolean, `with_custom_attributes` boolean, `license` boolean | `200` `API_Entities_Projects_WithAccessAndCatalogSetting` | Risoluzione/verifica di un progetto per ID o path codificato: `200` con almeno `id`, `name`, `path_with_namespace` (campi presenti nel dettaglio progetto). Usarlo solo se serve alla strategia dell'adapter: l'elenco tag accetta già un path codificato. |
| Per la SPI elenco progetti | `GET /api/v4/projects` | Query opzionali includono `search`, `page` integer, `per_page` integer, `order_by`, `sort`, `simple`, `membership`, ecc. (vedi OpenAPI) | `200` array di `API_Entities_BasicProjectDetails`; `400` Bad request | Elenco progetti accessibili, con fixture e paginazione; se implementata la ricerca, `search` è un parametro query. Non è necessario alla sola lettura tag per `repositoryRef` già noto. |
| Opzionale, se richiesto dall'adapter | `GET /api/v4/projects/{id}/repository/tags/{tag_name}` | `id` path string **required**; `tag_name` path string **required** | `200` `API_Entities_Tag`; `403` Unauthenticated; `404` Not found | Dettaglio di un singolo tag: `200` con oggetto tag oppure `404`. Non presupporre che sia necessario per l'MVP. Codificare anche il nome del tag come parametro del percorso. |

I campi `id`, `name` e `path_with_namespace` indicati per il progetto sono solo quelli utili all’adapter, **non** l’insieme completo dei campi obbligatori dello schema. Per fixture conformi alla spec includere tutti i campi `required` e rispettare i relativi tipi nelle definizioni `API_Entities_Projects_WithAccessAndCatalogSetting` e `API_Entities_BasicProjectDetails`, incluse le definizioni annidate.

Sono tutti endpoint di **lettura**; non simulare creazione/modifica tag per l'MVP (l'OpenAPI 19.5 espone anche `POST`/`DELETE` su tag, intenzionalmente fuori scope). Token OAuth delegato fittizio nell'header `Authorization: Bearer ...`, mai in URL o fixture reali. L'istanza potrebbe restituire `404` anche quando il progetto non è visibile: non dedurre automaticamente che esista o non esista.

### Fixture minime

Predisporre 2–3 progetti fittizi e tag con nomi diversi, un progetto senza tag e uno non accessibile. Per la lista tag, l’esempio `200` deve essere conforme a `API_Entities_Tag` (campi required OpenAPI 19.5: `name`, `message`, `target`, `commit`, `protected`, `created_at`).

```json
[
  {
    "name": "v1.2.0",
    "message": "Release 1.2.0",
    "target": "0123456789abcdef0123456789abcdef01234567",
    "commit": {
      "id": "0123456789abcdef0123456789abcdef01234567",
      "short_id": "01234567",
      "created_at": "2026-01-10T08:55:00.000Z",
      "parent_ids": [],
      "title": "Release 1.2.0",
      "message": "Release 1.2.0",
      "author_name": "Dev Example",
      "author_email": "dev@example.invalid",
      "authored_date": "2026-01-10T08:55:00.000Z",
      "committer_name": "Dev Example",
      "committer_email": "dev@example.invalid",
      "committed_date": "2026-01-10T08:55:00.000Z",
      "trailers": {},
      "extended_trailers": {},
      "web_url": "https://gitlab.example.invalid/group/project/-/commit/0123456789abcdef0123456789abcdef01234567"
    },
    "protected": true,
    "created_at": "2026-01-10T09:00:00.000Z"
  }
]
```

Esempi di richieste da coprire con matching sul **path e sui parametri query separatamente**, senza dipendere dall'ordine della query:

```text
GET /api/v4/projects/42/repository/tags?page=1&per_page=2
GET /api/v4/projects/gruppo%2Fprogetto/repository/tags?page=2&per_page=2
GET /api/v4/projects/42
GET /api/v4/projects?search=demo&page=1&per_page=2
```

L'OpenAPI 19.5 non dichiara header di paginazione nella risposta `200` di questi endpoint. Se l'adapter usa header di paginazione GitLab reali (es. `X-Next-Page`, `X-Total`, `Link`), simularli come comportamento esterno alla spec, documentando l'assunzione nel test. Il risultato Axon deve includere tutte le pagine necessarie, non solo la prima; verificare anche la codifica corretta del path e l'assenza di doppia codifica.

## Matrice test

- `200` con tag e con `[]`: solo l'array vuoto significa nessun tag. Verificare la trasformazione e l'ordinamento previsto dal contratto Axon (§5.9), senza assumere che GitLab ordini per data di creazione del tag.
- Paginazione su almeno due pagine con `page`/`per_page`; ricerca progetti se supportata; progetto ID numerico e namespace codificato. Se l'adapter usa `page_token`/keyset, coprirlo esplicitamente (parametro dichiarato dall'OpenAPI 19.5).
- **Risposte dichiarate da OpenAPI 19.5**: `GET /projects/{id}/repository/tags` → `200`, `403`, `404`, `422`, `503`; `GET /projects/{id}/repository/tags/{tag_name}` → `200`, `403`, `404`; `GET /projects` → `200`, `400`. Coprire almeno i codici rilevanti per gli endpoint effettivamente usati.
- **Casi difensivi non dichiarati nell'OpenAPI 19.5 per questi endpoint** (da etichettare come tali nei test): `401`, `429` (eventuale `Retry-After`), `500`, timeout tramite ritardo WireMock, JSON malformato/corpo inatteso. Devono produrre errori espliciti, mai convertiti in lista vuota. Verificare il mapping applicabile di §5.8–§5.10; non confondere una credenziale Axon assente/revocata con una generica risposta upstream senza verificare il contratto.
- In caso di indisponibilità, l'inserimento manuale è un flusso Axon distinto e marcato `manuale`, con autore e data; il mock non deve presentarlo come lettura live.
- Verificare il bearer **fittizio** nella richiesta, senza stamparlo nei log; evitare qualsiasi token reale in fixture, test, immagini e repository.

## Organizzazione e accettazione F1-T06

Mettere mapping e fixture nel repository `axon-integrations`, con istruzioni per avvio, scelta del profilo/URL locale e arresto. Usare una porta dinamica nei test o una porta locale configurabile; non pubblicare WireMock in produzione. La versione WireMock e la modalità di esecuzione (processo o container) sono scelte implementative da fissare e verificare per la toolchain del progetto; non sono ancora pinnate qui.

F1-T06 è verificabile quando i test sono ripetibili senza rete esterna, gli scenari sopra sono coperti secondo gli endpoint effettivamente usati, gli stub SPI restano disponibili e la matrice profili/avvio è documentata. I test WireMock verificano solo il contratto simulato; disponibilità, permessi, paginazione e comportamento dell'istanza GitLab reale richiedono un collaudo successivo dall'ambiente applicativo dopo T-16.
