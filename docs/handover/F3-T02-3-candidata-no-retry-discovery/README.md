# Candidata no-retry: discovery durante rinnovo

Base `axon-web` `97b238f8685603e72e6f1dc75abd6c267528cb38`.

## Finding e correzione

La prova browser dell'utente in modalità Offline ha mostrato tre GET a
`/.well-known/openid-configuration` e nessuna POST al token endpoint. Review
bundle OIDC 22.0.3: `forceRefreshSession()` richiama la discovery prima del
refresh; `getWellKnownDocument()` usa `retry(2)`. Quindi un fallimento discovery
causava ancora due retry automatici, non coperti dal precedente gate che
intercettava solo `grant_type=refresh_token`.

La candidata estende il gate per bloccare retry GET della discovery dopo il
primo errore, oltre al retry POST refresh già bloccato. L'errore della discovery
nega il rinnovo; dopo nuovo login esplicito il gate è resettato. Il matcher
copre il default `/.well-known/openid-configuration`; custom suffix futuri
richiedono review. Nessun retry endpoint discovery dopo errore nella stessa
istanza prima di nuovo login.

## Verifica eseguita sulla copia isolata

- Test con libreria OIDC reale: discovery riesce al bootstrap, fallisce sul
  refresh; il test conferma un solo GET discovery nel refresh e intercetta i
  due retry interni prima che raggiungano il backend; nessuna POST refresh.
- 182 test Angular (18 file), 3 boundary, lint, build default e integrated
  verdi.
- `git apply --check` della patch codice sulla base esatta `97b238f` verde.

## Patch e probe browser temporaneo

`candidate.patch` contiene solo interceptor e test. Non abilita refresh.
`solo-prova-locale.patch` attiva invece `EXPERIMENTAL_REFRESH` esclusivamente
nel build integrated; applicarla solo dopo la patch candidata, non committarla
e rimuoverla prima di push/deploy.

Dopo test/build della candidata, per il probe si può usare Offline globale:
atteso un solo GET discovery durante il refresh, nessuna POST token e sessione
negata; al ritorno Online non deve ripartire automaticamente il flusso. Poi
prova selettiva (restare Online, bloccare solo il token endpoint): una sola POST
refresh osservata e nessuna seconda POST dopo almeno 10 s. Entrambe le prove
consumano una sessione di test; non modificare realm, non condividere HAR,
token, cookie o payload. Se l'esperimento non raggiunge la finestra refresh o
l'esito è ambiguo, interrompere.

Dopo il probe fermare il server, rimuovere solo la patch locale con `git apply
--reverse` sul relativo `solo-prova-locale.patch`, verificare diff, quindi
pushare codice/test della candidata se tutti i controlli passano. Questi test
non provano rotazione/rifiuto riuso server, revoca server, risposta tardiva
Keycloak, o comportamento in tutti i browser. Deploy ancora bloccato.

## Esito applicazione utente

L'utente riferisce di aver pushato la candidata discovery e che tutti i controlli
sono passati. Il superproject remoto punta `axon-web` a
`9677bad82902c8ca96d77c9a049bf30b68c071d4`. L'utente non ha fornito in questo
messaggio dettaglio numerico della suite né un esito esplicito del probe browser
con una sola GET discovery; non attribuire tale prova manuale come completata.
