# F3-T02.3 — handover finale OIDC / refresh

## Stato

Validazione tecnica della candidata conclusa. Ultimo `axon-web` confermato dal superproject: `44e3743f11ea9460b8267fadb8ae31d661ca1593`.

Verifiche utente: 175 test Angular, 3 boundary test, lint, build default e build integrated verdi. Refresh token rimane **disabilitato per default** (`OIDC_REFRESH_ENABLED=false`); questa chiusura non autorizza attivazione fuori dai test né deploy. L'attivazione è un gate di rilascio separato.

## Implementazione consolidata

- Facciata `OidcSessionService`, config OIDC in `oidc.config`; nessun vecchio package `angular-oauth2-oidc`.
- Token OIDC solo in memoria, transaction PKCE temporanea in `sessionStorage`; quarantena storage fail-closed.
- `silentRenew: false`; nessun iframe.
- Refresh con durata `expires_in` finita e positiva, policy temporale approvata (20% durata, max 30s; tolleranza clock 5s; sotto 30s niente rinnovo automatico).
- Gate no-retry copre POST del refresh e discovery GET che la libreria può ritentare; errori ambigui negano la sessione SPA.
- Codice attivo rinominato senza `.experimental`; helpers solo test sotto `auth/testing/`; prototipo `refresh-cycles` rimosso.

## Prove browser/Keycloak riferite dall'utente

- Due rinnovi reali HTTP 200 nella caratterizzazione precedente; successivamente token refresh rinnovato diverso da quello del login nel realm probe.
- Discovery offline sulla candidata aggiornata: un GET, nessuna POST token e nessun retry al ritorno Online.
- Replay del refresh token consumato nel realm effimero: Keycloak ha risposto `invalid_grant`, `Maximum allowed refresh token reuse exceeded` (status HTTP non riferito).
- Sospensione/ripresa con esito atteso; patch temporanea rimossa e realm effimero cancellato.
- Nessun token, cookie, payload o HAR conservato. Il realm persistente `axon` non è stato modificato.

## Limite da gestire in T02.4 prima di attivare

Letture concorrenti di `getAccessToken()` alla soglia possono ricevere stringa vuota durante il rinnovo, in modalità fail-closed. L'interceptor/consumer API deve trattare il token assente senza inviare token vecchi, creare loop o causare logout impropri prima dell'attivazione.

## Storico

Gli handover intermedi e i patch temporanei F3-T02.3 sono stati rimossi da `docs/handover` dopo la consolidazione. Il razionale, gli errori scoperti, le decisioni e la cronologia di verifica restano in [`docs/progettazione/F3-T02-3-review-candidata.md`](../../progettazione/F3-T02-3-review-candidata.md) e nel [piano F3](../../sprints/fondazioni/sprint-F3-sicurezza-oidc-autorizzazione.md). Le prove precedenti T02.2 storage rimangono in [`F3-T02-verifica-storage.md`](../F3-T02-verifica-storage.md).
