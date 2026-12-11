# F3-T02.2 — errore lettura dello storage durante callback

Patch di test basato su `axon-web` `300bfbf00472acb85f897e116f0f41ade2cf0df7`.
Con servizio e libreria reali, HTTP simulato e valori fittizi, provoca un
`SecurityError` su `sessionStorage.getItem` della transazione durante il
callback. Verifica che l'errore avvenga, il callback sia rifiutato, la facciata
non fornisca token, lo storage sia in quarantena, la richiesta al token
endpoint non parta e URL e transazione siano ripuliti. La lettura viene
ripristinata prima di verificare la rimozione della chiave.

Da `axon-web`, dopo aver aggiornato l'ombrello:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-lettura-storage/lettura-storage.patch
git apply ../docs/handover/F3-T02-lettura-storage/lettura-storage.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in presenza di conflitti o se il controllo del patch fallisce. Sulla
copia isolata: 49 test Angular, 3 test del confine, lint e due build verdi. Le
build sono state eseguite sullo stesso codice applicativo; il patch modifica
solo il test, senza aggiungere dipendenze.

Il caso simula soltanto il fallimento della lettura della chiave specifica:
non dimostra il comportamento in tutti gli errori storage o con refresh attivo.
In particolare, in questa prova la rimozione dalla sessione resta disponibile;
se anche la rimozione fallisce non si può garantire la pulizia persistente.
Non sostituisce le prove reali già eseguite nel browser. T02.2 resta aperto;
rinnovo/rotazione vanno riprogettati in T02.3 e il deploy resta bloccato.
