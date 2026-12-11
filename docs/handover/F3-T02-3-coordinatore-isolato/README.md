# F3-T02.3 — coordinatore sperimentale non collegato

Patch basato su `axon-web` `158c69cd94da5160fa0219d0b284173685874ff6`.
Aggiunge un prototipo `refresh-coordinator.experimental.ts`, test unitari e
caratterizzazione con libreria/adapter reali e provider fittizio. Il prototipo
è importato **solo dai test**, non è registrato nel bootstrap e non avvia né
programma refresh nell'app. Non collegarlo ai consumer e non usarlo in
produzione: non è ancora una soluzione completa.

## Applicazione

Aggiornare l'ombrello; da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-coordinatore-isolato/coordinatore-isolato.patch
git apply ../docs/handover/F3-T02-3-coordinatore-isolato/coordinatore-isolato.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in caso di conflitti o se il controllo fallisce. Sulla copia isolata:
**63 test Angular, 3 test del confine, lint e due build verdi**. Nessuna nuova
dipendenza e nessun cambiamento al comportamento runtime collegato.

## Che cosa caratterizza

Il prototipo riceve un Observable che produce un booleano e una funzione di
quarantena. Nelle prove unisce le chiamate concorrenti, revoca senza retry su
fallimento o timeout, risolve le attese e tiene traccia di un errore sincrono
di avvio/sottoscrizione o di cleanup tramite `cleanupFailed`. Nega il risultato
prima di provare a cancellare la sottoscrizione e mette in quarantena anche se
la cancellazione lancia. Non mostra token o dettagli dell'errore.

I test con issuer fittizio avviano esplicitamente il refresh usando libreria e
storage reali: verificano un caso positivo e due casi di revoca con risposta
ritardata, incluso `unsubscribe` che fallisce perché lo storage è già in
quarantena. Il valore atteso nel caso positivo è fittizio, non una prova di
rotazione Keycloak. I test unitari coprono anche emissioni sincrone e teardown
fallito; sono casi di laboratorio, non garanzie per tutte le subscription.

## Limiti e prossimi passi

Il prototipo **non** è collegato alla facciata, non revoca lo stato UI o le
richieste già inviate, non programma il rinnovo né valuta la scadenza e non
assicura l'arresto di eventuali subscription interne della libreria. Il timeout
usa un timer browser e può essere ritardato se la scheda è sospesa. Serve ancora
integrare le epoche della facciata e verificare corse e cleanup con storage e
rete in errore, rotazione e più cicli; poi testare il flusso con Keycloak reale.
Il risultato booleano del prototipo da solo non autorizza alcuna chiamata API.

Non attivare `silentRenew` né collegare questo prototipo all'app sulla base di
questi test. F3-T02.3 e il blocco del deploy restano aperti.
