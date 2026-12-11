# F3-T02.2 — test di caratterizzazione per axon-web

Testato su una copia isolata di `axon-web` commit
`5fcb5d991d565ec9d72779e34b48d89d566e9e3a`, Node 22.22.3. Non modifica il
codice applicativo e non è un'approvazione per la produzione.

## Applicazione

Dalla radice dell'ombrello, dopo aver aggiornato i repository:

```bash
cp docs/handover/F3-T02-oidc-test/new-oidc-flow.integration.spec.ts \
  axon-web/src/app/auth/new-oidc-flow.integration.spec.ts
cd axon-web
npm install --save-dev --save-exact @types/node@22.20.8
```

In `tsconfig.spec.json`, aggiungere `node` all'array `compilerOptions.types`,
conservando `vitest/globals`:

```json
"types": ["vitest/globals", "node"]
```

Questa modifica riguarda il solo TypeScript dei test. Committare il test,
`package.json`, `package-lock.json` e `tsconfig.spec.json` nel subrepo secondo
la procedura ordinaria; aggiornare il gitlink nell'ombrello. Non mettere chiavi
reali nel test.

Eseguire:

```bash
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Sulla copia isolata sono passati 39 test, lint ed entrambe le build.

## Cosa verifica e limiti

Il test istanzia il vero `NewOidcFlowService`, `AuthSecurityStorage` e la
libreria OIDC con TestBed. Un backend HTTP in memoria fornisce discovery,
JWKS e token fittizi; la chiave RSA viene generata a ogni test. Stato, nonce
e verifier sono precaricati, non provengono dal redirect iniziale. Il controllo
con JWKS errata prova il rifiuto della firma; sono verificate le chiamate al
token endpoint e alle chiavi. Il token endpoint è simulato e verifica il
verifier ricevuto, non implementa un vero provider PKCE.

Il terzo scenario sostituisce `clearTransaction()` con una funzione che
lancia un errore: il servizio ripulisce URL e memoria e segnala
`callback-error`, ma la libreria emette ancora `isAuthenticated: true`.
**Il test è verde perché caratterizza un difetto noto, non perché il flusso
sia sicuro.** Dopo la correzione, aggiornare l'aspettativa e verificare che
lo stato consumato dall'app non autorizzi l'utente.

Il refresh automatico è disattivato nel test; nessuna conclusione su timer,
rotazione o richieste di refresh. Non copre un'eccezione reale permanente di
`sessionStorage`, né tutti i casi di firma, redirect, più schede o logging.
`sessionStorage.clear()` è usato esclusivamente nell'ambiente jsdom del test,
mai nel codice applicativo. Restano da realizzare i test fail-closed e le prove
browser nel frontend prima di chiudere F3-T02.2.
