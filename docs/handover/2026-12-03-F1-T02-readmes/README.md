# Handover F1-T02 — README dei servizi e axon-common (3 dicembre 2026)

**Perché esiste questa cartella:** il sandbox da cui lavoro non ha permessi di scrittura sui cinque repository applicativi (`git push` → 403; API Git → 403 "Resource not accessible by integration"; il token di sessione legge solo i contenuti pubblici). I file qui dentro sono pronti per essere applicati **dalla tua macchina**, dove `git push` verso quei repo ha funzionato (gli ultimi tuoi commit in `axon-*` lo confermano).

## Cosa contiene

| File | Destinazione | Tipo |
|---|---|---|
| `axon-catalog/README.md` | `francescomuia/axon-catalog:README.md` | Aggiunge la sezione "Confine del servizio (§3.1)" dopo i prerequisiti |
| `axon-release/README.md` | `francescomuia/axon-release:README.md` | idem |
| `axon-integrations/README.md` | `francescomuia/axon-integrations:README.md` | idem |
| `axon-common/README.md` | `francescomuia/axon-common:README.md` | **Nuovo file**: scopo, regole §3.1, coordinate, publish/consume |
| `axon-common/pom.xml.patch` | `francescomuia/axon-common:pom.xml` | Corregge `distributionManagement` (vedi sotto) |
| `axon-common/.editorconfig` | `francescomuia/axon-common:.editorconfig` | Copia di quello dei tre servizi |

## Come applicare

```bash
git fetch origin && git checkout arena/3c617794-axon   # o la copia locale del superproject
H=docs/handover/2026-12-03-F1-T02-readmes

for r in axon-catalog axon-release axon-integrations axon-common; do
  git clone https://github.com/francescomuia/$r.git /tmp/$r && cd /tmp/$r
  if [ "$r" = "axon-common" ]; then
    cp "$OLDPWD/$H/axon-common/README.md" README.md
    cp "$OLDPWD/$H/axon-common/.editorconfig" .editorconfig
    git apply "$OLDPWD/$H/axon-common/pom.xml.patch"
  else
    cp "$OLDPWD/$H/$r/README.md" README.md
  fi
  git add -A && git commit -m "docs: README allineati al design (§3.1) e axon-common (F1-T02.3/T02.6)" && git push origin main
  cd -
done
```

(Adatta `git apply` → controlla con `git apply --check` prima; in alternativa applica la modifica a mano: due URL in `distributionManagement`.)

Poi aggiorna i puntatori del superproject a questo branch:

```bash
cd axon            # superproject
git update-index --cacheinfo 160000,<sha-catalog>,axon-catalog   # e gli altri tre
git commit -m "chore: bump gitlink dopo README F1-T02" && git push origin arena/3c617794-axon
```

## Nota importante sul tuo ultimo tentativo di fix (axon-common)

Il commit che hai pushato ha cambiato `distributionManagement` da `https://github.com/francescomuia/axon-common.git` a `https://github.com/francescomuia/axon-common`: **non è ancora un endpoint Maven valido**. GitHub Packages espone un repository Maven sulla URL `https://maven.pkg.github.com/<owner>/<repo>`, non sulla pagina web del repository. Il `mvn deploy` continuerebbe a fallire finché non punta a `maven.pkg.github.com`. Il patch qui dentro corregge entrambe le occorrenze (repository e snapshotRepository).

Resta inoltre da aggiungere `.editorconfig` in `axon-common` (già presente negli altri tre).

## Cosa NON è cambiato

- Nessun file di codice, nessun pom dei servizi backend, nessuna dipendenza: sono solo documenti e il fix del `distributionManagement` concordato come F1-T02.6.
- I puntatori submodule del superproject **non** sono stati bumppati (le fix non esistono su `origin/main` finché non le applichi).
- Le modifiche restano esattamente i difetti già elencati nella verifica F1-T02 (voci 1, 2 residua, 3, 7); la voce 4 (Testcontainers nei pom) è chiusa per tua decisione ("le deduce Quarkus").
