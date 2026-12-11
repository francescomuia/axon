# F3-T02.3 — review iniziale e prova browser locale

Base `axon-web`: `b0f32f50d606764ad02785b4a030ddd130efb376`. La review
non è un'approvazione di sicurezza né un'autorizzazione al deploy.

## Esito della review e correzione permanente

Con refresh sperimentale abilitato, se il fornitore del clock restituisce
`undefined` o `null` al login, il ramo di inizializzazione precedente saltava
la creazione della sessione sperimentale ma pubblicava `authenticated$ = true`.
In quel caso la facciata negava comunque il token perché mancava la sessione;
non abbiamo dimostrato una divulgazione del token. Lo stato UI era però
scorretto e non rispettava il fail-closed concordato. Un test con clock
simulato `undefined` è fallito sulla versione precedente. Non è una prova che
il clock browser standard restituisca normalmente quel valore.

La correzione proposta nega la sessione e mette in quarantena. Test aggiunti:
`undefined`, `null` e campione con `NaN`, con controllo di UI, facciata e token
OIDC grezzo. **164 test Angular, 3 test del confine, lint e due build verdi**
sulla copia corretta con refresh normalmente disabilitato. Il controllo di
applicazione è passato sulla base indicata.

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git apply --check ../docs/handover/F3-T02-3-review-browser/correzione-clock.patch
git apply ../docs/handover/F3-T02-3-review-browser/correzione-clock.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Questa correzione può essere revisionata e committata normalmente. Il refresh
resta disabilitato. Fermarsi se il controllo fallisce.

## Prova temporanea — non committare, non deployare

La sandbox non ha accesso al tuo Keycloak locale: la prova seguente deve
essere eseguita da te. Solo dopo la correzione, con Keycloak **locale** e un
utente di test, applica temporaneamente il secondo patch. Esso abilita la
candidata esclusivamente se `environment.mode === 'integrated'` e cambia
l'avviso nella pagina di diagnostica. Non modifica la configurazione di
produzione, ma non deve comunque essere committato, pushato o distribuito.

```bash
git apply --check ../docs/handover/F3-T02-3-review-browser/solo-prova-locale.patch
git apply ../docs/handover/F3-T02-3-review-browser/solo-prova-locale.patch
npm run start:integrated
```

1. Apri `http://localhost:4200/`, verifica che l'avviso riporti
   **refresh sperimentale attivo solo per la prova locale**, poi apri DevTools
   Network e fai login. Verifica che l'URL sia ripulito e la sessione sia
   autenticata. Usa **Verifica sessione**: non mostra il token.
2. Tieni aperta la scheda oltre due cicli; con durata effettiva di 120 s la
   soglia iniziale è circa 96 s, quindi attendi almeno 4 minuti. Verifica due
   richieste al token endpoint con `grant_type=refresh_token`, esito, e che
   **Verifica sessione** resti autenticata dopo ciascuna. Il tempo può variare
   con la durata effettiva, i ritardi e il browser. Un semplice POST non basta
   per distinguere login e refresh: controlla localmente il tipo di grant.
3. Verifica assenza di iframe OIDC inattesi e assenza di token in localStorage,
   sessionStorage e cookie della SPA; dopo reload la sessione SPA deve essere
   persa. Non estrarre né condividere valori.
4. Prova separata: nuovo login, poi prima del successivo rinnovo attiva Offline
   in DevTools. Dopo la soglia verifica sessione non autenticata/errore e
   assenza di retry automatici. Ripristina Online; controlla che non parta un
   retry e che sia necessario un nuovo login (può essere necessario un reload).

La rotazione effettiva non è dimostrata da due refresh riusciti: osserva la
configurazione del realm e, se possibile, confronta **solo localmente** i valori
senza trascriverli; comunica esclusivamente se sono diversi o non verificabili.
Non inviare token, cookie, codici, header, payload, screenshot o file HAR che
contengano credenziali. Riporta solo esiti, tempi approssimativi e status HTTP.

### Pulizia obbligatoria

Ferma il server con Ctrl+C e, da `axon-web`, rimuovi il patch temporaneo anche
se una prova fallisce:

```bash
git apply --reverse --check ../docs/handover/F3-T02-3-review-browser/solo-prova-locale.patch
git apply --reverse ../docs/handover/F3-T02-3-review-browser/solo-prova-locale.patch
git status --short
git diff -- src/app/app.config.ts src/app/dev/oidc-check.component.ts
```

Se il reverse check fallisce, non forzare: conservare le modifiche e segnalarlo.
Non rimuove la correzione permanente. La prova locale non sblocca il deploy:
restano review completa, prove di sospensione/errori e decisione esplicita di
abilitazione. Gli errori asincroni della libreria e le condizioni storage non
sono dimostrati esaustivamente; le richieste già inviate non sono revocate.

## Risultati della prova locale riferiti dall'utente

Con il patch temporaneo di prova, l'utente riferisce: due rinnovi Keycloak
locali HTTP 200 e sessione autenticata; nessun token in storage o cookie SPA,
nessun iframe OIDC inatteso e sessione persa al reload. Nella prova Offline,
lo stato riportato è «errore callback o storage» e non è stato osservato retry
al ritorno Online. Questi risultati non dimostrano la rotazione effettiva, né
la revoca sul server o l'esito di tutti i possibili errori. L'utente conferma di aver applicato e pushato la correzione permanente; il
commit web `3bc9058bd5a592bdfcbce23fa4bc5a2607512629` modifica i due file
della correzione. Nel commit remoto `app.config.ts` non abilita la candidata
e la diagnostica riporta refresh disattivato: il patch temporaneo non vi
risulta presente. Restano aperte revisione di
sicurezza, prove browser aggiuntive e decisione di abilitazione; deploy bloccato.
