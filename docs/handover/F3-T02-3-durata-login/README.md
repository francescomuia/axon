# F3-T02.3 — durata obbligatoria al login

Patch basato su `axon-web` `f6a87d81f31236a6251b0c480129e7da22e68ac3`.
Applica **solo al callback di login** la decisione approvata: prima di
pubblicare la sessione autenticata, la facciata richiede `expires_in` numerico,
finito e maggiore di zero dal risultato della libreria. Se manca, è invalido,
la lettura fallisce o la sessione viene revocata durante la lettura, la
facciata nega il login e tenta la pulizia senza fallback. Non stampa l'oggetto
che può contenere token. I provider che omettono o serializzano la durata come
stringa non sono accettati da questo controllo.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-durata-login/durata-login.patch
git apply ../docs/handover/F3-T02-3-durata-login/durata-login.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o in caso di modifiche in conflitto. Nella
copia isolata: **81 test Angular, 3 test del confine, lint e due build verdi**.
Test unitari coprono durata mancante/nulla/zero/negativa/non finita/stringa,
errore lettura e revoca concorrente. Un test con libreria e adapter reali,
callback firmato ed endpoint fittizio verifica che una durata mancante neghi
il login dopo che token e JWKS sono stati effettivamente richiesti. Il test
positivo preesistente copre un valore numerico valido.

## Prova integrata locale

Avviare Keycloak locale e `npm run start:integrated`, completare il login e
verificare che sia autenticato, URL ripulito e token assenti dagli storage e
cookie SPA. Ricaricare: la SPA deve tornare non autenticata. Non condividere
URL di callback, token, cookie, header o payload. Se fallisce, comunicare
solo lo stato e gli status HTTP di discovery/token/certs. Questa prova serve a
confermare il login con il provider locale **dopo** il cambiamento.

## Limiti

Il controllo riguarda solo il login: il refresh resta spento e la durata di ogni
rinnovo dovrà essere verificata quando sarà progettato/collegato. Il patch non
calcola una scadenza assoluta, non programma il refresh, non garantisce la
pulizia persistente se lo storage la rifiuta e non impedisce l'uso diretto
illegittimo delle API grezze. Il risultato della libreria può contenere token e
non deve essere esposto ai consumer. Non sostituisce i controlli di validità
OIDC, né dimostra comportamento produzione. F3-T02.3 rimane aperto e il deploy
bloccato.
