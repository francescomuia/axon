# F3-T02.3 — caratterizzazione refresh e quarantena nell'integrazione

Patch **di soli test**, basato su `axon-web` `45d7b057c79611f8ea44e7c167402f757729443b`. Non attiva refresh automatico, non modifica il servizio, non è un coordinatore e non approva il deploy.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-quarantena-refresh/quarantena-refresh.patch
git apply ../docs/handover/F3-T02-3-quarantena-refresh/quarantena-refresh.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o in caso di conflitti. Sulla copia isolata:
53 test Angular, 3 test del confine, lint e due build verdi. Nessuna dipendenza
aggiunta. I test verdi includono **caratterizzazioni di problemi**, non una
verifica superata della soluzione refresh.

## Cosa abbiamo osservato

I test usano `NewOidcFlowService`, `AuthSecurityStorage` e libreria reali;
l'issuer/token endpoint è fittizio, il refresh è avviato **direttamente dal
test** con l'API pubblica e la risposta è trattenuta da un `Subject`. In tutti
i casi si verifica che il refresh venga realmente richiesto con il valore
fittizio atteso. Il timer interno rimane disabilitato.

- Quarantena diretta prima della risposta tardiva: l'Observable restituisce
  errore, la facciata nega il token e le letture grezze sono vuote nel caso
  simulato. Non significa che lo stato UI sia stato revocato: il test chiama
  direttamente `storage.quarantine()`, non un'operazione completa della facciata.
- Quarantena diretta seguita da `unsubscribe()`: **unsubscribe lancia un
  `UnsubscriptionError`** contenente l'errore di storage. Il test documenta il
  comportamento, non lo considera desiderabile. Non basta quindi ipotizzare
  che la cancellazione dopo la quarantena sia sempre priva di errori.
- Con `unsubscribe()` prima della quarantena, nel caso simulato non si osserva
  errore di teardown né applicazione della risposta tardiva. Questo non prova
  che tale ordine sia sicuro in generale: può eseguire scritture prima della
  quarantena; devono essere verificati errori intermedi e concorrenza.
- Se `removeItem` fallisce persistentemente dopo la quarantena, il test esegue
  `clear()` reale e osserva il fallimento. La facciata nega il token, ma la
  chiave temporanea creata per la prova **rimane persistita**: non si può
  garantire la cancellazione se il browser la rifiuta.

Una risposta `Subject` controllata non dimostra annullamento di una richiesta
già ricevuta dal server, né tutti gli effetti di una rete o di Keycloak reali.
I test non implementano retry, timeout, timer, refresh multipli, gestione dei
chiamanti in attesa o rotazione effettiva. Non usare le API grezze nei futuri
consumer: le letture grezze qui sono soltanto diagnostiche.

F3-T02.3 rimane aperto. Serve progettare e caratterizzare un coordinatore con
revoca immediata, cancellazione e cleanup con errori gestiti, senza mascherare
l'errore né lasciare richieste in attesa indefinita. Sono necessarie ulteriori
prove integrate e con Keycloak. Il deploy rimane bloccato.
