# axon-release

## Prerequisiti macchina

Prima di compilare o avviare il progetto, la macchina di sviluppo deve disporre di:

| Requisito | Versione / specifica | Note |
| :--- | :--- | :--- |
| **JDK** | Java 21 LTS | Target di compilazione `21`; `maven-enforcer-plugin` accetta solo il range `[21, 22)`. Verifica con `java -version`. |
| **Maven** | ≥ 3.9.9 (wrapper 3.9.16 incluso) | Non è richiesta un'installazione globale: usare `./mvnw`. Verifica con `./mvnw -v`. |
| **Container runtime** | Docker o Podman, compatibile con Quarkus Dev Services e Testcontainers | Il runtime deve essere in esecuzione e raggiungibile dall'utente corrente. Verifica con `docker info` oppure `podman info`. Con Podman rootless, assicurarsi che il socket compatibile Docker sia attivo. |
| **Node.js** | 22 LTS (≥ 22.22.3) | Richiesto solo per lo sviluppo del frontend `axon-web`; non è necessario per compilare, testare o eseguire questo modulo backend. Verifica con `node --version`. |
| **Memoria RAM** | 8 GB minimo, 16 GB consigliati | Il minimo copre IDE, Maven/Quarkus in dev mode e un container Dev Services; 16 GB sono consigliati per più servizi e container in parallelo. |

> [!NOTE]
> In dev e test Quarkus Dev Services avvia automaticamente un container PostgreSQL quando non è configurato un datasource esplicito. Il container runtime deve quindi essere disponibile anche per i test.

## Confine del servizio (§3.1)

Questo servizio è uno dei tre servizi di dominio di **Axon**. Il riferimento vincolante è il §3.1 ("Confini applicativi") e il §3.2 ("Comunicazione browser e ingress") del repository ombrello [`francescomuia/axon`](https://github.com/francescomuia/axon) (`docs/progettazione-tecnica-mvp.md`).

Regole trasversali:

- Ogni servizio è l'**unico proprietario del proprio schema PostgreSQL** (`axon_release`) con changelog Liquibase separato; le migrazioni devono essere compatibili con i rollout. Nessun accesso diretto al database di un altro servizio.
- L'accesso ai dati di un altro dominio avviene solo tramite **contratti espliciti**: REST sincrone (letture/validazioni interattive) o eventi asincroni approvati (outbox transazionale, at-least-once, deduplica consumer su `eventId` — policy in §3.3).
- Autenticazione service-to-service: **OAuth 2.0 client credentials** con identità macchina distinta per servizio e TLS. Il bearer token dell'utente non va mai inoltrato tra servizi.
- Quarkus applica autorizzazione e regole di dominio **lato server** in ogni servizio; Angular non è autorità su permessi o transizioni.
- Nessun segreto in questo repository, nelle immagini o nei log.

- **Responsabilità:** Release, snapshot, confronto, promozioni e transizioni di stato. Solo i Team Leader registrano promozioni e completamento (autorizzazione applicata lato server).
- **Owner dei dati:** Release, snapshot, promozioni e audit correlato (schema `axon_release`).
- **Interfacce:**
  - Alla creazione legge in modo sincrono il **catalogo authoritative** da `axon-catalog`; se non raggiungibile, non salva una Release parziale.
  - Riceve i tag live da `axon-integrations` (adapter GitLab) via contratti sincroni.
  - Eventi asincroni solo verso consumer approvati, via outbox (policy §3.3).
- **Fuori perimetro:** anagrafica macro-app/componenti/ambienti e membership Keycloak (`axon-catalog`); adapter GitLab/Jira/SMTP, token tecnici e reminder (`axon-integrations`); codice agnostico condiviso (`axon-common`).
- **Ingress:** esposto su `api.axon.fmuiapps.com` con prefisso `/releases/*` (path preservato, senza rewrite); gli endpoint interni non sono esposti dall'Ingress (§3.2).

This project uses Quarkus, the Supersonic Subatomic Java Framework.

If you want to learn more about Quarkus, please visit its website: <https://quarkus.io/>.

## Running the application in dev mode

You can run your application in dev mode that enables live coding using:

```shell script
./mvnw quarkus:dev
```

> **_NOTE:_**  Quarkus now ships with a Dev UI, which is available in dev mode only at <http://localhost:8080/q/dev/>.

## Packaging and running the application

The application can be packaged using:

```shell script
./mvnw package
```

It produces the `quarkus-run.jar` file in the `target/quarkus-app/` directory.
Be aware that it’s not an _über-jar_ as the dependencies are copied into the `target/quarkus-app/lib/` directory.

The application is now runnable using `java -jar target/quarkus-app/quarkus-run.jar`.

If you want to build an _über-jar_, execute the following command:

```shell script
./mvnw package -Dquarkus.package.jar.type=uber-jar
```

The application, packaged as an _über-jar_, is now runnable using `java -jar target/*-runner.jar`.

## Creating a native executable

You can create a native executable using:

```shell script
./mvnw package -Dnative
```

Or, if you don't have GraalVM installed, you can run the native executable build in a container using:

```shell script
./mvnw package -Dnative -Dquarkus.native.container-build=true
```

You can then execute your native executable with: `./target/axon-release-1.0-SNAPSHOT-runner`

If you want to learn more about building native executables, please consult <https://quarkus.io/guides/maven-tooling>.

## Related Guides

- REST ([guide](https://quarkus.io/guides/rest)): Build RESTful web services and APIs using Jakarta REST (formerly
  JAX-RS)
