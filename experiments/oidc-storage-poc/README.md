# PoC isolato: angular-auth-oidc-client e storage diviso

**Solo prova locale, non per produzione.** Questo progetto separato non modifica
`axon-web`, non sostituisce la libreria scelta e non chiude F3-T02.2. Il codice
è sperimentale e dipende dalla struttura interna serializzata di
`angular-auth-oidc-client` 22.0.3: non usarlo come componente di sicurezza in
produzione. Non inserire credenziali reali, token o dati personali.

## Scopo

Verificare con Keycloak locale se la libreria possa usare:

- transaction state in `sessionStorage` limitato ad `authNonce`,
  `authStateControl`, `codeVerifier`, `storageCodeFlowInProgress`;
- token e resto dello stato esclusivamente in memoria, senza fallback su
  `localStorage` e senza iframe per il refresh;
- pulizia dei dati transitori dopo callback e errori; login, refresh e firma
  ID token da verificare con prove specifiche.

La libreria usa un singolo oggetto JSON per configurazione. Lo storage
sperimentale lo divide e ricompone; l'allowlist vale solo per questa versione
ed è soggetta a verifica. Al caricamento senza callback, o al fallimento del
callback, il PoC rimuove i dati della prova: l'abbandono nel frattempo non è
ripulito fino al successivo avvio, reset o chiusura della scheda. Non usa
`sessionStorage.clear()` e non rimuove dati di altri progetti.

## Prerequisiti e avvio

Node `^22.22.3` o `^24.15.0`, npm e un Keycloak Dev Service locale attivo su
`http://localhost:8180` con realm `axon` e client `axon-web-dev`. Il PoC usa
`http://localhost:4200/` come redirect già consentito nel realm: **fermare
prima l'eventuale Angular Axon che occupa 4200**. La porta e l'issuer sono
volutamente locali; questo progetto non è destinato a preview remota.

```bash
cd experiments/oidc-storage-poc
npm ci
npm test
npm run build
npm start
```

Aprire `http://localhost:4200/`. Non condividere URL di callback, token,
verifier, nonce, password, cookie o screenshot che ne mostrino i valori.

## Prove manuali proposte

1. Aprire DevTools, Network e Storage. Premere **Login Keycloak locale** e
   autenticarsi con un utente fittizio del realm. Prima del login, mentre si è
   sulla pagina Keycloak, verificare la presenza della chiave di transazione
   `axon.poc.oidc.axon-poc` nell'origine della SPA, nello stesso contesto di
   navigazione: `sessionStorage` è separato per origine e scheda, e un'altra
   scheda non mostra necessariamente gli stessi dati. In alternativa, prima
   del click impostare un breakpoint sulle scritture a `sessionStorage` e
   osservare soltanto i nomi dei campi. Non copiare o condividere i valori.
2. Al ritorno ci si aspetta `autenticato`, URL senza parametri OIDC e chiave di
   transazione rimossa. Verificare che nessun token sia stato scritto in
   `localStorage`, `sessionStorage` o cookie della SPA. I cookie di sessione
   del realm Keycloak sono distinti; non condividerne i valori. Questa prova
   non è una verifica della firma.
3. Ricaricare la pagina: i token in memoria sono persi e lo stato dovrebbe
   tornare non autenticato. Questo non invalida la sessione Keycloak.
4. Ripetere il login e attendere oltre 120 secondi senza ricaricare. Verificare
   nella scheda Network una richiesta di refresh e nessun iframe nascosto; non
   aprire né condividere payload, header o token. Lo stato a schermo da solo
   non prova che il refresh sia riuscito. Il realm deve emettere un refresh
   token e la rotazione va verificata separatamente.
5. Provare un callback di errore e verificare che le chiavi temporanee siano
   rimosse e l'URL ripulito. Non usare token o codici reali nei test negativi.

Il pulsante di reset cancella solo lo stato locale del PoC, **non** effettua
logout da Keycloak. Per invalidare la sessione usare il logout del realm o la
procedura del proprio Keycloak locale.

## Verifiche ancora aperte

