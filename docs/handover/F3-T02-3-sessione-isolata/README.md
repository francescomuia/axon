# F3-T02.3 — sessione sperimentale con epoch

Patch basato su `axon-web` `7bc809d501b9b9bbb7fbfde4d6898f7c4b10b1a6`.
Aggiunge un secondo prototipo `refresh-session.experimental.ts`, importato solo
dai test. **Non collegarlo all'app, non abilitare il refresh e non usarlo come
confine di sicurezza**: non modifica il servizio reale o il bootstrap.

## Applicazione

Aggiornare l'ombrello e, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-sessione-isolata/sessione-isolata.patch
git apply ../docs/handover/F3-T02-3-sessione-isolata/sessione-isolata.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in caso di conflitti o se il controllo fallisce. Sulla copia isolata:
**69 test Angular, 3 test del confine, lint e due build verdi**. Nessuna nuova
dipendenza; nessun cambiamento al comportamento runtime collegato.

## Caratterizzazione

La sessione sperimentale compone il coordinatore e una funzione di lettura del
token. Nelle prove, invalida con un contatore le letture iniziate prima del
refresh, nega le nuove letture durante il refresh, condivide l'operazione
concorrente e nega token/nuovi tentativi dopo errore o revoca. Dopo un successo
simulato può chiedere nuovamente il token alla funzione sottostante. Il
booleano di successo non è un'autorizzazione autonoma.

Due test compongono esplicitamente la sessione con `NewOidcFlowService`,
`AuthSecurityStorage` e la libreria reali; token endpoint e valori sono
fittizi. Verificano un refresh manuale riuscito e un errore che mette in
quarantena senza ritentare. Non sono un'integrazione nell'app e non dimostrano
la rotazione sul Keycloak reale.

## Limiti

Non è una nuova facciata di produzione: non riceve eventi di logout o scadenza,
non programma il refresh, non revoca richieste già partite, non protegge chi
usa altre API, non sincronizza schede e non sostituisce le verifiche del
servizio reale. Gli errori concorrenti di lettura possono revocare la sessione
anche se un refresh parallelo è riuscito; è un comportamento prudente da
valutare, non una garanzia di continuità. La disponibilità di una scadenza
attendibile per programmare il rinnovo va ancora caratterizzata con le API
pubbliche della libreria. Restano prove su timeout/revoca reali, errori storage,
rotazione e Keycloak.

F3-T02.3 è aperto e il deploy rimane bloccato.
