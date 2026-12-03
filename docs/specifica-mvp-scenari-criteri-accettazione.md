# Specifica MVP: scenari d'uso e criteri di accettazione

**Stato:** bozza da validare sul pilota Tutor

**Documenti collegati:** [Analisi gestione ciclo di vita delle macro-applicazioni](analisi-gestione-ciclo-vita-macro-applicazioni.md), [analisi preliminare costruzione Axon](analisi-preliminare-costruzione-axon.md), [inventario iniziale Tutor](tutor-inventario-iniziale.md)

## 1. Scopo

Tradurre l'analisi in scenari verificabili e in criteri di accettazione per il primo MVP. Il perimetro iniziale usa la macro-applicazione **Tutor**. Repository, tag e JQL sono stati forniti dall'utente e tag/JQL sono stati da lui verificati; l'inventario conserva questi dati. Le integrazioni live GitLab/Jira dovranno comunque acquisire/verificare i dati nei rispettivi flussi applicativi.

Componenti pilota indicati:

- `tutor-anagrafiche`
- `tutor-infrazioni`
- `tutor-portali`
- `admin-tutor`
- `admin-ps`

## 2. Attori e regole già condivise

- **Developer:** può creare una macro-applicazione e diventarne automaticamente membro; per le macro-applicazioni a cui è associato consulta e gestisce catalogo, JQL e configurazione Jira, e può creare Release.
- **Team Leader:** opera come Developer e, in esclusiva, registra promozioni e completamento.
- **AXON_ADMIN:** assegna/revoca in Axon le associazioni utenti–macro-applicazioni e gestisce utenti/configurazione Axon; non riceve implicitamente permessi di Team Leader né accesso al catalogo senza associazione esplicita come Developer/Team Leader.
- **Amministratori Jira:** forniscono il token tecnico e la relativa data di scadenza per le query background.

Regole di dominio condivise per il pilota:

1. Le versioni dei componenti sono identificate dai tag GitLab, protetti e immutabili.
2. Una Release usa SemVer (`MAJOR.MINOR.PATCH`), scelto da chi la crea; la versione SemVer della Release è immutabile.
3. Una Release contiene lo snapshot completo dei componenti e dei relativi tag e può avere una Release di base esplicita.
4. La differenza tra Release è calcolata rispetto alla base selezionata, non automaticamente rispetto alla Release SemVer più recente.
5. La versione SemVer è immutabile. Release di base, componenti inclusi e tag sono modificabili solo finché la Release è `PIANIFICATO`; passando a `IN CORSO` o successivo, base e snapshot sono congelati. Le modifiche pre-avvio sono auditabili.
6. Le promozioni sono registrate manualmente dal Team Leader, senza allegare evidenze; per ogni Release ogni ambiente può essere registrato una sola volta.
7. Dopo la promozione al target, è il Team Leader a marcare esplicitamente la Release `COMPLETATO`.
8. Lo stato è uno solo per la Release: `PIANIFICATO`, `IN CORSO`, `COMPLETATO`.
9. Il target della Release è esplicito e può fermarsi a `TEST`; la produzione non è obbligatoria per completare una Release.
10. Una Release completata torna `IN CORSO` se viene aggiunto un nuovo ambiente target.
11. Il percorso usuale è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma il target può essere specifico per la Release.
12. Le query Jira foreground usano OAuth 2.0 3LO dell'utente attivo; gli API token personali sono solo fallback se 3LO non fosse utilizzabile. Le query background usano il token tecnico della macro-applicazione.
13. Dipendenze e ownership dei componenti sono escluse dal pilota Tutor.
14. Se l'integrazione GitLab non è disponibile, i tag possono essere inseriti manualmente anche per Release successive al bootstrap, marcando fonte, data e autore; non vanno presentati come verifica live.

## 3. Scenario A — Prima Release di Tutor

### Obiettivo

Creare la prima Release per Tutor, registrando una fotografia completa dei componenti e delle versioni, senza una Release di base precedente.