- I test automatici attuali verificano solo la divisione dello storage su dati
  fittizi. Non verificano autenticazione, PKCE, isolamento dei log, cleanup
  reale, refresh o compatibilità con Keycloak.
- La libreria dichiara verifica WebCrypto della firma ID token, ma questo PoC
  **non ha ancora un test end-to-end di firma errata**: predisporre un issuer
  e chiavi fittizi o un harness controllato prima di dichiararla verificata.
- Verificare log e casi negativi con soli dati fittizi; `LogLevel.None` non è
  prova che ogni errore o dipendenza non scriva informazioni sensibili.
- Verificare startup, callback, storage non disponibile, login abbandonato,
  refresh, più schede e compatibilità dell'allowlist con le scritture reali.
  Una nuova versione della libreria richiede nuova analisi e test.
- La soluzione non copre XSS o furto del verifier nello stesso origin. I
  backend devono comunque validare gli access token autonomamente.

## Diagnostica automatica: stato della libreria e storage in errore

`npm test` comprende `test/library-state.test.mjs`, che usa la libreria reale
22.0.3, Angular e jsdom, senza rete né Keycloak. Il test precarica direttamente
nello storage un access token e un ID token **fittizi** per portare `checkAuth`
e `isAuthenticated$` nello stato autenticato: non effettua un callback, non
verifica firme e non usa token firmati. Le verifiche di scadenza dell'ID token
sono disattivate esclusivamente per questa diagnostica.

Con una scrittura dello storage che fallisce durante `logoffLocal`, il test
osserva un errore asincrono, lo stato della libreria ancora autenticato e la
restituzione del token fittizio; dopo il ripristino delle scritture, un secondo
`logoffLocal` riesce a invalidare lo stato e il token. Questo è un test di
caratterizzazione del rischio, **non** un test di sicurezza superato. Non
riproduce il preciso fallimento di `clearTransaction()` dopo un callback nel
frontend e non esercita il servizio di `axon-web`.

Il test di callback con chiavi fittizie è descritto sotto; resta da
verificare una correzione fail-closed nel frontend con `isAuthenticated$`,
accesso ai token e refresh. Non usare questa diagnostica come autorizzazione al
deploy.

## Callback firmato e pulizia in errore

`test/signed-callback.test.mjs` usa un backend HTTP fittizio in memoria,
una chiave RSA generata a ogni esecuzione e un ID token firmato RS256. La
libreria reale carica discovery e JWKS e gestisce un callback con stato,
nonce e verifier fittizi precaricati; il backend verifica anche il verifier
inviato al token endpoint. Il controllo con JWKS diversa rifiuta il token.
Non è un test del redirect iniziale o di un vero server OIDC.

Dopo il callback valido, un secondo scenario inserisce una chiave temporanea,
fa fallire `removeItem` durante `clearTransaction`, poi ripristina lo storage
e chiama `clear`. Il test osserva token di accesso vuoto, ma ultima emissione
`isAuthenticated$` ancora true. Il ramo dell'app è **modellato nel test**:
non esegue `NewOidcFlowService` di `axon-web`, non verifica URL o refresh e
non dimostra il comportamento in caso di errore permanente. Il test documenta
il problema, non una soluzione; resta necessario un test del frontend e una
correzione fail-closed prima dell'uso in produzione.

## Indagine su avvio e timer

Nella versione 22.0.3 esaminata, `authorize()` restituisce `void` e avvia
subscription interne: un `try/catch` attorno alla chiamata non dimostra di
intercettare errori asincroni. Il test automatico nel provider fittizio usa
invece `preloadAuthWellKnownDocument()` e `getAuthorizeUrl()`: verifica
creazione di state, nonce e PKCE S256 coerente con il verifier, e propagazione
dell'errore se `sessionStorage.setItem` fallisce. Una prova separata verifica
che un errore del preload sia osservabile senza chiamare il token endpoint. Un
altro test completa un callback firmato fittizio usando lo state e nonce
generati dall'URL, e verifica il verifier inviato al token endpoint simulato.
Sono prove circoscritte: non eseguono un redirect o il servizio di `axon-web`,
non dimostrano che sostituire `authorize()` sia equivalente in tutti i casi e
non verificano Keycloak reale.

