# F3-T02.2 — casi negativi nel frontend

Patch di soli test preparato sulla copia isolata di `axon-web` commit
`6081d0dd88fdebf540080ab18935781953c192ca`. Nessun cambiamento al codice
applicativo. I test usano il servizio e la libreria OIDC reali, con provider
HTTP fittizio in memoria e soli dati fittizi; non contattano Keycloak.

## Applicazione

Dopo aver aggiornato l'ombrello, dalla directory `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-casi-negativi/casi-negativi.patch
git apply ../docs/handover/F3-T02-casi-negativi/casi-negativi.patch
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se `git apply --check` fallisce o ci sono modifiche locali in
conflitto. Sulla copia isolata sono passati **56 test**, lint ed entrambe le
build. Il patch non aggiunge dipendenze.

## Copertura e limiti

I nuovi test verificano:

- callback `access_denied`: sessione non autenticata, URL e transazione
  ripuliti, nessuna richiesta al token endpoint e nessuna esposizione dei
  valori fittizi controllati nei metodi console;
- transazione abbandonata: pulizia al successivo avvio senza chiamate HTTP e
  senza cancellare una chiave estranea;
- nonce non corrispondente a quello nell'ID token firmato: callback rifiutato,
  token negato, URL e transazione ripuliti e valori fittizi controllati assenti
  nei metodi console.

Gli spy esaminano anche rappresentazioni di oggetti annidati, ma la verifica
riguarda solo i valori e i percorsi esercitati, non dimostra che tutti i log
possibili siano privi di dati sensibili. I test preesistenti coprono JWKS errata
e gestione dell'errore di rimozione simulato. Non sono prove browser: non
simulano un redirect Keycloak né un abbandono reale durante la navigazione.
La prova browser positiva in modalità integrata è stata confermata dall'utente;
restano da verificare i casi negativi nel browser, la firma errata con JWKS
sostituita e la gestione dello storage indisponibile. In ogni prova non
condividere URL di callback, token, cookie, nonce, verifier o payload.

Il refresh automatico rimane disattivato e va progettato e verificato in
T02.3. Lo stato grezzo `isAuthenticated$` della libreria può essere obsoleto
in caso di errore: non è un'autorizzazione. F3-T02.2 resta aperto e
l'integrazione non è approvata per il deploy.