### Manifest iniziale selezionato

| Campo | Valore |
|---|---|
| Macro-applicazione | Tutor |
| Versione Release | `1.0.0` |
| Release di base | Nessuna (prima Release) |
| Target | `TEST` |
| Stato iniziale | `PIANIFICATO` |

| Componente | Tag selezionato |
|---|---|
| `tutor-anagrafiche` | `1.1` |
| `tutor-infrazioni` | `1.0` |
| `tutor-portali` | `1.12` |
| `admin-tutor` | `1.0.17` |
| `admin-ps` | `0.0.3` |

I tag del manifest sono stati verificati dall'utente; questa sessione non li ha interrogati direttamente nei repository GitLab.

### Flusso

1. Un Developer o Team Leader crea la Release `1.0.0` per Tutor.
2. La Release è la prima, quindi non ha una Release di base.
3. Il creatore inserisce lo snapshot completo con i tag indicati nel manifest iniziale.
4. Il target della Release è `TEST`.
5. La Release viene salvata in stato `PIANIFICATO`.
6. La piattaforma non avvia pipeline o deployment.

### Criteri di accettazione

- **A-01** — Il sistema accetta una versione valida nel formato SemVer e la associa alla macro-applicazione Tutor.
- **A-02** — La prima Release può essere creata senza Release di base.
- **A-03** — Il manifest include tutti i componenti configurati per Tutor e un tag per ciascuno.
- **A-04** — Quando GitLab è disponibile, i tag selezionabili corrispondono a tag presenti nel repository; il tool non crea né modifica tag. Se GitLab non è disponibile, è consentito inserire manualmente i tag per qualunque Release, registrando fonte `manuale`, data e autore e senza dichiarare una verifica live.
- **A-05** — Se manca un componente o il relativo tag nel manifest, il sistema segnala cosa manca e non consente di creare la Release finché lo snapshot non è completo.
- **A-06** — L'assenza di una Release di base è mostrata esplicitamente; il sistema non presenta un confronto come se esistesse una base.
- **A-07** — Alla creazione, lo stato è `PIANIFICATO` anche quando il target selezionato è `PRODUZIONE`.
- **A-08** — La creazione o la modifica della Release non avvia pipeline o deployment.
- **A-09** — La versione SemVer di una Release è univoca all'interno della macro-applicazione e non può essere modificata dopo la creazione.
- **A-10** — Finché la Release è `PIANIFICATO`, Developer/Team Leader autorizzati possono modificare base, componenti inclusi e tag; ogni modifica registra autore e timestamp. Da `IN CORSO` in poi base e snapshot sono bloccati.
- **A-11** — Dipendenze e ownership dei componenti non sono richieste nel pilota Tutor.
- **A-12** — Developer e Team Leader possono gestire catalogo, JQL e credenziali Jira solo per le macro-applicazioni a cui sono associati; solo Team Leader registra promozioni/completamento. `AXON_ADMIN` gestisce utenti/configurazione e assegna/revoca le associazioni utente–macro-app, senza permessi Team Leader impliciti.
- **A-13** — Le note descrittive della Release sono facoltative; possono essere modificate solo in `PIANIFICATO` e ogni modifica registra autore e timestamp.
- **A-14** — Un Developer o Team Leader abilitato può creare una macro-applicazione e viene associato automaticamente come primo membro; `AXON_ADMIN` può poi assegnare/revocare gli altri membri.

## 4. Scenario B — Bug fix indipendente con Release di base

### Obiettivo

Registrare un bug fix rilasciabile indipendentemente, mantenendo lo snapshot completo dei componenti e mettendo in evidenza il componente modificato.

### Esempio illustrativo

La Release di base `1.4.0` contiene i tag `T1` per `tutor-anagrafiche`, `T2` per `tutor-infrazioni` e gli altri tag del manifest. Una nuova Release, per esempio `1.4.1`, cambia il tag di `tutor-infrazioni` in `T2-fix`, mantenendo gli altri tag invariati.

