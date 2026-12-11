# Review in corso della candidata refresh F3-T02.3

Base esaminata `axon-web` `3bc9058bd5a592bdfcbce23fa4bc5a2607512629`.
Non è un audit indipendente né un'approvazione di sicurezza. Refresh disabilitato
fuori dai test, deploy bloccato. Le prove reali riferite dall'utente (due refresh
HTTP 200, storage, reload e offline) sono documentate nel relativo handover.

## Bloccante: teardown asincrono dopo completamento positivo

Nella copia isolata ho aggiunto due test di composizione che simulano un
Observable con teardown che lancia. Alla revoca esplicita il test passa: il
token è negato e viene chiamata la quarantena. Invece, se la sorgente emette
una durata valida e poi completa, il test verifica che il teardown sia stato
chiamato e abbia lanciato, ma la sessione concede ugualmente il token fittizio:
il test che si aspetta fail-closed **fallisce**.

Il caso usa intenzionalmente un Observable simulato, non dimostra che questo
esatto teardown avvenga con la libreria reale o con Keycloak. Dimostra però che
la combinazione corrente di composizione/coordinatore non garantisce il
fail-closed per questo tipo di errore. Non attribuire sicurezza al solo catch
su `unsubscribe`: il completamento e la pulizia coinvolgono anche subscription
interne RxJS. Serve una soluzione verificata e una nuova caratterizzazione con
la libreria reale prima di considerare l'abilitazione.

