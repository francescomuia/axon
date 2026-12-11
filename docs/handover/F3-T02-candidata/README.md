# F3-T02.2 — candidata con refresh automatico temporaneamente disattivato

Patch preparato e provato su una copia isolata di `axon-web` al commit
`d090290068e0a87d6b4cc0abff04df7ff6218a8a`. **Solo per integrazione e test;
non approvato per il deploy.** Non modifica il subrepo finché non viene applicato.

## Cambiamento temporaneo importante

La candidata imposta `silentRenew: false`: **non rinnova automaticamente i
token**. Alla scadenza, un controllo tramite il servizio nega l'accesso e serve
un nuovo login. La progettazione e riattivazione del refresh token senza iframe
restano in F3-T02.3. Questo è un cambiamento del comportamento del frontend,
non una rinuncia definitiva al refresh. Non applicare se questa limitazione
non è accettabile.

## Applicazione

Dopo aver aggiornato l'ombrello e verificato che `axon-web` sia al commit di
base, dalla directory `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-candidata/oidc-candidata.patch
git apply ../docs/handover/F3-T02-candidata/oidc-candidata.patch
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Non applicare se `git apply --check` fallisce o ci sono modifiche locali in
conflitto. La copia isolata ha eseguito **49 test**, lint e le due build con
esito positivo. I test con attese reali possono dipendere dal carico della
macchina. In caso di errori riportare l'output senza token o parametri OIDC.

## Cosa fa

- Il servizio espone `authenticated$` per la UI e `getAccessToken()` come
  accesso controllato: quest'ultimo esegue `checkAuth()` e ricontrolla lo stato
  dopo l'attesa, negando token scaduti o revocati durante la lettura.
- Al fallimento del callback o della pulizia, una quarantena irreversibile per
  l'istanza elimina i dati in memoria, nega le letture alla libreria e fa
  fallire le scritture. Non usa localStorage né scarta scritture silenziosamente.
  Per riprovare serve ricaricare la pagina; se sessionStorage è ancora
  indisponibile l'avvio continuerà a fallire in sicurezza.
- L'avvio login usa `preloadAuthWellKnownDocument()` e `getAuthorizeUrl()`
  osservabili, con errore gestito prima della navigazione. Il redirect è
  incapsulato per poterlo testare; login e inizializzazione concorrenti sono
  rifiutati.
- I test usano libreria reale, callback firmato e provider HTTP fittizio; coprono
  anche firma errata, URL PKCE, guasto pulizia, quarantena, lettura token in
  corso, revoca, scadenza e errore asincrono di generazione URL.

## Limiti e verifiche obbligatorie

`authenticated$` può rimanere true fra la scadenza e il successivo controllo:
è solo informazione UI, **non** un'autorizzazione. I futuri guard e interceptor
devono usare `getAccessToken()` e non leggere le API OIDC grezze. Il valore
`isAuthenticated$` della libreria può ancora essere obsoleto. Le API pubbliche
della libreria restano accessibili: l'isolamento dai consumer non è ancora
imposto automaticamente. Nessuna richiesta già inviata viene annullata.

Il test del guasto `clear()` sostituisce intenzionalmente l'intero metodo; il
caso `removeItem` usa uno spy dell'API storage. Le attese dimostrano soltanto
il comportamento osservato nella finestra del test; con refresh disabilitato
non verificano il rinnovo. Non è ancora provata l'equivalenza completa di
`getAuthorizeUrl()` e `authorize()` con Keycloak e tutte le opzioni. Resta da
verificare con browser e provider reali: login PKCE, successo/errore/abbandono,
assenza token in storage e cookie SPA, pulizia URL, reload, errori senza dati
sensibili, più schede e firma errata. L'interfaccia dell'app non espone ancora
un pulsante di login per la prova.

Non chiudere F3-T02.2 sulla base dei soli test automatici; non usare in
produzione fino al completamento delle verifiche. Le richieste automatiche di
refresh e la loro sicurezza sono da realizzare e verificare in T02.3.
