# PoC locale broker con Quarkus 4.0.1

## 1. Scopo e limiti

Questa guida descrive un harness **usa-e-getta**, separato dal codice Axon, per verificare localmente che Quarkus riesca a pubblicare e consumare messaggi tramite i connector ufficiali:

- RabbitMQ: `quarkus-messaging-rabbitmq` / `smallrye-rabbitmq`;
- ActiveMQ Artemis: `quarkus-messaging-amqp` / `smallrye-amqp` (AMQP 1.0).

La versione scelta è **Quarkus 4.0.1 solo per il PoC**, non una decisione sulla versione di produzione Axon. La release contiene entrambi i connector: [Quarkus 4.0.1](https://github.com/quarkusio/quarkus/releases/tag/4.0.1), [RabbitMQ connector](https://github.com/quarkusio/quarkus/tree/4.0.1/extensions/smallrye-reactive-messaging-rabbitmq), [AMQP connector](https://github.com/quarkusio/quarkus/tree/4.0.1/extensions/smallrye-reactive-messaging-amqp).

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

4. Controllare che sia presente la dipendenza `io.quarkus:quarkus-messaging-rabbitmq` e che il progetto compili:

   ```bash
   ./mvnw -version
   ./mvnw test
   ```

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

4. Eseguire `./mvnw clean test`, poi `./mvnw quarkus:dev` e ripetere i test HTTP con ID `art-001`, `art-dup-001` e `nack-art-001`.
5. Controllare che il log mostri `POC_APPLIED` e `POC_DUPLICATE_IGNORED`; annotare il comportamento del nack separatamente.

Se la configurazione di default dell'immagine Artemis locale non crea l'indirizzo/coda richiesti, annotare l'errore e predisporre la topologia Artemis esplicitamente; non compensare disabilitando ack o rendendo il messaggio non durevole senza registrarlo nel confronto. Per connettersi a un broker avviato manualmente, configurare host/porta/credenziali solo in un profilo locale escluso da Git; l'impostazione host/porta disabilita normalmente Dev Services automatico.

## 8. Confronto e criteri di esito del PoC locale

Eseguire RabbitMQ e Artemis con lo stesso codice Java e la stessa sequenza di test. Registrare per ogni broker:

| Campo | Risultato da compilare |
|---|---|
| Quarkus/platform | `4.0.1` (PoC only) |
| Java/Maven e sistema operativo | openjdk 21.0.4 2024-07-16 LTS |
| Estensione e protocollo | RabbitMQ / AMQP 1.0 |
| Immagine broker e tag effettivo avviato da Dev Services | quay.io/arkmq-org/arkmq-org-broker:artemis.2.57.0, rabbitmq:3.12-management |
| `mvnw test` / startup | Pass |
| Pubblica → riceve → ack | Pass |
| Duplicato stesso ID |  `DUPLICATE_IGNORED` |
| Nack, redelivery e DLQ | Comportamento osservato; non presumere equivalenza |
| Osservazioni |  |

Il PoC locale è positivo per compatibilità di base se entrambi i connector compilano, si connettono al broker previsto e completano publish/consume/ack. Se uno non passa, riportare il primo errore completo ma **redatto** da percorsi utente, credenziali e dati sensibili.

Il test non chiude il gate operativo del broker. Restano da fare, con approvazione dei sistemisti: persistenza e recovery dopo riavvio broker con storage, HA/backup/restore, TLS e credenziali reali gestite via secret store, network policy, metriche/alert, DLQ/retry definitivi, runbook e confronto dei costi operativi.

## 9. Cosa riportare qui

Inviare solo:

1. immagine/tag locale effettivamente usato da Dev Services;
2. esito di `./mvnw test` e avvio per RabbitMQ e Artemis;
3. i log `POC_APPLIED` / `POC_DUPLICATE_IGNORED` e il comportamento nack/DLQ;
4. eventuali errori, ripuliti da user path, token, password, hostname aziendali e dati personali.

Non inviare `application.properties` con credenziali, dump completi di environment o secret.
