# F3-T02.3 — finestra temporale sperimentale

Patch basato su `axon-web` `06b75c8d3b5163016414ab9dfb1bff49e9afd224`.
Aggiunge solo una classe sperimentale e test: non è collegata all'app, non
pianifica o attiva il refresh e non autorizza l'accesso a token. Nessun cambio
al comportamento runtime collegato.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-finestra-temporale/finestra-temporale.patch
git apply ../docs/handover/F3-T02-3-finestra-temporale/finestra-temporale.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o in caso di conflitti. Copia isolata:
**115 test Angular, 3 test del confine, lint e due build verdi**. Nessuna
nuova dipendenza.

## Esperimento

Dato un campione wall-clock/monotono **antecedente alla richiesta token**, una
durata e un margine iniettati, il modello calcola gli stati `valid`, `renew`,
`expired` o `invalid`. Conta anche il tempo della richiesta; non usa la durata
come se iniziasse quando arriva la risposta. Confronta gli avanzamenti dei due
orologi e invalida in modo irreversibile in caso di regressione, valori non
rappresentabili o discrepanza maggiore della tolleranza fornita. Se il tempo
stimato raggiunge la scadenza, resta scaduto. I test usano campioni fittizi:
non misurano il comportamento degli orologi di browser o sistemi reali.

Il modello richiede una durata convertibile a un numero intero di millisecondi
rappresentabile e un margine inferiore alla durata. Sono restrizioni
**dell'esperimento**, più strette del controllo attualmente attivo al login;
non sono state adottate come policy del prodotto. Il margine e la tolleranza
sono parametri, non scelte di default. Con margine zero non viene richiesto un
rinnovo prima della scadenza. Per un timer reale servono anche limiti sui
ritardi consentiti dall'ambiente.

## Limiti e decisioni

L'ordine temporale dell'anchor dipende dal chiamante, non è verificabile dal
modello. I due orologi possono avanzare diversamente durante sospensione o
cambio dell'ora; l'invalidazione prudente può interrompere un utente legittimo.
L'utente ha accettato di negare il token, revocare la sessione SPA e richiedere
nuovo login quando il tempo diventa incerto. La policy non è ancora collegata
all'app. Non sono definiti valori del margine/tolleranza né il comportamento
per una durata troppo breve. Prima del
collegamento servirà decidere questi comportamenti e verificare clock, browser,
visibilità e rete su casi reali. La finestra non sostituisce la validazione
OIDC della libreria o del backend e non dimostra la scadenza lato server.

F3-T02.3 resta aperto; non collegare il prototipo alla facciata e non
sbloccare il deploy.