I numeri e i tag dell'esempio sono segnaposto: chi crea la Release sceglie la versione effettiva e i tag presenti in GitLab.

### Flusso

1. Chi crea la Release seleziona esplicitamente la Release di base da cui deriva.
2. La nuova Release include tutti i componenti e i tag del manifest.
3. I componenti non modificati mantengono i tag della Release di base.
4. Il creatore sostituisce il tag del componente corretto e sceglie l'incremento SemVer appropriato.
5. La piattaforma mostra il confronto tra base e nuova Release, distinguendo componenti modificati e invariati.
6. Il Team Leader registra manualmente la promozione all'ambiente target. Il manifest completo descrive la composizione risultante; la differenza dalla base evidenzia il sottoinsieme da distribuire per il bug fix.

### Criteri di accettazione

- **B-01** — Il creatore può selezionare una Release di base della stessa macro-applicazione.
- **B-02** — Se esistono più Release, il confronto usa la base selezionata, non quella con il numero SemVer più alto o la più recente per data.
- **B-03** — Il manifest della nuova Release contiene tutti i componenti e tutti i tag, inclusi quelli invariati.
- **B-04** — Un componente è indicato come modificato quando il suo tag differisce da quello presente nella Release di base; se il tag coincide, è indicato come invariato.
- **B-05** — La vista di confronto mostra in modo riconoscibile il sottoinsieme di componenti modificati, utile per il rilascio indipendente.
- **B-06** — Il sistema non sceglie automaticamente l'incremento MAJOR/MINOR/PATCH: la versione è scelta dal creatore e deve rispettare il formato SemVer.
- **B-07** — La promozione non genera stati separati per ciascun componente; lo stato di ciclo di vita resta a livello Release.

## 5. Scenario C — Release completata su un target e poi estesa

### Obiettivo

Dimostrare che il completamento è relativo al target della Release e non richiede sempre la produzione.

### Flusso

1. Il creatore imposta `TEST` come target della Release.
2. La Release nasce `PIANIFICATO`.
3. Il percorso di promozione inizia e lo stato della Release passa a `IN CORSO`.
4. Dopo il rilascio, il Team Leader registra la promozione in `TEST`, senza allegare evidenze.
5. Raggiunto il target corrente, il Team Leader marca la Release `COMPLETATO`.
6. Successivamente il team aggiunge `PRODUZIONE` come ulteriore target della stessa Release.
7. La Release torna `IN CORSO`; dopo la promozione registrata in `PRODUZIONE`, può essere marcata nuovamente `COMPLETATO`.

### Criteri di accettazione

- **C-01** — Il target della Release può essere `TEST` senza includere `PRODUZIONE`.
- **C-02** — La Release non diventa `COMPLETATO` solo perché è stata creata con target `PRODUZIONE`.
- **C-03** — Solo un Team Leader può registrare una promozione; un Developer non autorizzato non può eseguire questa azione.
- **C-04** — La registrazione della promozione richiede almeno Release e ambiente; l'identità dell'utente e il timestamp sono registrati automaticamente. Una Release può avere al massimo una registrazione per ciascun ambiente.
- **C-05** — Non è richiesta una prova allegata, un link alla pipeline o un'evidenza esterna.
- **C-06** — Lo stato `COMPLETATO` può essere raggiunto con azione esplicita del Team Leader solo dopo la promozione registrata al target della Release, anche se il target è `TEST`.
- **C-07** — Se si aggiunge un nuovo target a una Release `COMPLETATO`, lo stato torna `IN CORSO`.
- **C-08** — La promozione registrata compare nella cronologia della Release e non crea una nuova Release per cambiare ambiente; non è consentito registrare due volte la stessa Release nello stesso ambiente.
- **C-09** — L'ambiente associato a una promozione è selezionato tra quelli configurati per la macro-applicazione; l'ordine usuale è `SVILUPPO` → `TEST` → `PRODUZIONE` ed è solo informativo, senza imporre `PRODUZIONE` come target finale.
- **C-10** — Solo il Team Leader può marcare esplicitamente la Release `COMPLETATO`; la transizione non è automatica al momento della promozione.
- **C-11** — Se una Release completata riceve un nuovo target, viene registrato solo quel target; non è obbligatorio registrare ambienti intermedi.

