# F3-T02.2 — prototipo fail-closed NON APPROVATO

Questa è una registrazione dell'esperimento, **non applicare il patch** a
`axon-web` né usarlo in produzione. Base frontend:
`d090290068e0a87d6b4cc0abff04df7ff6218a8a`. La sperimentazione è stata fatta
su una copia isolata. Il patch è conservato per revisione, non è la soluzione.

## Prova e risultato

Un primo tentativo espone uno stato applicativo separato, revoca il risultato
di letture token pendenti e mette l'adapter in quarantena quando il servizio
rileva un errore: cancella i dati in memoria, fa apparire vuote le letture e
scarta le scritture successive. In particolare lo stato grezzo della libreria
può ancora risultare autenticato. Il codice applicativo che accedesse
all'istanza OIDC direttamente aggirerebbe la facciata.

Un prototipo precedente che lanciava un'eccezione su ogni scrittura dopo la
quarantena ha provocato eccezioni asincrone ripetute nel timer della libreria;
è stato scartato. La variante registrata qui invece **scarta silenziosamente**
le scritture dopo quarantena: questo comportamento può mascherare errori e
va valutato, non è approvato come API di sicurezza.

Sulla copia isolata, con Node 22.22.3, `npm test -- --watch=false` ha riportato
43 test superati, `npm run lint`, `npm run build` e build integrated sono
passati. Negli scenari simulati, dopo l'errore di pulizia lo stato applicativo
resta falso, il metodo controllato non restituisce token e non è stata osservata
una nuova richiesta di refresh durante 3,5 secondi. Il test con timer usa
attese reali e può essere sensibile al carico. Gli altri test rimasti verdi
caratterizzano ancora lo stato grezzo della libreria, non la sicurezza completa.

## Blocchi prima di adottare qualsiasi correzione

- Gli errori asincroni di `authorize()` e gli errori storage in altri punti
  non sono ancora tutti rilevati né portano necessariamente in quarantena.
- Non è dimostrato l'arresto o l'annullamento di richieste già in corso, né la
  mancata emissione di token durante una corsa con callback/login concorrenti.
- Nessun guard o interceptor è collegato alla facciata; occorre impedire o
  rilevare l'uso diretto delle API OIDC e testare tutte le chiamate autenticate.
- Manca una prova completa del refresh normale dopo login valido, della perdita
  di autenticazione e del recupero dopo refresh/errori; non è dimostrata la
  sicurezza nel tempo oltre la finestra di osservazione del test.
- Lo storage temporaneo potrebbe restare se il browser rifiuta la rimozione;
  vanno testati riavvio, sessione abbandonata e più schede. Non c'è fallback su
  `localStorage`.
- Restano le prove browser con Keycloak reale e verifica di assenza di token
  persistiti nei flussi aggiornati.

F3-T02.2 rimane aperto. La modalità OIDC candidata in `axon-web` non è pronta
per deploy.
