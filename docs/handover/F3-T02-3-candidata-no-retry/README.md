# Candidata sperimentale: blocco retry OIDC dopo errore rete

Base: `axon-web` `37aab49e3f838e4e3136a3a6c1975b5e9dc69651`.
La patch è destinata a review e test; non abilita il refresh e non è approvazione
di deploy.

## Motivo

La review del bundle `angular-auth-oidc-client` mostra che `refreshTokenRetryInSeconds`
è usato in un `retryWhen` interno per richieste token fallite per rete. La
candidata web non configurava questa proprietà, quindi la libreria usa il default
3 secondi e può ripetere un refresh dopo che la rete torna disponibile, in
contrasto con la policy approvata «nessun retry». La stessa implementazione di
retry è presente nel percorso di authorization-code.

## Modifica proposta

Interceptor HTTP funzionale rileva POST form `grant_type=refresh_token`; al primo
errore marca un gate in memoria. Un successivo tentativo interno è rifiutato
prima di arrivare al backend. Il gate si azzera solo su bootstrap/login esplicito.
È conservativo: qualsiasi errore del refresh chiude il gate per quella istanza;
non conserva o registra token. La libreria può attendere il timer interno prima
di ricevere il rifiuto locale, ma non deve inviare un secondo refresh HTTP.

## Verifiche eseguite sulla copia isolata

- 180 test Angular verdi (include test nuovo: una richiesta backend, retry
  successivo bloccato localmente).
- 3 test boundary verdi; lint verde.
- build default e `ng build --configuration integrated` verdi.
- Non eseguite prove browser/Keycloak con questa patch; la prova offline riferita
  dall'utente era sulla precedente candidata e non verifica questo gate.

## Limiti da chiudere in review

- Il test aggiunto caratterizza il gate/interceptor, non un’intera sequenza
  end-to-end col timer `retryWhen` della libreria. Aggiungere una prova realistica
  con retry configurato (timer controllato) e osservazione del backend prima di
  considerarla verificata.
- Ricontrollare l’integrazione su ogni aggiornamento della libreria OIDC e
  verificare tutti i percorsi di richiesta token. Il retry del code-flow rimane
  intenzionalmente non modificato da questo gate, che riconosce solo refresh.
- Sospensione/ripresa, errore/timeout browser e Keycloak, rotazione e riuso
  refresh-token restano da verificare. La prova di riuso è stata rinviata
  dall’utente.
- Il gate non revoca lato server né annulla richieste già inviate.

Non applicare per deploy senza review e prove complete; refresh resta disabilitato
fuori dai test e deploy bloccato.


## Risultati utente sulla patch corretta

L'utente ha applicato e pushato la patch completa (incluso il file interceptor) e
riporta: 180 test Angular verdi, 3 test boundary verdi, lint, build default e
build `integrated` verdi. Questo verifica la candidata sul suo checkout, ma il
test retry continua a esercitare il gate con richieste HTTP esplicite e non il
timer `retryWhen` reale della libreria; resta necessario il test end-to-end
controllato prima di considerare soddisfatta la policy no-retry.
