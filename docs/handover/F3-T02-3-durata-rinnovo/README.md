# F3-T02.3 — durata del rinnovo sperimentale

Patch basato su `axon-web` `a21763f782dfa5a108178a0854268928cd7b5c92`.
Estrae il controllo di durata già attivo al login in una funzione condivisa e
aggiunge una composizione **sperimentale, usata solo nei test** per verificare
la durata dopo un refresh esplicito. Non collega il refresh all'app e non
cambia la regola del login: durata numerica finita strettamente positiva.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-durata-rinnovo/durata-rinnovo.patch
git apply ../docs/handover/F3-T02-3-durata-rinnovo/durata-rinnovo.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in caso di conflitti o se il controllo fallisce. Sulla copia isolata:
**95 test Angular, 3 test del confine, lint e due build verdi**. Nessuna nuova
dipendenza.

## Cosa verifica

Nel prototipo, il coordinatore riceve successo solo dopo refresh autenticato e
lettura di una durata valida. Una durata assente, zero, negativa, non finita o
non numerica nega il rinnovo, revoca e non ritenta; vengono provate anche
lettura in errore o pendente, timeout e revoca concorrente. La lettura del
risultato è dentro l'Observable gestito dal coordinatore: il timeout copre
anche questa fase, nei limiti della sospensione dei timer browser.

Due test usano servizio, storage e libreria reali con endpoint fittizio:
verificano risposta refresh con durata valida e risposta senza durata. Nel
secondo caso la libreria, presa da sola, può considerare autenticato il refresh,
ma la sessione **sperimentale** lo nega e mette in quarantena. I test non
trasmettono token ai consumer né li stampano; la risposta non include un nuovo
ID token e non dimostra rotazione Keycloak.

## Limiti

Il codice sperimentale non è collegato alla facciata o al bootstrap: non
attivarlo o usarlo come autorizzazione. La regola sui rinnovi non è ancora
attiva nell'app. Non calcola scadenze o timer, non garantisce revoca sul server
né pulizia persistente in caso di errore storage. Restano integrazione della
facciata, calcolo prudente delle scadenze, sospensione browser, concorrenza e
prove Keycloak reali. Oggetti restituiti dalla libreria possono contenere
token: non loggarli o esporli. F3-T02.3 e blocco del deploy restano aperti.