## 6. Scenario D — Incident Jira e token

### Obiettivo

Collegare gli incident Jira ai componenti usando filtri JQL definiti nel catalogo e interrogare Jira con credenziali coerenti con il contesto foreground/background.

### Flusso componente/JQL

1. Chi registra un componente inserisce il filtro JQL che identifica gli incident rilevanti per quel componente.
2. La piattaforma valida il JQL tramite Jira Cloud API e segnala errori di sintassi o di autorizzazione.
3. La piattaforma legge almeno i campi Jira `component` e versione del componente e presenta il collegamento all'incident originale.

### Flusso token

- **Foreground:** durante l'uso dell'applicazione, la query usa OAuth 2.0 3LO dell'utente attivo e rispetta i suoi permessi. Gli API token personali sono fallback soltanto se OAuth 3LO non fosse utilizzabile.
- **Background:** la query usa il token tecnico associato alla macro-applicazione, fornito dagli amministratori Jira. Un utente autorizzato registra token e scadenza; il valore viene cifrato a livello applicativo e mascherato nella UI.
- **Scadenza:** sette giorni prima della scadenza del token tecnico, tutti gli utenti della macro-applicazione ricevono una notifica in-app; viene inviata anche via email solo a chi ha un indirizzo presente e verificato in Keycloak. Se manca o non è verificato, il mancato invio è registrato.

### Criteri di accettazione

- **D-01** — Ogni componente può avere un filtro JQL fornito dal suo registrante.
- **D-02** — Il sistema valida il JQL via API Jira prima di considerarlo attivo, usando il token tecnico della macro-applicazione (lo stesso contesto delle query background), e mostra un errore comprensibile se è invalido o non autorizzato.
- **D-03** — Le query foreground usano OAuth 2.0 3LO dell'utente attivo; i risultati non superano i permessi Jira di quell'utente.
- **D-04** — Le query background usano il token tecnico configurato per la macro-applicazione e possono accedere agli incident di tutti i suoi componenti.
- **D-05** — Il token tecnico non viene restituito in chiaro dopo il salvataggio e non viene scritto nei log; eventuali token OAuth refresh/API token fallback persistiti sono cifrati a livello applicativo e non sono esposti nei log.
- **D-06** — La data di scadenza del token tecnico è obbligatoria per attivare il reminder.
- **D-07** — Tutti gli utenti associati ricevono la notifica in-app nella data a sette giorni dalla scadenza; viene inviata anche via email solo agli utenti con indirizzo presente e verificato in Keycloak. Se l'indirizzo manca/non è verificato, la notifica in-app resta e il mancato invio email è auditato.
- **D-08** — Sostituendo token o data di scadenza, il reminder pianificato viene aggiornato e non vengono inviate notifiche duplicate riferite alla vecchia scadenza.
- **D-09** — Se Axon non riesce a risolvere l'elenco completo dei membri Keycloak, non invia notifiche parziali per quella macro-app; ritenta solo nella finestra della data prevista e, se non si risolve, registra il fallimento e richiede intervento.

## 7. Backlog MVP proposto

