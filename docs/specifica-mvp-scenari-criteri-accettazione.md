# Specifica MVP: scenari d'uso e criteri di accettazione

**Stato:** bozza da validare sul pilota Tutor

**Documento di riferimento:** [Analisi gestione ciclo di vita delle macro-applicazioni](analisi-gestione-ciclo-vita-macro-applicazioni.md)

## 1. Scopo

Tradurre l'analisi in scenari verificabili e in criteri di accettazione per il primo MVP. Il perimetro iniziale usa la macro-applicazione **Tutor** e non presuppone di conoscere repository, tag o filtri JQL reali: questi dati dovranno essere forniti durante la configurazione del pilota.

Componenti pilota indicati:

- `tutor-anagrafiche`
- `tutor-infrazioni`
- `tutor-portali`
- `admin-tutor`
- `admin-ps`

## 2. Attori e regole già condivise

- **Developer:** usa e configura i dati della macro-applicazione; può creare Release.
- **Team Leader:** può eseguire le operazioni previste e, in esclusiva, promuovere e registrare le promozioni.
- **Amministratori Jira:** forniscono il token tecnico e la relativa data di scadenza per le query background.
- **Creatore della macro-applicazione:** registra il token tecnico, la scadenza e il filtro JQL richiesto per ogni componente.

Regole di dominio considerate in questa bozza:

1. Le versioni dei componenti sono identificate dai tag GitLab, protetti e immutabili.
2. Una Release usa SemVer (`MAJOR.MINOR.PATCH`), scelto da chi la crea.
3. Una Release contiene lo snapshot completo dei tag di tutti i componenti e può avere una Release di base esplicita.
4. La differenza tra Release è calcolata rispetto alla base selezionata, non automaticamente rispetto alla Release SemVer più recente.
5. Le promozioni sono registrate manualmente dal Team Leader, senza allegare evidenze.
6. Lo stato è uno solo per la Release: `PIANIFICATO`, `IN CORSO`, `COMPLETATO`.
7. Il target della Release è esplicito e può fermarsi a `TEST`; la produzione non è obbligatoria per completare una Release.
8. Una Release completata torna `IN CORSO` se viene aggiunto un nuovo ambiente target.
9. Il percorso usuale è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma il target può essere specifico per la Release.
10. Le query Jira foreground usano il token dell'utente attivo. Le query background usano il token tecnico della macro-applicazione.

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

I tag sono stati scelti per il manifest, ma la loro presenza effettiva nei repository GitLab non è stata verificata.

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
- **A-04** — I tag selezionabili corrispondono a tag immutabili disponibili in GitLab; il tool non crea né modifica tag.
- **A-05** — Se manca un tag per un componente del manifest, il sistema segnala quali componenti mancano e non consente di creare la Release finché il manifest non è completo.
- **A-06** — L'assenza di una Release di base è mostrata esplicitamente; il sistema non presenta un confronto come se esistesse una base.
- **A-07** — Alla creazione, lo stato è `PIANIFICATO` anche quando il target selezionato è `PRODUZIONE`.
- **A-08** — La creazione o la modifica della Release non avvia pipeline o deployment.
- **A-09** — La versione SemVer di una Release è univoca all'interno della macro-applicazione.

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
- **C-04** — La registrazione della promozione richiede almeno Release e ambiente; l'identità dell'utente e il timestamp sono registrati automaticamente.
- **C-05** — Non è richiesta una prova allegata, un link alla pipeline o un'evidenza esterna.
- **C-06** — Lo stato `COMPLETATO` può essere raggiunto quando è raggiunto il target della Release, anche se il target è `TEST`.
- **C-07** — Se si aggiunge un nuovo target a una Release `COMPLETATO`, lo stato torna `IN CORSO`.
- **C-08** — Ogni promozione aggiunge un evento alla cronologia della Release e non crea una nuova Release solo per cambiare ambiente.
- **C-09** — L'ambiente associato a una promozione è selezionato tra quelli configurati per la macro-applicazione; l'ordine usuale è `SVILUPPO` → `TEST` → `PRODUZIONE`, senza imporre `PRODUZIONE` come target finale di ogni Release.

## 6. Scenario D — Incident Jira e token

### Obiettivo

Collegare gli incident Jira ai componenti usando filtri JQL definiti nel catalogo e interrogare Jira con credenziali coerenti con il contesto foreground/background.

### Flusso componente/JQL

1. Chi registra un componente inserisce il filtro JQL che identifica gli incident rilevanti per quel componente.
2. La piattaforma valida il JQL tramite Jira Cloud API e segnala errori di sintassi o di autorizzazione.
3. La piattaforma legge almeno i campi Jira `component` e versione del componente e presenta il collegamento all'incident originale.

### Flusso token

- **Foreground:** durante l'uso dell'applicazione, la query usa il token Jira Cloud dell'utente attivo e rispetta i suoi permessi.
- **Background:** la query usa il token tecnico associato alla macro-applicazione, fornito dagli amministratori Jira. Il creatore del macro-progetto registra token e scadenza; il valore viene cifrato e mascherato nella UI.
- **Scadenza:** sette giorni prima della scadenza, tutti gli utenti della macro-applicazione ricevono un reminder in-app e via email.

