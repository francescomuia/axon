# F3-T02.2 — rimozione implementazione OIDC precedente

Patch preparato su `axon-web` `60466b6388ea626fbbd73345188187e15cf371cb`.
Rimuove il codice precedente basato su `angular-oauth2-oidc`, non collegato al
bootstrap dell'app corrente: `oidc-flow.service`, `oidc-storage`, `oidc.config`
e i test specifici di flow e storage. Rimuove inoltre la dipendenza dal manifest
e dal lockfile. La candidata `angular-auth-oidc-client` non viene modificata.
Non è una migrazione di dati persistiti: eventuali vecchie chiavi
`axon.oidc.transaction.*` in sessionStorage non vengono cancellate dal patch.

## Applicazione

Aggiornare l'ombrello; quindi da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-rimozione-legacy/rimozione-legacy.patch
git apply ../docs/handover/F3-T02-rimozione-legacy/rimozione-legacy.patch
npm ci
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in presenza di conflitti o se `git apply --check` fallisce. `npm ci`
ricrea le dipendenze dalla versione bloccata. Sulla copia isolata sono passati
installazione pulita (con `--ignore-scripts`), 3 test confine, **48 test
Angular**, lint e due build. I test Angular scendono da 58 a 48 perché vengono
rimossi 10 test dell'implementazione precedente, non per una nuova copertura.

## Verifica locale facoltativa

Dopo i controlli, avviare Keycloak e `npm run start:integrated`, verificare
login, URL ripulito e sessione persa al reload. Non condividere token, cookie,
URL di callback o dati della transazione. Il patch non comporta modifiche al
realm né alla configurazione OIDC attiva.

La rimozione non dimostra sicurezza o correttezza completa dell'integrazione.
Il confine ESLint non è una protezione runtime, il refresh resta disabilitato in
attesa della riprogettazione T02.3, F3-T02.2 rimane aperto e il deploy bloccato.
