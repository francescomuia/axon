# F3-T02.3 — cicli temporali sperimentali

Patch basato su `axon-web` `c803f8582af618db6323e1853d95680a99ed1e4b`.
Aggiunge un esperimento importato **solo dai test**: non è collegato all'app,
alla libreria OIDC, alla sessione o a Keycloak e non legge né rinnova token.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-cicli-isolati/cicli-isolati.patch
git apply ../docs/handover/F3-T02-3-cicli-isolati/cicli-isolati.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o in caso di conflitto. Nella copia isolata:
**146 test Angular, 3 test del confine, lint e due build verdi**.

## Esperimento e limiti

Con clock fittizi e callback simulati, verifica due cicli consecutivi, stop
con risposta tardiva, errore senza retry, durata nuova insufficiente e risposta
oltre la scadenza precedente. Cattura l'anchor prima del refresh. Per evitare
una catena di richieste immediate, in questo prototipo si invalida anche se la
risposta ha già raggiunto la soglia di rinnovo della nuova finestra: è una
scelta conservativa sperimentale, non una decisione di produzione.

Il callback di refresh restituisce solo una durata simulata: non è la API
reale e non valida né gestisce token. Durante una richiesta pendente non ci
sono timeout o controllo di accesso al token; `recheck()` non verifica il
clock in quel periodo. Il callback di invalidazione è una notifica, non revoca
la sessione, e deve essere privo di eccezioni. Lo stop ignora la risposta ma
non annulla operazioni o richieste già arrivate al server. Mancano collegamento
al coordinatore, timeout e quarantena effettivi, controllo delle letture,
concorrenza, eventi browser e prove reali Keycloak/rotazione.

Non collegare il prototipo all'app né attivare refresh sulla base di questi
test. F3-T02.3 e blocco deploy rimangono aperti.
