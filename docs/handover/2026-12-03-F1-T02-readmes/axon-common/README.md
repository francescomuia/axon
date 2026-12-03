# axon-common

Libreria condivisa di **Axon**: codice agnostico comune ai tre servizi backend (`axon-catalog`, `axon-release`, `axon-integrations`).

Regole fissate dal design approvato (§3.1 del repository ombrello [`francescomuia/axon`](https://github.com/francescomuia/axon), `docs/progettazione-tecnica-mvp.md`):

- contiene **solo** codice agnostico dai domini: interfacce, classi base, utilità (es. i candidati F3-T05/T06 — `AppRole`, `Problem` record, logging);
- non contiene contratti di dominio né logica specifica di un servizio, e non deve diventare un modo di accoppiare logicamente domini differenti;
- ogni servizio la consuma come dipendenza Maven versionata; nessuna logica di un servizio va pubblicata in `axon-common`.

> [!IMPORTANT]
> Stato attuale: **scaffold**. Nessun artefatto è stato ancora pubblicato su GitHub Packages; i primi contenuti arrivano con F3-T05 (modulo e autorizzazione server-side) e F3-T06 (Problem Details).

## Coordinate Maven

```text
groupId:    com.fmuia.axon
artifactId: axon-common
version:    1.0-SNAPSHOT
```

## Pubblicare (`mvn deploy`)

La libreria è pubblicata su **GitHub Packages** (decisione T-25 del design). Il `distributionManagement` del `pom.xml` punta a `https://maven.pkg.github.com/francescomuia/axon-common` con server id `github`.

1. Crea un **Personal Access Token** con scope **`write:packages`** (pubblicazione; la lettura usa `read:packages`).
2. Configuralo **solo** sul tuo `~/.m2/settings.xml` (mai nel repository):

```xml
<settings ...>
  <servers>
    <server>
      <id>github</id>
      <username>IL_TUO_USERNAME_GITHUB</username>
      <password>IL_TUO_PAT_WRITE</password>
    </server>
  </servers>
</settings>
```

3. `./mvnw deploy`

## Consumare dagli altri moduli

Nei `pom.xml` dei servizi è sufficiente dichiarare la dipendenza; il repository `maven.pkg.github.com/francescomuia/axon-common` va configurato (con token `read:packages` nello stesso `settings.xml`). La procedura completa per le macchine di sviluppo è nella sezione **"Come utilizzare axon-common (Maven Dependency)"** del [README del repo ombrello](https://github.com/francescomuia/axon).

> [!CAUTION]
> **Mai** committare `settings.xml` o token nel repository: il file risiede esclusivamente in `~/.m2/settings.xml` della macchina.
