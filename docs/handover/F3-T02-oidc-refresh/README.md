# F3-T02.2 — indagine refresh e facciata

Risultati sperimentali su una copia isolata di `axon-web` commit
`01c19550bde013920fd8f794838227ee1024622e`, Node 22.22.3. Nessuna modifica
applicativa è stata apportata al subrepo.

È stata provata una facciata che non esponeva lo stato autenticato né il token
prima del completamento della pulizia. Pur mitigando l'accesso tramite la sola
facciata, non controllava il timer interno della libreria e non è stata proposta
come correzione: un consumer poteva anche aggirarla accedendo direttamente alla
libreria. **Non considerare il problema risolto né effettuare deploy.**

Il patch `refresh-characterization.patch` aggiunge al test esistente uno
scenario con refresh token attivato e scadenza di un secondo, sempre tramite
il servizio e la libreria reali e il backend fittizio. Il test sostituisce
intenzionalmente **entrambi** i metodi `clearTransaction()` e `clear()` con
funzioni che lanciano eccezioni: `clear()` non viene eseguito affatto e i token
fittizi restano in memoria. In questo scenario estremo la libreria tenta una
richiesta di refresh dopo che il servizio ha impostato `callback-error`.
Il backend fittizio la blocca, senza rete.

Questo non dimostra che una normale eccezione di `sessionStorage` produca
lo stesso effetto: il vero `SplitStore.clear()` svuota la memoria in `finally`.
Il test caratterizza un guasto simulato dei metodi dell'adapter, **non** una
soluzione né una prova di rinnovo token riuscito. Richiede un test distinto
con errore reale persistente delle API storage, verifica dei timer e della
revoca anche durante una richiesta già avviata. Il `setTimeout` reale di 3,5 s
rende la prova sensibile al carico della macchina; se fallisce per timeout,
non dedurre che il difetto sia corretto.

## Applicazione facoltativa alla copia di lavoro

Dalla directory `axon-web` al commit indicato, dopo aver aggiornato l'ombrello:

```bash
git apply --check ../docs/handover/F3-T02-oidc-refresh/refresh-characterization.patch
git apply ../docs/handover/F3-T02-oidc-refresh/refresh-characterization.patch
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

La copia isolata ha eseguito 40 test, lint e build con esito positivo. L'ultimo
test è verde quando riproduce il rischio; dopo una correzione dovrà essere
sostituito da un test che richiede l'assenza di richieste di refresh e accesso
a token. F3-T02.2 resta aperto.
