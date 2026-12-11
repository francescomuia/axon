# F3-T02.3 — timer sperimentale a ciclo singolo

Patch basato su `axon-web` `34ceac6ec43465d41adbe709091c56f766380e53`.
Aggiunge un timer sperimentale, test e un calcolo del ritardo nella finestra
temporale. È importato **solo dai test**, non è collegato all'app, non rinnova
un token e non cambia il comportamento runtime collegato.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-timer-isolato/timer-isolato.patch
git apply ../docs/handover/F3-T02-3-timer-isolato/timer-isolato.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o in caso di conflitto. Sulla copia isolata:
**139 test Angular, 3 test del confine, lint e due build verdi**. Nessuna nuova
dipendenza.

## Cosa prova

Con clock e timer fittizi e la policy sperimentale approvata, un timer
monouso programma la soglia del rinnovo, rivaluta all'attivazione e può essere
fermato o rivalutato esplicitamente. I test coprono ritorno prima e dopo la
scadenza, divergenza dei clock, risveglio anticipato, recheck ripetuti senza
duplicare, stop, errori sincroni del callback e limite dei ritardi JavaScript.
Per durata di 120 secondi e nessun ritardo della richiesta, il callback di
rinnovo viene chiamato alla soglia sperimentale di 96 secondi.

## Limiti

Non c'è una sottoscrizione automatica agli eventi di visibilità, non sono
collegati coordinatore, sessione o Keycloak, e dopo un rinnovo il chiamante
dovrà creare una nuova finestra con anchor preso **prima** della richiesta.
`onRenew` è un callback sincrono: eventuali Promise avviate dal chiamante e i
loro errori devono essere gestiti esplicitamente. `onInvalid` notifica soltanto:
il futuro chiamante dovrà negare il token e revocare la sessione. Una richiesta
inviata al server non può essere annullata retroattivamente.

I test usano orologi finti e non provano precisione/sospensione browser, gestione
di più cicli, scadenza effettiva server o risposta a errori storage. Il timer
può essere ritardato o sospeso: deve essere rivalutato al ritorno e prima di
concedere token. Non collegare il prototipo all'app né attivare refresh sulla
base di questi test. F3-T02.3 e blocco del deploy rimangono aperti.
