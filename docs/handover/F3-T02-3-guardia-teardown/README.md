# F3-T02.3 — guardia sperimentale del teardown

> **Superato: non applicare questo patch.** Un test successivo con libreria
> reale ha individuato errori di storage nel reset finale non rilevati dalla
> sola guardia. Usare la candidata consolidata in
> `docs/handover/F3-T02-3-candidata-teardown-storage/`.

Patch basato su `axon-web` **3bc9058bd5a592bdfcbce23fa4bc5a2607512629**.
Affronta il caso individuato nella review: il risultato positivo non viene
pubblicato fino alla pulizia osservabile della subscription e alla fine della
sottoscrizione iniziale. Non abilita il refresh nell'app né modifica Keycloak.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git apply --check ../docs/handover/F3-T02-3-guardia-teardown/guardia-teardown.patch
git apply ../docs/handover/F3-T02-3-guardia-teardown/guardia-teardown.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce. Sulla copia isolata **172 test Angular,
3 test del confine, lint e due build verdi**; `git apply --check` passato sulla
base sopra. Nessuna dipendenza aggiunta.

## Evidenza e limiti

Il test che prima falliva ora verifica che un teardown simulato, effettivamente
chiamato e fallito dopo esito positivo, porti a quarantena e token negato.
Altri test coprono emissione/completamento sincroni, errore nel teardown
registrato dopo il completamento, operatori `map`/`switchMap`, annullamento e
risposta ambigua. Un test usa la libreria OIDC reale e HTTP simulato, con un
teardown **iniettato artificialmente attorno all'Observable**: la sessione
viene messa in quarantena e il token negato.

Questa è una mitigazione dei casi osservati, **non una dimostrazione generale**:
non intercetta necessariamente errori soppressi all'interno di operatori o
subscription indipendenti della libreria. Usa una sottoclasse `Subscriber` e
metodi protetti di RxJS: è accoppiata al suo comportamento e richiede review
specifica e riesecuzione delle prove a ogni aggiornamento RxJS/OIDC. Non
significa che i test precedenti con browser e Keycloak siano stati ripetuti
con questa modifica.

Il refresh resta disabilitato fuori dai test, F3-T02.3 e deploy rimangono
bloccati. Restano review di sicurezza, prove browser con questa versione e
verifica della configurazione e del riuso dei refresh token Keycloak.
