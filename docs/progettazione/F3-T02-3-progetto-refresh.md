# F3-T02.3 — proposta di riprogettazione del refresh OIDC

**Stato: esperimento isolato approvato dall’utente; non abilitare il refresh
in `axon-web` prima che le verifiche siano completate.** La parte storage di T02.2
è stata accettata con dipendenza da T02.3; il deploy rimane bloccato.

## Vincoli e fatti

- Access, ID e refresh token solo in memoria della scheda; dati temporanei
  autorizzativi soltanto in `sessionStorage`. Nessun iframe OIDC, persistenza
  token o fallback a storage persistente.
- La configurazione corrente di `axon-web` usa `angular-auth-oidc-client`
  22.0.3, `silentRenew: false`, `useRefreshToken: true`; al controllo dopo la
  scadenza il token non viene concesso. La prova precedente è stata confermata
  con Keycloak locale (access token a 120 secondi).
- In prove controllate con refresh automatico della libreria attivo, il timer
  interno può continuare a operare dopo un errore di pulizia e una quarantena
  con scritture che lanciano eccezioni ha prodotto errori asincroni RxJS.
  Quei risultati non equivalgono a un errore generico di browser, ma impediscono
  di riattivare semplicemente `silentRenew` come soluzione dimostrata.
- Nel codice esaminato della versione 22.0.3, `forceRefreshSession()` restituisce
  un Observable. Il percorso usa refresh token se la configurazione è code flow
  con refresh token; altrimenti può usare iframe: la configurazione va quindi
  verificata e il percorso non-iframe provato. La libreria può comunque eseguire
  scritture/reset interni: l'Observable non prova da solo la cancellabilità o
  la sicurezza degli effetti collaterali. Le API interne non sono un contratto.
- Il realm dev in repository imposta la durata access token a 120 secondi, ma
  non specifica esplicitamente `revokeRefreshToken` o `refreshTokenMaxReuse`.
  Non presumere la rotazione dal solo rilascio di un nuovo token: verificare
  versione e impostazioni effettive del Keycloak locale e di produzione.

## Alternative

1. **Timer automatico della libreria.** Minore codice applicativo, ma il
   problema di arresto/quarantena osservato rimane aperto. Non raccomandato
   senza una correzione a monte e prove ripetibili.
2. **Coordinatore applicativo con API pubblica di refresh.** Mantenere spento
   il timer interno, gestire pianificazione e singola operazione nella facciata,
   usando `forceRefreshSession()` solo dopo una caratterizzazione negativa
   completa. Consigliato come **esperimento**, non ancora come soluzione sicura.
3. **BFF/sessione server.** Sposterebbe i token fuori dalla SPA, ma cambia
   architettura, deployment e modello di sessione; richiede una decisione di
   scope separata e non va introdotto implicitamente.

## Disegno candidato da verificare

- Un solo coordinatore per scheda; la facciata è l'unico punto autorizzato a
  programmare e richiedere refresh. Mantenere `silentRenew: false`, configurare
  esplicitamente code flow e refresh token, e vietare fallback iframe.
- Dopo login o rinnovo validato, programmare un solo controllo prima della
  scadenza usando informazioni di scadenza affidabili e validate; margine e
  clock skew da caratterizzare, non derivare autorizzazione dal solo decoding
  di un JWT. I timer del browser possono essere sospesi o ritardati: al ritorno
  in primo piano e prima di concedere un token rivalutare lo stato; non
  promettere refresh in background puntuale quando la scheda è sospesa.
- Serializzare i refresh nella stessa scheda: richieste concorrenti attendono
  la stessa operazione, senza inviare due volte lo stesso refresh token. Un
  controllo di generazione invalida qualsiasi risultato tardivo dopo revoca,
  errore o nuovo login; un access token è concesso solo dopo controllo valido.
- Su revoca/errore fatale, fermare timer e sottoscrizioni controllate, negare
  subito nuovi token e mettere in quarantena lo storage. Tentare cleanup senza
  usare `logoffLocal()` come unica garanzia. Nessun effetto tardivo può
  riabilitare la facciata o far ripartire il timer. **Non si può garantire il
  richiamo di una richiesta già inviata** né che unsubscribe annulli un effetto
  già avvenuto sul server: testare anche risposta arrivata dopo la revoca.
- Non assumere che Web Locks condivida token tra schede: lo storage scelto è
  per scheda. Provare sessioni realmente indipendenti e anche i limiti delle
  schede duplicate; nessuna sincronizzazione di token in storage o broadcast.
