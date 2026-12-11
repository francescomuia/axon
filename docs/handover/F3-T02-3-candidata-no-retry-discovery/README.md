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
`9677bad82902c8ca96d77c9a049bf30b68c071d4`. L'esito browser dettagliato è
riportato nel consuntivo finale sotto.

## Prova Keycloak reale di rotazione/riuso (realm effimero)

La review del sorgente Keycloak `26.8.2` (`docs/toolchain.md`) conferma che
`RealmRepresentation` espone `revokeRefreshToken` e `refreshTokenMaxReuse`; il
provider OIDC valida il riuso solo quando `revokeRefreshToken` è true. Con false
non c'è il gate server-side di reuse descritto da `TokenManager` e
`AbstractRefreshTokenProvider`:
[TokenManager 26.8.2](https://github.com/keycloak/keycloak/blob/26.8.2/services/src/main/java/org/keycloak/protocol/oidc/TokenManager.java#L340),
[AbstractRefreshTokenProvider 26.8.2](https://github.com/keycloak/keycloak/blob/26.8.2/services/src/main/java/org/keycloak/protocol/oidc/refresh/AbstractRefreshTokenProvider.java#L298).
La configurazione attuale `Revoke Refresh Token: Disabled` non può dimostrare
che un token vecchio venga rifiutato. Non modificare il realm esistente.

Preparato un **realm separato e sacrificabile** `realm-axon-refresh-probe.json`
con lo stesso client pubblico/redirect locale, nessun utente o segreto M2M,
`accessTokenLifespan=120`, `revokeRefreshToken=true`, `refreshTokenMaxReuse=0`.
Importarlo nell'istanza Keycloak locale come realm nuovo tramite Admin Console;
creare lì un utente di test locale e password temporanea (non inviarla). Verificare
nella UI/export locale che il realm importato riporti entrambi i valori; se non
sono riconosciuti, fermarsi e non usare il realm `axon`.

Dopo l'import, patch temporanea `prova-rotazione-locale.patch` su `axon-web`
(già basata sul commit `9677bad`): sposta solo la configurazione integrated sul
realm effimero e abilita il coordinatore solo in integrated. Verificati
`git apply --check` e build integrated; non committare questa patch.
Avviare `npm run start:integrated` e fare login con l'utente del realm probe.

Per coprire entrambe le cose in un'unica sessione temporanea:

1. Prima del rinnovo, mettere il browser Offline. Alla soglia (~96s dall'inizio
del flow con token da 120s), atteso un solo GET discovery fallito, nessuna POST
al token endpoint e nessun nuovo tentativo al ritorno Online. La sessione SPA
si chiude in fail-closed.
2. Tornare Online, fare login di nuovo nel realm probe e attendere un refresh
automatico. In Network, verificare localmente status 200 e confrontare senza
copiare/esporre il refresh token ricevuto al login con quello della risposta di
refresh: atteso token nuovo/differente.
3. Prima di un successivo rinnovo, selezionare in Firefox Network la POST
refresh appena riuscita e usare **Edit and Resend** sulla stessa richiesta,
quindi inviarla una volta. È il vecchio token già consumato. Atteso `400` con
`invalid_grant` (Max Reuse 0); la sessione Keycloak di test può essere invalidata
intenzionalmente.

Non esportare HAR, non copiare request/response, non usare terminale o clipboard
per token. Se il browser non offre Edit and Resend, interrompere senza
improvvisare un secondo metodo.

Pulizia: fermare il server, rimuovere la patch temporanea con `git apply
--reverse` e cancellare **solo** il realm `axon-refresh-probe` dalla Admin
Console. Verificare che il realm `axon` originale sia rimasto inalterato. La
patch alternativa `solo-prova-locale.patch` abilita refresh nel realm `axon` e
serve solo per un probe isolato discovery; preferire il realm disposable per la
prova di chiusura completa.

La patch temporary e il JSON non modificano i file realm di riferimento. Il test
reale resta da eseguire dall'utente perché Keycloak locale non è raggiungibile
nella sandbox; il replay può invalidare la sessione del solo realm probe.

## Esito finale riferito dall'utente

L'utente conferma: il refresh riuscito ha restituito un refresh token diverso da
quello del login; il replay del token consumato ha restituito:

```json
{"error":"invalid_grant","error_description":"Maximum allowed refresh token reuse exceeded"}
```

Il codice HTTP non è stato fornito e nessun token è stato condiviso. Conferma
inoltre che il probe offline sulla candidata aggiornata ha avuto l'esito atteso
(un solo GET discovery, nessuna POST refresh e nessun retry dopo Online), che la
prova sospensione/ripresa è passata e che la patch temporanea e il realm
`axon-refresh-probe` sono stati rimossi. Il realm persistente `axon` non è stato
modificato.

Queste evidenze chiudono la validazione tecnica F3-T02.3 della candidata. Non
autorizzano da sole l'abilitazione del refresh fuori dai test o un deploy; resta
un gate di rilascio separato. La lettura concorrente del token durante refresh
rimane fail-closed (stringa vuota) come documentato nella review e va gestita
prima dell'integrazione HTTP consumer.