Riproduzione: su copia isolata di web alla base indicata, sostituire
`src/app/auth/refresh-integration.spec.ts` con il file di lavoro
`experiments/oidc-integrated-wip/refresh-integration-review.spec.ts`
dell'ombrello e lanciare `npx ng test --watch=false
--include='**/refresh-integration.spec.ts'`. L'ultimo test fallisce (7 verdi,
1 rosso). Il file è un test diagnostico, **non una correzione**, non applicarlo
alla copia operativa per poi committare una suite rossa.

## Ulteriori limiti e gate

- La finestra confronta l'avanzamento dei due clock locali, non prova che l'ora
  del browser sia corretta rispetto a Keycloak; cambiamenti coerenti di entrambi
  e sospensione dipendono dal comportamento del browser. Resta la prova reale.
- La quarantena nega l'accesso della SPA ma non annulla operazioni già inviate,
  non dimostra revoca server e non garantisce pulizia di storage che fallisce.
- Le due rotazioni simulate nei test e i due rinnovi reali riusciti non provano
  rifiuto del riuso del refresh token precedente. Il realm di riferimento non
  specifica `revokeRefreshToken` né `refreshTokenMaxReuse`; non inferire default
  o configurazione effettiva del realm avviato.
- Restano da verificare configurazione effettiva, comportamento sul riuso,
  risposta a revoca Keycloak, storage/browser, più schede e la copertura degli
  errori asincroni; l'eventuale test di riuso modifica lo stato della sessione e
  va fatto solo con utente di test locale e senza condividere credenziali.
- Timeout 10 secondi e invalidazione quando la risposta consuma la successiva
  soglia sono sperimentali. `authenticated$` rimane informazione UI; i
  consumer devono passare dal gate `getAccessToken()`, non dalle API OIDC.

Fino alla risoluzione del bloccante e ai gate concordati, non abilitare il
refresh e non considerare F3-T02.3 completato.

## Configurazione Keycloak locale riferita dall'utente

Nella console del realm locale, l'utente vede **Revoke Refresh Token:
Disabled**. Non vede il campo **Refresh Token Max Reuse** nella schermata
corrente, quindi il suo valore effettivo non è noto; non dedurlo dal campo
assente. La configurazione osservata non dimostra rifiuto del riuso e non è
stata modificata. I due rinnovi riusciti non costituiscono prova di rotazione
o di invalidazione dei token precedenti. La verifica del comportamento reale
rimane aperta; qualsiasi modifica alle impostazioni del realm richiede una
scelta esplicita e una prova controllata locale.

## Mitigazione proposta per il caso di teardown

È stato preparato il patch sperimentale
`docs/handover/F3-T02-3-guardia-teardown/`: sulla copia isolata il caso
precedentemente rosso ora passa, come anche il test con libreria OIDC reale e
teardown iniettato artificialmente attorno all'Observable. Suite: 172 test
Angular, 3 boundary, lint e due build verdi. La mitigazione intercetta i casi
testati, non garantisce di rilevare errori già soppressi dentro la libreria o
subscription indipendenti; inoltre dipende dai dettagli di `Subscriber` RxJS.
Blocco di attivazione/deploy e review restano aperti.

## Nuova scoperta: errore storage interno al reset finale

La mitigazione della sola guardia è risultata insufficiente: con libreria OIDC
reale e backend simulato, un errore forzato di `getItem` o `removeItem` durante
`resetSilentRenewRunning` è stato osservato ma la quarantena non scattava. Il
vecchio patch `F3-T02-3-guardia-teardown` è quindi superato e non va applicato.
La candidata consolidata `F3-T02-3-candidata-teardown-storage` aggiunge
quarantena e notifica per gli errori dell'adapter e verifica la quarantena
prima di rendere disponibile il token. I due casi iniettati ora passano sulla
copia isolata; 177 test Angular, 3 boundary, lint e due build verdi. Non è
prova esaustiva di tutti gli errori interni o di comportamento browser reale.

## Rinvio prova di riuso nel Keycloak locale

L'utente aveva disposto di rinviare la prova di riuso, senza modificare o testare
ulteriormente il realm. Revoke Refresh Token risulta disabilitato nella
configurazione locale riferita. Review del sorgente Keycloak `26.8.2` (immagine
dev versionata in `docs/toolchain.md`): `RealmRepresentation` espone
`revokeRefreshToken` e `refreshTokenMaxReuse`; `TokenManager` crea l'ID di riuso
solo con revoca abilitata e `AbstractRefreshTokenProvider` esegue la validazione
solo in quel caso. Quindi col realm corrente non si può dimostrare il rifiuto del
replay; il campo omesso/non visualizzato non va considerato un default sicuro.

Ora è stata predisposta, senza applicarla al realm esistente, una variante
separata `axon-refresh-probe` con `revokeRefreshToken=true` e
`refreshTokenMaxReuse=0`, configurazione client pubblico locale e nessun utente.
JSON, patch integrated temporanea e procedura di import/prova/replay/cleanup sono
in `docs/handover/F3-T02-3-candidata-no-retry-discovery/`. Questa prova resta a
carico del browser/Keycloak locale; il replay può invalidare la sessione del
solo realm disposable. Il probe è stato poi eseguito dall'utente: vedere la sezione «Consuntivo finale»
in fondo a questa review. Le evidenze aggiornate prevalgono su questo stato
storico di rinvio; l'abilitazione rilascio rimane un gate separato.

## Osservazione sandbox: letture concorrenti al momento del rinnovo

Caratterizzazione isolata, non inclusa nella suite candidata: tre chiamate
concorrenti a `NewOidcFlowService.getAccessToken()` quando la finestra raggiunge
la soglia avviano un solo refresh, ma tutte e tre restituiscono stringa vuota
prima che la risposta refresh venga completata; anche dopo una risposta positiva
quelle Promise restano vuote. Questo è fail-closed e coerente con i test che
negano letture mentre il refresh è pendente, ma può far fallire richieste API
contemporanee. Il disegno nel progetto parla di richieste concorrenti che
attendono la stessa operazione: chiarire se tale requisito riguarda soltanto
chiamanti del coordinatore o anche i consumer `getAccessToken()`/interceptor.
Non ho cambiato il comportamento perché ciò contraddice i test di negazione in
corso e richiede decisione sulla semantica. Un refresh successivo usa comunque
il coordinatore esistente; nessun token viene restituito durante l'attesa.

## Esito server-side del replay in realm effimero

L'utente ha eseguito il replay del refresh token precedente in Keycloak locale
sul realm temporaneo e riferisce `invalid_grant` con descrizione
`Maximum allowed refresh token reuse exceeded`; il token refresh rinnovato era
diverso da quello del login. Il codice HTTP non è noto e nessun token è stato
condiviso. Vedere il consuntivo finale in fondo: discovery offline, sospensione/
ripresa e cleanup sono stati confermati dall'utente.

## Consuntivo finale F3-T02.3

L'utente conferma sulla candidata `axon-web` `9677bad82902c8ca96d77c9a049bf30b68c071d4`:

- refresh reale riuscito con token rinnovato diverso dal token iniziale;
- riuso manuale del token precedente rifiutato dal Keycloak locale: `invalid_grant`,
  descrizione `Maximum allowed refresh token reuse exceeded`;
- discovery offline: un solo GET, zero POST token e nessun retry dopo il ritorno
  Online;
- sospensione/ripresa con esito atteso;
- rimozione patch temporanea e cancellazione del realm effimero confermate.

L'utente ha inoltre riferito controlli automatici verdi sulla candidata. Queste
prove chiudono la validazione tecnica del sotto-task. Non si conserva alcun
segreto né token. Il refresh resta disabilitato nella configurazione permanente:
abilitazione fuori test e deploy richiedono approvazione di rilascio separata.
La facciata restituisce vuoto alle letture concorrenti durante il refresh; è una
scelta fail-closed osservata e documentata, non una promessa che richieste API
concorrenti attendano. L'interceptor applicativo T02.4 dovrà gestire questo caso
prima di abilitare il refresh nel prodotto.
