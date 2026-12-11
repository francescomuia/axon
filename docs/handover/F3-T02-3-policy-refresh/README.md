# F3-T02.3 — policy temporale sperimentale

Patch basato su `axon-web` `a4a02f70baa4c5d30066d318df38d476935f67af`.
Aggiunge policy e test **sperimentali**, importati solo dai test: non sono
collegati all'app, non programmano refresh e non autorizzano accesso a token.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-policy-refresh/policy-refresh.patch
git apply ../docs/handover/F3-T02-3-policy-refresh/policy-refresh.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in caso di conflitti o se il controllo fallisce. Copia isolata:
**130 test Angular, 3 test del confine, lint e due build verdi**. Non vengono
aggiunte dipendenze né attivato il refresh.

## Decisione e prova

L'utente ha accettato come valori di partenza **per l'esperimento**: margine
pari al 20% della durata con massimo 30 secondi, durata minima 30 secondi,
tolleranza fra gli avanzamenti degli orologi di 5 secondi. Per 120 secondi,
il rinnovo diventa opportuno 96 secondi dopo l'istante di riferimento. Il
riferimento deve precedere la richiesta token: un eventuale ritardo riduce il
tempo disponibile. Non sono valori validati o approvati per la produzione.

La funzione costruisce la finestra con questi valori; rifiuta durate più brevi,
non numeriche o non rappresentabili al millisecondo. I test verificano soglie,
limite del margine, differenze fra clock e risposta arrivata dopo la scadenza.
Il modello segnala `invalid` o `expired` ma **non** revoca o avvia login: il
futuro chiamante dovrà attuare la policy concordata, negando il token e
richiedendo login quando il tempo è incerto. Queste scelte possono interrompere
sessioni legittime dopo sospensione o cambio dell'ora.

Restano scheduler e sua cancellazione, gestione di più cicli, limiti dei timer
browser, integrazione sicura alla facciata e prove con browser/Keycloak reali.
Non collegare il prototipo all'app, non abilitare il refresh; F3-T02.3 è
aperto e il deploy bloccato.
