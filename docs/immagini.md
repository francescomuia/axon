# Build locale delle immagini

Questa guida descrive la build manuale delle immagini dei tre backend e di
`axon-web`. Le immagini sono create solo nel registro locale di Podman: questi
comandi non eseguono push né deploy.

## Prerequisiti

- Podman funzionante e accesso ai registri delle immagini base e alle dipendenze
  Maven e npm richieste dalla build.
- Submodule inizializzati al commit previsto dal repository ombrello. Da un
  clone appena creato, eseguire dalla root:

  ```bash
  git submodule update --init --recursive
  ```

  In un checkout già in uso, verificare prima lo stato dei submodule: il
  comando può cambiare il commit che hanno attualmente selezionato.
- Per associare in modo affidabile un'immagine al suo SHA, usare checkout puliti
  nei quattro subrepository. Verificare anche eventuali file non tracciati:

  ```bash
  git submodule status
  for repo in axon-catalog axon-release axon-integrations axon-web; do
    echo "=== $repo ==="
    git -C "$repo" status --short
  done
  ```

Il tag identifica il commit del singolo subrepository, non quello del
repository ombrello. Modifiche locali o file non tracciati inclusi nel contesto
possono influenzare la build senza essere rappresentati dallo SHA.

## Costruire le immagini

Dalla root del repository ombrello, eseguire:

```bash
(
  set -e
  for repo in axon-catalog axon-release axon-integrations; do
    sha=$(git -C "$repo" rev-parse HEAD)
    podman build \
      -f "$repo/src/main/docker/Dockerfile.jvm" \
      -t "$repo:$sha" \
      "$repo"
  done

  sha=$(git -C axon-web rev-parse HEAD)
  podman build -t "axon-web:$sha" axon-web
)
```

Se una build fallisce, correggere l'errore prima di procedere. Il contesto di
build di ogni immagine è la root del relativo subrepository. I Dockerfile dei
backend eseguono il packaging con `-DskipTests`: eseguire separatamente i test
prima della build. La build web esegue `npm ci` e `npm run build`.

Per vedere le immagini locali e i rispettivi tag:

```bash
podman images
```

La verifica dell'avvio dei quattro container, degli healthcheck e dell'assenza
di segreti nei layer e nell'ambiente è prevista in **F1-T07.5**; una build
riuscita non sostituisce tali controlli.