Dall'ispezione della versione pinned, il timer periodico è interno e
`OidcSecurityService` non espone un metodo pubblico dedicato ad arrestarlo;
`logoffLocal()` passa prima da operazioni di storage che possono fallire.
Una strada da valutare è tenere temporaneamente il refresh automatico spento
in T02.2 e progettarlo e testarlo in T02.3; ciò cambierebbe il comportamento
attuale del frontend e non è ancora implementato né approvato. Le richieste già
partite non possono essere considerate annullate solo perché lo stato locale
è stato pulito. I vincoli di sicurezza e il divieto di deploy restano invariati.


## F3-T02.3 — caratterizzazione iniziale del refresh esplicito

L'utente ha approvato l'esperimento con coordinatore applicativo e la politica
prudente: su errore o risposta ambigua niente retry automatico, sessione SPA
revocata e nuovo login. `test/manual-refresh.test.mjs` **non implementa ancora
il coordinatore né esegue il servizio di axon-web**: caratterizza soltanto
l'API pubblica della libreria con `silentRenew: false`, provider HTTP in
memoria e token fittizi.

- Due `forceRefreshSession()` sequenziali sono riuscite; il provider simulato
  richiede ogni volta il refresh token precedente e restituisce quello nuovo.
  Sono state osservate due richieste di refresh, nessun iframe nel DOM e nessun
  token fittizio nello storage di sessione. La risposta di refresh simulata non
  include un nuovo ID token: non copre altri formati di risposta.
- Per un `HttpErrorResponse` fittizio con status 0 dopo consumo simulato del
  refresh, l'Observable ha emesso errore e, nel caso provato, access/refresh
  token della libreria risultano vuoti e stato grezzo non autenticato. Non
  generalizzare a tutte le forme di timeout, rete o errori di pulizia.
- Cancellando la sottoscrizione a una risposta ritardata controllata dal test,
  la risposta successiva non ha cambiato i token in memoria nel caso provato.
  Non dimostra annullamento sul server, né sicurezza di altre subscription o
  backend reali: il provider simulato aveva già consumato il token.

`npm test`: 13 test verdi; `npm run build`: verde. Mancano coordinatore,
concorrenza, revoca, timer, errori di storage e risposta tardiva nel flusso
reale, prove con Keycloak e rotazione effettiva. Nessuna patch per axon-web,
nessuna approvazione al deploy.

### Prototipo isolato di coordinamento e risposta tardiva

`refresh-experiment/coordinator.mjs` è un modello sperimentale, non importato
nell'app e **da non applicare ad axon-web**. Con operazioni fittizie, i test
verificano single-flight nella stessa istanza, nessun retry dopo errore,
revoca prima o durante una richiesta, risultato tardivo negato e indicazione
di pulizia fallita. Non pianifica timer, non gestisce l'accesso ai token, non
cancella una richiesta in corso e una Promise che non termina può lasciare i
chiamanti in attesa: non è un'implementazione completa.

Due test aggiuntivi accoppiano il prototipo alla libreria reale e a un provider
HTTP in memoria che ritarda la risposta dopo aver simulato il consumo del
refresh token. Con `storage.clear()` riuscito, nel caso provato il risultato
applicativo è negato e i token grezzi sono vuoti. Quando invece la funzione di
quarantena è **interamente sostituita da un'eccezione**, senza eseguire alcuna
pulizia e senza annullare la sottoscrizione, una risposta tardiva riscrive i
nuovi token nella libreria, mentre il prototipo resta revocato e nega l'esito.
Questa è una simulazione estrema, non la prova che l'adapter di axon-web fallisca
così: dimostra che il solo controllo di generazione non ferma effetti interni.
Nessuna richiesta già giunta al server può essere considerata annullata.

`npm test`: 20 test verdi; `npm run build`: verde. Occorre caratterizzare
l'annullamento e la quarantena con il vero adapter e il servizio di axon-web,
con errori storage effettivi, risposte tardive, gestione attese e timer; poi
verificare Keycloak reale e rotazione. Il refresh rimane disabilitato in
axon-web e il deploy bloccato.