- Errori visibili all'utente e log a codici generici, senza token, URL di
  callback, header o payload. Nessuna promessa sulla cancellazione persistente
  se il browser rifiuta `removeItem`.

### Valori temporali iniziali: decisione accettata per l’esperimento

L’utente approva come valori iniziali sperimentali: margine di rinnovo del 20%
della durata con massimo 30 secondi; durata minima 30 secondi (per durate più
brevi niente refresh automatico e nuovo login); tolleranza fra avanzamenti degli
orologi di 5 secondi. Per 120 secondi la soglia è a 96 secondi dall'istante di
riferimento precedente alla richiesta token. Non sono valori validati per
produzione; devono essere verificati con Keycloak e browser reali.

### Durata del token: decisione accettata

L’utente ha accettato di richiedere una durata `expires_in` valida e
strettamente positiva a ogni login e rinnovo. Se è assente o non valida, la SPA
nega la sessione e richiede un nuovo login; il comportamento definitivo va
implementato e verificato, non è ancora attivo. Questo vincolo può escludere
provider che omettono la durata. Non riutilizzare la precedente scadenza come
se appartenesse al nuovo token. La durata relativa non è una scadenza assoluta:
il riferimento temporale prudente e i casi di sospensione/clock restano da
progettare e provare. L'oggetto dell'API pubblica può contenere token e non va
loggato, persistito o esposto.

### Divergenza o incertezza degli orologi: decisione accettata

Se il tempo non può essere valutato in modo affidabile, ad esempio per
regressione o divergenza degli orologi dopo sospensione, l’utente accetta di
negare il token, revocare la sessione della SPA e richiedere un nuovo login.
Questo può interrompere una sessione legittima. La policy non è ancora collegata
all'app: i valori temporali iniziali sono stati scelti per l’esperimento, mentre
condizioni di rilevamento e comportamento vanno verificati sui browser. La richiesta di
login non garantisce logout o revoca di token sul server.

### Guasto di rete o timeout: decisione accettata

Una richiesta potrebbe essere arrivata a Keycloak e aver ruotato il refresh
token, anche se la risposta è andata persa. Riprovare automaticamente con il
vecchio token può provocare riuso o invalidazione. **Decisione dell’utente:** su
qualsiasi errore di refresh o risposta ambigua, revocare la sessione della SPA,
non ritentare il refresh automaticamente e richiedere nuovo login. È più sicuro
ma interrompe l'utente anche per guasti di rete transitori. Il logout sul
server e la revoca di richieste già partite non sono garantiti.

## Piano di caratterizzazione e accettazione

1. **Prima della modifica a `axon-web`:** harness isolato con servizio/storage
   reali, token fittizi firmati e endpoint simulato. Verificare che chiamata
   pubblica con timer interno spento effettui refresh senza iframe e che
   rinnovo di access/ID/refresh rispetti le aspettative effettive della libreria.
   Verificare sempre richieste osservate per evitare test verdi vacui.
2. Casi positivi: più cicli, sostituzione del refresh token e successivo utilizzo
   del più recente; singolo refresh per chiamate concorrenti; scadenza e ritorno
   da scheda sospesa, orologio/margine, due schede indipendenti e duplicate.
3. Casi negativi: errore `invalid_grant`, timeout dopo consumo del token lato
   server, rete offline, token/JWKS non validi, risposta tardiva dopo revoca,
   scrittura/rimozione storage fallite, entrambi i cleanup falliti, discovery
   fallita, errori asincroni RxJS, nuovi tentativi e assenza di dati sensibili nei
   log. Verificare nessun iframe, nessuna chiamata successiva non autorizzata,
   nessuna emissione applicativa autenticata tardiva e token non accessibile
   dalla facciata; non dichiarare annullate richieste già inviate.
4. Verificare in Keycloak reale configurazione e comportamento di rotazione,
   refresh token sostituito/riuso e scadenze, senza condividere token o payload;
   osservare più cicli di rinnovo per la sessione della SPA con access token a
   120 secondi, senza iframe e senza persistenza token. Verificare fallimento
   reale e ritorno a login. Configurazione di produzione da confermare a parte.
5. Solo se le prove negative passano, preparare patch per `axon-web`, ripetere
   test, lint, build e prove integrate; altrimenti registrare il blocco e
   valutare fix/upstream o alternativa architetturale. Nessun deploy automatico.
