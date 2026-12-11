# Candidata: test end-to-end retry interno OIDC

Base `axon-web`: `42819ac6f7bc5bba4ba913de4ad3261280836dcc`.
Patch-only update a `new-oidc-flow.integration.spec.ts` e
`no-refresh-retry.interceptor.ts`; il gate rimane fail-closed e non abilita
refresh nel bootstrap applicativo.

## Correzione di copertura

La prova precedente mandava due POST direttamente al client HTTP, quindi non
esercitava il retry RxJS interno. Questa candidata usa la libreria OIDC reale,
completa il callback di test, poi invoca `forceRefreshSession`; il backend
restituisce un errore rete Angular realistico (`status: 0`, `ProgressEvent('error')`).
`refreshTokenRetryInSeconds` è impostato a zero per rendere deterministica e
rapida la prova del percorso `retryWhen`. L'interceptor registra un retry
rifiutato localmente; l'asserzione richiede esattamente un retry interno
intercettato e una sola chiamata di rete refresh (oltre al POST iniziale di
authorization code). Nessun refresh token reale è usato.

## Verifiche in sandbox sulla copia esatta della base

- 181 test Angular verdi (18 file).
- 3 test boundary verdi.
- lint verde.
- build default e `ng build --configuration integrated` verdi.
- `git apply --check` della patch sulla base `42819ac` verde.

Il test automatizza la simulazione con OIDC library reale e backend controllato,
non è prova browser/Keycloak né garanzia rispetto a future versioni della
libreria. La patch non attiva refresh nell'app, non dimostra rotazione/riuso,
sospensione/ripresa o revoca server. Tali punti restano aperti; deploy resta
bloccato.

## Risultati utente

L'utente ha applicato e pushato la patch su `axon-web` al commit
`97b238f8685603e72e6f1dc75abd6c267528cb38`, confermando 181 test Angular,
3 boundary, lint e build default/integrated verdi. La prova browser/Keycloak,
la rotazione/riuso e sospensione/ripresa restano fuori da questa verifica.
