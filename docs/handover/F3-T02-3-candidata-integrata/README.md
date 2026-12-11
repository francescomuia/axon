# F3-T02.3 — candidata integrata, disabilitata

Patch basato su `axon-web` **b09cf9e2cfa1f55c17fe92ae77e58a83ed668a86**.
Integra sperimentalmente la gestione refresh nella facciata, ma il provider
`EXPERIMENTAL_REFRESH` è `false` per default e nessuna configurazione
applicativa lo abilita. I test lo abilitano esplicitamente. Il timer interno
della libreria rimane disabilitato (`silentRenew: false`). **Applicare il patch
non abilita il refresh. Non abilitarlo per un deploy.**

## Applicazione e verifiche

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-candidata-integrata/candidata-integrata.patch
git apply ../docs/handover/F3-T02-3-candidata-integrata/candidata-integrata.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o in caso di conflitto. Su copia isolata:
**161 test Angular, 3 test del confine, lint e due build verdi**. `git apply
--check` riuscito sulla base indicata. Nessuna dipendenza aggiunta.

## Disegno della candidata

Quando abilitata **solo nel test**, la facciata acquisisce gli anchor prima
della richiesta token, valida la durata e usa timer, finestra, coordinatore,
quarantena e gate delle letture. Una lettura iniziata prima di un rinnovo
viene scartata se l'epoca cambia; durante il rinnovo non vengono concessi
token. Il rinnovo usa `forceRefreshSession()` e legge esclusivamente
`expires_in` dal risultato; errore, timeout, durata non valida, risposta
ambigua, scadenza o clock non affidabile invalidano la sessione locale senza
retry. Timeout **10 secondi** e invalidazione se la risposta ha già consumato
la successiva soglia di rinnovo sono scelte conservative della candidata, non
valori approvati per produzione. Una durata iniziale inferiore a 30 secondi
nega la sessione nel percorso sperimentale. `pageshow` e ritorno in visibilità
attivano un controllo; ogni lettura verifica nuovamente la finestra.

La quarantena è irreversibile per istanza: dopo invalidazione può essere
necessario ricaricare l'app prima di iniziare un nuovo login. La revoca locale
non revoca token sul server né annulla richieste già arrivate al server.
`authenticated$` è informazione UI, non un'autorizzazione: durante il
rinnovo può rimanere true mentre `getAccessToken()` nega il token.

## Cosa è stato verificato e cosa manca

Nei test con libreria reale e HTTP/issuer simulati: login firmato, rinnovo
attraverso la facciata, due cicli con **rotazione simulata**, durata mancante,
errore di rete, errore di scrittura storage, timeout e risposta tardiva,
scadenza al ritorno della pagina. Test isolati coprono inoltre lettura
concorrente, clock divergenti e più emissioni. I test preesistenti coprono
altri casi del coordinatore e dello storage. Non provano tutti i possibili
errori asincroni della libreria, del browser o dello storage.

**Non sono stati eseguiti browser e Keycloak reali con questa integrazione.**
Restano verifica dell'effettiva rotazione sul realm, più rinnovi reali,
assenza iframe e persistenza dei token, errori/revoca reali, sospensione e
ripresa, revisione del timeout e del comportamento dopo quarantena. È ancora
necessaria una revisione di sicurezza e la decisione esplicita di abilitazione.
F3-T02.3 resta aperto e il deploy bloccato.
