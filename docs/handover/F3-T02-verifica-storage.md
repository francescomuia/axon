# F3-T02.2 — riepilogo verifica storage OIDC

Riferimento frontend revisionato: `axon-web` `45d7b057c79611f8ea44e7c167402f757729443b`.
Questa è una registrazione delle prove riferite dall'utente e dei test
eseguiti: non è un'approvazione al deploy.

## Risultati

| Criterio | Evidenza e limiti |
| --- | --- |
| Login e token solo in memoria | L'utente ha confermato login integrato con Keycloak locale, assenza di token negli storage e cookie della SPA, URL pulito, perdita della sessione al reload e nuovo login riuscito. Non equivale a una verifica di tutti i browser. |
| Dati temporanei transazione | `SplitStore` persiste solo i campi previsti per la libreria fissata a 22.0.3; i test controllano l'assenza di token fittizi. Dipende dal formato serializzato interno della libreria. |
| Callback fallito e abbandono | Test con libreria reale e backend fittizio; l'utente ha confermato nel browser callback di errore e transazione abbandonata **simulati** con dati fittizi, URL/chiave ripuliti e stato non autenticato o errore. Non è una prova di abbandono effettivo nel provider. |
| Storage non disponibile | Test di `setItem`, `getItem` e `removeItem` in errore in casi specifici. L'utente ha confermato nel browser fallimento simulato della scrittura: niente navigazione, errore di avvio, niente chiavi in localStorage né dati sensibili in console; metodo ripristinato. Se anche la rimozione fallisce, non è garantita la cancellazione della chiave persistente. |
| Firma | Con JWKS sostituita localmente, l'utente conferma login rifiutato nel frontend e riuscito dopo ripristino. Il test automatizzato usa un ID token firmato fittizio e una chiave diversa. Non è una verifica esaustiva del protocollo. |
| Più schede | Due schede indipendenti e due login già avviati: l'utente conferma entrambe autenticate, pulizia di URL e chiavi, verifica sessione e richieste token osservate. La seconda è tornata automaticamente alla SPA dopo il login nella prima; causa non accertata. Non copre tutti i casi di duplicazione/concorrenza. |
| Accesso alle API | È presente un controllo ESLint per limitare import diretti della libreria ai file previsti. È un aiuto statico, non un confine runtime; i futuri consumer devono usare la facciata e verificare `getAccessToken()`. |
| Regressione | L'utente conferma 49 test Angular, 3 test del confine, lint e build produzione e integrated. Il vecchio codice e la dipendenza `angular-oauth2-oidc` sono stati rimossi; eventuali chiavi di transazione legacy nello storage non sono migrate o ripulite. |

## Decisione e dipendenze ancora aperte

La candidata usa `silentRenew: false`: la prova locale ha confermato che,
dopo la scadenza, la verifica non concede più il token e serve un nuovo login.
Non è stato approvato come comportamento definitivo. Refresh, rotazione e
relativi errori asincroni/revoca senza iframe richiedono riprogettazione e prove
in F3-T02.3; i risultati del PoC non sostituiscono quelli dell'integrazione.
L’utente ha accettato la conclusione della parte storage di T02.2 con questa
dipendenza esplicita da T02.3. Tale decisione non approva come definitivo il
comportamento senza refresh e non sblocca il deploy, che rimane bloccato fino
alla risoluzione dei requisiti residui.

L'istanza della libreria può emettere stato grezzo obsoleto dopo un errore di
pulizia; la facciata può negare il token, ma non revoca richieste già inviate.
Non assumere che i test dimostrino sicurezza completa o condizioni di produzione.
