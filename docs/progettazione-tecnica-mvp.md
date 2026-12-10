# Progettazione tecnica MVP Axon

**Stato:** approvata dall'utente il 1 dicembre 2026 (decisione raccolta). È la baseline implementabile di Axon. Il superamento dei gate T-08 (Jira 3LO) e T-16 (callback GitLab) non è condizione di approvazione; resta prerequisito all'implementazione dei soli flussi subordinati (§5.9, §11). Le verifiche con sistemisti/DBA elencate in §10 restano prerequisiti di implementazione per le rispettive aree, non condizioni di approvazione.

**Riferimenti:** [Analisi architetturale e decisioni](analisi-preliminare-costruzione-axon.md), [specifica MVP e criteri di accettazione](specifica-mvp-scenari-criteri-accettazione.md), [inventario Tutor](tutor-inventario-iniziale.md).

## 1. Scopo e regole

Questo documento definisce confini applicativi, modello dati, API, sicurezza, integrazioni e verifiche di Axon; è stato approvato dall'utente il 1 dicembre 2026 ed è vincolante per l'implementazione. Le decisioni sono riportate come vincoli; le verifiche residue con sistemisti/DBA e i due gate T-08/T-16 (prerequisiti dei flussi subordinati) sono elencati in §10.

Nessun segreto o token va riportato in questo documento, nel codice, nelle immagini, nei manifest versionati o nei log. Questo documento non introduce framework, servizi o strumenti diversi da quelli già concordati.

## 2. Vincoli tecnici già concordati

- Backend Java/Quarkus, frontend Angular, database PostgreSQL.
- Frontend e backend devono essere immagini distinte. Direzione raccolta dall'utente: tre servizi backend per dominio (catalogo, Release, integrazioni), quindi quattro immagini/deployment complessivi includendo il frontend. Confini, dati e comunicazione tra servizi vanno ancora progettati prima dell'implementazione. Deploy su Kubernetes nel namespace `tutor`.
- Keycloak dedicato, realm `axon`, OIDC Authorization Code + PKCE per Angular; Quarkus valida i token e applica le autorizzazioni lato server.
- Ruoli applicativi `DEVELOPER`, `TEAM_LEADER` e `AXON_ADMIN`. Le associazioni e i ruoli Developer/Team Leader sono scoped per macro-app tramite gruppi Keycloak specifici; Team Leader include i permessi Developer nella stessa macro-app. `AXON_ADMIN` gestisce utenti, configurazione e gruppi da Axon, senza permessi Team Leader impliciti. Il mapping tecnico dei gruppi nei claim resta da definire.
- Developer/Team Leader creano e gestiscono macro-app alle quali sono associati; chi crea una macro-app diventa automaticamente Team Leader della stessa. Solo Team Leader registra promozioni e completamento.
- PostgreSQL è nello stesso cluster ed è gestito dai DBA. Direzione scelta: schema PostgreSQL e changelog Liquibase separati per ciascun servizio; le migrazioni devono essere compatibili con i rollout.
- Le credenziali persistite in PostgreSQL sono cifrate applicativamente. La chiave di cifratura è separata dal DB e iniettata al workload tramite Kubernetes Secret cifrato in etcd. Nessun KMS/secret manager dedicato è previsto.
- Il primo deploy è manuale; l'automazione CD per Axon è rinviata. Non sono previsti pipeline o deploy avviati dal prodotto.
- GitLab non è raggiungibile dalle workstation degli sviluppatori; il workload Axon nel cluster lo raggiunge. Gli utenti accedono a GitLab dal browser. In locale si usano adapter simulati; le verifiche live si eseguono dall'ambiente applicativo.
- Jira foreground: OAuth 2.0 3LO approvato ma da verificare end-to-end prima di adottarlo nei flussi; API token personali solo fallback. Validazione JQL e query background usano il token tecnico della macro-app.
- SMTP aziendale TLS/autenticato; reminder giornaliero, finestra oraria configurabile e una sola notifica in-app/email per utente nella data a sette giorni dalla scadenza.

## 3. Confini applicativi proposti

### 3.1 Componenti logici

**Direzione scelta per approfondimento:** tre servizi backend separati per domini funzionali, oltre al frontend. I nomi e i confini qui sotto sono candidati; proprietà dei dati, API interne, autenticazione tra servizi e consistenza devono ancora essere concordati prima di implementare.

1. **API e sicurezza:** autenticazione OIDC, autorizzazione, validazione input e mapping richieste/risposte.
2. **Dominio e casi d'uso:** regole macro-app, membership, componenti, ambienti, Release, snapshot e promozioni.
3. **Persistenza:** repository PostgreSQL e migrazioni Liquibase.
4. **Integrazioni:** adapter Jira, GitLab e SMTP, separati dal dominio e sostituibili con mock nei test.
5. **Notifiche e audit:** registrazione eventi e reminder idempotenti.

| Servizio candidato | Responsabilità candidata | Dati di cui potrebbe essere owner | Dipendenze da definire |
|---|---|---|---|
| `axon-catalog` | Macro-app, componenti, ambienti e chiamate di amministrazione membership a Keycloak | Macro-app, componenti, ambienti e configurazioni di catalogo | Può emettere eventi di modifica catalogo quando saranno identificati i consumer; risponde in modo sincrono alle letture authoritative usate da `axon-release`; richiede validazione JQL interattiva a `axon-integrations`. |
| `axon-release` | Release, snapshot, confronto, promozioni e transizioni di stato | Release, snapshot, promozioni e audit correlato | Legge in modo sincrono il catalogo corrente durante la creazione e riceve tag live da `axon-integrations`; eventi asincroni solo per consumer approvati. |
| `axon-integrations` | Adapter GitLab/Jira/SMTP, token tecnici, query incident e reminder | Configurazioni/credenziali d'integrazione, esiti e consegne notifiche | Risponde sincronicamente a letture tag/JQL interattive; eventuali consumer di eventi cross-service sono da identificare. Il reminder corrente è un processo interno al servizio. |

Questa ripartizione implica quattro immagini/deployment complessivi includendo Angular. Il taglio meno granulare `axon-core` (catalogo+Release) e `axon-integrations` resta un'alternativa non selezionata in questa fase: avrebbe tre immagini totali e meno contratti interni, ma non rispetta la direzione scelta dei tre servizi di dominio.

**Decisioni raccolte:** uno schema PostgreSQL e un changelog Liquibase per ciascun servizio; eventi asincroni per propagazione e processi durevoli; letture/validazioni interattive sincrone; OAuth 2.0 client credentials per l'autenticazione service-to-service, con identità macchina distinta per servizio e TLS; outbox transazionale e deduplicazione/inbox consumer, con garanzia at-least-once. In particolare `axon-release` legge il catalogo authoritative al momento della creazione e, se `axon-catalog` non risponde, non salva una Release parziale. Trasporto degli eventi, retry/recovery e coerenza concorrente sono raccolti (policy outbox e `MembershipChanged` in §3.3; reservation/fencing in §3.4 e §5.3); il broker va ancora approvato con i sistemisti. Audience, scope/permessi, provisioning dei client e custodia delle credenziali tecniche OAuth devono essere concordati con i sistemisti; non inoltrare il bearer token dell'utente come autenticazione tra servizi. Ogni servizio avrà almeno una replica iniziale secondo la decisione operativa esistente.

**Direzione approvata per affidabilità eventi:** il produttore salva l'evento nell'outbox nella stessa transazione del dato di dominio; un publisher lo inoltra al broker con retry. La consegna è at-least-once, quindi i consumer registrano/deduplicano l'`eventId` (inbox o meccanismo equivalente) prima di applicare l'effetto, tollerando riconsegne. Il broker resta da approvare operativamente dai sistemisti (RabbitMQ è la shortlist candidata); retention, dispatcher, DLQ e backlog sono definiti nella policy in §3.3; il runbook di recovery va predisposto prima di attivare il dispatcher.

**Contratto eventi:** envelope comune fissato in §3.3 insieme alla policy outbox; `ReleaseCreated` e `MembershipChanged` restano candidati finché non sono approvati consumer; non si assume un broker specifico: RabbitMQ è la shortlist candidata, subordinata ad approvazione dei sistemisti.

Angular presenta i dati e guida i flussi, ma non è l'autorità per permessi o transizioni. Quarkus applica tutte le regole e registra autore e timestamp usando l'identità autenticata.

### 3.2 Comunicazione browser e ingress

**Decisione raccolta:** frontend e API avranno host distinti: `https://axon.fmuiapps.com` e `https://api.axon.fmuiapps.com`; Keycloak resta su `https://auth.axon.fmuiapps.com`.

Con origini browser distinte, il backend dovrà consentire CORS dall'origine Angular `https://axon.fmuiapps.com` e gli header/metodi necessari al bearer token OIDC. La policy precisa (preflight, header e uso/non uso di cookie) va concordata; niente wildcard in produzione. Nginx Ingress instrada ogni host verso i workload approvati.

**Decisione raccolta:** un solo host `api.axon.fmuiapps.com`; l'Ingress API condiviso instrada per prefisso (`/catalog/*` → `axon-catalog`, `/releases/*` → `axon-release`, `/integrations/*` → `axon-integrations`) con path preservato, senza riscrittura; nessun API gateway dedicato; gli endpoint interni non sono esposti dall'Ingress (§5.2).

La scelta dell'host non stabilisce immagini base, porte, path di health, regole di rewrite o valori Helm: sono dettagli di deploy. I sistemisti dovranno predisporre DNS, TLS e Ingress anche per `api.axon.fmuiapps.com`.

### 3.3 Eventi e flussi che richiedono risposta immediata — confronto

#### Trasporto degli eventi

| Opzione | Vantaggi | Costi/limiti | Considerazioni Axon |
|---|---|---|---|
| Broker dedicato | Pub/sub tra servizi, consumer indipendenti, supporto a retry e dead-letter secondo il broker. | Nuovo workload stateful da installare/monitorare/aggiornare, con storage persistente, auth/TLS, backup e runbook a carico dei responsabili di piattaforma. | L'utente ha confermato che in azienda non è presente un broker e ha chiesto una shortlist; il broker richiede approvazione operativa dei sistemisti. |
| Trasporto basato su PostgreSQL | Riutilizza il PostgreSQL già previsto; outbox/inbox può garantire persistenza e deduplicazione. | Serve definire dispatcher o schema di trasporto condiviso; polling, retention e volume eventi aggiungono carico al DB e accoppiamento operativo. | L'utente ha indicato di preferire un broker; l'opzione resta solo termine di confronto, non la direzione preferita. |

**Shortlist da valutare:**

| Broker | Possibile adeguatezza | Limiti/validazioni necessarie |
|---|---|---|
| **RabbitMQ** | Primo candidato per la prova di fattibilità: broker diffuso per code e routing flessibile, adatto a comandi e notifiche asincrone. | Verificare connector Quarkus e protocollo/feature scelti, topologia affidabile, gestione code, DLQ, backup e supporto operativo. |
| **Apache ActiveMQ Artemis** | Alternativa da confrontare: broker di code/eventi con AMQP 1.0, compatibile in linea di principio con il connettore Quarkus da valutare. | Verificare compatibilità della versione del connettore Quarkus, persistenza/HA su Kubernetes, monitoraggio, backup e disponibilità del supporto operativo. |
| **Apache Kafka** | Utile se servono log durevoli, replay esteso, molti consumer indipendenti o grandi volumi. | Per il perimetro MVP appare più pesante del necessario; va scelto solo se esiste una motivazione di replay/streaming o una piattaforma già gestita. |

**Direzione scelta per la prova di fattibilità:** RabbitMQ come primo candidato, con Artemis come alternativa. Non introdurrei Kafka per Axon MVP senza un requisito concreto di streaming/replay. La scelta non è ancora definitiva: prima di approvare il broker vanno verificati con la versione Quarkus scelta il connector/protocollo, persistenza e recupero dei messaggi, DLQ, autenticazione/TLS e operatività Kubernetes con i sistemisti.

