# Simulazione Jira Cloud con WireMock

## Scopo e confini

Jira Cloud non è raggiungibile in modo affidabile dalle workstation di sviluppo e i flussi foreground Jira 3LO sono subordinati al gate **T-08** (non superato). In `axon-integrations`, l’adapter HTTP di `JiraPort` usa WireMock in `dev`/`test` per simulare **le API HTTP upstream Jira Cloud**, senza stub Java separati. I mapping da soli non costituiscono un adapter funzionante: avvio di WireMock, configurazione URL e implementazione della porta vanno verificati.

Il servizio Axon espone contratti distinti sotto `/integrations/v1/jira/...` (es. `POST /integrations/v1/jira/validate-jql`, §5.9 del [design](progettazione-tecnica-mvp.md#59-contratti-requestresponse-integrations)). **Non** configurare questi percorsi Axon come endpoint Jira upstream in WireMock. L'autorizzazione Axon (JWT utente, membership macro-app, ruolo) è responsabilità di Axon, non dei mapping Jira.

Il gate **T-08 resta aperto**: simulazioni e test locali HTTP non abilitano né sostituiscono la verifica end-to-end 3LO, il callback, la custodia/refresh/revoca token 3LO e la ricerca foreground live. La validazione JQL e la ricerca background usano invece il token tecnico della macro-app, secondo il design. Nessuna credenziale reale, token reale, URL di tenant reale o dato sensibile nei mapping o nei log; usare solo valori fittizi. Niente fallback silenzioso a WireMock o mock in `prod` e nessuna rete esterna nei test. L'integrazione live si verifica dal runtime applicativo dopo il gate.

## Endpoint da simulare

Riferimento: OpenAPI Jira Cloud REST API v3 (`openapi: 3.0.1`), file `swagger-v3.v3.json` pubblicato da Atlassian; copia nel repository: [`jira-cloud-swagger-v3.json`](jira-cloud-swagger-v3.json). Riferimenti documentali: [Jira Cloud REST API v3](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/), [JQL](https://confluence.atlassian.com/x/egORLQ), [Search for issues using JQL enhanced search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/#api-rest-api-3-search-jql-get).

### Autenticazione simulata

Il mock verifica l'header inviato dall'adapter e restituisce risposte controllate; **non** verifica credenziali, scope o permessi Jira reali. Non presumere che tutte le chiamate usino lo stesso meccanismo:

- **Foreground 3LO:** nei test del client simulare `Authorization: Bearer <valore-fittizio>`. La chiamata e la lettura live restano subordinate a T-08; il mock non supera il gate.
- **Validazione JQL e ricerca background:** usare il token tecnico della macro-app, simulando nel test il formato che verrà scelto per l'adapter. Il meccanismo effettivo non è ancora fissato: se sarà Basic, usare esclusivamente username e token fittizi; non assumere Bearer.
- Configurare scenari distinti per header atteso, assente e credenziale simulata errata, associando risposte controllate (ad esempio `401` per l'errore di autenticazione); questa è una **policy del mock**, non una garanzia sui permessi o sul comportamento dell'endpoint reale.

Nessuna credenziale reale, token o secret in fixture, mapping, immagini o log. Evitare che l'header `Authorization` compaia nei log e nei report; proteggere anche il request journal di WireMock, che può conservare richieste complete. Se non è possibile escludere l'header, disattivare il journal oppure limitarne l'accesso e cancellarlo a fine test. Usare comunque solo valori fittizi, senza stamparli.

| Priorità | Metodo e percorso upstream | Parametri / body (OpenAPI v3) | Risposte OpenAPI v3 | Scopo e comportamento da simulare |
|---|---|---|---|---|
| MVP | `POST /rest/api/3/jql/parse` | Query `validation` **required** (`strict` default, `warn`, `none`). Body `application/json` `JqlQueriesToParse` **required**: `queries: string[]` (obbligatorio; ogni stringa min 1 carattere) | `200` `ParsedJqlQueries`; `400` `ErrorCollection`; `401` | Validazione/parsing JQL nel contesto dell'utente autenticato. Con `strict`, errori di validazione devono emergere come errori della query parsata; con input malformato della richiesta rispondere `400`. Non usare questo mock per asserire autorizzazioni Jira reali. |
| MVP | `POST /rest/api/3/search/jql` | Body `application/json` `SearchAndReconcileRequest` (campi usati: `jql`, `maxResults`, `nextPageToken`, `fields`, `expand`, `properties`, `fieldsByKeys`, `reconcileIssues`, `includeArchivedProjects`) | `200` `SearchAndReconcileResultsDto`; `400`; `401` | Ricerca issue con JQL (enhanced search). Restituire `issues`, `isLast`/`nextPageToken` coerenti con paginazione. Usare per i test del client di ricerca; non confondere risultato vuoto con errore upstream. |
| MVP | `GET /rest/api/3/search/jql` | Query opzionali: `jql`, `nextPageToken`, `maxResults`, `fields[]`, `expand`, `properties[]`, `fieldsByKeys`, `failFast`, `reconcileIssues[]`, `includeArchivedProjects` | `200` `SearchAndReconcileResultsDto`; `400`; `401` | Variante GET della enhanced search. Stesso contratto logico della POST; utile se l'adapter usa GET per query brevi. |
| Opzionale | `POST /rest/api/3/search/approximate-count` | Body `application/json` `JQLCountRequestBean` | `200`; `400`; `401` | Conteggio stimato issue per JQL bounded. Includere solo se l'adapter lo usa. |
| Opzionale | `POST /rest/api/3/jql/match` | Body `application/json` `IssuesAndJQLQueries` | `200`; `400` | Verifica match issue/JQL (max 50 issue, 10 query). Non è validazione sintattica; includere solo se necessario. |

Endpoint **fuori scope** per questo documento: `/rest/api/3/search` e `/rest/api/3/search` POST/GET legacy (`searchForIssuesUsingJql*`) sono marcati deprecated/"Currently being removed" nell'OpenAPI; non basare nuovi mock su questi endpoint. I flussi Jira 3LO/callback/token e la ricerca incident Axon foreground restano subordinati a T-08.

## Fixture minime

Predisporre almeno: una JQL valida che restituisce issue, una JQL valida che restituisce lista vuota, una JQL invalida/syntax error, un caso di errore upstream/timeout, e una richiesta con body malformato.

### Parse JQL (`POST /rest/api/3/jql/parse`)

Esempio richiesta (`validation=strict`):

```json
{
  "queries": [
    "project = AXON AND status = Open ORDER BY created DESC"
  ]
}
```

Esempio minimale di risposta `200` conforme a `ParsedJqlQueries` (campo required: `queries`; ogni `ParsedJqlQuery` richiede `query`):

```json
{
  "queries": [
    {
      "query": "project = AXON AND status = Open ORDER BY created DESC",
      "errors": [],
      "warnings": []
    }
  ]
}
```

La fixture omette `structure`, che non è obbligatoria nello schema: è adatta ai test che consumano solo `query` ed errori, non prova il parsing dell'albero JQL. La specifica inclusa combina `additionalProperties: false` e `anyOf` in `JqlQueryClause`, creando un conflitto nella validazione delle clausole annidate. Se l'adapter consumerà `structure`, verificare le risposte reali e questa incompatibilità prima di dichiarare conforme una fixture con l'albero; non modificare silenziosamente lo schema di riferimento.

Esempio risposta `200` per JQL invalida (con `validation=strict` o `warn`, a seconda del caso simulato; mantenere coerenza con il parametro):

```json
{
  "queries": [
    {
      "query": "project = AXON AND status =",
      "errors": [
        "The JQL query is invalid near 'status ='."
      ]
    }
  ]
}
```

### Ricerca issue (`POST /rest/api/3/search/jql`)

Esempio richiesta:

```json
{
  "jql": "project = AXON AND status = Open ORDER BY created DESC",
  "maxResults": 50,
  "fields": ["summary", "status", "updated"]
}
```

Esempio risposta `200` conforme a `SearchAndReconcileResultsDto` (campi tipici: `issues`, `isLast`; `nextPageToken` presente se non ultima pagina):

```json
{
  "isLast": true,
  "issues": [
    {
      "id": "10001",
      "key": "AXON-1",
      "self": "https://jira.example.invalid/rest/api/3/issue/10001",
      "fields": {
        "summary": "Incidente di prova",
        "status": {
          "name": "Open"
        },
        "updated": "2026-12-01T10:00:00.000+0000"
      }
    }
  ]
}
```

Esempio risposta `200` senza risultati:

```json
{
  "isLast": true,
  "issues": []
}
```

## Matrice test

- **Parse JQL valido**: `200` con `queries[].errors` assente o vuoto e `query` presente; verificare che la JQL inviata sia riflessa correttamente.
- **Parse JQL invalido**: `200` con errori di parsing/validazione nella query, oppure comportamento coerente con `validation` (`strict`/`warn`/`none`); non confondere con errore di trasporto.
- **Parse richiesta invalida**: simulare `400` per richieste invalide, ad esempio body malformato, `queries` mancante o parametri non validi. La spec dichiara `400` per richiesta invalida e richiede `queries`, ma non specifica un codice per ogni caso. Un array `queries` vuoto è un caso difensivo da verificare sull’istanza: lo schema usa `minLength` sull’array, non `minItems`, quindi non dimostra il divieto di array vuoti.
- **Search JQL con risultati**: `200` con `issues` non vuoti; verificare mapping dei campi richiesti.
- **Search JQL senza risultati**: `200` con `issues: []` e `isLast: true`; non trattare come errore.
- **Paginazione search**: se non `isLast`, simulare `nextPageToken` e pagina successiva coerente; verificare che il client non si fermi alla prima pagina.
- **Risposte dichiarate da OpenAPI**: `POST /jql/parse` → `200`, `400`, `401`; `GET|POST /search/jql` → `200`, `400`, `401`; `POST /search/approximate-count` → `200`, `400`, `401`; `POST /jql/match` → `200`, `400`.
- **Casi difensivi non dichiarati nell'OpenAPI per questi endpoint** (etichettare come tali): `403`, `404`, `429` (eventuale `Retry-After`), `500`/`503`, timeout tramite ritardo WireMock, JSON malformato/corpo inatteso. Devono produrre errori espliciti, mai convertiti in lista vuota o "JQL valida".
- **Autenticazione simulata**: verificare il formato dell’header per ciascun flusso come descritto sopra, più i casi assente/errato; nessuna credenziale reale e nessun header di autorizzazione nei log o nei report.
- **Coerenza Axon**: errori/indisponibilità upstream non devono essere mappati a `valid: false` nel contratto Axon `POST /integrations/v1/jira/validate-jql`; il mapping Axon deve distinguere esito di validazione da errore upstream (502/503/504 secondo §5.8/§5.9).

## Organizzazione e accettazione

Mettere mapping e fixture nel repository `axon-integrations`, con istruzioni per avvio, scelta del profilo/URL locale e arresto. Usare una porta dinamica nei test o una porta locale configurabile; non pubblicare WireMock in produzione. La versione WireMock e la modalità di esecuzione (processo o container) sono scelte implementative da fissare e verificare per la toolchain del progetto; non sono ancora pinnate qui.

La specifica è verificabile quando i test sono ripetibili senza rete esterna, gli scenari sopra sono coperti secondo gli endpoint effettivamente usati, gli adapter delle porte sono configurati verso WireMock in `dev`/`test` e la matrice profili/avvio è documentata. I test WireMock verificano solo il contratto simulato; disponibilità, permessi, paginazione, comportamento reale Jira Cloud e flussi 3LO richiedono collaudo dall'ambiente applicativo dopo T-08.
