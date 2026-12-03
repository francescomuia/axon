# PoC locale broker con Quarkus 4.0.1

## 1. Scopo e limiti

Questa guida descrive un harness **usa-e-getta**, separato dal codice Axon, per verificare localmente che Quarkus riesca a pubblicare e consumare messaggi tramite i connector ufficiali:

- RabbitMQ: `quarkus-messaging-rabbitmq` / `smallrye-rabbitmq`;
- ActiveMQ Artemis: `quarkus-messaging-amqp` / `smallrye-amqp` (AMQP 1.0).

La versione scelta è **Quarkus 4.0.1**, nato come PoC di compatibilità; dal 1 dicembre 2026 (decisione raccolta, F1-T03.4 / T-24) 4.0.1 è diventata la **baseline pinned di tutto il progetto**, non più "solo PoC". La release contiene entrambi i connector: [Quarkus 4.0.1](https://github.com/quarkusio/quarkus/releases/tag/4.0.1), [RabbitMQ connector](https://github.com/quarkusio/quarkus/tree/4.0.1/extensions/smallrye-reactive-messaging-rabbitmq), [AMQP connector](https://github.com/quarkusio/quarkus/tree/4.0.1/extensions/smallrye-reactive-messaging-amqp).

Il PoC locale può verificare compilazione, connessione, invio, ricezione, ack/nack e una semplice deduplicazione in memoria. **Non** dimostra outbox transazionale, deduplicazione persistente, durabilità dopo perdita del disco, HA Kubernetes, TLS/policy di produzione, backup, DLQ/runbook approvati o operatività del broker. Per queste prove servirà un ambiente non-prod autorizzato dai sistemisti.

## 2. Differenza importante tra i connector

Usare il connector appropriato a ciascun broker:

- RabbitMQ nativo usa AMQP 0-9-1: per il PoC usare `quarkus-messaging-rabbitmq`.
- Artemis usa AMQP 1.0: per il PoC usare `quarkus-messaging-amqp`.
- Il connector AMQP 1.0 con RabbitMQ richiede il plugin AMQP 1.0 di RabbitMQ e ha limitazioni documentate; non è il percorso consigliato per confrontare il supporto RabbitMQ.

Quarkus Dev Services può avviare automaticamente un broker in dev/test; richiede Docker o un runtime container compatibile correttamente configurato. Se non è disponibile, si può collegare il PoC a un broker locale già avviato, senza usare credenziali aziendali.

Riferimenti Quarkus 4.0.1: [RabbitMQ connector](https://github.com/quarkusio/quarkus/blob/4.0.1/docs/src/main/asciidoc/rabbitmq-reference.adoc), [RabbitMQ Dev Services](https://github.com/quarkusio/quarkus/blob/4.0.1/docs/src/main/asciidoc/rabbitmq-dev-services.adoc), [AMQP connector](https://github.com/quarkusio/quarkus/blob/4.0.1/docs/src/main/asciidoc/amqp-reference.adoc), [AMQP Dev Services](https://github.com/quarkusio/quarkus/blob/4.0.1/docs/src/main/asciidoc/amqp-dev-services.adoc).

## 3. Prerequisiti sulla workstation

1. JDK supportato da Quarkus 4.0.1 e Maven. Verificare quali Java usa Maven:

   ```bash
   java -version
   mvn -version
   ```

   Dopo aver creato il progetto usare il Maven Wrapper (`./mvnw`, oppure `mvnw.cmd` su Windows) per evitare differenze di versione Maven.

2. Docker, oppure un runtime compatibile configurato per essere usato da Testcontainers/Dev Services. Verificare che possa scaricare ed eseguire immagini. Dev Services avvia container effimeri; fermando l'applicazione i dati del broker locale possono andare persi.
3. Connettività ai repository Maven e al registry delle immagini approvati per la workstation.
4. Nessun client secret, token, dato personale reale o credenziale aziendale. Usare solo payload sintetici.

## 4. Creazione del progetto isolato

1. Aprire [code.quarkus.io](https://code.quarkus.io/) e creare un progetto con:
   - Platform version: `4.0.1`;
   - build tool: Maven;
   - packaging: Java/JVM;
   - group: `it.axon.poc`;
   - artifact: `broker-poc`;
   - estensione REST: **Quarkus REST** (`quarkus-rest`).
2. Scaricare ed estrarre il progetto in una cartella temporanea, fuori dal progetto applicativo Axon, ad esempio `~/poc/broker-poc`.
3. Controllare nel `pom.xml` che il BOM/platform sia `4.0.1`, poi aggiungere il connector RabbitMQ:

   ```bash
   ./mvnw quarkus:add-extensions -Dextensions="quarkus-messaging-rabbitmq"
   ```

4. Controllare che sia presente la dipendenza `io.quarkus:quarkus-messaging-rabbitmq` e verificare la versione Java/Maven:

   ```bash
   ./mvnw -version
   ```

   La compilazione sarà verificata avviando Quarkus in dev mode nel passaggio di prova. `./mvnw test` esegue test solo se la suite è stata definita; al momento questo harness non contiene test automatizzati.

Non aggiungere contemporaneamente i due connector al classpath durante il confronto: le Dev Services potrebbero avviare broker diversi e rendere ambiguo quale connector sta gestendo i canali.

## 5. Codice minimo del harness

Creare `src/main/java/it/axon/poc/BrokerFlow.java`:

```java
package it.axon.poc;

import java.util.Set;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import org.eclipse.microprofile.reactive.messaging.Channel;
import org.eclipse.microprofile.reactive.messaging.Emitter;
import org.eclipse.microprofile.reactive.messaging.Incoming;
import org.eclipse.microprofile.reactive.messaging.Message;
import org.jboss.logging.Logger;

@ApplicationScoped
public class BrokerFlow {
    private static final Logger LOG = Logger.getLogger(BrokerFlow.class);
    private final Set<String> applied = ConcurrentHashMap.newKeySet();
    private final Set<String> failedOnce = ConcurrentHashMap.newKeySet();

    @Inject
    @Channel("poc-out")
    Emitter<String> emitter;

    public CompletionStage<Void> publish(String id) {
        return emitter.send(id);
    }

    @Incoming("poc-in")
    public CompletionStage<Void> consume(Message<String> message) {
        String id = message.getPayload();

        // Solo test manuale del nack. Il comportamento di redelivery/DLQ dipende
        // dal connector e dalla configurazione del broker.
        if (id.startsWith("nack-") && failedOnce.add(id)) {
            LOG.warnf("POC_NACK id=%s", id);
            return message.nack(new IllegalStateException("nack intenzionale del PoC"));
        }

        if (applied.add(id)) {
            LOG.infof("POC_APPLIED id=%s", id);
        } else {
            LOG.infof("POC_DUPLICATE_IGNORED id=%s", id);
        }
        return message.ack();
    }
}
```

Creare `src/main/java/it/axon/poc/BrokerPocResource.java`:

```java
package it.axon.poc;

import java.util.concurrent.CompletionStage;

import jakarta.inject.Inject;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@Path("/poc/events")
@Produces(MediaType.TEXT_PLAIN)
public class BrokerPocResource {
    @Inject
    BrokerFlow flow;

    @POST
    @Path("/{id}")
    public CompletionStage<Response> publish(@PathParam("id") String id) {
        return flow.publish(id)
                .thenApply(ignored -> Response.accepted("queued: " + id).build());
    }
}
```

Il `Set` è solo memoria del processo: serve a visualizzare il caso di duplicato nello smoke test, **non** implementa l'inbox persistente Axon. Non usare il risultato per dichiarare garantita l'idempotenza dopo un riavvio.

## 6. Prova RabbitMQ

In `src/main/resources/application.properties` mettere:

```properties
# Dev Services avvia il broker RabbitMQ locale; non impostare rabbitmq-host/port.
mp.messaging.outgoing.poc-out.connector=smallrye-rabbitmq
mp.messaging.outgoing.poc-out.exchange.name=axon.poc.events
mp.messaging.outgoing.poc-out.exchange.type=fanout
mp.messaging.outgoing.poc-out.exchange.durable=true

mp.messaging.incoming.poc-in.connector=smallrye-rabbitmq
mp.messaging.incoming.poc-in.queue.name=axon.poc.queue
mp.messaging.incoming.poc-in.queue.durable=true
mp.messaging.incoming.poc-in.exchange.name=axon.poc.events
mp.messaging.incoming.poc-in.exchange.type=fanout
mp.messaging.incoming.poc-in.auto-acknowledgement=false
```

Avviare:

```bash
./mvnw quarkus:dev
```

Attendere nei log l'avvio Dev Services e la connessione del consumer. In un secondo terminale:

```bash
curl -i -X POST http://localhost:8080/poc/events/rmq-001
```

Esito atteso: HTTP `202` e, nei log Quarkus, `POC_APPLIED id=rmq-001`. Inviare lo stesso ID una seconda volta:

```bash
curl -i -X POST http://localhost:8080/poc/events/rmq-001
```

Esito atteso nello stesso processo: `POC_DUPLICATE_IGNORED id=rmq-001`. Questo prova solo che il consumer riceve il messaggio e che la logica in memoria riconosce l'ID ripetuto.

Per osservare il percorso nack, inviare una volta un ID con prefisso `nack-`:

```bash
curl -i -X POST http://localhost:8080/poc/events/nack-rmq-001
```

Registrare cosa fa la versione del connector/broker: rifiuto, redelivery o DLQ. Non assumere un retry automatico. Quarkus documenta strategie di failure diverse; una DLQ effettiva richiede configurazione esplicita e va provata separatamente. Usare solo la coda usa-e-getta del PoC.

## 7. Prova Artemis

1. Fermare Quarkus (`Ctrl+C`).
2. Rimuovere dal `pom.xml` la dipendenza `quarkus-messaging-rabbitmq` e aggiungere:

   ```bash
   ./mvnw quarkus:add-extensions -Dextensions="quarkus-messaging-amqp"
   ```

3. Sostituire `application.properties` con:

   ```properties
   # Dev Services avvia un broker AMQP locale (Artemis); non impostare amqp-host/port.
   mp.messaging.outgoing.poc-out.connector=smallrye-amqp
   mp.messaging.outgoing.poc-out.address=axon.poc.events
   mp.messaging.outgoing.poc-out.durable=true

   mp.messaging.incoming.poc-in.connector=smallrye-amqp
   mp.messaging.incoming.poc-in.address=axon.poc.events
   mp.messaging.incoming.poc-in.durable=true
   ```

4. Eseguire `./mvnw quarkus:dev` e ripetere i test HTTP con ID `art-001`, `art-dup-001` e `nack-art-001`.
5. Controllare che il log mostri `POC_APPLIED` e `POC_DUPLICATE_IGNORED`; annotare il comportamento del nack separatamente. Il comando avvia il codice e ne verifica la compilazione; non c'è una suite automatizzata da lanciare con `./mvnw test`.

Se la configurazione di default dell'immagine Artemis locale non crea l'indirizzo/coda richiesti, annotare l'errore e predisporre la topologia Artemis esplicitamente; non compensare disabilitando ack o rendendo il messaggio non durevole senza registrarlo nel confronto. Per connettersi a un broker avviato manualmente, configurare host/porta/credenziali solo in un profilo locale escluso da Git; l'impostazione host/porta disabilita normalmente Dev Services automatico.

## 8. Confronto, risultati acquisiti e criteri di esito

### Risultati dei log già acquisiti

I quattro log presenti nel submodule documentano due avvii di `./mvnw quarkus:dev`, non l'esecuzione di `./mvnw test`. Nel submodule non sono definiti test sotto `src/test`: quindi `./mvnw test` non è un requisito di esito per questa prova e non va considerato un test fallito o mancante. Quando verrà aggiunta una suite automatizzata, si potrà eseguire quel comando come verifica separata. Entrambe le sessioni usano Quarkus 4.0.1; i log mostrano compilazione/avvio e connessione al broker. La riga di comando indica Java Temurin 21.0.4 e Maven fornito dall'installazione IntelliJ; il sistema operativo non è ricavabile dai log. I timestamp riportati nei log sono 3 dicembre 2026: verificare l'orologio della workstation, perché tale data è successiva alla data corrente di questa revisione.

| Verifica | RabbitMQ | Artemis |
|---|---|---|
| Connector / protocollo | `smallrye-rabbitmq` / protocollo RabbitMQ | `smallrye-amqp` / AMQP 1.0 |
| Immagine Dev Services registrata nel log | `rabbitmq:3.12-management` | `quay.io/arkmq-org/arkmq-org-broker:artemis.2.57.0` |
| Startup e connessione | Passati; consumer avviato | Passati; connessioni AMQP stabilite |
| Prima pubblicazione | `POC_APPLIED id=rmq-001` | `POC_APPLIED id=rmq-001` |
| Seconda pubblicazione stesso ID | `POC_DUPLICATE_IGNORED id=rmq-001` | `POC_DUPLICATE_IGNORED id=rmq-001` |
| Endpoint publish | HTTP `202 Accepted` per le tre richieste | HTTP `202 Accepted` per le tre richieste |
| Nack intenzionale osservato | `nack-rmq-001`; il connector registra il messaggio come rejected | `nack-rmq-001`; il connector rifiuta il messaggio e segnala `fail-stop`, chiudendo il client del canale |
| Suite automatizzata | Non definita nel PoC; `./mvnw test` non richiesto | Non definita nel PoC; `./mvnw test` non richiesto |

**Interpretazione e limiti:** `202 Accepted` indica che l'endpoint ha accettato/enqueued la pubblicazione, non che l'elaborazione sia terminata. `POC_APPLIED` e `POC_DUPLICATE_IGNORED` provano che il consumer ha osservato i due invii e ha seguito i relativi rami applicativi; la deduplicazione qui è solo in memoria e non prova persistenza. Il codice chiama `message.ack()` in quei rami, ma i log non forniscono una conferma indipendente del broker sull'ack.

Per il nack, RabbitMQ registra il rifiuto; dai log non si determina se il messaggio sia stato eliminato o instradato altrove. Artemis registra rifiuto e chiusura del client del canale: non è dimostrato un riavvio del consumer o un recupero automatico. Nessuno dei due test dimostra redelivery riuscita, DLQ, retry, recovery dopo restart o comportamento dopo riavvio del processo. Non equiparare i due esiti.

**Nota sugli ID Artemis:** la procedura prescrive `art-001`, `art-dup-001` e `nack-art-001`, mentre i log Artemis usano `rmq-001` e `nack-rmq-001`, gli stessi ID dei log RabbitMQ. È una discrepanza di nomenclatura, non invalida il confronto: i log delle due esecuzioni sono separati, in entrambi i casi è stato reinviato lo stesso ID e il codice tratta allo stesso modo qualsiasi ID con prefisso `nack-`. **Non serve ripetere le curl solo per rinominare gli ID.** Nei risultati va mantenuta la nomenclatura effettivamente registrata.

**Esito del PoC locale: CHIUSO, positivo per il perimetro smoke concordato.** Entrambi i connector hanno avviato il broker, stabilito la connessione e mostrato il percorso applicativo del primo invio e del duplicato in memoria; il codice invoca `message.ack()` per entrambi. Il nack ha prodotto i comportamenti differenti descritti sopra. Non si è richiesto né eseguito `./mvnw test`, perché non è stata definita una suite automatizzata; non occorrono altre curl per riallineare gli ID.

La chiusura vale solo per questa verifica locale di base: **non seleziona né approva un broker per la produzione** e non afferma che retry, redelivery, DLQ o recovery siano stati verificati. È stata raccolta la preferenza dei sistemisti per RabbitMQ: lo consideriamo il candidato preferito per le valutazioni successive, non un'approvazione operativa o una decisione di produzione. L'eventuale gate operativo resta separato: persistenza e recovery dopo riavvio broker con storage, HA/backup/restore, TLS e credenziali reali gestite via secret store, network policy, metriche/alert, DLQ/retry definitivi, runbook e confronto dei costi operativi. Queste verifiche richiedono approvazione dei sistemisti; non creare risorse nel cluster senza il loro accordo.

## 9. Dati per eventuali approfondimenti successivi

Se in futuro si decide di approfondire affidabilità o operatività, registrare per ciascun broker:

1. immagine/tag locale effettivamente usato da Dev Services;
2. verifiche eseguite e relativo esito; aggiungere `./mvnw test` solo dopo aver definito una suite automatizzata;
3. ID realmente inviati e log `POC_APPLIED` / `POC_DUPLICATE_IGNORED`;
4. comportamento osservato di nack, redelivery e DLQ, distinguendo ciò che è configurato da ciò che è stato verificato;
5. versione Java/Maven e sistema operativo, senza includere percorsi locali.

Prima di condividere i log, redigere user path, token, password, hostname aziendali e dati personali. Non inviare `application.properties` con credenziali, dump completi di environment o secret.
