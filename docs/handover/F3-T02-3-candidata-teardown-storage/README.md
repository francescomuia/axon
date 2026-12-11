# F3-T02.3 — candidata consolidata teardown e storage

Base `axon-web`: **3bc9058bd5a592bdfcbce23fa4bc5a2607512629**. Questo patch
**sostituisce**, non segue, `F3-T02-3-guardia-teardown/guardia-teardown.patch`:
non applicare entrambi. Il refresh resta disabilitato fuori dai test.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-candidata-teardown-storage/candidata-teardown-storage.patch
git apply ../docs/handover/F3-T02-3-candidata-teardown-storage/candidata-teardown-storage.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce. Su copia isolata: **177 test Angular,
3 test del confine, lint e due build verdi**. `git apply --check` passato sulla
base indicata; nessuna dipendenza aggiunta.

## Perché una nuova candidata

Dopo la guardia precedente ho riprodotto un caso ulteriore con libreria OIDC
reale e token endpoint simulato: errori `sessionStorage.getItem` o `removeItem`
durante il reset finale del rinnovo potevano essere soppressi nelle subscription
interne e non erano rilevati dalla sola guardia. I test mostrano che l'errore
viene effettivamente innescato; prima della nuova modifica la quarantena non
veniva attivata.

La candidata aggiunge una guardia sul completamento e fa segnalare
all'adapter storage i fallimenti di lettura/scrittura/rimozione/pulizia,
quarantinando la memoria. La facciata viene notificata e nega lo stato UI;
la cancellazione del rinnovo è differita per evitare rientro nel teardown.
Il gate controlla anche lo stato di quarantena prima di concedere token.
Con le iniezioni di errore nel reset finale, i test con libreria reale ora
verificano quarantena, UI non autenticata e token negati. Altri test coprono
il teardown simulato che originariamente falliva, incluso completamento
sincrono. Questa modifica allo storage interessa anche il percorso con
refresh disabilitato: un errore causa quarantena irreversibile per istanza.

## Limiti e prossimi passi

È una **candidata per test e review**, non un'approvazione di sicurezza:
non dimostra la gestione di ogni subscription o errore asincrono interno.
La guardia usa metodi protetti di `Subscriber` ed è legata al comportamento
RxJS; le prove devono essere rieseguite a ogni aggiornamento. Le prove browser
precedenti sono state eseguite su una versione precedente, non su questa.
Restano prova browser/Keycloak di questa versione, verifica configurazione e
riuso dei refresh token, sospensione/ripresa e revisione di sicurezza. La
quarantena non revoca richieste già arrivate o token sul server.

Non abilitare il refresh, non cambiare il realm e non deployare sulla base di
questo patch. F3-T02.3 resta aperto.

## Prova locale riferita dall'utente

Su `axon-web` `37aab49e3f838e4e3136a3a6c1975b5e9dc69651`, con il patch
**temporaneo** di abilitazione locale, l'utente riferisce due refresh Keycloak
HTTP 200 e sessione sempre autenticata; nessun token in storage o cookie SPA,
nessun iframe OIDC inatteso e sessione persa al reload. Nella prova offline lo
stato mostrato era «errore callback o storage» e non è stato osservato retry
dopo il ritorno online. Questi risultati non provano revoca server, rotazione o
riuso negato. L'utente conferma di aver rimosso il patch temporaneo dopo la prova.