### Criteri di accettazione

- **D-01** — Ogni componente può avere un filtro JQL fornito dal suo registrante.
- **D-02** — Il sistema valida il JQL via API Jira prima di considerarlo attivo, usando il token tecnico della macro-applicazione (lo stesso contesto delle query background), e mostra un errore comprensibile se è invalido o non autorizzato.
- **D-03** — Le query foreground usano il token dell'utente che sta utilizzando l'applicazione; i risultati non superano i permessi Jira di quell'utente.
- **D-04** — Le query background usano il token tecnico configurato per la macro-applicazione e possono accedere agli incident di tutti i suoi componenti.
- **D-05** — Il token tecnico non viene restituito in chiaro dopo il salvataggio e non viene scritto nei log.
- **D-06** — La data di scadenza del token tecnico è obbligatoria per attivare il reminder.
- **D-07** — Tutti gli utenti associati alla macro-applicazione ricevono il reminder esattamente sette giorni prima della data di scadenza, sia in-app sia via email.
- **D-08** — Sostituendo token o data di scadenza, il reminder pianificato viene aggiornato e non vengono inviate notifiche duplicate riferite alla vecchia scadenza.

## 7. Backlog MVP proposto

| ID | User story | Priorità |
|---|---|---|
| US-01 | Come Developer/Team Leader, voglio creare e configurare una macro-applicazione con componenti, repository e ambienti, così da avere un catalogo affidabile. | MVP |
| US-02 | Come creatore di Release, voglio assegnare una versione SemVer, scegliere una base e registrare lo snapshot completo dei tag, così da rendere riproducibile la composizione. | MVP |
| US-03 | Come membro del team, voglio vedere i componenti modificati rispetto alla base, così da capire rapidamente l'ambito della Release. | MVP |
| US-04 | Come Team Leader, voglio registrare promozioni e completamento sullo stato unico della Release, così da sapere dove è arrivata rispetto al target scelto. | MVP |
| US-05 | Come registrante di un componente, voglio associare e validare un filtro JQL, così da collegare gli incident corretti. | MVP |
| US-06 | Come utente, voglio gestire il mio token foreground; come creatore della macro-applicazione, voglio registrare il token tecnico background fornito dagli amministratori Jira e la sua scadenza, così da interrogare Jira in entrambi i contesti. | MVP |
| US-07 | Come utente della macro-applicazione, voglio ricevere un promemoria in-app e via email sette giorni prima della scadenza del token background. | MVP |

## 8. Dati del pilota e aspetti ancora da raccogliere

Sono stati forniti repository, tag e filtri JQL dei cinque componenti Tutor. Il dettaglio è nel [registro inventario Tutor](tutor-inventario-iniziale.md). I dati sono riportati come ricevuti e **non sono ancora stati verificati interrogando GitLab o Jira**.

Restano da raccogliere/verificare:

- Per `tutor-infrazioni` è stato scelto il tag `1.0` per il manifest iniziale; va verificato che sia presente in GitLab. Se non è presente, va pubblicato tramite il processo GitLab esistente prima di creare la Release.
- Verificare che repository e tag elencati siano ancora corretti e presenti in GitLab; il tag è usato come stringa identificativa, non ordinato numericamente.
- Confermare con Jira Cloud che i cinque filtri JQL siano validi e restituiscano gli incident attesi.
- Configurare l'elenco effettivo degli ambienti Tutor; il percorso usuale indicato è `SVILUPPO` → `TEST` → `PRODUZIONE`, ma il target può variare per Release.
- Gli amministratori Jira devono fornire il token tecnico e la relativa scadenza, da inserire nella piattaforma tramite un canale sicuro. Il token non deve essere salvato nel repository.
- Definire l'integrazione email per i reminder e come associare tutti gli utenti Tutor alla notifica in-app/email.

## 9. Assunzioni da confermare nel walkthrough

1. Per `tutor-infrazioni` il tag scelto per la prima Release è `1.0`; va verificato che esista su GitLab e, in caso contrario, va creato tramite il processo GitLab prima di compilare lo snapshot.
2. La Release di bug fix eredita dalla base i tag non modificati; la promozione registra la Release completa e il diff identifica il componente o i componenti da rilasciare.
3. La promozione in `TEST` può completare una Release se `TEST` è il suo target corrente.
4. Se una Release completata viene estesa a `PRODUZIONE`, torna `IN CORSO`.
5. Il Team Leader è l'unico ruolo che può registrare una promozione; il sistema registra automaticamente autore e timestamp.
6. Il token tecnico background è gestito per macro-applicazione e il reminder è inviato a tutti gli utenti associati.
7. Il JQL viene validato usando il token tecnico della macro-applicazione; in questo modo la validazione usa lo stesso contesto delle query background.
8. In questa bozza il Team Leader aggiorna lo stato della Release quando registra una promozione; va confermato se anche altri ruoli possono cambiare lo stato senza promuovere.
9. La versione SemVer è univoca all'interno della macro-applicazione.