**Gate PoC broker — piano e prerequisiti:** RabbitMQ è il primo candidato, Artemis resta alternativa. **Versione di prova concordata:** Quarkus 4.0.1, in origine per un PoC locale di compatibilità; dal 1 dicembre 2026 (decisione raccolta, F1-T03.4) **4.0.1 è la baseline pinned di tutto il progetto**, non più "solo PoC". In questa release sono presenti i connector `quarkus-messaging-rabbitmq` e `quarkus-messaging-amqp` ([release 4.0.1](https://github.com/quarkusio/quarkus/releases/tag/4.0.1), [RabbitMQ connector](https://github.com/quarkusio/quarkus/tree/4.0.1/extensions/smallrye-reactive-messaging-rabbitmq), [AMQP connector](https://github.com/quarkusio/quarkus/tree/4.0.1/extensions/smallrye-reactive-messaging-amqp)). L'utente ha indicato che per ora la prova deve essere locale e il namespace Kubernetes non è autorizzato. Servono comunque runtime Java/build e container sulla workstation. Il test locale può verificare compatibilità e semantica base, ma non dimostra persistenza/HA Kubernetes, network policy, secret management o runbook operativi. Per le prove cluster servono approvazione esplicita dei sistemisti, storage persistente, TLS/autenticazione e owner operativo; non creare risorse nel cluster senza approvazione.

**Prove minime del PoC, con lo stesso evento e carico rappresentativo per ogni broker candidato:**

1. Pubblicare e consumare un evento persistente con ack solo dopo commit del consumer; dimostrare outbox atomica e deduplicazione `eventId` (at-least-once, non exactly-once).
2. Simulare duplicato, errore transitorio e consumer arrestato prima/dopo il commit; verificare retry senza doppio effetto né perdita.
3. Riavviare consumer e broker; verificare recupero dei messaggi persistenti, gestione DLQ e procedura di replay/recovery.
4. Verificare TLS/autenticazione, isolamento permessi, rotazione credenziali senza segreti in codice/log, metrics e alert di backlog/errori.
5. Far valutare ai sistemisti persistenza/HA, backup/restore, risorse, upgrade, runbook e on-call per il servizio scelto.

**Criterio di uscita:** tutte le prove funzionali e di recovery passano, requisiti operativi hanno owner/approvazione, e viene registrato un confronto RabbitMQ/Artemis; altrimenti il broker resta candidato e non si autorizza il coding dell'adapter definitivo. Il PoC non usa dati/credenziali reali e non installa workload senza approvazione.

Qualunque opzione richiede contratti versionati, `eventId`, correlazione, retry limitati, idempotenza del consumatore e gestione degli eventi non elaborabili. Non si assume consegna exactly-once.

#### Semantica delle richieste

| Opzione | Esempi | Effetto sul prodotto e sui servizi |
|---|---|---|
| **Ibrida** — sincrono per query/risposte interattive, eventi per modifiche e processi durevoli | Leggere componenti/ambienti; inviare richiesta per tag live o validazione JQL; propagare cambi catalogo, promozioni e reminder con eventi. | UI più immediata e minore gestione di workflow pendenti; i servizi devono essere raggiungibili per le query e occorrono API interne protette. |
| **Tutto asincrono tra servizi** | Richieste tag/JQL e creazione Release avviate come comandi/eventi con esito correlato. | Maggiore disaccoppiamento e tolleranza alle indisponibilità temporanee, ma UI deve mostrare `in attesa`/esito; richiede correlazione, timeout di business, retry e workflow/saga. La Release non può diventare `PIANIFICATO` finché lo snapshot completo non è pronto. |

**Decisione raccolta:** adottare il modello ibrido. Le query/validazioni interattive rispondono sincronicamente; modifiche durevoli, propagazione tra servizi e processi background usano eventi asincroni. In creazione Release, `axon-release` interroga sincronicamente il catalogo authoritative e non persiste una Release se il catalogo è indisponibile. La variante completamente asincrona non è selezionata. Timeout, retry e comportamento di errore per ogni flusso sincrono sono fissati in §5.10; la distinzione errore esterno/risultato vuoto è mantenuta ovunque.

### 3.4 Flussi end-to-end — proposta da rivedere

I diagrammi fissano solo le decisioni già raccolte; contratto HTTP, versioni catalogo e nomi evento restano proposte.

#### Creazione Release e snapshot completo

```mermaid
sequenceDiagram
    actor Dev as Developer/Team Leader
    participant UI as Angular
    participant Cat as axon-catalog
    participant Int as axon-integrations
    participant Rel as axon-release
    participant DB as Schema Release
    participant Dispatcher as Outbox dispatcher
    participant Bus as Broker (candidato RabbitMQ)

    Dev->>UI: Avvia creazione Release
    UI->>Cat: Leggi componenti e ambienti (sincrono)
    Cat-->>UI: Catalogo corrente + revisione
    UI->>Int: Leggi tag GitLab (sincrono)
    alt GitLab disponibile
        Int-->>UI: Tag live
    else GitLab non disponibile
        UI-->>Dev: Consenti inserimento manuale con fonte/audit
    end
    Dev->>UI: Seleziona SemVer, base, target e tag
    UI->>Rel: Crea Release con snapshot completo e catalogRevision
    Rel->>Cat: Verifica expectedRevision e crea reservation (proposta)
    Cat-->>Rel: Reservation + contesto authoritative, oppure 409
    alt Reservation valida e snapshot coerente
        Rel->>DB: Transazione: Release + snapshot completo
        opt Consumer ReleaseCreated approvato per MVP
            Rel->>DB: Aggiunge evento outbox nella stessa transazione
        end
        DB-->>Rel: Commit
        Rel->>Cat: Completa reservation (idempotente)
        Cat-->>Rel: Reservation chiusa
        Rel-->>UI: Release PIANIFICATO
        opt Consumer ReleaseCreated approvato per MVP
            Dispatcher->>DB: Legge eventi outbox non pubblicati
            DB-->>Dispatcher: ReleaseCreated
            Dispatcher-->>Bus: Pubblica evento asincrono
        end
    else Conflitto revisione, Catalog indisponibile o snapshot incoerente
        opt Reservation creata e raggiungibile
            Rel->>Cat: Cancella reservation (idempotente)
        end
        Rel-->>UI: Errore esplicito - nessuna Release parziale
    end
```

**Decisione raccolta:** se la revisione del catalogo cambia tra la selezione UI e il salvataggio, `axon-release` rifiuta la richiesta con `409`, la UI ricarica il catalogo e chiede di riconfermare lo snapshot. Se il catalogo è indisponibile, la Release non viene salvata; l'errore resta distinto da uno snapshot incompleto.

##### Contratto sincrono `axon-release` ↔ `axon-catalog` (contratti completi in §5.3)

Le rotte, i DTO e le regole sono dettagliati in §5.3–§5.9; questa sezione resta lo schema logico del flusso. Il formato concreto di errori e codici è fissato in §5.8.

1. **Caricamento del form:** Angular chiede ad `axon-catalog` il contesto authoritative per la macro-app con il `catalogRevision` opaco (§5.3).
2. **Invio creazione:** Angular invia ad `axon-release` SemVer, base, target, snapshot completo (component ID, tag e provenienza) e la `catalogRevision` caricata. `axon-release` non considera autorevole l'elenco componenti/ambienti inviato dal browser.
3. **Validazione backend:** `axon-release` usa una chiamata service-to-service autenticata verso `axon-catalog` (client identity e audience dedicate, TLS; non inoltra il bearer utente) per verificare la revisione e ottenere il contesto authoritative. La risposta deve consentire di verificare che lo snapshot includa i componenti previsti e che il target sia ammesso. Solo dopo la validazione `axon-release` salva Release e snapshot completi in una singola transazione locale, conservando la revisione catalogo usata.

**Esiti HTTP:** revisione non più corrente → `409 CATALOG_REVISION_CONFLICT` con la revisione corrente nelle estensioni, senza salvare; modifica del release-context durante `HELD` → `409 CATALOG_CONTEXT_RESERVED` retryable, senza accodare; catalogo indisponibile/timeout → `502`/`503`/`504`, senza salvataggio; snapshot incompleto/non coerente → `422 SNAPSHOT_INVALID`. Formato concreto in §5.8.

**Concorrenza:** il solo schema “leggi la revisione corrente, confrontala, poi salva in `axon-release`” lascia una finestra TOCTOU: `axon-catalog` potrebbe cambiare dopo la risposta positiva e prima del commit della Release. Per mantenere il requisito rigoroso “nessun cambiamento prima del commit” si adotta una **reservation/fencing** lato Catalog: una richiesta idempotente con `expectedRevision` e `operationId` confronta la revisione e, se coincide, impedisce temporaneamente modifiche al contesto fino alla risoluzione della creazione Release (`POST /internal/v1/macro-applications/{id}/release-reservations`, poi `POST /internal/v1/release-reservations/{reservationId}/complete` o `/cancel`). Se la transazione locale Release fallisce, `axon-release` cancella la reservation in modo idempotente e non crea la Release; se la cancellazione ha esito incerto, la reservation resta attiva fino alla riconciliazione. Se la Release è già stata committata ma la conferma della reservation fallisce o va in timeout, non si annulla la Release né si sblocca alla cieca il Catalog: si conserva l'ID reservation nella Release, si ritenta la conferma in modo idempotente e si riconcilia l'esito.

**Decisioni raccolte sulla reservation incerta:** mantenerla attiva finché `axon-release` conferma il commit o l'annullamento, oppure una riconciliazione ne verifica lo stato terminale; non sbloccarla per il solo trascorrere di un timeout. Durante l'attesa si bloccano solo le modifiche al contesto release della macro-app interessata, e si genera un allarme se il blocco si prolunga. `axon-catalog` possiede il riconciliatore; i tentativi di modifica al contesto durante `HELD` vengono rifiutati con `409` retryable. Sono ammesse più reservation concorrenti sulla stessa macro-app se riferite alla revisione bloccata: il contesto resta fenced finché tutte non sono `COMPLETED` o `CANCELLED`. Soglia allarme (15 min, escalation 1h), retry policy del riconciliatore e recovery delle orfane sono raccolti più sotto, con endpoint/status query definiti in §5.3. **Direzione concordata:** mantenere il requisito rigoroso `409` fino al commit e adottare reservation/fencing; il semplice controllo ottimistico non è sufficiente. Passare a una validazione finale senza reservation indebolirebbe il requisito e richiederebbe una nuova decisione.

##### Protocollo di riconciliazione reservation (proposta)

**Identificativo e stato durevole:** ogni tentativo logico ha un `operationId`/idempotency key stabile, persistito da `axon-release` nello stato `PREPARING` prima di chiedere la reservation. La UI genera una chiave stabile per ogni submit della stessa creazione e la riusa in tutti i retry; `axon-release` la persiste come `operationId`. Il Catalog riceve lo stesso ID insieme a `expectedRevision`; una ripetizione identica restituisce la stessa reservation, mentre riusare l'ID con parametri diversi è un conflitto. L'ID reservation viene salvato da `axon-release` prima del commit finale.

| Stato dell'operazione in `axon-release` | Significato esposto al Catalog |
|---|---|
| `PREPARING` | La creazione è avviata ma non è ancora in uno stato terminale; può essere ripresa o annullata in modo durevole. |
| `COMMITTED` | Release e snapshot sono stati committati nella stessa transazione; il record include `operationId` e `reservationId`. |
| `ABORTED` | La creazione è definitivamente fallita e nessuna Release è stata committata per quell'operazione. |

La reservation in `axon-catalog` segue `HELD` → `COMPLETED` oppure `CANCELLED`. `HELD` fissa la revisione e impedisce modifiche ai soli dati inclusi nel release-context per quella macro-app. Completamento e cancellazione sono idempotenti. **Decisioni raccolte:** si consentono più reservation `HELD` contemporaneamente sulla stessa macro-app, purché tutte confrontino e fissino la stessa revisione; completare/cancellare una reservation non sblocca il contesto se ne resta un'altra `HELD`. Le modifiche al contesto in tale finestra vengono rifiutate con `409` retryable, non accodate.

**Flusso proposto:**

1. `axon-release` persiste `PREPARING`, poi chiede la reservation al Catalog con `operationId` e `expectedRevision`.
2. Il Catalog confronta la revisione e crea `HELD` atomicamente. Se non coincide, risponde `409 CATALOG_REVISION_CONFLICT` e non crea reservation; `axon-release` rende terminale l'operazione senza salvare una Release.
3. Con reservation valida, `axon-release` valida lo snapshot e committa Release + snapshot + stato `COMMITTED` nella stessa transazione.
4. Dopo il commit, `axon-release` chiede al Catalog di completare la reservation. Se il commit è definitivamente fallito, registra `ABORTED` in modo durevole e chiede di cancellarla. Se l'esito del commit è incerto, verifica lo stato sul DB autorevole: non registra `ABORTED` e non chiede lo sblocco finché non può dimostrare che nessuna Release è stata committata; in caso di DB indisponibile l'operazione resta non terminale e la reservation resta `HELD`.
5. **Riconciliatore concordato: `axon-catalog`**, perché il Catalog possiede la reservation e controlla i write concorrenti. Interroga un endpoint service-to-service di `axon-release`, per esempio `GET /internal/v1/release-operations/{operationId}`: `COMMITTED` → completa; `ABORTED` → cancella; `PREPARING`, timeout o servizio non disponibile → mantiene `HELD`, ritenta e allarma oltre la soglia. `404`/stato incoerente → mantiene `HELD` e allarma; non equivale a prova di annullamento.

La query di stato legge lo stato durevole autorevole dell'operazione, non una cache. Se la risposta del `POST /releases` si perde dopo il commit, il retry con lo stesso `operationId` restituisce la stessa Release, senza duplicarla. I servizi usano credenziali M2M distinte, audience del destinatario e TLS; nessun bearer utente viene inoltrato.

**Decisioni raccolte — riconciliatore e orfane:**
- Retry del riconciliatore: backoff crescente (per esempio 5s → 30s → 2min), poi un tentativo ogni 5 minuti fino alla risoluzione, senza numero massimo di tentativi: lo sblocco su timeout non è ammesso.
- Allarme: una reservation `HELD` con esito incerto genera allarme dopo 15 minuti e escalation dopo 1 ora; il blocco non si rimuove automaticamente in nessun caso.
- Operazioni `PREPARING` orfane: un job periodico in `axon-release` marca `ABORTED` solo le operazioni `PREPARING` più vecchie di una soglia configurata (proposta iniziale: 24h) dopo aver verificato che il Catalog non possiede alcuna reservation associata; altrimenti l'operazione resta in attesa di riconciliazione.
- Coordinamento atomico: l'acquisizione della reservation e le mutation del release-context nel Catalog sono serializzate nella stessa transazione DB, tramite lock sulla riga di fencing (o tabella equivalente); nessun accodamento né lock applicativo cross-service. I dettagli fisici (tipo di lock, isolamento) vanno concordati con i DBA.

**Da definire prima dell'implementazione:** finestra/canale esatti per allarme ed escalation, soglia del janitor e coordinamento atomico nei dettagli fisici (lock, isolamento, collisione/algoritmo hash della `catalogRevision`). Non applicare una scadenza automatica mentre l'esito è incerto.

**Letture integrazioni sincrone:** Angular richiede i tag live a `axon-integrations` mentre l'utente seleziona i componenti; la validazione JQL e la ricerca incident foreground restituiscono risposta immediata da Jira. Errori/timeout devono essere espliciti e non equivalere a liste vuote. Solo per tag GitLab è consentito il fallback manuale già approvato; le query Jira non hanno un fallback manuale di risultati.

#### Membership e ruoli scoped

```mermaid
sequenceDiagram
    actor Admin as AXON_ADMIN
    participant UI as Angular
    participant Cat as axon-catalog
    participant KC as Keycloak Admin API
    participant DB as Schema catalog (operazioni/outbox)
    participant Reconciler as Membership reconciler
    participant Dispatcher as Outbox dispatcher
    participant Bus as Broker (candidato RabbitMQ)

    Admin->>UI: Assegna utente a macro-app e ruolo
    UI->>Cat: Richiesta membership
    Cat->>DB: Registra operazione pending con stato desiderato e idempotency key
    DB-->>Cat: Pending persistito
    Cat->>KC: Applica stato desiderato sul gruppo scoped
    KC-->>Cat: Esito
    alt Stato desiderato verificato in Keycloak
        Cat->>DB: Completa operazione + scrive MembershipChanged in outbox atomici
        DB-->>Cat: Commit
        Cat-->>UI: Conferma
    else Errore transitorio o stato incerto
        Cat->>DB: Mantiene pending e registra prossimo retry
        Cat-->>UI: Operazione non ancora completata
        Reconciler->>DB: Recupera operazioni pending
        Reconciler->>KC: Rilegge/verifica e ripete idempotentemente stato desiderato
        KC-->>Reconciler: Stato verificato o ancora non disponibile
        Reconciler->>DB: Al successo completa + scrive MembershipChanged in outbox atomici
    end
    opt Consumer MVP approvato e dispatcher attivato
        Dispatcher->>DB: Legge eventi outbox non pubblicati
        DB-->>Dispatcher: MembershipChanged
        Dispatcher-->>Bus: Pubblica evento asincrono
    end
```

Anche senza un consumer MVP, al completamento confermato in Keycloak viene scritto il record `MembershipChanged` nell'outbox, atomicamente con il completamento locale. Il dispatcher broker resta disattivato finché un consumer e un caso d'uso MVP non sono identificati. I record non pubblicati si conservano; retention, ownership e modalità di replay/backfill vanno definite prima di attivare il dispatcher, evitando accumuli indefiniti o cancellazioni silenziose.

**Decisioni raccolte per il fallimento parziale:** persistere l'operazione membership come pending con stato desiderato/idempotency key e applicare o verificare lo stato in Keycloak. Un reconciler riprende e ritenta idempotentemente i pending; non si compensa automaticamente modificando Keycloak al valore precedente. I retry usano backoff esponenziale con limite configurato; esaurito il limite l'operazione resta pending e viene segnalata agli `AXON_ADMIN` per verifica e nuovo tentativo esplicito. Numeri/intervalli del backoff membership restano da fissare in implementazione; la UI esperisce lo stato con il polling descritto in §5.7 e le regole di §5.10; i contratti HTTP (PUT/DELETE async, DTO operazione, polling, retry esplicito) sono in §5.7. **Decisione successiva:** il workflow durevole locale e il record outbox `MembershipChanged` restano anche senza un consumer broker; il dispatcher non pubblica finché un consumer e un caso d'uso MVP non siano identificati. Retention, ownership e replay del backlog vanno concordati prima di attivare il dispatcher.

Il token del membro riflette i nuovi gruppi al successivo rinnovo; la direzione concordata è un access token breve con target 5–10 minuti. Durata esatta e rinnovo sono dettagli da confermare con i sistemisti.

**Decisioni raccolte:** `axon-integrations` legge i membri del gruppo Keycloak tramite Admin API al momento dell'invio, senza proiezione locale di dati personali. Se la lettura è incompleta o Keycloak è indisponibile, per quella macro-app non si invia a una lista parziale: si ritenta con backoff soltanto nella finestra configurata di quella data. Le altre macro-app possono proseguire. Se non si risolve entro la finestra, si registra il fallimento e si richiede intervento. Se manca un'email valida o `emailVerified` non è true, l'utente riceve la notifica in-app e il mancato invio email è auditato.

#### Mappa preliminare dei flussi asincroni MVP

Questa mappa confronta i flussi già descritti nei criteri MVP con i candidati evento. È un'analisi dello stato attuale, non introduce nuovi consumer né modifica le decisioni raccolte.

| Flusso | Producer e comportamento attuale/concordato | Consumer MVP identificato | Valutazione broker |
|---|---|---|---|
| Creazione/modifica/promozione Release | `axon-release` possiede dati e transizioni; le richieste UI e le validazioni cross-service della creazione sono sincrone. | Nessun consumer asincrono concreto nei criteri MVP consultati. | `ReleaseCreated` e gli altri eventi Release restano candidati; non implementarli/pubblicarli finché non è definito un comportamento consumer. |
| Modifiche catalogo → creazione Release | `axon-release` legge sincronicamente da `axon-catalog` la composizione authoritative e la revisione; non è prevista una proiezione locale del catalogo. | `axon-release` nella stessa richiesta sincrona, non un consumer di eventi. | Il flusso descritto non richiede un evento broker per il MVP. |
| Membership Keycloak | `axon-catalog` persiste l'operazione pending, applica/verifica Keycloak, usa un reconciler e scrive `MembershipChanged` in outbox nella stessa transazione del completamento confermato. | Nessun servizio consumatore è nominato o collegato a un effetto MVP nelle specifiche attuali. | Conservare i record outbox anche senza consumer; tenere il dispatcher broker disattivato finché non c'è un caso d'uso/consumer approvato. Definire retention, owner e replay prima di attivarlo. |
| Reminder scadenza token Jira | `axon-integrations` esegue il job, legge Keycloak e gestisce notifiche in-app/email con stato e idempotenza nel proprio schema. | Il job e i suoi componenti interni allo stesso servizio. | I requisiti attuali non identificano un consumer inter-servizio; la persistenza del job non richiede da sola RabbitMQ. |
| Letture GitLab/Jira per interazione utente | `axon-integrations` risponde sincronicamente alla UI/API per tag e query. | Richiedente sincrono; nessun consumer di evento. | Nessun flusso broker identificato nei criteri MVP. |

**Esito della ricognizione:** nei criteri MVP esaminati non emerge un consumer concreto per `ReleaseCreated` né per `MembershipChanged`. Per le membership si conservano workflow durevole e record outbox `MembershipChanged`, ma il dispatcher broker resta disattivato fino a un caso d'uso/consumer concreto. Non introdurre consumer fittizi né implementare `ReleaseCreated`; la policy outbox (retention, ownership, dispatcher, DLQ e backlog) è definita nella sezione "Policy outbox generale".

#### Eventi di dominio candidati

| Produttore | Evento candidato | Consumatori/uso |
|---|---|---|
| `axon-catalog` | `MacroApplicationCreated`, `ComponentChanged`, `EnvironmentChanged`, `MembershipChanged` | Eventuali proiezioni/aggiornamenti downstream; consumer MVP non identificati, nessun segreto nei payload. |
| `axon-release` | `ReleaseCreated`, `PromotionRecorded`, `ReleaseCompleted`, `ReleaseReopened` | Eventuali audit/proiezioni/processi downstream; consumer MVP non identificati, pubblicazione solo dopo il commit e previa approvazione del caso d'uso. |
| `axon-integrations` | `JiraCredentialUpdated`, `ReminderDeliveryRequested`, `ReminderDeliveryCompleted` | Tracciamento reminder e aggiornamento dello stato di consegna; mai includere token o credenziali. |

Nomi e schemi sono candidati, non tutti approvati. Per `ReleaseCreated` non è ancora identificato un consumer MVP concreto. **Direzione concordata:** non inventare un consumer e non implementare/pubblicare l'evento finché non sono definiti il caso d'uso e il servizio responsabile; il diagramma mostra una possibile architettura futura, non autorizza da solo l'implementazione.

##### Contratto `ReleaseCreated`: direzioni concordate e dettagli aperti

**Intento candidato:** notificare la creazione di una Release in stato `PIANIFICATO`. Quando sarà giustificato da un consumer concreto, record Release, snapshot e record outbox andranno scritti nella stessa transazione del database di `axon-release`; l'outbox dispatcher pubblicherà solo dopo il commit. La consegna è at-least-once: lo stesso `eventId` resta invariato nei tentativi; il consumer registra `eventId` nella propria inbox e applica l'effetto nella stessa transazione locale. Non si presume exactly-once.

**Envelope proposto, indipendente dal broker:**

| Campo | Semantica concordata/proposta |
|---|---|
| `eventId` | UUID univoco, creato una volta e riusato per ogni redelivery |
| `eventType` | `ReleaseCreated` è il nome candidato, da confermare col consumer |
| `schemaVersion` | Versione della struttura del messaggio; distinta dalla revisione della Release |
| `occurredAt` | Istante UTC informativo per log/diagnostica; non usare per stabilire l'ordine |
| `producer` | `axon-release` |
| `aggregateType`, `aggregateId` | `Release` e `releaseId` |
| `aggregateRevision` | Revisione monotona della Release; identifica lo stato esatto e consente di rilevare eventi vecchi o fuori ordine |
| `correlationId` | Raggruppa la richiesta/workflow d'origine attraverso i servizi |
| `causationId` | Identifica il comando/evento immediatamente causale, se presente |

`schemaVersion` riguarda la forma del messaggio; `aggregateRevision` riguarda i dati della specifica Release. Regole puntuali di compatibilità/evoluzione dello schema andranno fissate prima del primo consumer.

**Riferimento ai dati — direzione concordata:** inviare `releaseId` e `aggregateRevision`, non duplicare nel messaggio lo snapshot completo; il consumer rilegge i dati da `axon-release` per quella revisione esatta. Questo richiede un'interfaccia di lettura e una conservazione delle revisioni che rendano la versione indicata effettivamente recuperabile. Gli altri campi di payload si limiteranno a quelli giustificati dal consumer. Non includere token, credenziali, header di autenticazione o risposte grezze dei sistemi esterni; l'audit dell'autore resta nel servizio owner salvo necessità motivata.

**Modifiche successive — direzione concordata:** una Release `PIANIFICATO` può ancora cambiare note, base e snapshot. Se un consumer deve ricevere tali aggiornamenti, pubblicare un evento (candidato: `ReleaseDraftUpdated`) solo per modifiche persistite e rilevanti per quel consumer, con nuova `aggregateRevision` e record outbox nella stessa transazione. Nessun evento per modifiche UI non salvate; non è necessario notificare modifiche che nessun consumer usa. `ReleaseCreated` descrive solo la revisione iniziale.

**Gestione consegna/errori:** l'outbox publisher ritenta gli errori transitori del broker mantenendo l'evento pending; il consumer applica retry limitati con backoff per errori transitori, registra l'inbox insieme all'effetto locale nella stessa transazione e conferma (ack) al broker solo dopo il commit. Un evento che continua a fallire va in quarantena/DLQ, genera un allarme e può essere rigiocato dopo la correzione; niente scarto silenzioso. Le revisioni, non i timestamp, governano l'ordine logico: consumer e recovery devono rilevare duplicati, revisioni obsolete e salti. Limiti, retention, owner e replay sono fissati nella policy seguente. Nessuna configurazione RabbitMQ è fissata da questo documento.

##### Policy outbox generale (decisioni raccolte) e contratto `MembershipChanged`

**Ownership:** la tabella outbox, il dispatcher e il riconciliatore sono di proprietà di `axon-catalog` (producer); il broker e la sua infrastruttura (HA, persistenza, TLS, DLQ/runbook) sono di proprietà dei sistemisti; il contratto applicativo (`schemaVersion`, payload) e le decisioni di replay/backfill appartengono all'owner del consumer, da identificare; `AXON_ADMIN` non è owner. Il broker candidato resta RabbitMQ, subordinato ad approvazione operativa dei sistemisti.

**Regole generali:**

- Record scritto nella **stessa transazione** del completamento di dominio (per `MembershipChanged`: dopo la conferma Keycloak, mai per stati provvisori).
- Envelope comune (vedi sopra): `eventId` univoco riusato nei redelivery; `occurredAt` informativo per diagnostica, mai usato per l'ordine; l'ordine logico è dato da `aggregateRevision`; consumer idempotenti per `eventId`; duplicati/revisioni obsolete/salti rilevati dal consumer.
- **Retention:** nessuna cancellazione automatica (i volumi sono trascurabili e i record sono audit di dominio); revisione periodica (almeno annuale) da parte dell'owner; se il volume cresce, archivio in freddo prima di qualunque purge; mai cancellazioni silenziose del backlog non pubblicato.
- **Dispatcher (quando attivo):** retry transitori con backoff `10s → 1min → 5min`, limite 5 tentativi (configurabile); in seguito, quarantena/DLQ con allarme; replay solo manuale e tracciato (operatore, motivazione, selezione); metriche `outbox_backlog`, `outbox_oldest_age`, `outbox_publish_failures` con allarmi; interruttore operativo di pausa delle pubblicazioni.
- **Backlog accumulato prima dell'attivazione:** non viene ripubblicato automaticamente; i record storici vengono archiviati (esportazione di id/esiti per l'owner del consumer); un eventuale backfill avviene solo su richiesta esplicita dell'owner del consumer, entro una finestra temporale concordata, in ordine di `aggregateRevision` e solo verso un consumer idempotente per `eventId`; decisione e motivazione registrate in audit.
- **DLQ:** dopo la correzione, replay manuale in ordine di `aggregateRevision` per aggregate, con audit di ogni replay; mai replay alla cieca verso un consumer non pronto.

**Checklist di attivazione del dispatcher** (tutte, e nessuna scorciatoia):

1. consumer identificato e owner assegnato;
2. contratto concordato col consumer (nome evento, `schemaVersion`, payload, ordine);
3. broker approvato operativamente dai sistemisti (HA/persistenza/TLS/DLQ/runbook) — RabbitMQ è il candidato della shortlist, non una scelta fatta;
4. retention, owner, replay/backfill e DLQ documentati (questa policy) e accettati dagli owner;
5. metriche e allarmi attivi (backlog, età del più vecchio, tasso di fallimento);
6. test dry-run in ambiente di test, incluso replay controllato di eventi di prova;
7. T-11/T-21 e questa sezione aggiornati al superamento della checklist.

**Contratto `MembershipChanged` (proposta di istanza; consumer MVP non identificato, dispatcher disattivato):**

- Producer `axon-catalog`; `aggregateType: Membership`; `aggregateId`: coppia opaca `macroApplicationId:userId` (da confermare in fase di attivazione); `aggregateRevision`: progressivo monotono per la coppia, mantenuto dalla tabella delle operazioni membership (da confermare in implementazione).
- Payload minimo: `membershipOperationId`, `macroApplicationId`, `userId`, `desiredRole` (`DEVELOPER` | `TEAM_LEADER` | `NONE` per la revoca). Nessun riferimento a dettagli Keycloak interni né dati personali oltre a `userId`; mai segreti.
- In `correlationId` il riferimento della richiesta d'origine; `causationId` l'operazione che ha causato l'evento.
- La policy generale (retention, backlog, dispatcher, DLQ, attivazione) si applica identica a `ReleaseCreated` e agli eventi futuri, che restano candidati non attivati senza consumer/caso d'uso approvato.

#### Reminder token Jira

```mermaid
sequenceDiagram
    participant Job as axon-integrations scheduler
    participant DB as Schema integrazioni
    participant KC as Keycloak Admin API
    participant SMTP as SMTP aziendale
    participant API as axon-integrations API
    participant UI as Angular

    Job->>DB: Trova token tecnici in scadenza tra 7 giorni
    loop Per ciascuna macro-app/scadenza
        Job->>KC: Leggi membri del gruppo scoped (membership e ruolo)
        KC-->>Job: Subject, email ed emailVerified
        Job->>DB: Registra notifica in-app idempotente
        alt Email presente e verificata
            Job->>DB: Registra consegna email idempotente
            Job->>SMTP: Invia email (TLS)
            SMTP-->>Job: Esito invio
            Job->>DB: Aggiorna esito senza salvare segreti
        else Email assente o non verificata
            Job->>DB: Registra fallimento email e mantiene la notifica in-app
        end
    end
    UI->>API: GET notifiche in-app
    API->>DB: Legge notifiche del subject autenticato
    DB-->>API: Notifiche
    API-->>UI: Risposta
```

Il diagramma riflette la lettura membri via Keycloak Admin API. Se la lista completa non è disponibile, il job ritenta solo nella finestra configurata della stessa data e non invia notifiche parziali per la macro-app; allo scadere registra il fallimento e richiede intervento. Se manca un'email valida o `emailVerified` non è true, la notifica in-app viene comunque creata e il mancato invio email è auditato. Idempotenza e retry impediscono duplicati.

## 4. Modello dati proposto

I nomi sono indicativi e devono essere rivisti prima di scrivere changeset. Le entità costituiscono una possibile traduzione delle regole già approvate.

| Entità logica | Responsabilità e vincoli da rappresentare |
|---|---|
| `macro_application` | Identificativo e dati essenziali della macro-app; il creatore diventa Team Leader della macro-app. |
| Membership utente–macro-app | Keycloak è la fonte; gruppi distinti per ruolo sotto ciascuna macro-app rappresentano membership `DEVELOPER` o `TEAM_LEADER`. `AXON_ADMIN` li gestisce dall'interfaccia Axon. Restano da definire nomi/path, mapping nei claim e cache locale eventuale. |
| `keycloak_membership_operation` (candidato) | Registro operativo in `axon-catalog` delle richieste pending, stato desiderato, idempotency key, tentativi e ultimo errore non sensibile. Serve retry/reconciliation; non è una proiezione locale della membership authoritative. |
| `component` | Nome e repository GitLab, collegamento alla macro-app, JQL facoltativa; dipendenze/ownership fuori dallo scope Tutor. |
| `environment` | Ambienti configurati manualmente per una singola macro-app; nessun ordine rigido implicito. |
| `release` | Macro-app, SemVer univoca, base opzionale, target corrente, stato globale, note facoltative, autore e tempi di audit. La versione è immutabile; note/base/snapshot modificabili solo in `PIANIFICATO`. |
| `release_snapshot_item` | Una riga per ogni componente della macro-app e il tag selezionato; snapshot completo. Conservare anche la fonte del tag (`gitlab`/`manuale`), timestamp e autore dell'acquisizione/inserimento. |
| `promotion` | Evento manuale Release–ambiente con autore e timestamp; vincolo univoco Release+ambiente. Nessuna evidenza o stato autonomo. |
| `jira_macro_application_config` | Configurazione tecnica Jira per macro-app, inclusi token cifrato, scadenza e metadati non segreti. Il valore in chiaro non viene restituito dopo il salvataggio. |
| `user_gitlab_oauth_credential` | Subject Keycloak, credenziali delegate GitLab associate all'utente (access/refresh token se emessi), scope, scadenza e versione chiave; cifratura applicativa e accesso esclusivo a `axon-integrations`. Nessun token restituito al frontend. |
| `user_jira_oauth_credential` | Eventuali credenziali Jira 3LO associate al subject; segregate per utente, cifrate applicativamente e accessibili solo al servizio integrazioni. Persistenza/durata dipendono dal gate 3LO e dalla policy Atlassian. |
| `audit_event` | Attore, macro-app, entità, operazione, timestamp e attributi non segreti necessari a ricostruire le modifiche. Non registrare token, header di autenticazione o payload sensibili. |
| `notification_delivery` | Destinatario, tipo, riferimento alla scadenza, canale, timestamp ed esito; vincolo univoco `(macro-app, scadenza, utente, canale)` contro invii duplicati; stati `PENDING`/`SENT`/`FAILED`/`SKIPPED`/`SUPERSEDED` (§6.4). |
| Outbox/inbox eventi | Persistenza atomica degli eventi in uscita e deduplicazione dei consumi (garanzia at-least-once); payload senza segreti. Retention senza purge automatico, ownership e gestione backlog/DLQ definiti in §3.3; il trasporto va approvato con i sistemisti. |

### 4.1 Vincoli transazionali da preservare

- Creazione Release e snapshot devono avvenire atomicamente nello schema owner di `axon-release`: nessuna Release `PIANIFICATO` con snapshot incompleto. La fotografia dei componenti/tag ricevuta da `axon-catalog`/`axon-integrations` deve essere identificabile e coerente; la coerenza concorrente è garantita dalla reservation/fencing del Catalog (§3.4, §5.3): nessuna Release parziale e nessuna modifica del contesto durante la creazione.
- SemVer univoca per macro-app; versione immutabile dopo la creazione.
- Una sola promozione per ambiente per Release.
- Passaggio a `IN CORSO` al primo avvio della promozione; completamento esplicito del Team Leader solo dopo la promozione al target corrente.
- L'aggiunta di un target a una Release `COMPLETATO` la riporta a `IN CORSO`; non impone promozioni negli ambienti intermedi.
- Modifica di base, snapshot e note consentita solo in `PIANIFICATO`, con audit.
- Membership e ruolo scoped vengono controllati sul server a ogni richiesta che opera su una macro-app, usando i claim di gruppo Keycloak nel token; l'effetto delle revoche dipende da durata/refresh del token, da confermare con i sistemisti.
- Né la creazione né la modifica della Release avviano pipeline o deployment (A-08); l'automazione CD per Axon è rinviata al primo deploy manuale.

L'uso di vincoli DB specifici, strategia d'isolamento e forma esatta delle transazioni resta da concordare con i DBA e nella progettazione implementativa.

## 5. API applicativa

**Stato:** API HTTP JSON sul host `api.axon.fmuiapps.com`, protette da bearer token OIDC e instradate per prefisso al servizio owner (`/catalog`, `/releases`, `/integrations`). I contratti sono dettagliati in §5.1–§5.10 e incorporano le decisioni raccolte; costituiscono la baseline di implementazione. Il versionamento e gli errori comuni sono in §5.1 e §5.8.

| Area | Operazioni indicative |
|---|---|
| Sessione/utente | `GET /catalog/v1/me`: identità, ruoli scoped e macro-app, senza token esterni. |
| Macro-app | `GET/POST /catalog/v1/macro-applications`; `GET/PATCH /catalog/v1/macro-applications/{id}` (contratti in §5.5). Creazione consentita a qualsiasi Developer/Team Leader; il creatore diventa Team Leader della macro-app. |
| Membership | Operazioni di assegnazione/revoca gestite da `AXON_ADMIN` via Axon e gruppi Keycloak (contratti in §5.7); `axon-catalog` mantiene il workflow locale pending/reconciler e scrive l'outbox `MembershipChanged` dopo conferma. Il dispatcher broker resta disattivato finché non è approvato un consumer MVP. |
| Catalogo | CRUD essenziale sotto `/catalog/v1/macro-applications/{id}/components` e `/environments` (contratti in §5.5); disattivazione componenti fuori MVP. |
| GitLab | Sotto `/integrations/v1/gitlab`: lettura tag live (token OAuth utente, verifica membership via Catalog) e registrazione manuale esplicitamente marcata; mai presentare input manuale come verifica live (contratti in §5.9). |
| Release | Sotto `/releases/v1`: creazione (invia `catalogRevision` e snapshot completo; `axon-release` valida sincronicamente col Catalog), dettaglio, modifica in `PIANIFICATO`, manifest e confronto con base esplicita (contratti in §5.3 e §5.4). |
| Promozioni | `POST /releases/v1/{id}/promotions`, `POST /releases/v1/{id}/targets`, `POST /releases/v1/{id}/complete` e `GET /releases/v1/{id}/promotions`; server-authoritative, autorizzate per Team Leader scoped alla macro-app (contratti in §5.6). |
| Jira | Sotto `/integrations/v1/jira`: validazione JQL e contratti del token tecnico (registrazione/sostituzione/revoca) via token tecnico (§5.9), gestione JQL e ricerca incident foreground via OAuth 3LO subordinata al gate T-08; configurazione tecnica Jira autorizzata ai membri della macro-app. |
| Notifiche | Consultazione notifiche in-app sotto `/integrations/v1/notifications` (§5.9); nessuna API deve esporre credenziali SMTP o Jira. |

### 5.1 Convenzioni API comuni — decisioni raccolte e dettagli aperti

#### Versionamento

**Decisione raccolta:** versionare per servizio con un prefisso major dopo il prefisso di routing: `/catalog/v1/...`, `/releases/v1/...` e `/integrations/v1/...`. Così ciascun servizio può evolvere il proprio contratto senza richiedere un cambio versione agli altri. Non aggiungere un ulteriore `/api` nel path, dato l'host dedicato `api.axon.fmuiapps.com`.

**Decisione raccolta:** incrementi compatibili (per esempio nuovi campi opzionali o nuovi endpoint) restano nella stessa major; cambi incompatibili richiedono `/v2` per il servizio interessato. Durante una migrazione si possono servire in parallelo due major e la deprecazione va comunicata ai client. Restano da definire il formato preciso degli identificativi versione e la durata minima di supporto/deprecazione.

#### Formato degli errori

**Decisione raccolta:** usare RFC 9457 Problem Details con `Content-Type: application/problem+json`. Ogni errore include `type`, `title`, `status`, `detail` e `instance`; estensioni Axon: `code` stabile e `correlationId`. I client decidono sullo `status` e sul `code`, non analizzano il testo di `detail`. Il formato concreto (URI del `type`, lingua dei testi, envelope `invalidParams`, tabella dei codici stabili) è fissato in §5.8.

**Decisione raccolta:** mappatura HTTP comune: `400` richiesta malformata, `401` autenticazione mancante/non valida, `403` autenticato ma non autorizzato, `404` risorsa assente, `409` conflitto di stato/revisione/reservation o chiave idempotente riusata con un payload diverso, `422` dati sintatticamente validi ma semanticamente non accettabili, `429` rate limit, `500` errore inatteso, `502`/`503`/`504` dipendenza upstream non valida/indisponibile/in timeout. I codici applicativi stabili restano specifici per endpoint; le estensioni `invalidParams`, `retryable` e `Retry-After` sono facoltative e vanno usate dove pertinenti.

`detail` deve essere utile ma non contenere stack trace, query SQL, token, credenziali, dati personali non necessari o risposte grezze di sistemi terzi. I dettagli tecnici completi restano nei log protetti e si correlano tramite `correlationId`; gli errori di dipendenze interne sono tradotti nel Problem Details Axon, senza esporre il body upstream.

#### Endpoint interni service-to-service

**Decisioni raccolte:** gli endpoint interni sono accessibili solo sulla rete privata tramite l'indirizzo del servizio e non sono esposti dall'Ingress pubblico né dal browser. Usare OAuth 2.0 client credentials con identità distinta del servizio chiamante, audience della API destinataria e TLS; non inoltrare il bearer dell'utente; mantenere i client M2M separati dai client Keycloak Admin API. La rete privata non sostituisce l'autenticazione e l'autorizzazione applicativa.

La convenzione di path candidata è `/internal/v1/...` sul servizio destinatario; i path esatti restano da definire. Validare issuer, audience, scadenza e scope minimo per operazione. Non consentire accesso diretto al DB/schema di un altro servizio. Gli errori interni usano RFC 9457 Problem Details come gli errori pubblici, con `detail` sanificato e senza esporre il body grezzo di un servizio upstream.

Le chiamate con effetti devono avere timeout esplicito e retry solo se idempotenti; per le POST ritentabili usare una chiave di idempotenza stabile. Scope esatti, timeout, policy di retry e DTO delle richieste restano da approvare.

### 5.2 Routing Ingress e CORS/preflight — decisioni raccolte e dettagli aperti

**Decisioni raccolte sul routing:** mantenere tre host distinti: `axon.fmuiapps.com` per Angular, `api.axon.fmuiapps.com` per le API pubbliche e `auth.axon.fmuiapps.com` per Keycloak. Sul solo host API, l'Ingress NGINX instrada per prefisso: `/catalog/v1/...` → `axon-catalog`, `/releases/v1/...` → `axon-release`, `/integrations/v1/...` → `axon-integrations`. Preservare il path completo verso il servizio, senza rewrite. Endpoint di health e path `/internal/...` non vengono esposti dall'Ingress pubblico; gli endpoint interni restano su DNS/rete privata.

**Decisioni raccolte su CORS:** applicare la policy in un unico Ingress API condiviso per le tre route, non duplicarla nei servizi Quarkus; il supporto effettivo va verificato con i sistemisti per il controller NGINX target. CORS è limitato all'origine browser approvata `https://axon.fmuiapps.com`, senza wildcard o reflection di origini arbitrarie; usare `Vary: Origin`. Origini di sviluppo locale/staging sono ammesse solo nella configurazione dei rispettivi ambienti, mai implicitamente in produzione. CORS non è autenticazione: ogni API continua a validare OIDC e autorizzazione.

- Consentire preflight `OPTIONS` senza bearer token, limitatamente ai path API e all'origine ammessa; rispondere senza eseguire logica di business (per esempio `204`).
- Consentire solo i metodi realmente usati (candidati `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`) e gli header richiesti, tra cui `Authorization`, `Content-Type` e `Idempotency-Key` (adottato per la creazione Release); aggiungere `If-Match` solo se adottato dai contratti.
- L'Angular invia il bearer esplicitamente nell'header `Authorization`; non si usano cookie di sessione per le API. Non abilitare `Access-Control-Allow-Credentials` salvo una futura decisione su cookie.
- Esporre al browser solo gli header di risposta necessari (candidati `ETag`, `Location`, `Retry-After`); CORS va applicato anche alle risposte `4xx`/`5xx`, così il client può leggere Problem Details.
- Le chiamate service-to-service non usano CORS. CORS OIDC per `auth.axon.fmuiapps.com` è configurazione Keycloak separata.

La configurazione deve evitare policy duplicate o header `Access-Control-Allow-Origin` multipli: CORS si applica all'Ingress API condiviso e non anche alle app Quarkus.

**Casi di verifica:** origine Axon ammessa per richieste autorizzate; preflight `OPTIONS` senza token per una richiesta con `Authorization`; origine non ammessa senza header CORS permissivo; errori `401`/`409` leggibili dal browser; nessun endpoint interno raggiungibile dall'Ingress. Restano da concordare/verificare i metodi e header effettivamente necessari, `Access-Control-Max-Age`, origini per dev/staging e la compatibilità della policy con l'NGINX Ingress target.

### 5.3 Contratti request/response: contesto Catalog e creazione Release

I path, DTO ed esempi sotto rendono operativi i contratti già discussi; sono la baseline per l'implementazione. Gli endpoint pubblici seguono la convenzione per-service `/catalog/v1` e `/releases/v1`; gli interni sono service-to-service su rete privata, fuori dall'Ingress.

#### Lettura del release-context da Catalog

`GET /catalog/v1/macro-applications/{macroApplicationId}/release-context` — JWT utente; richiede membership `DEVELOPER` o `TEAM_LEADER` scoped alla macro-app. **Decisione raccolta:** restituisce solo il contesto authoritative necessario alla creazione (DTO minimale), senza campi aggiuntivi:

```json
{
  "macroApplicationId": "<id>",
  "macroApplicationName": "<name>",
  "catalogRevision": "<opaque-revision>",
  "components": [
    { "componentId": "<id>", "name": "<name>", "repositoryRef": "<project-path>" }
  ],
  "environments": [
    { "environmentId": "<id>", "name": "<name>" }
  ]
}
```

`components` elenca tutte e sole le componenti della macro-app attive al momento della lettura; `repositoryRef` è il riferimento opaco al progetto GitLab (verso `axon-integrations`), non un token né un URL con credenziali. `environments` elenca gli ambienti configurati per la macro-app. **Decisione raccolta:** la `catalogRevision` è opaca e scoped alla macro-app; identifica i componenti e gli ambienti restituiti, non è un timestamp. È una stringa rigenerata (hash dei contenuti del contesto) a ogni modifica rilevante; il Catalog la cambia quando cambia un elemento del release-context.

#### Reservation del Catalog

`POST /internal/v1/macro-applications/{macroApplicationId}/release-reservations` — client M2M `axon-release` verso l'audience del Catalog. Request candidata:

```json
{
  "operationId": "<stable-idempotency-key>",
  "expectedRevision": "<catalogRevision-from-form>"
}
```

Il Catalog confronta la revisione e acquisisce il fencing nella stessa unità atomica rispetto alle modifiche del contesto. Se è aggiornata, crea una reservation `HELD` e restituisce `201` con `reservationId`, `operationId`, `catalogRevision` e il release-context authoritative bloccato:

```json
{
  "reservationId": "<id>",
  "operationId": "<stable-idempotency-key>",
  "state": "HELD",
  "catalogRevision": "<opaque-revision>",
  "releaseContext": {
    "macroApplicationId": "<id>",
    "components": [
      { "componentId": "<id>", "name": "<name>", "repositoryRef": "<project-path>" }
    ],
    "environments": [
      { "environmentId": "<id>", "name": "<name>" }
    ]
  }
}
```

Ripetere la stessa richiesta/operationId restituisce `201` con la stessa reservation (non viene creata una seconda); riusare l'ID con revisione o contenuto diverso restituisce `409 IDEMPOTENCY_KEY_REUSED`. Più reservation sulla stessa revisione sono ammesse. Se la revisione non coincide, `409 CATALOG_REVISION_CONFLICT` senza reservation; il `detail`/estensione include la revisione corrente per consentire alla UI di ricaricare il contesto:

```json
{
  "type": "https://axon.fmuiapps.com/problems/catalog-revision-conflict",
  "title": "Catalog revision conflict",
  "status": 409,
  "detail": "The release context revision is no longer current; reload and reconfirm the selection.",
  "instance": "/internal/v1/macro-applications/<id>/release-reservations",
  "code": "CATALOG_REVISION_CONFLICT",
  "correlationId": "<id>",
  "retryable": false,
  "currentRevision": "<opaque-revision-corrente>"
}
```

Una mutation Catalog che cambierebbe il release-context mentre esiste almeno una reservation `HELD` viene rifiutata con `409 CATALOG_CONTEXT_RESERVED` e `retryable: true`; non viene accodata. Il contesto si sblocca solo quando tutte le reservation della macro-app sono `COMPLETED` o `CANCELLED`.

#### Creazione Release

`POST /releases/v1` — Angular invia una chiave stabile per i retry della stessa operazione e i dati selezionati:

```json
{
  "macroApplicationId": "<id>",
  "catalogRevision": "<revision-loaded-by-ui>",
  "semVer": "<major.minor.patch>",
  "baseReleaseId": null,
  "targetEnvironmentId": "<id>",
  "notes": "<optional>",
  "snapshot": [
    { "componentId": "<id>", "tag": "<tag>", "tagSource": "gitlab" }
  ]
}
```

**Decisione raccolta:** l'header `Idempotency-Key` è generato dal client (Angular) una volta per submit e riusato identico in caso di timeout o retry; `axon-release` lo persiste come `operationId`. `createdBy`, timestamp di audit (`capturedAt`) e autore della cattura (`capturedBy`) sono derivati lato server dall'identità autenticata e dall'orologio server, non accettati come autorevoli dal browser. `tagSource` registra per ogni item `gitlab` o `manuale`; `axon-release` ne valida l'enum, mentre la verifica server-side che un tag dichiarato `gitlab` provenga da una lettura live va definita col contratto Integrations. Lo snapshot deve includere tutti i componenti del contesto riservato; `axon-release` salva snapshot completo, `catalogRevision` e `reservationId` nella stessa transazione. `ReleaseCreated` in outbox viene aggiunto soltanto se in futuro è approvato un consumer MVP. Se `baseReleaseId` è fornito deve riferirsi a una Release esistente della stessa macro-app, altrimenti `404` (inesistente) o `422 BASE_RELEASE_INVALID` (macro-app diversa).

Successo: `201 Created`, `Location: /releases/v1/{releaseId}` e DTO con `releaseId`, macro-app, SemVer, base/target, stato `PIANIFICATO`, `catalogRevision`, tempi di audit e snapshot con provenienza per item:

```json
{
  "releaseId": "<id>",
  "macroApplicationId": "<id>",
  "semVer": "<major.minor.patch>",
  "baseReleaseId": null,
  "targetEnvironmentId": "<id>",
  "state": "PIANIFICATO",
  "notes": "<optional>",
  "catalogRevision": "<opaque-revision>",
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "snapshot": [
    { "componentId": "<id>", "tag": "<tag>", "tagSource": "gitlab", "capturedAt": "<timestamp>", "capturedBy": "<sub-keycloak>" }
  ]
}
```

Il `201` segue il commit locale: se la finalizzazione reservation non è ancora riuscita, la Release resta creata, il Catalog resta fenced e il reconciler completa il lavoro; non restituire un errore di creazione per un commit già riuscito. Una ripetizione con la stessa chiave e lo stesso body restituisce lo stesso risultato senza duplicare la Release; stessa chiave con body diverso → `409 IDEMPOTENCY_KEY_REUSED`. Il `reservationId` resta un dettaglio interno tra `axon-release` e `axon-catalog` e **non viene esposto** nella risposta pubblica.

#### Finalizzazione e riconciliazione reservation

Dopo il commit Release, `axon-release` chiama `POST /internal/v1/release-reservations/{reservationId}/complete` con `operationId`; in caso di fallimento definitivo prima del commit chiama `/cancel`. **Decisione raccolta:** sono due endpoint distinti che verificano `reservationId`+`operationId` e lo stato corrente: `complete` → `COMPLETED` (ammesso da `HELD` o se già `COMPLETED`), `cancel` → `CANCELLED` (ammesso da `HELD` o se già `CANCELLED`). Entrambi idempotenti e applicano la stessa semantica; una transizione verso il terminale sbagliato (oppure da uno stato terminale incompatibile) → `409 RESERVATION_STATE_CONFLICT` con lo stato corrente nelle estensioni Problem Details. Risposta candidata `204 No Content`.

`axon-catalog` interroga `GET /internal/v1/release-operations/{operationId}` su `axon-release`. `200` restituisce stato durevole:

```json
{
  "operationId": "<stable-idempotency-key>",
  "state": "COMMITTED",
  "releaseId": "<id>",
  "reservationId": "<id>"
}
```

dove `state` è `PREPARING`, `COMMITTED` (con `releaseId` e `reservationId`) o `ABORTED`; `releaseId`/`reservationId` sono presenti solo nello stato terminale pertinente. Un `404` mentre Catalog possiede una reservation è anomalo e non autorizza lo sblocco. **Decisione raccolta:** gli endpoint interni `release-operations` sono accessibili solo ad `axon-catalog` con audience `axon-release` e scope minimo `read:release-operations`; nessun altro client interno è autorizzato in lettura. **Decisione raccolta:** ogni Problem Details Axon include `code` e `correlationId`; `CATALOG_REVISION_CONFLICT` aggiunge `currentRevision`; `CATALOG_CONTEXT_RESERVED` e gli altri conflitti includono `retryable` (`true`/`false`); `SNAPSHOT_INVALID` aggiunge `invalidParams` con i componenti mancanti o in eccesso. `detail` resta sanificato e non espone body upstream. Commit confermato completa la reservation, abort confermato la cancella; stato in corso/timeout mantiene il lock, ritenta e genera allarme oltre la soglia concordata.

Gli errori usano RFC 9457 (`application/problem+json`) e i codici Axon stabili. Oltre ai conflitti sopra, si prevedono `422 SNAPSHOT_INVALID` senza salvataggio e `503`/`504` se Catalog è indisponibile prima della reservation; non deve restare una Release parziale. **Decisione raccolta:** il `201` scatta dopo il commit locale di Release e snapshot; la finalizzazione reservation procede in modo asincrono e il Catalog resta fenced fino alla riconciliazione. **Decisione raccolta:** i codici stabili per questi conflitti sono `CATALOG_REVISION_CONFLICT`, `CATALOG_CONTEXT_RESERVED` (con `retryable: true`), `IDEMPOTENCY_KEY_REUSED`, `RESERVATION_STATE_CONFLICT` e `SNAPSHOT_INVALID`. **Decisione raccolta (§5.4):** `RELEASE_STATE_CONFLICT` (409), `COMPARISON_NO_BASE` (409) e `BASE_RELEASE_INVALID` (422) sono confermati come codici stabili. **Decisioni raccolte:** DTO release-context minimale confermato; `reservationId` non esposto pubblicamente; `catalogRevision` come stringa opaca rigenerata a ogni modifica del contesto; endpoint complete/cancel distinti idempotenti (`204`) con `409 RESERVATION_STATE_CONFLICT` su transizione incompatibile; estensioni Problem Details `code`, `correlationId`, `retryable`, `currentRevision` (solo conflitti di revisione) e `invalidParams` (solo snapshot non valido); query `release-operations` limitata ad `axon-catalog` con scope `read:release-operations`. Restano da fissare l'algoritmo/collisione della `catalogRevision`.

### 5.4 Contratti request/response: dettaglio, modifica, manifest e confronto di Release

JWT utente per tutti e quattro gli endpoint; membership `DEVELOPER` o `TEAM_LEADER` scoped alla macro-app della Release. Le promozioni e le transizioni di stato (`PIANIFICATO` → `IN CORSO` → `COMPLETATO`, aggiunta target) sono in §5.6.

#### Dettaglio Release

`GET /releases/v1/{releaseId}` — restituisce il DTO completo:

```json
{
  "releaseId": "<id>",
  "macroApplicationId": "<id>",
  "semVer": "<major.minor.patch>",
  "baseReleaseId": null,
  "targetEnvironmentId": "<id>",
  "state": "PIANIFICATO",
  "notes": "<optional>",
  "catalogRevision": "<opaque-revision>",
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "updatedAt": "<timestamp>",
  "updatedBy": "<sub-keycloak>",
  "snapshot": [
    { "componentId": "<id>", "tag": "<tag>", "tagSource": "gitlab", "capturedAt": "<timestamp>", "capturedBy": "<sub-keycloak>" }
  ]
}
```

`semVer` è immutabile; `notes`/`baseReleaseId`/`snapshot` cambiano solo via la modifica in `PIANIFICATO`. Una Release inesistente → `404`; utente autenticato ma senza membership scoped → `403`. La timeline delle promozioni non è inclusa.

#### Modifica in `PIANIFICATO`

`PATCH /releases/v1/{releaseId}` — campi modificabili: `notes`, `baseReleaseId`, `snapshot`. `semVer` e `state` non sono modificabili via PATCH. Body candidato:

```json
{
  "notes": "<optional>",
  "baseReleaseId": "<id-or-null>",
  "catalogRevision": "<opaque-revision-attesa>",
  "snapshot": [
    { "componentId": "<id>", "tag": "<tag>", "tagSource": "gitlab" }
  ]
}
```

**Decisione raccolta:** quando il body include `snapshot` (sostituzione integrale, non per componente), la validazione ripete la stessa orchestrazione della creazione: reservation sul Catalog con `expectedRevision` = `catalogRevision` inviata, rivalidazione di completezza/coerenza contro il contesto authoritative, sostituzione atomica di Release + snapshot + `COMMITTED`, finalizzazione idempotente della reservation. Se manca `catalogRevision` con `snapshot` presente → `400`. Se il body include solo `notes` e/o `baseReleaseId`, non viene coinvolto il Catalog.

Vincoli: modificabile solo in stato `PIANIFICATO`; altrimenti `409 RELEASE_STATE_CONFLICT` (codice stabile confermato). `snapshot` deve rispettare gli stessi vincoli della creazione, incluso `SNAPSHOT_INVALID` se incompleto. `baseReleaseId` deve riferirsi a una Release esistente della stessa macro-app, altrimenti `404` (inesistente) o `422 BASE_RELEASE_INVALID` (macro-app diversa; codice stabile confermato con §5.4). Nessuna `Idempotency-Key` o `If-Match` richiesta: il body rappresenta lo stato desiderato e il retry è naturalmente sicuro (last-write-wins). Ogni campo effettivamente modificato registra autore/timestamp per audit. Risposta `200 OK` con il DTO di dettaglio.

#### Manifest

`GET /releases/v1/{releaseId}/manifest` — vista di rilascio riusata dal confronto e dalla UI; stessa sorgente dello snapshot, arricchita con stato e target:

```json
{
  "releaseId": "<id>",
  "semVer": "<major.minor.patch>",
  "state": "IN CORSO",
  "targetEnvironmentId": "<id>",
  "baseReleaseId": "<id-or-null>",
  "items": [
    { "componentId": "<id>", "tag": "<tag>", "tagSource": "gitlab" }
  ]
}
```

Il manifest non viene persistito: è derivato dalla Release al momento della lettura.

#### Confronto con base esplicita

`GET /releases/v1/{releaseId}/comparison?baseReleaseId={baseReleaseId}` — confronto calcolato on-read, mai persistito. `baseReleaseId` è facoltativo: se assente usa la base salvata della Release; se la Release non ha base e nessun parametro è fornito → `409 COMPARISON_NO_BASE` (codice stabile confermato, `retryable: false`); se fornito deve riferirsi a una Release esistente della stessa macro-app, altrimenti `404` (inesistente) o `422 BASE_RELEASE_INVALID` (macro-app diversa; codice stabile confermato, condiviso con creazione/modifica). Il confronto usa la base esplicita/salvata, non la più recente per SemVer o data.

```json
{
  "releaseId": "<id>",
  "baseReleaseId": "<id>",
  "components": [
    { "componentId": "<id>", "baseTag": "<tag-or-null>", "releaseTag": "<tag-or-null>", "modified": true }
  ],
  "modifiedCount": 1,
  "unchangedCount": 5
}
```

Un componente è `modified` quando il tag differisce tra base e Release; un componente presente in una sola delle due è `modified` con il tag mancante reso `null`. La risposta evidenzia il sottoinsieme modificato per il rilascio indipendente (B-04/B-05). Nessun calcolo automatico della base da SemVer/data (B-02). Il caso di assenza di base è mostrato esplicitamente, senza fingere un confronto inesistente (A-06).

### 5.5 Contratti request/response: macro-applicazioni, componenti e ambienti

JWT utente per tutti gli endpoint; membership scoped alla macro-app per componenti/ambienti (`DEVELOPER` o `TEAM_LEADER`, secondo A-12) e `AXON_ADMIN` per amministrazione globale (A-14, senza permessi Team Leader impliciti). La lista delle macro-app mostra solo le proprie, salvo `AXON_ADMIN` che le vede tutte. Nessuna cancellazione in MVP (la disattivazione componenti è fuori MVP). **Decisione raccolta:** `CATALOG_NAME_CONFLICT` (409) con `invalidParams` che indica il campo in conflitto (codice stabile confermato). Convenzione di paginazione confermata: parametri `page` (0-based, default `0`) e `size` (default `20`, massimo `100`); envelope `{ "items": [...], "page": 0, "size": 20, "totalItems": 123 }` e ordinamento deterministico per nome.

#### Macro-applicazioni

`POST /catalog/v1/macro-applications` — richiede ruolo Developer o Team Leader, senza altre abilitazioni (decisione raccolta: qualunque utente con quei ruoli), oppure `AXON_ADMIN`; **decisione raccolta:** il creatore viene associato automaticamente come Team Leader della macro-app. Body:

```json
{ "name": "<nome-unico>", "description": "<optional>" }
```

`201 Created`, `Location: /catalog/v1/macro-applications/{macroApplicationId}`, corpo col DTO:

```json
{
  "macroApplicationId": "<id>",
  "name": "<nome-unico>",
  "description": "<optional>",
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "updatedAt": "<timestamp>",
  "updatedBy": "<sub-keycloak>"
}
```

`name` univoco a livello di organizzazione (decisione raccolta); duplicato → `409 CATALOG_NAME_CONFLICT`. `GET /catalog/v1/macro-applications` (lista paginata), `GET /catalog/v1/macro-applications/{macroApplicationId}` (dettaglio, stessi campi del DTO), `PATCH /catalog/v1/macro-applications/{macroApplicationId}` (`name` e/o `description`; last-write-wins con audit autore/timestamp; `name` concorrente invariato → stesso codice di conflitto). Le modifiche alla macro-app non alterano il release-context (che non include nome/descrizione) e non sono fenced.

La gestione dei membri (AXON_ADMIN, gruppi Keycloak, `MembershipChanged`) resta fuori da questo contratto.

#### Componenti

Sotto `/catalog/v1/macro-applications/{macroApplicationId}/components` — elenco paginato, dettaglio, creazione e modifica (nessun delete in MVP):

```json
{
  "componentId": "<id>",
  "macroApplicationId": "<id>",
  "name": "<nome-univoco-per-macro-app>",
  "repositoryRef": "<project-path>",
  "incidentJql": "<optional>",
  "incidentJqlStatus": "UNVALIDATED",
  "incidentJqlValidatedAt": null,
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "updatedAt": "<timestamp>",
  "updatedBy": "<sub-keycloak>"
}
```

`repositoryRef` è il riferimento opaco al progetto GitLab (per esempio `gruppo/progetto`), non un URL con credenziali. **Decisione raccolta:** `incidentJql` è facoltativa; il salvataggio non è bloccato (nessuna dipendenza sincrona da Jira), ma **la JQL è attiva solo dopo una validazione server-side riuscita, registrata con esito su `incidentJqlStatus`/`incidentJqlValidatedAt`** (decisione raccolta, allineata a D-02). La validazione è server-side via `axon-integrations` (token tecnico; stessa chiamata `validate-jql`, estesa con `componentId`; l'esito viene scritto su Catalog via M2M — §5.9). `incidentJqlStatus` ∈ `UNVALIDATED` | `VALID` | `INVALID`; qualunque modifica a `incidentJql` riporta lo stato a `UNVALIDATED` e disattiva la precedente validazione. Una JQL non `VALID` non viene usata per le ricerche incident; all'utente viene mostrato un errore comprensibile (esito `INVALID` o assente). Creazione e modifica di campi rilevanti per il release-context (`name`, `repositoryRef`) alterano `catalogRevision` e sono bloccate durante `HELD` → `409 CATALOG_CONTEXT_RESERVED`; una modifica che include solo `incidentJql` non altera la revisione e non è bloccata. `name` e `repositoryRef` sono univoci per macro-app → `409 CATALOG_NAME_CONFLICT`. Audit su ogni modifica (autore/timestamp), last-write-wins.

#### Ambienti

Sotto `/catalog/v1/macro-applications/{macroApplicationId}/environments` — stesso pattern: elenco paginato, dettaglio, creazione, modifica; nessun delete in MVP. DTO minimale:

```json
{
  "environmentId": "<id>",
  "macroApplicationId": "<id>",
  "name": "<nome-univoco-per-macro-app>",
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "updatedAt": "<timestamp>",
  "updatedBy": "<sub-keycloak>"
}
```

Gli ambienti non hanno ordine implicito e non si mappano destinazioni condivise (regola di dominio). Aggiunta e rinomina alterano `catalogRevision` e sono bloccate durante `HELD` (`409 CATALOG_CONTEXT_RESERVED`). `name` univoco per macro-app → `409 CATALOG_NAME_CONFLICT`.

### 5.6 Contratti request/response: promozioni, target e completamento

JWT utente; solo Team Leader scoped alla macro-app (Developer esclusi, `AXON_ADMIN` senza permessi impliciti). Tutti gli endpoint sono server-authoritative; gli audit registrano autore e timestamp. Nessuna cancellazione/revoca di promozioni in MVP.

#### Registrazione promozione

`POST /releases/v1/{releaseId}/promotions` — body:

```json
{ "environmentId": "<id>" }
```

`201 Created` con DTO di promozione:

```json
{
  "promotionId": "<id>",
  "releaseId": "<id>",
  "environmentId": "<id>",
  "promotedAt": "<timestamp>",
  "promotedBy": "<sub-keycloak>"
}
```

Regole: si può registrare una promozione in qualunque ambiente configurato per la macro-app (non serve che sia un target). Vincolo di unicità per Release+ambiente: duplicato → `409 PROMOTION_ALREADY_EXISTS` (codice stabile confermato, `retryable: false`). Ambiente inesistente → `404`; ambiente di un'altra macro-app → `422 ENVIRONMENT_INVALID` (codice stabile confermato). Consentita solo in stato `PIANIFICATO` o `IN CORSO`; in `COMPLETATO` → `409 RELEASE_STATE_CONFLICT` (suggestione UI: aggiungere un target). La registrazione della prima promozione porta la Release da `PIANIFICATO` a `IN CORSO` nella stessa transazione. Nessuna `Idempotency-Key`: l'unicità per Release+ambiente rende il retry sicuro (stessa risposta di conflitto o la promozione già presente). Le promozioni non hanno stato autonomo e non generano artefatti (B-07).

`GET /releases/v1/{releaseId}/promotions` — elenco paginato (convenzione comune) ordinato per `promotedAt` crescente; restituisce i DTO di promozione.

#### Aggiunta di un target

`POST /releases/v1/{releaseId}/targets` — body:

```json
{ "environmentId": "<id>" }
```

Usa lo stesso controllo di esistenza/appartenenza alla macro-app (`404`/`422 ENVIRONMENT_INVALID`) e le stesse autorizzazioni (Team Leader scoped). L'ambiente diventa il **target corrente** della Release (il precedente target resta implicito nelle promozioni già registrate): in `PIANIFICATO` imposta il target corrente; in `IN CORSO` fissa un nuovo target corrente; in `COMPLETATO` la Release torna a `IN CORSO`. Ri-aggiungere lo stesso ambiente come target → `409 TARGET_ALREADY_PRESENT` (codice stabile confermato). `200 OK` con il DTO di dettaglio aggiornato. Non impone promozioni negli ambienti intermedi (regola di dominio).

#### Completamento esplicito

`POST /releases/v1/{releaseId}/complete` — nessun body. Precondizione: esiste una promozione registrata per il target corrente della Release, altrimenti `409 TARGET_NOT_PROMOTED` (codice stabile confermato, `retryable: false`) e lo stato non cambia. Se la precondizione è soddisfatta → stato `COMPLETATO`. Già `COMPLETATO` → `200 OK` idempotente. Da `PIANIFICATO` senza promozioni → fallisce la precondizione (`409 TARGET_NOT_PROMOTED`). `200 OK` con il DTO di dettaglio aggiornato.

#### Matrice delle transizioni

| Stato iniziale | Operazione | Esito |
|---|---|---|
| `PIANIFICATO` | prima promozione | `IN CORSO` |
| `PIANIFICATO` / `IN CORSO` | promozione | consentita (ambiente qualsiasi dell'app, unicità per Release+ambiente) |
| `COMPLETATO` | promozione | `409 RELEASE_STATE_CONFLICT` |
| qualsiasi | add-target | target corrente aggiornato; se `COMPLETATO` → `IN CORSO` |
| `IN CORSO` con promozione nel target corrente | complete | `COMPLETATO` |
| `COMPLETATO` | complete | `200 OK` idempotente |
| `PIANIFICATO` | complete | `409 TARGET_NOT_PROMOTED` |

### 5.7 Contratti request/response: membership

Riservato a `AXON_ADMIN` (JWT utente con ruolo admin); i membri della macro-app non usano questi endpoint. Keycloak resta la fonte authoritative della membership; `axon-catalog` mantiene solo il registro operativo delle richieste (`keycloak_membership_operation`: stato desiderato, idempotency key, tentativi, ultimo errore non sensibile), non una proiezione locale. Scritture con `Idempotency-Key` generata dal client; stessa chiave e stesso body → stessa operazione; stessa chiave con body diverso → `409 IDEMPOTENCY_KEY_REUSED`. **Decisione raccolta:** le operazioni membership sulla stessa coppia (macro-app, utente) sono serializzate in ordine di creazione per evitare esiti inconsistenti. Convenzione gruppi candidata: `^/Axon/{macroApplicationId}/{DEVELOPER|TEAM_LEADER}` (da definire con i sistemisti insieme al mapping nei claim).

#### Assegnazione/cambia ruolo

`PUT /catalog/v1/macro-applications/{macroApplicationId}/members/{userId}` — `userId` = subject Keycloak (UUID). Body:

```json
{ "role": "DEVELOPER" }
```

`role` ∈ `DEVELOPER`, `TEAM_LEADER`. `DELETE /catalog/v1/macro-applications/{macroApplicationId}/members/{userId}` — nessun body; revoca la membership. Entrambi seguono lo stesso flusso a stato desiderato: persistenza pending → prova sincrona di Keycloak → al successo, completamento locale e `MembershipChanged` in outbox nella stessa transazione; in caso di esito incerto/errore transitorio, l'operazione resta pending per il reconciler.

Risposta `200 OK` se lo stato desiderato è stato verificato sincronicamente, oppure `202 Accepted` con `Location: /catalog/v1/membership-operations/{operationId}`. Corpo comune (DTO operazione):

```json
{
  "operationId": "<id>",
  "macroApplicationId": "<id>",
  "userId": "<uuid-keycloak>",
  "desiredRole": "DEVELOPER",
  "state": "COMPLETED",
  "attempts": 1,
  "attentionRequired": false,
  "lastError": null,
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "completedAt": "<timestamp>"
}
```

`state` ∈ `PENDING`, `COMPLETED`, `FAILED`. `desiredRole` vale `DEVELOPER`/`TEAM_LEADER` (assegna) oppure `NONE` (revoca). `lastError` è sanificato (codice/riepilogo non sensibile, mai token né body upstream). Errori permanenti (per esempio utente inesistente, privilegi insufficienti) → `FAILED` senza retry alla cieca; errori transitori → retry con backoff esponenziale limitato (valori da definire); esaurito il limite l'operazione resta `PENDING` con `attentionRequired: true` e viene segnalata agli `AXON_ADMIN`. `MembershipChanged` viene scritto in outbox solo al completamento confermato (mai per stati provvisori).

#### Lettura membri e stato operazioni

`GET /catalog/v1/macro-applications/{macroApplicationId}/members?page=&size=` — legge on-read i gruppi scoped da Keycloak (nessuna proiezione locale); envelope paginato comune; campi minimi `userId`, `username`, `email`, `role`. **Decisione raccolta:** lettura consentita ad `AXON_ADMIN` e ai membri della macro-app.

`GET /catalog/v1/membership-operations/{operationId}` — polling della UI; solo `AXON_ADMIN`; DTO operazione sopra; `404` se assente. `GET /catalog/v1/membership-operations?state=PENDING&page=&size=` — elenco delle operazioni in corso/da verificare per la consolle admin (include `attentionRequired: true`); solo `AXON_ADMIN`. `POST /catalog/v1/membership-operations/{operationId}/retry` — nuovo tentativo esplicito dopo segnalazione ad `AXON_ADMIN`; accoda il reconciler per quell'operazione; `200 OK` con DTO aggiornato; non ripetibile su operazioni `COMPLETED` (`409` `MEMBERSHIP_OPERATION_STATE_CONFLICT` (codice stabile confermato)).

#### Ricerca utenti (candidato, subordinato a verifica)

`GET /catalog/v1/users?search=<termine>` — proxy admin-only della ricerca Keycloak per selezionare `userId`; da attivare solo dopo la prova del privilegio minimo (`query-users`/`view-users`) sul realm target; la risposta espone solo `userId`, `username`, `email`. Non conservare una proiezione locale. Finché non è verificato, la UI richiede l'UUID esplicito.

#### Note operative

Il token del membro riflette i nuovi gruppi al successivo rinnovo (access token breve, target 5–10 minuti; da confermare con i sistemisti). Il dispatcher broker dell'outbox resta disattivato finché non è identificato un consumer/caso d'uso MVP; retention, ownership e replay del backlog vanno definiti prima di attivarlo.

### 5.8 Problem Details: formato comune e codici stabili

**Decisioni raccolte:** formato RFC 9457 (`application/problem+json`); `type` = `https://axon.fmuiapps.com/problems/<slug>`, dove lo slug è coerente con il `code` (la URI identifica il problema, non deve risolvere a una pagina); `title` stabile in inglese, `detail` in inglese e sicuro (niente stack trace, SQL, token, body upstream o dati personali non necessari); `instance` = path della richiesta; estensioni comuni `code` (stabile) e `correlationId` (generato server-side, riverberato anche nell'header di risposta `X-Correlation-Id`); la UI localizza per `code`. `retryable` (booleano) presente su tutti i `409`/`503`/`504`, omessa altrove. `Retry-After` su `429` e dove pertinente su `503`/`504`. `invalidParams` è un array `{ "name": "<campo>", "reason": "<motivo stabile>" }` con `reason` machine-readable (`missing`, `extra`, `invalid`, `conflicts-with`).

Esempio completo (`CATALOG_REVISION_CONFLICT`):

```json
{
  "type": "https://axon.fmuiapps.com/problems/catalog-revision-conflict",
  "title": "Catalog revision conflict",
  "status": 409,
  "detail": "The release context revision is no longer current; reload and reconfirm the selection.",
  "instance": "/releases/v1",
  "code": "CATALOG_REVISION_CONFLICT",
  "correlationId": "01J9Z3Y2TQ8V0ZJGM3N8Y2C1AB",
  "retryable": false,
  "currentRevision": "<opaque-revision-corrente>"
}
```

#### Codici generici (mappatura HTTP comune, confermata)

| code | status | slug | Estensioni |
|---|---|---|---|
| `MALFORMED_REQUEST` | 400 | `malformed-request` | — |
| `UNAUTHENTICATED` | 401 | `unauthenticated` | — |
| `ACCESS_DENIED` | 403 | `access-denied` | — |
| `RESOURCE_NOT_FOUND` | 404 | `resource-not-found` | — |
| `VALIDATION_FAILED` | 422 | `validation-failed` | `invalidParams?` |
| `RATE_LIMITED` | 429 | `rate-limited` | — (+`Retry-After`) |
| `INTERNAL_ERROR` | 500 | `internal-error` | — |
| `UPSTREAM_ERROR` | 502 | `upstream-error` | `retryable: false` |
| `UPSTREAM_UNAVAILABLE` | 503 | `upstream-unavailable` | `retryable: true` |
| `UPSTREAM_TIMEOUT` | 504 | `upstream-timeout` | `retryable: true` |

#### Codici di dominio confermati

| code | status | Estensioni |
|---|---|---|
| `CATALOG_REVISION_CONFLICT` | 409 | `currentRevision`, `retryable: false` |
| `CATALOG_CONTEXT_RESERVED` | 409 | `retryable: true` |
| `IDEMPOTENCY_KEY_REUSED` | 409 | `retryable: false` |
| `RESERVATION_STATE_CONFLICT` | 409 | `currentState` (esteso con lo stato corrente della reservation: `HELD`/`COMPLETED`/`CANCELLED`), `retryable: false` |
| `SNAPSHOT_INVALID` | 422 | `invalidParams` (componenti `missing`/`extra`), `retryable: false` |
| `BASE_RELEASE_INVALID` | 422 | `invalidParams` (campo `baseReleaseId`, `reason: invalid` o `conflicts-with`), `retryable: false` |
| `RELEASE_STATE_CONFLICT` | 409 | `retryable: false` |
| `COMPARISON_NO_BASE` | 409 | `retryable: false` |
| `CATALOG_NAME_CONFLICT` | 409 | `invalidParams` (campo in conflitto), `retryable: false` |
| `ENVIRONMENT_INVALID` | 422 | `invalidParams` (campo `environmentId`, `reason: invalid` o `conflicts-with`), `retryable: false` |
| `PROMOTION_ALREADY_EXISTS` | 409 | `retryable: false` |
| `TARGET_ALREADY_PRESENT` | 409 | `retryable: false` |
| `TARGET_NOT_PROMOTED` | 409 | `retryable: false` |
| `MEMBERSHIP_OPERATION_STATE_CONFLICT` | 409 | `retryable: false` |
| `INCIDENT_JQL_NOT_VALIDATED` | 409 | `retryable: false` |
| `GITLAB_ACCOUNT_NOT_LINKED` | 409 | `retryable: false` |
| `JIRA_NOT_CONFIGURED` | 409 | `retryable: false` |

I client decidono sullo `status` e sul `code`, non analizzano `detail`. Gli errori delle dipendenze interne sono tradotti nel Problem Details Axon, senza esporre il body upstream.

### 5.9 Contratti request/response: Integrations

JWT utente per tutte le chiamate pubbliche sotto `/integrations/v1`; errori RFC 9457 come da §5.8; errori di dipendenza upstream mai tradotti in “risultato vuoto” (lista/ricerca vuota è un esito valido e distinto). Le chiamate usate dal flusso di creazione Release devono restare sincrone e veloci; cache/TTL restano scelte implementative.

#### Lettura tag GitLab

`GET /integrations/v1/gitlab/tags?repositoryRef=<ref>` — JWT utente (membership scoped, verificata dal server, vedi sotto); `repositoryRef` opaco (per esempio `gruppo/progetto`), non un URL con credenziali. `axon-integrations` risolve il `repositoryRef` nella macro-app proprietaria tramite chiamata M2M a `axon-catalog` e verifica che il chiamante sia `DEVELOPER` o `TEAM_LEADER` scoped a quella macro-app (claim del token; nessuna query verso Keycloak):

- `axon-catalog` espone (candidato) `GET /internal/v1/components/by-repository-ref?repositoryRef=<ref>` → `{ componentId, macroApplicationId, name }`, scope minimo `read:catalog-ownership` (confermato), audience del Catalog, rete privata; `404` se nessuna componente possiede il riferimento.
- Non membro della macro-app → `403 ACCESS_DENIED`; riferimento non risolvibile → `404 RESOURCE_NOT_FOUND`.

Con autorizzazione verificata, la lettura dei tag usa il token OAuth GitLab delegato dell'utente, custodito cifrato in `axon-integrations`. Risposta:

```json
{
  "repositoryRef": "<ref>",
  "tags": [ { "name": "v1.2.3" }, { "name": "v1.2.2" } ]
}
```

Elenco ordinato per data di creazione decrescente (se disponibile) o per nome; array vuoto è un esito valido, distinto da qualsiasi errore. Utente senza account GitLab collegato o token revocato → `409 GITLAB_ACCOUNT_NOT_LINKED` (codice stabile confermato, `retryable: false`; la UI propone di collegare l'account). GitLab irraggiungibile/timeout/401/403/rate limit → `502`/`503`/`504` con i codici generici di §5.8; mai presentati come “nessun tag”. Se GitLab non è disponibile la creazione non si blocca: è consentito l'inserimento manuale marcato `manuale` (A-04), senza dichiarare verifica live. La conferma che un tag dichiarato `gitlab` provenga davvero da una lettura live avviene qui: `axon-release` registra la provenienza dichiarata dalla UI, mentre `axon-integrations` non “promuove” un tag manuale a live.

#### Validazione JQL (token tecnico)

`POST /integrations/v1/jira/validate-jql` — JWT utente; chiamante `DEVELOPER` o `TEAM_LEADER` scoped alla macro-app (claim). Body:

```json
{ "macroApplicationId": "<id>", "jql": "project = TUT AND component = ...", "componentId": "<optional-id-componente>" }
```

Risposta sempre `200 OK` con esito di validazione:

```json
{ "valid": true, "validationRecorded": true }
```

```json
{ "valid": false, "errorCode": "JIRA_JQL_PARSE_ERROR", "detail": "<sanificato>", "validationRecorded": true }
```

La validazione usa il token tecnico read-only della macro-app (`jira_macro_application_config`, cifrato). Token tecnico non configurato → `409 JIRA_NOT_CONFIGURED` (codice stabile confermato, `retryable: false`). Jira irraggiungibile/timeout/errore upstream → `502`/`503`/`504`, **mai** `valid: false`. `errorCode` è stabile e non include il JQL in chiaro oltre quanto necessario; `detail` sanificato.

Se `componentId` è presente, `axon-integrations` registra l'esito della validazione su `axon-catalog` richiamando l'endpoint interno `POST /internal/v1/components/{componentId}/jql-validation-result` (rete privata; client `axon-integrations` con scope minimo `write:jql-validation`; body `{ "status": "VALID"|"INVALID", "errorCode": "<optional>", "validatedAt": "<timestamp>" }`). `validationRecorded` vale `true` solo se l'aggiornamento M2M è riuscito; se fallisce, l'esito tecnico è comunque restituito ma la JQL **non** diventa attiva (fail-closed). Se `componentId` è assente, nessuna attivazione viene registrata (comodo per prove UI prima della creazione del componente). Un `PATCH` che modifica `incidentJql` riporta `incidentJqlStatus` a `UNVALIDATED` nel Catalog (§5.5).

#### Notifiche in-app

`GET /integrations/v1/notifications?page=&size=` — JWT utente; restituisce solo le notifiche del subject autenticato; envelope paginato comune. Item minimo:

```json
{
  "notificationId": "<id>",
  "type": "JIRA_TOKEN_EXPIRING",
  "macroApplicationId": "<id-or-null>",
  "createdAt": "<timestamp>",
  "readAt": null
}
```

`type` è un enum stabile; in MVP l'unico valore è `JIRA_TOKEN_EXPIRING` (promemoria scadenza token tecnico). Le email non compaiono qui. `POST /integrations/v1/notifications/{notificationId}/read` → `204 No Content` (segna come letta solo una notifica del chiamante; non esiste mark-as-unread in MVP). `GET /integrations/v1/notifications/unread-count` → `{ "unreadCount": 3 }` (confermato, per il badge UI; solo notifiche del subject autenticato).

#### Gate di integrazione — contratti subordinati (non implementare prima del superamento)

**GitLab OAuth (gate T-16).** `POST /integrations/v1/gitlab/oauth/start` → `{ "authorizationUrl": "<url>", "state": "<opaque>" }` e conserva `state`/PKCE verifier lato server. `GET /integrations/v1/gitlab/oauth/callback?code=&state=` — redirect browser, risponde `302` verso una pagina esito in Angular (successo o errore), mai token nel browser/log; il servizio verifica `state`, scambia il code con PKCE e il client secret (solo backend), cifra e salva o aggiorna la credenziale utente, audit. Errori: `state` non valido/scaduto → `302` con esito errore (nessuna informazione sensibile).

**Jira 3LO (gate T-08).** Flusso analogo: `POST /integrations/v1/jira/oauth/start` e `GET /integrations/v1/jira/oauth/callback`, stessa disciplina (PKCE/state, secret solo backend, token cifrati al subject, nessuna risposta con segreti). La ricerca incident foreground userà il token 3LO dell'utente; forma candidata: `GET /integrations/v1/jira/incidents?macroApplicationId=<id>&componentId=<id>` con items `{ issueKey, summary, status, updatedAt }`; **non esiste forma definitiva né autorizzazione a implementarla finché il gate non è superato** (o non è concordato esplicitamente il fallback API token personale). In ogni caso la ricerca usa la JQL del componente solo se `incidentJqlStatus == VALID`; altrimenti `409 INCIDENT_JQL_NOT_VALIDATED` (nuovo codice stabile proposto, `retryable: false`), mai "nessun incident".

Gli endpoint gate-blocked non sono esposti in ambienti pre-gate se non nella misura necessaria alle prove autorizzate.

#### Token tecnico Jira (background) — contratti

JWT utente; solo `DEVELOPER` o `TEAM_LEADER` scoped alla macro-app (decisione raccolta; `AXON_ADMIN` non interviene sul contenuto). Il valore del token non viene mai restituito in chiaro.

`PUT /integrations/v1/jira/macro-applications/{macroApplicationId}/technical-token` — registra o sostituisce il token tecnico e la sua scadenza. Body (`expiresOn` obbligatoria — D-06):

```json
{ "token": "<token-tecnico-read-only>", "expiresOn": "<YYYY-MM-DD>" }
```

`204 No Content`. Il valore è cifrato (AES-GCM applicativa, `keyVersion`) prima del salvataggio; alla sostituzione le consegne `PENDING` della vecchia scadenza passano a `SUPERSEDED` (D-08) e il promemoria riparte per la nuova scadenza. Audit `JIRA_TECHNICAL_TOKEN_REGISTERED` / `JIRA_TECHNICAL_TOKEN_REPLACED`.

`GET /integrations/v1/jira/macro-applications/{macroApplicationId}/technical-token` — solo metadati, mai il valore:

```json
{
  "macroApplicationId": "<id>",
  "expiresOn": "<YYYY-MM-DD>",
  "masked": true,
  "createdAt": "<timestamp>",
  "createdBy": "<sub-keycloak>",
  "updatedAt": "<timestamp>",
  "updatedBy": "<sub-keycloak>",
  "reminder": { "deliveryState": "PENDING|SENT|NONE" }
}
```

`404 RESOURCE_NOT_FOUND` se non configurato. Il blocco `reminder` è opzionale/di convenienza per la UI.

`DELETE /integrations/v1/jira/macro-applications/{macroApplicationId}/technical-token` — revoca: rimuove il token cifrato, disattiva il promemoria (consegne `PENDING` → `SUPERSEDED`), audit `JIRA_TECHNICAL_TOKEN_REVOKED` (decisione raccolta: incluso). `204 No Content`.

### 5.10 Timeout, retry e comportamento di errore nelle chiamate sincrone (decisioni raccolte)

Queste regole valgono per le chiamate interattive UI→API e per le chiamate server-to-server. **Regole comuni:**

- Nessun retry server-side automatico per chiamate interattive; i retry restano responsabilità dell'utente (azioni esplicitamente ripetibili) o dei reconciler durevoli (reservation, membership pending), che applicano idempotenza su `operationId`.
- Ogni scrittura è sicura da riprovare con gli stessi parametri: idempotency key client-side (creazione Release), unicità (promozioni, nomi, SemVer, target), transizioni terminali idempotenti (`complete`) o last-write-wins con body completo (PATCH, `PUT`/`DELETE` membership a stato desiderato).
- Gli errori di dipendenza (`502`/`503`/`504`) restano sempre distinti da validazione ordinaria (`422`/`409`) e da "risultato vuoto"; codici e formato in §5.8.
- `429`: UI e chiamanti rispettano `Retry-After`; niente raffica di retry.
- I timeout sono valori di default configurabili (build/deployment), non costanti nel codice; da validare nei test di integrazione (§8.1).
- Nella creazione Release, se l'esito resta incerto la fonte autoritativa è lo stato durevole dell'operazione (`release-operations`), non la risposta HTTP persa.

#### UI → API pubblica

| Chiamata | Timeout browser | Retry della UI | Su timeout/5xx |
|---|---|---|---|
| `GET /releases/v1/{id}` (dettaglio), `manifest`, `comparison` | 5s | manuale | errore esplicito; nessun dato in cache spacciato per fresco |
| `GET .../release-context`, liste catalog/membership, dettaglio macro-app/componenti/ambienti/RELEASE | 5s | manuale | errore esplicito; il form non parte senza contesto aggiornato |
| `GET /integrations/v1/gitlab/tags` | 5s | manuale | errore esplicito; consente inserimento manuale marcato `manuale` (A-04), mai presentato come verifica live |
| `POST /integrations/v1/jira/validate-jql` | 5s | manuale | mostra errore di validazione non disponibile; il salvataggio non è bloccato, ma la JQL diventa attiva solo dopo validazione registrata (`incidentJqlStatus=VALID`, §5.5) |
| `GET /integrations/v1/notifications`, `unread-count` | 5s | manuale | errore esplicito; badge non mostrato |
| `PATCH /releases/v1/{id}` | 10s | manuale | form conserva lo stato; stesso body sicuro (sostituzione integrale) |
| `POST /releases/v1` | 10s | **max 1 automatico** con la stessa `Idempotency-Key` su timeout/502/503/504; poi manuale | "creazione non confermata": nessun dato locale perso; stesso key ⇒ nessuna Release duplicata; `409 CATALOG_REVISION_CONFLICT` ⇒ ricarica il contesto |
| `POST .../promotions`, `.../targets`, `.../complete` | 10s | manuale | retry sicuro (idempotente); la UI traduce `PROMOTION_ALREADY_EXISTS`/200 idempotente in conferma |
| CRUD catalog (`macro-applications`, `components`, `environments`) | 10s | manuale | last-write-wins; `409 CATALOG_CONTEXT_RESERVED` ⇒ "catalogo in uso per una creazione Release, riprova tra poco" |
| `PUT`/`DELETE .../members/{userId}` | 10s | niente retry alla cieca | la UI mostra "in elaborazione" e fa polling su `GET /catalog/v1/membership-operations/{operationId}`/`?state=PENDING` (§5.7) |

#### Server-to-server (M2M)

| Chiamata | Timeout | Retry | Esito incerto |
|---|---|---|---|
| Release → Catalog `POST /internal/v1/release-reservations` | 5s | nessuno automatico | nessuna Release salvata; operazione resta `PREPARING`; se la reservation è stata creata, il reconciler la gestisce |
| Release → Catalog `POST .../complete` / `.../cancel` | 5s | nessuno automatico | reservation `HELD`; riconciliazione con retry del riconciliatore già fissato (backoff 5s→30s→2min, poi 5min indefinito); allarme 15min, escalation 1h |
| Catalog → Release `GET /internal/v1/release-operations/{operationId}` (riconciliatore) | 5s | backoff del riconciliatore sopra | `HELD` mantenuta; allarme oltre soglia |
| Integrations → Catalog `GET /internal/v1/components/by-repository-ref` | 2s | nessuno | errore chiuso: `502`/`503` alla UI, mai trattato come non-membro o come insieme vuoto |
| Acquisizione token client-credentials (qualsiasi M2M) | 5s | nessun retry in cascata | token endpoint non raggiungibile ⇒ `502`/`503` al chiamante; i token vengono ri-usati fino a scadenza |

#### Upstream (Integrations → GitLab/Jira)

| Chiamata | Timeout | Retry | Esito incerto |
|---|---|---|---|
| GitLab: lettura tag | 5s (per chiamata) | nessuno server-side | `502`/`503`/`504`; UI → inserimento manuale marcato |
| Jira: validazione JQL (token tecnico) | 5s | nessuno server-side | `502`/`503`/`504`, mai `valid: false` |
| Jira: ricerca incident foreground (3LO) | n/d | n/d | subordinato al gate T-08; la chiamata avrà la stessa disciplina (errore esplicito, mai "nessun incident") |
| Reminder background (Jira token scadenza, SMTP) | n/d | retry limitati idempotenti | fuori ambito sincrono (§6.4) |

#### Comportamento UI per classi di errore

- `400`/`422`: messaggio di validazione per campo (`invalidParams`), nessun retry automatico.
- `401`: refresh OIDC trasparente; se persistente → login; `403`: "non autorizzato per questa macro-app", nessun retry.
- `404`: risorsa assente o non visibile; nessun retry.
- `409`: conflitto — comportamento per `code` (ricarica contesto per `CATALOG_REVISION_CONFLICT`; messaggio "riprova tra poco" per `CATALOG_CONTEXT_RESERVED`; conferma per push idempotenti come `PROMOTION_ALREADY_EXISTS`).
- `429`: attesa per `Retry-After`, poi al massimo un tentativo manuale.
- `5xx`/timeout: "servizio non disponibile", retry manuale sicuro; mai spacciato per lista/esito vuoto.

## 6. Flussi di integrazione

### 6.1 Autenticazione Axon

1. Angular avvia OIDC Authorization Code + PKCE verso Keycloak.
2. Il browser presenta a Quarkus il token di accesso per le chiamate API.
3. Ogni servizio Quarkus valida issuer, audience, firma e scadenza, quindi usa i claim gruppo/ruolo scoped per verificare che l'utente sia autorizzato per la macro-app richiesta; non si prevede lookup Keycloak a ogni richiesta.
4. Il backend usa l'identificativo stabile del soggetto Keycloak per l'audit e non accetta dal client l'identità dell'autore come dato autorevole.

`AXON_ADMIN` gestisce le associazioni dall'interfaccia Axon. **Decisione raccolta:** usare client tecnici separati: `axon-catalog` gestisce i gruppi app-scoped; `axon-integrations` legge membership e recapiti per i reminder. I privilegi effettivi vanno verificati con i sistemisti sulla versione/configurazione Keycloak, limitandoli alle sole operazioni necessarie; non concedere `realm-admin` per comodità. La separazione riduce il blast radius rispetto a un client condiviso. **Decisione raccolta:** non fare lookup Keycloak a ogni richiesta; usare access token di breve durata, con target iniziale 5–10 minuti. Dopo modifica/revoca membership, i nuovi token devono riflettere i claim aggiornati; i token già emessi possono mantenere i permessi fino alla scadenza. La durata esatta e il comportamento effettivo di refresh/claim vanno verificati con i sistemisti. Il mapping dei gruppi/ruoli nei claim e i dettagli dei client/redirect URI restano configurazione tecnica Keycloak, senza cambiare i ruoli funzionali concordati.

### Modello dei ruoli scoped alle macro-app

**Decisioni raccolte:** per ogni macro-app, gruppi Keycloak distinti per ruolo (Developer e Team Leader), così lo stesso utente può avere ruoli diversi su macro-app diverse. Axon applica a Team Leader i permessi Developer nella medesima macro-app senza richiedere membership duplicata nel gruppo Developer. Restano da definire convenzione nomi/path dei gruppi e mapping nei claim (group o role mapping).

Un'alternativa con `TEAM_LEADER` soltanto come realm role globale non è la direzione selezionata, perché renderebbe il livello Team Leader uguale in tutte le macro-app a cui l'utente appartiene.

**Riscontri dei sistemisti e test riferiti (Keycloak 26.8.2, realm di test; non riprodotti indipendentemente da Axon):**

- FGAP consente di limitare `manage-members` al ramo `/Axon`. Il client `axon-catalog-admin` ha assegnato un membro a un gruppo Axon (`204`) e la stessa operazione su `/Corporate/Finance` è stata rifiutata (`403`). I test usano l'UUID dell'utente; la ricerca UI per username/email e l'eventuale necessità di `query-users`/`view-users` restano da provare col privilegio minimo.
- Il client `axon-integrations-admin`, con `view-members` FGAP sui gruppi Axon, ha letto i membri (`200`) e non ha potuto rimuovere membership (`403`). Il test indica che per quell'endpoint non è servito `query-users`. La risposta `briefRepresentation=true` contiene `id`, `username`, `email` ed `emailVerified`; Axon userà solo i campi necessari e non conserverà una proiezione locale. **Decisione raccolta:** inviare email soltanto se l'indirizzo è presente e `emailVerified=true`; altrimenti mantenere la notifica in-app e auditare il mancato invio email.
- Il mapper regex/path `^/Axon/.*` ha escluso `/Internal/All-Employees` dal token di test. Il `sub` nel payload è l'UUID Keycloak. Il test dimostra il filtro del namespace, ma non ancora la codifica di macro-app+ruolo né il limite massimo del token. Il gruppo `Catalog-Operators` è un esempio di test, non la convenzione finale dei gruppi.
- La durata osservata del token è 300 secondi (5 minuti). **Decisione raccolta:** il token utente Angular usa audience condivisa `axon-api`, accettata dai tre backend; autorizzazione di dominio resta basata su ruoli/gruppi scoped. Il token di test con sola `aud=axon-catalog-backend` è evidenza per Catalogo ma non soddisfa ancora questa scelta: va configurato e testato `axon-api` su tutti i backend.
- Per un client M2M `axon-catalog-service` verso `axon-integrations-api` è stato mostrato `aud` ristretto al destinatario e durata 300 secondi. La separazione M2M/Admin API è confermata. Mancano test di rifiuto con audience errata e la verifica di tutte le direzioni service-to-service previste.
- **Decisione raccolta:** mantenere la SPA Angular con client OIDC che gestisce il refresh token solo in memoria; niente `localStorage`, client secret nel browser o dipendenza da iframe nascosti. I test riportati non includono ancora refresh/rotazione, logout o aggiornamento dei claim dopo revoca.

**Residui del gate:** confermare il privilegio minimo per la ricerca utente di `axon-catalog`; applicare/validare FGAP sul realm target; concordare path gruppi Developer/Team Leader e mapper; configurare `aud=axon-api` sul token browser e verificarlo nei tre backend; mantenere audience M2M distinte per destinatario e testare rifiuto audience errata; collaudare refresh/logout e aggiornamento claim post-revoca. I test riferiti mostrano già un lifespan di 300 secondi, da confermare sul realm target. Non condividere token JWT, client secret o dati personali reali.

### 6.2 GitLab

- OAuth utente PKCE e lettura tag sono stati verificati dall'utente; il runtime Quarkus chiama GitLab dal cluster, non dalla workstation locale.
- In locale gli adapter HTTP GitLab e Jira chiamano WireMock con fixture fittizie nei profili `dev`/`test`; non sono richiesti stub Java separati. Endpoint, fixture e scenari sono in [`wiremock-gitlab.md`](wiremock-gitlab.md) e [`wiremock-jira.md`](wiremock-jira.md). Nessun fallback a mock in produzione; T-08 e T-16 restano gate per i rispettivi flussi live.
- Se GitLab non è configurato o raggiungibile, l'inserimento manuale dei tag è ammesso e l'origine è registrata e mostrata.
#### Custodia del token delegato — decisione raccolta

**Decisioni raccolte:** `axon-integrations` custodisce server-side il token OAuth GitLab per utente, cifrato applicativamente nel proprio schema PostgreSQL; Angular non riceve né memorizza il token. Usare il solo scope `read_api`, read-only, per le chiamate REST ai tag; non richiedere `api`, scope di scrittura o scope OIDC/profilo senza un requisito aggiuntivo. Il client secret esiste e va custodito solo lato backend, mai nel browser o nel repository.

**Verifica documentale GitLab 19.5:** il flow Authorization Code con PKCE è supportato anche per applicazioni server-side. La [documentazione OAuth 19-5-stable](https://github.com/gitlabhq/gitlabhq/blob/19-5-stable/doc/integration/oauth_provider.md#access-token-expiration) descrive token di accesso con durata predefinita di due ore (configurabile dall'amministratore self-managed), risposta contenente `refresh_token`, refresh che invalida la coppia precedente e revoca tramite endpoint OAuth. La [guida al flow OAuth/PKCE e ai token](https://github.com/gitlabhq/gitlabhq/blob/19-5-stable/doc/api/oauth2.md#authorization-code-with-proof-key-for-code-exchange-pkce) non richiede uno scope `offline_access` per ottenere il refresh token nelle procedure documentate. Resta da verificare il comportamento effettivo dell'istanza 19.5 e dell'app Axon con il callback test; il gate non è ancora superato.

**Flusso backend da verificare:**

1. Angular avvia il collegamento presso `axon-integrations`; il servizio genera `state` e PKCE verifier e conserva temporaneamente i dati della richiesta.
2. Il browser viene reindirizzato alla pagina di autorizzazione GitLab.
3. GitLab richiama un callback HTTPS su `api.axon.fmuiapps.com`; il servizio valida `state`, scambia il code usando PKCE e applica i requisiti del client secret esclusivamente lato backend (Kubernetes Secret).
4. Il servizio cifra e salva token, scope e scadenza associandoli al subject Keycloak; poi reindirizza Angular a una pagina di esito priva di token.
5. Le richieste successive usano il token dal backend; refresh, revoca/disconnessione e cancellazione delle credenziali vanno implementati e auditati senza loggare valori segreti.

**Flusso backend approvato come direzione, subordinato al gate T-16:** `axon-integrations` avvia OAuth, conserva temporaneamente `state`/PKCE verifier, riceve il callback su `api.axon.fmuiapps.com`, scambia il code e cifra il token in PostgreSQL; poi riporta l'utente alla UI senza token. PKCE e lettura live sono stati verificati dall'utente; la documentazione GitLab 19.5 conferma il supporto generale per PKCE, refresh e revoca, ma il callback/custodia backend non sono ancora provati sull'istanza aziendale. Prima di implementare il flusso server-side, completare il test end-to-end T-16 con endpoint HTTPS attendibile. In locale usare adapter simulati; cache/TTL/rate limit e webhook restano scelte implementative, con webhook opzionale.

### 6.3 Jira

**Stato del gate:** l'app OAuth Jira è disponibile, ma al momento non c'è un callback HTTPS predisposto; la prova 3LO end-to-end non è quindi ancora eseguibile. L'utente ha chiesto di chiudere per ora questa attività e passare agli altri gate: la verifica è **rinviata/non eseguita**, non superata. Non è stata scelta né registrata una URI callback. Prima di implementare il foreground 3LO, riaprire e superare il test end-to-end oppure concordare esplicitamente il fallback API token per l'MVP. Non inserire client secret o token in repository, log o chat.

**Criteri di superamento prima di implementare il flusso foreground:** con utente Jira di test, completare Authorization Code 3LO e callback validando `state` e PKCE; scambiare il code solo dal backend; leggere un issue consentito e verificare che un issue non accessibile all'utente non venga esposto; verificare scadenza e refresh (se previsto dall'app) e revoca/disconnessione. Controllare anche che token e refresh token non compaiano nel browser o nei log e che ogni accesso rispetti i permessi Jira dell'utente. Le JQL pilota già verificate non valgono come superamento del gate.

Flussi approvati:

- foreground: identità Jira dell'utente tramite 3LO; API token personale soltanto come fallback se 3LO non è utilizzabile;
- validazione JQL e background: token tecnico read-only associato alla macro-app;
- token tecnico e qualunque refresh token persistito: cifratura applicativa, chiave separata dal DB e mai esposti a browser/log;
- JQL fornito dal registrante e validato via Jira API con il token tecnico.

**Da concordare dopo il gate:** dove avviene il callback 3LO e quale componente conserva eventuali token refresh. Non richiedere o inserire segreti nel repository o in chat; le credenziali di test vanno gestite dall'utente nei canali previsti.

### 6.4 SMTP e reminder (decisioni raccolte)

Quarkus invia l'email usando SMTP aziendale con TLS e autenticazione. Host, porta, modalità TLS e mittente sono configurazioni non segrete; credenziali solo in Kubernetes Secret tramite il canale concordato. Il lavoro è diviso in **ciclo di vita del token tecnico** (chi può registrarlo, come viene custodito) e **promemoria di scadenza** (chi riceve cosa, quando e come si gestiscono i fallimenti).

#### Ciclo di vita del token tecnico (US-06, T-06)

`jira_macro_application_config` (owner `axon-integrations`): `macroApplicationId` univoca, `encryptedValue` cifrato applicativamente (AES-GCM), `keyVersion`, `expiresOn` (data, **obbligatoria** — D-06), `createdAt/By`, `updatedAt/By`. Il valore in chiaro non viene restituito dopo il salvataggio (la UI mostra solo scadenza e maschera) e non entra nei log. La cifratura/decifratura avviene solo in `axon-integrations`; la chiave e le versioni vivono in un Kubernetes Secret (`keyVersion` per la rotazione); il valore viene ricifrato con la chiave corrente a ogni salvataggio; versioni precedenti restano utilizzabili finché i record non sono migrati.

Decisione raccolta: possono registrare/sostituire/revocare il token tecnico solo gli utenti `DEVELOPER` o `TEAM_LEADER` scoped alla macro-app (coerente con la configurazione JQL, §5.9); `AXON_ADMIN` non interviene sul contenuto del token. Revoca (`DELETE`) rimuove il token cifrato, disattiva il reminder e produce audit `JIRA_TECHNICAL_TOKEN_REVOKED`. Audit su registrazione/sostituzione/revoca, senza valore. Contratti HTTP in §5.9.

#### Promemoria di scadenza (US-07, D-06…D-09, T-07)

Flusso giornaliero (orario e fuso configurabili per ambiente):

1. **Selezione:** per ogni config con `expiresOn ≥ oggi` ed entro i prossimi 7 giorni, se `oggi ≥ expiresOn − 7` e nessuna consegna `SENT`/`PENDING` esiste per `(macroApplicationId, expiresOn)` — copre sia il T−7 esatto sia il **catch-up** per registrazioni tardive (token registrato a meno di 7 giorni dalla scadenza: promemoria al primo job utile, con audit). Le scadenze già passate non generano promemoria retroattivi.
2. **Risoluzione membri:** lettura dei membri via Keycloak Admin API (`axon-integrations-admin`, `view-members` FGAP sul ramo `/Axon`; `sub` UUID come soggetto). Se Keycloak non risponde o l'elenco è incompleto: **nessuna consegna per quella macro-app** (niente invii parziali, D-09); retry ogni 30 minuti dentro la finestra del giorno (configurabile); a finestra terminata: consegne `FAILED` con motivo, audit `REMINDER_FAILED`, notifica in-app agli `AXON_ADMIN` con macro-app e scadenza (senza dati sensibili) per richiedere intervento.
3. **Consegne:** per ogni membro, una riga `in-app` (sempre) e una riga `email` se `email` presente e `emailVerified=true`; altrimenti la riga `email` viene registrata come `SKIPPED` con motivo `MISSING_EMAIL` | `UNVERIFIED_EMAIL` (mancato invio auditato, D-07). La notifica in-app usa `type: JIRA_TOKEN_EXPIRING` (§5.9).
4. **Invio idempotente:** prima si registra la riga `PENDING` con vincolo univoco `(macroApplicationId, expiresOn, userSubject, channel)` (insert-then-send), poi si invia; retry solo su errori transitori, entro la finestra del giorno. Stati finali: `PENDING` → `SENT` oppure `FAILED`/`SKIPPED` (o `SUPERSEDED`, sotto).
5. **Sostituzione token/scadenza (D-08):** alla replace di token o `expiresOn`, le consegne `PENDING` riferite alla vecchia scadenza passano a `SUPERSEDED` e non vengono inviate; le notifiche già consegnate per la vecchia scadenza restano come storico; il nuovo ciclo parte dalla nuova `expiresOn` (o subito per catch-up).

**Coordinamento tra repliche (T-07):** direzione raccolta: usare l'estensione Quarkus **`quarkus-quartz`** (implementa l'API `quarkus-scheduler` su Quartz) con store JDBC in cluster su PostgreSQL (`quarkus.quartz.clustered=true`, `quarkus.quartz.store-type=jdbc-cmt`, delegate PostgreSQL; un solo nodo esegue il trigger per ogni finestra). Le tabelle Quartz si applicano via script Flyway/Liquibase ufficiale (gestito dall'owner dello schema). La documentazione Quarkus marca l'estensione come *preview*: al momento dell'adozione va verificata la maturità/stabilità della versione scelta; in alternativa, lock advisory PostgreSQL custom per la singola finestra. In ogni caso l'idempotenza di consegna (vincolo univoco) non dipende da Quartz, quindi un doppio-fire non produce doppi invii.

#### Test dei destinatari (T-14, vedi anche §8.1)

- email presente + `emailVerified=true` → riga email `SENT`;
- email mancante o `emailVerified=false` → notifica in-app creata, riga email `SKIPPED` con motivo, audit; nessuna email inviata;
- Keycloak non disponibile o risoluzione incompleta → zero consegne per la macro-app; dopo la finestra → `FAILED` + `AXON_ADMIN` avvisati via in-app; nessun invio parziale;
- sostituzione token/scadenza → nessuna consegna `PENDING` della vecchia scadenza; la nuova è gestita al T−7;
- una sola consegna per `(macro-app, scadenza, utente, canale)` anche con doppio trigger;
- scadenza già passata → nessun invio retroattivo.

## 7. Sicurezza, audit e gestione degli errori

- Autorizzazione backend: ruolo Keycloak più associazione utente–macro-app; negare per default.
- Separare credenziali Jira per utente (foreground) e per macro-app (background).
- Cifrare i token Jira persistiti in PostgreSQL a livello applicativo; non confondere con encryption dei Kubernetes Secret in etcd.
- Non registrare segreti o token in log, eccezioni, audit, trace, analytics o risposte API.
- Auditare creazione/modifica di catalogo e Release, associazioni membership, cambi credenziali (senza valore), promozioni, completamenti e notifiche.
- Errori GitLab/Jira/SMTP devono essere distinti da risultati vuoti: timeout, indisponibilità, 401/403, rate limit e risposta malformata non vanno mostrati come “nessun tag/nessun incident”.
- Retry limitati e solo dove l'operazione è idempotente; per scritture di dominio proteggere da doppio invio.
- I dettagli di mascheramento, retention audit e policy di lockout vanno concordati con i responsabili applicativi e di piattaforma.

## 8. Strategia di test proposta

### 8.1 Test automatici

- **Dominio:** SemVer, unicità, completezza snapshot, confronto letterale dei tag, transizioni Release, immutabilità, target aggiuntivi, ruoli e membership.
- **Persistenza:** migrazioni Liquibase da schema vuoto e da versione precedente; vincoli univoci; rollback solo dove previsto e concordato.
- **API:** autorizzazione per ruolo e macro-app, validazioni, audit e assenza di segreti nelle risposte.
- **Adapter/eventi:** test con mock per GitLab/Jira/SMTP e trasporto eventi, inclusi 401/403, timeout, rate limit, payload invalido, duplicati, riordino e retry.
- **Notifiche:** reminder sette giorni prima, destinatari corretti, deduplicazione, sostituzione scadenza e retry senza doppio invio.
- **End-to-end:** casi della specifica MVP sul manifest Tutor, senza creare tag o modificare sistemi esterni.

### 8.2 Verifiche d'ambiente

- GitLab live dal runtime Axon nel cluster; browser per OAuth, nessuna chiamata browser→localhost.
- Jira 3LO live solo dopo il gate del §6.3; query background con token tecnico consegnato tramite canale sicuro.
- SMTP verificato da pod con TLS validato, senza stampare credenziali.
- Keycloak OIDC testato con account/ruoli di test; nessun account o token incluso nei fixture versionati.

I framework di test e le convenzioni precise di fixture non sono scelti in questo documento.

## 9. Sequenza di realizzazione

Dopo l'approvazione della progettazione (1 dicembre 2026); il gate Jira 3LO riguarda solo il passo 5:

1. **Fondazioni:** repository applicativo, build degli artefatti secondo la suddivisione approvata, configurazione locale, connessione PostgreSQL, Liquibase, OIDC e autorizzazione.
2. **Vertical slice catalogo:** creare macro-app (creatore → Team Leader), componenti, ambienti e membership amministrata da `AXON_ADMIN`.
3. **Vertical slice Release:** snapshot completo, fonte tag GitLab/manuale, SemVer, base, confronto e note in stato ammesso.
4. **Promozione:** audit, unicità ambiente, `IN CORSO` e completamento esplicito del Team Leader.
5. **Jira:** collegamento 3LO foreground, token tecnico background, JQL e incident; rispettare il gate 3LO.
6. **Reminder:** scheduler, notifica in-app/email e deduplicazione.
7. **Collaudo Tutor:** eseguire criteri della specifica e preparare solo successivamente il primo deploy manuale.

Questa sequenza è la baseline di implementazione; i passi 1–4 e 6 non dipendono dai gate T-08/T-16.

## 10. Registro delle decisioni tecniche

Tutte le decisioni di design sono approvate (1 dicembre 2026). Restano solo le verifiche residue indicate di seguito; nessuna di esse è condizione di approvazione.

| ID | Tema | Design raccolto | Verifiche residue (prerequisiti di implementazione) |
|---|---|---|---|
| T-01 | Frontend/API routing | Host distinti, major per servizio, routing per prefisso con path preservato e CORS exact-origin su Ingress API condiviso raccolti | Verificare supporto/configurazione NGINX, metodi/header/max-age, origini dev/staging e CORS Keycloak; host/DNS/TLS da predisporre. |
| T-02 | API | HTTP JSON REST; major per servizio, RFC 9457, mappatura HTTP comune, codici stabili (generic + dominio) e formato Problem Details fissati in §5.1/§5.8; endpoint interni solo su rete privata con client credentials/audience/TLS; scope `read:release-operations` e `read:catalog-ownership` (confermato) definiti; idempotency client-side adottata; timeout/retry delle chiamate M2M fissati in §5.10. | Definire scope/permessi di eventuali altri endpoint interni; fissare la durata minima di supporto/deprecazione delle major. |
| T-03 | Struttura backend | Direzione scelta: tre servizi per dominio (`axon-catalog`, `axon-release`, `axon-integrations`), quattro immagini totali con Angular; schema e changelog Liquibase separati per servizio; ownership dati per dominio e coerenza snapshot→reservation/fencing definiti (§3.4, §4.1, §5.3, §5.4). | Allineare il modello fisico (changeset Liquibase, vincoli DB e strategia di isolamento) con i DBA prima del primo deploy. |
| T-04 | Membership | Gruppi Keycloak scoped per macro-app e ruolo; autorizzazione basata sui claim; `AXON_ADMIN` li gestisce dall'interfaccia Axon | Definire struttura/nomi gruppi, mapping claim, privilegi Admin API minimi e durata/invalidazione token per le revoche. |
| T-05 | Tag snapshot | Fonte, timestamp e autore registrati per ogni componente/tag | Decisione raccolta: granularità per item confermata. |
| T-06 | Token Jira | Decisione raccolta: `jira_macro_application_config` con valore cifrato AES-GCM applicativa, `keyVersion`, `expiresOn` obbligatoria; ricifratura con chiave corrente a ogni salvataggio; lifecycle registrazione/sostituzione/revoca (`DELETE`) in §5.9 e §6.4; nessun valore in risposte/log; membri Dev/Team Leader possono gestire il proprio config. | Confermare con i sistemisti custodia/rotazione della chiave nel Secret (accesso solo ad `axon-integrations`); rivedere i refresh token quando/ se il 3LO sarà adottato (gate T-08). |
| T-07 | Reminder | Decisione raccolta: insert-then-send con vincolo univoco `(macroApplicationId, expiresOn, userSubject, channel)`; retry solo transitori entro la finestra del giorno (ogni 30 min, configurabile); a finestra terminata `FAILED` + in-app agli `AXON_ADMIN`; sostituzione scadenza → `SUPERSEDED` (D-08); scadenze passate nessun invio; multi-replica: direzione `quarkus-quartz` clustered JDBC su PostgreSQL (preview da valutare), altrimenti advisory lock; idempotenza indipendente da Quartz. | Verificare maturità/stabilità di `quarkus-quartz` alla versione scelta e meccanismo di coordinamento in implementazione; fissare retention delle consegne. |
| T-08 | Jira 3LO | Analisi chiusa su richiesta utente, ma verifica 3LO non eseguita: callback HTTPS di test non predisposto | Prima di implementare il foreground, riaprire e superare i test 3LO (callback, PKCE/state, permessi issue, refresh/revoca e assenza token in browser/log) oppure concordare esplicitamente il fallback API token per l'MVP. |
| T-09 | Errori integrazioni | Decisione raccolta: errore/indisponibilità sempre distinti da esito vuoto (§5.8); comportamento UI e criteri di retry per ogni integrazione fissati in §5.10; retry solo dove idempotente. | Verificare i criteri di retry delle integrazioni non coperte dai contratti (per esempio SMTP in invio, adapter GitLab rate-limit) in fase di integrazione. |
| T-10 | Test | Test di dominio, API, adapter e end-to-end Tutor | Concordare framework/convenzioni durante la progettazione implementativa, senza cambiare lo stack già scelto. |
| T-11 | Trasporto eventi | Asincrono; outbox/inbox, at-least-once. RabbitMQ primo candidato, Artemis alternativa. Policy outbox raccolta (§3.3): dispatcher disattivato senza consumer, retention senza purge automatico, checklist di attivazione. Quarkus 4.0.1 (ora baseline pinned del progetto, decisione raccolta 1 dicembre 2026 — T-24) usato per PoC e sviluppo. Guida: [`docs/poc-broker-locale-quarkus-4.md`](poc-broker-locale-quarkus-4.md). | Eseguire il harness usa-e-getta sulla workstation con Java, Maven Wrapper e Docker/Podman compatibile. PoC locale non chiude HA/persistenza Kubernetes, TLS/secret management o runbook, da validare con sistemisti. |
| T-12 | Letture sincrone | Modello ibrido scelto: query/validazioni interattive sincrone; propagazione e processi durevoli asincroni; timeout/retry (5s letture/10s scritture; upstream 5s; by-repository-ref 2s; nessun retry server-side automatico; 1 retry UI automatico solo sulla creazione Release) e comportamento UI per ogni errore fissati in §5.10. | Validare i valori di timeout nei test di integrazione (ambiente reale/cluster) e in fase di collaudo. |
| T-13 | Contratto sincrono Catalog → Release | Decisioni raccolte: revisione letta dal form verificata dal Catalog; reservation/fencing rigorosa, `axon-catalog` riconciliatore, niente sblocco automatico su timeout, più reservation concorrenti ammesse, modifiche al contesto durante `HELD` rifiutate con `409` retryable; idempotency key generata dal client (Angular) e riusata nei retry; `201` dopo il commit locale con riconciliazione asincrona; DTO minimale, `reservationId` non esposto, `catalogRevision` stringa opaca; codici `CATALOG_REVISION_CONFLICT`, `CATALOG_CONTEXT_RESERVED`, `IDEMPOTENCY_KEY_REUSED`, `RESERVATION_STATE_CONFLICT`, `SNAPSHOT_INVALID`; complete/cancel distinti idempotenti; estensioni Problem Details `code`/`correlationId`/`retryable`/`currentRevision`/`invalidParams`; `release-operations` solo per `axon-catalog` con scope `read:release-operations`; retry riconciliatore backoff crescente poi ogni 5 min indefinito; allarme a 15 min ed escalation a 1h; janitor conservativo per `PREPARING` orfane (24h + verifica assenza reservation); reservation e mutation serializzate nella stessa transazione DB; contratti HTTP completi in §5.3–§5.8. | Fissare i dettagli fisici (algoritmo/collisione hash di `catalogRevision`, lock/isolamento, canale allarme/escalation, soglia janitor) col DBA/sistemisti. |
| T-14 | Destinatari reminder | Decisione raccolta: lettura membri via Admin API `view-members` FGAP `/Axon`, senza copia locale; retry limitati alla finestra; nessun invio parziale; email solo se presente e `emailVerified=true`, altrimenti in-app + `SKIPPED` con motivo + audit; a finestra terminata `FAILED` + avviso in-app agli `AXON_ADMIN`. | Eseguire i test dei destinatari secondo i criteri fissati in §6.4 (mancanti/non verificati, risoluzione incompleta, sostituzione scadenza, doppio trigger, scadenza passata). |
| T-15 | Custodia OAuth GitLab | Custodia server-side cifrata per utente nel servizio integrazioni; Angular non riceve il token | Definire lifecycle, refresh/revoca/cancellazione, schema di cifratura e callback backend senza token nei log. |
| T-16 | Gate GitLab callback | GitLab self-managed 19.5; PKCE/tag verificati; redirect aggiungibile; client secret presente; scope deciso `read_api`; documentazione 19-5-stable conferma refresh/revoca | Predisporre callback HTTPS attendibile e fare test end-to-end dell'istanza/app: code exchange PKCE lato backend, persistenza cifrata, refresh con rotazione, revoca e assenza segreti in browser/log. |
| T-17 | Client Keycloak Admin API | Su 26.8.2 test riportati: `manage-members` Axon 204 e fuori ramo 403; `view-members` lettura 200 e delete 403; client Admin separati | Confermare il privilegio minimo per ricerca utente di `axon-catalog`; ripetere i test sul realm target prima di provisioning definitivo; mai `realm-admin`. |
| T-18 | Struttura gruppi ruolo | Filtro mapper `^/Axon/.*` testato; `sub` UUID stabile; gruppi estranei esclusi | Definire convenzione gruppo macro-app+ruolo, claim browser accettati da tutti i backend necessari e verificare dimensione massima del token. |
| T-19 | Revoca membership e access token | Token di test 300 s; decisione SPA refresh OIDC in memoria, senza localStorage/iframe; claim aggiornati al refresh, JWT corrente valido fino a scadenza | Collaudare refresh/rotazione/logout e aggiornamento claim post-revoca con la libreria OIDC; confermare lifespan sul realm target. |
| T-20 | Autenticazione service-to-service | M2M `axon-catalog-service` → `axon-integrations-api` testato con audience destinataria unica, 300 s; client separati da Admin API. Token utente Angular: decisione `aud=axon-api` condivisa sui tre backend. | Configurare/testare l'audience browser su tutte le API; completare ogni direzione M2M, test rifiuto audience errata, scope, provisioning e rotazione credenziali. |
| T-21 | Recovery membership Keycloak | Decisione raccolta: operazione pending persistita, retry idempotente con backoff esponenziale limitato; dopo il limite resta pending e viene segnalata ad `AXON_ADMIN`; nessuna compensazione automatica. Scrivere `MembershipChanged` in outbox dopo conferma dello stato desiderato, nella stessa transazione del completamento locale, anche senza consumer; dispatcher broker disattivato finché consumer MVP non è identificato. | Identificare l'eventuale consumer e completare la checklist di attivazione del dispatcher (contratto, broker approvato, metriche, dry-run) prima di pubblicare qualsiasi evento; la policy outbox è in §3.3. |
| T-22 | Struttura repository | Decisione raccolta (1 dicembre 2026): quattro repository dedicati (`axon-catalog`, `axon-release`, `axon-integrations`, `axon-web`), collegati come git submodule al repository ombrello `francescomuia/axon` (pattern `axon-poc`); l'ombrello ospita design, sprint e script di verifica. | Verificare naming/permessi dei repository su GitHub; definire la convenzione di allineamento dei puntatori submodule nel team. |
| T-23 | Immagini backend | Decisione raccolta: modalità JVM iniziale; modalità native valutata in seguito con i sistemisti. | Valutare la modalità native dopo l'MVP (tempi di build, vincoli cluster). |
| T-24 | Baseline toolchain | Decisione raccolta (1 dicembre 2026): Java 21 LTS, Node 22 LTS (≥ 22.22.3, requisito Angular 22), **Angular 22.3.x**, **Quarkus 4.0.1 (baseline pinned per tutto il progetto)**, Maven wrapper 3.9.x. Matrice completa in `docs/toolchain.md`. | Qualsiasi bump di Quarkus richiede nuova decisione raccolta; valutare con i sistemisti eventuali riallineamenti prima di deploy major. |
| T-25 | Codice condiviso | Decisione raccolta (1 dicembre 2026): modulo comune `axon-common` (sicurezza, Problem Details, logging) tra i tre servizi, pubblicato come pacchetto Maven su **GitHub Packages**; i tre servizi lo consumano come dipendenza versionata. | Configurare le credenziali di accesso/lettura a GitHub Packages in ogni ambiente (sviluppatori: `~/.m2/settings.xml` con token con scope `read:packages`; pubblicazione: token con `write:packages`); mai token nel repository. |
| T-26 | OIDC Angular | Scelta di sostituzione: adottare `angular-auth-oidc-client` come candidata al posto di `angular-oauth2-oidc`, subordinatamente ai test di integrazione e sicurezza; l'implementazione attuale di `axon-web` non è ancora sostituita. Token solo in memoria, Authorization Code + PKCE, refresh in background senza iframe nascosti; `sessionStorage` ammesso solo per dati temporanei strettamente necessari alla transazione, mai token. | Validare storage personalizzato e pulizia, assenza di token negli storage/cookie SPA, firma ID token, logging e casi negativi, rotazione/refresh e aggiornamento claim (T-19); non promuovere il PoC in produzione come componente già approvato. |
| T-27 | Credenziali dev | Decisione raccolta: realm `axon` di sviluppo locale con credenziali dev-only documentate come non-produzione e setup ripetibile via script; nessun account reale versionato. | — |
| T-28 | Ambiente di sviluppo locale | Decisione raccolta (1 dicembre 2026): **Quarkus Dev Services** come opzione primaria in `quarkus:dev` e `@QuarkusTest` — PostgreSQL effimero per servizio (datasource dev/test non configurata; immagine `postgres:18`), Keycloak **shared** con realm importato da file, SMTP Mailpit via Dev Service del mailer. Compose solo come fallback documentato. **Verificato l'1 dicembre 2026 (F1-T03.4): postgres:18; proprietà Keycloak Dev Services verificate (`shared=true` default dev-only con label, `realm-path`, `realm-name` da impostare, `port`, `access-token-lifespan`); modalità shared adeguata** (matrice in `docs/toolchain.md`). | Re-verificare le proprietà al prossimo bump di Quarkus; attivare il fallback compose solo se la modalità shared diventa inefficace. |
| T-29 | Versioni Angular/Node | Decisione raccolta (1 dicembre 2026): **Angular 22.3.x** (`@angular/cli` e framework, latest stabile su npm alla data), **Node 22 LTS con minimo `^22.22.3`** (requisito engines di Angular 22; `engines: node "^22.22.3 || ^24.15.0", npm >= 10`), immagine build `node:22`. | Pinnare la versione patch esatta nel lockfile di `axon-web` allo scaffold (F1-T02); rivedere la riga Angular a ogni revisione delle baseline. |
| T-30 | Modello fisico PostgreSQL | Conferma scritta DBA riferita dal team: schemi `catalog`, `release`, `integrations` nello stesso database applicativo; identità di migrazione/owner `ctla`, `rlsa`, `itga` e applicative `ctlu`, `rlsu`, `itgu`, senza DDL né accesso agli altri schemi. Changelog e lock Liquibase per servizio, migrazioni all'avvio con credenziali separate, grant nei changeset. `UTF8`, collation `en_US.utf8`/libc 2.41; nessun TLS PostgreSQL negli ambienti indicati. Dettagli in [`docs/db-modello-fisico.md`](db-modello-fisico.md). | Verificare grant, isolamento, Secret, lock e collation; concordare dimensionamento, protezioni di rete, procedure di rotazione e fattibilità RPO/RTO e restore. TLS service-to-service invariato. |

## 11. Criterio di approvazione

**Decisione raccolta (1 dicembre 2026):** la progettazione è dichiarata **approvata**. Non si attende il superamento dei gate T-08 (Jira 3LO) e T-16 (callback GitLab) affinché la progettazione sia approvata: restano prerequisiti all'implementazione dei soli flussi subordinati (foreground Jira 3LO/ricerca incident; callback GitLab e lettura tag live), da superare — o da ridiscutere con un'alternativa concordata — prima di attivarli. I contratti subordinati in §5.9 restano in vigore come design, non come autorizzazione a implementarli.

Stato dei criteri di approvazione originali:

1. ✅ L'utente ha dichiarato approvate le decisioni T-01–T-07, T-09–T-15 e T-17–T-21 raccolte nel documento (questa dichiarazione); le verifiche residue con sistemisti/DBA in §10 sono prerequisiti di implementazione, non di approvazione.
2. ✅ I gate T-08 e T-16 non sono superati (rinviati per decisione dell'utente) e, per decisione raccolta, non bloccano l'approvazione; bloccano solo i rispettivi flussi.
3. ✅ Modello dati e API sono allineati con i criteri di accettazione della specifica MVP, verificati criterio per criterio (A-01…A-14, B-01…B-07, C-01…C-11, D-01…D-09). Unica divergenza trovata (D-02) riconciliata: la JQL è attiva solo dopo validazione server-side registrata (`incidentJqlStatus`, §5.5/§5.9). A-08 è esplicito in §4.1; D-03 resta subordinato al gate T-08.
4. ✅ Nessun segreto è necessario per build o test; la scansione dei file tracciati non mostra credenziali; i valori sensibili restano in canali sicuri/Kubernetes Secret.

Questo documento è la baseline implementabile di Axon: le decisioni in esso raccolte vincolano l'implementazione e le modifiche successive vanno discusse e registrate come nuove decisioni raccolte. Il superamento dei due gate, le verifiche residue in §10 e il modello fisico vanno completati prima dei rispettivi incrementi di implementazione.
