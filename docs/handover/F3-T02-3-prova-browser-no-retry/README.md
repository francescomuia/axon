# Probe manuale locale della candidata no-retry

Base web `97b238f8685603e72e6f1dc75abd6c267528cb38` (include la patch E2E
no-retry). Patch temporanea: abilita `EXPERIMENTAL_REFRESH` **solo** quando il
build è `integrated`; non applicare né deployare su produzione. Verificato
`git apply --check` sulla base e build integrated in sandbox.

## Applicazione temporanea

Da `axon-web`:

```bash
git apply --check ../docs/handover/F3-T02-3-prova-browser-no-retry/solo-prova-locale.patch
git apply ../docs/handover/F3-T02-3-prova-browser-no-retry/solo-prova-locale.patch
npm run start:integrated
```

Con Keycloak locale già avviato, apri `http://localhost:4200/`, fai login e
verifica che la sessione sia autenticata. In DevTools Network seleziona Offline
prima della scadenza/rinnovo e premi «Verifica sessione» se necessario.
Osserva solo il conteggio delle POST al token endpoint con grant refresh:
atteso **una sola richiesta di rete**, errore/sessione negata; il retry interno
può essere respinto localmente dopo il timer. Riattiva Online e attendi almeno
10 secondi: non deve partire una seconda richiesta refresh. Non esportare HAR,
non copiare payload/header e non condividere token/cookie.

La durata token del realm è 120s, quindi svolgi la prova subito dopo login; la
finestra sperimentale è conservativa. Non modificare il realm per questa prova.
Se la sessione non entra nella fase refresh o l'esito è ambiguo, annota solo
status e conteggio richieste, senza ripetere in modo da consumare token a caso.

## Ripristino

Ferma il server con Ctrl+C, poi:

```bash
git apply --reverse --check ../docs/handover/F3-T02-3-prova-browser-no-retry/solo-prova-locale.patch
git apply --reverse ../docs/handover/F3-T02-3-prova-browser-no-retry/solo-prova-locale.patch
git status --short
```

La patch non cambia la config permanente. Risultato manuale richiesto: conteggio
POST refresh, status, UI; se dopo il ritorno online si è osservata una POST.
Non inviare credenziali, token, cookie o HAR.

## Correzione dopo la prima prova utente

L'utente ha messo il browser completamente Offline e osservato tre GET al
`/.well-known/openid-configuration` falliti `NS_ERROR_OFFLINE`, senza POST token.
Questo non verifica la policy refresh: il client interroga discovery prima di
inviare il grant refresh, quindi la sequenza è fallita prima del token endpoint.
Le GET ripetute sono probabilmente retry del discovery (non refresh); non
conteggiarle come tentativi POST.

Per una prova mirata, restare Online e usare Network Monitor per bloccare SOLO
l'URL token Keycloak (di norma `/realms/axon/protocol/openid-connect/token`),
lasciando accessibile `/.well-known/openid-configuration`. Dopo nuovo login e
prima della finestra rinnovo, bloccare la richiesta POST al token endpoint;
attendersi un errore rete locale e verificare che il blocco/interceptor impedisca
una seconda POST al token endpoint anche dopo 10 secondi. Se il browser non offre
il blocco URL, interrompere: non sostituirlo con Offline globale, che invalida
prima la discovery. La prova resta simulata lato browser, non prova rotazione o
riuso server.

L'utente riferisce che la prova selettiva online, con comportamento come
specificato, corrisponde al risultato atteso. Il dato viene registrato in forma
qualitativa; non sono stati forniti conteggio e status della POST bloccata.
La prova offline globale precedente resta inconclusiva per il refresh.