| ID | User story | Priorità |
|---|---|---|
| US-01 | Come Developer/Team Leader, voglio creare una macro-applicazione ed esserne associato automaticamente come primo membro, così da poter configurare componenti, repository e ambienti. | MVP |
| US-02 | Come creatore di Release, voglio assegnare una versione SemVer, scegliere una base e registrare lo snapshot completo dei tag, così da rendere riproducibile la composizione. | MVP |
| US-03 | Come membro del team, voglio vedere i componenti modificati rispetto alla base, così da capire rapidamente l'ambito della Release. | MVP |
| US-04 | Come Team Leader, voglio registrare promozioni e completamento sullo stato unico della Release, così da sapere dove è arrivata rispetto al target scelto. | MVP |
| US-05 | Come registrante di un componente, voglio associare e validare un filtro JQL, così da collegare gli incident corretti. | MVP |
| US-06 | Come utente, voglio collegare Jira tramite OAuth 2.0 3LO; come utente autorizzato, voglio registrare il token tecnico background fornito dagli amministratori Jira e la sua scadenza, così da interrogare Jira in entrambi i contesti rispettando i permessi. | MVP |
| US-07 | Come utente della macro-applicazione, voglio ricevere un promemoria in-app e via email sette giorni prima della scadenza del token background. | MVP |
| US-08 | Come creatore di una Release, voglio aggiungere note descrittive facoltative mentre la Release è `PIANIFICATO`, così da documentarne lo scopo senza alterare lo snapshot tecnico. | MVP |

## 8. Dati del pilota e verifiche

Sono stati forniti i repository, i tag e i filtri JQL dei cinque componenti Tutor. L'utente ha verificato i tag e i JQL; il dettaglio è nel [registro inventario Tutor](tutor-inventario-iniziale.md). Questa sessione non ha interrogato direttamente GitLab o Jira.

### 8.1 Dati confermati

- I tag disponibili riportati nell'inventario sono stati verificati dall'utente, incluso `1.0` per `tutor-infrazioni`.
- I cinque filtri JQL sono stati verificati dall'utente. L'applicazione dovrà comunque validarli via Jira Cloud API quando vengono inseriti o modificati.
- Il manifest iniziale selezionato è Release `1.0.0`, senza base, target `TEST`, con i tag indicati nel §3. Se l'integrazione GitLab non è ancora disponibile, è approvato il bootstrap manuale marcato con fonte, data e autore.

### 8.2 Dati/integrazioni ancora da configurare

- I percorsi dei repository sono stati forniti; l'integrazione GitLab dovrà leggere repository e tag correnti tramite le API/credenziali previste.
- Configurare l'elenco effettivo degli ambienti Tutor; il percorso usuale indicato è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma il target può variare per Release.
- Gli amministratori Jira devono fornire il token tecnico e la relativa scadenza, da inserire nella piattaforma tramite un canale sicuro. Il token non deve essere salvato nel repository.
- Configurare SMTP aziendale TLS/autenticato tramite il canale sicuro previsto e associare gli utenti Tutor alle notifiche in-app/email. La regola di reminder approvata è giornaliera, con finestra oraria configurabile e invio una sola volta nella data a sette giorni dalla scadenza.

## 9. Regole consolidate e confini del pilota

1. La Release di bug fix eredita dalla base i tag non modificati; la promozione registra la Release completa e il diff identifica il componente o i componenti da rilasciare.
2. La promozione in `TEST` può completare una Release se `TEST` è il suo target corrente, tramite azione esplicita del Team Leader dopo la registrazione della promozione.
3. Se una Release completata viene estesa a `PRODUZIONE`, torna `IN CORSO`.
4. Solo il Team Leader registra promozioni e marca esplicitamente il completamento; autore e timestamp sono registrati automaticamente. Per ogni Release è ammessa una sola promozione per ambiente.
5. Il token tecnico background è gestito per macro-applicazione e il reminder è inviato a tutti gli utenti associati.
6. Il JQL viene validato usando il token tecnico della macro-applicazione; le query foreground usano OAuth 2.0 3LO dell'utente attivo.
7. La versione SemVer è univoca e immutabile all'interno della macro-applicazione. Base, componenti e tag sono modificabili solo in stato `PIANIFICATO`, con audit; da `IN CORSO` in poi base e snapshot sono congelati.
8. Le note descrittive facoltative sono incluse nel pilota; sono modificabili solo mentre la Release è `PIANIFICATO` e ogni modifica è auditata.
