# Bootstrap manuale dell'ambiente applicativo

Questa checklist guida il primo deploy manuale dei tre backend. È una guida di
coordinamento, non un runbook operativo approvato: comandi Kubernetes, endpoint,
accessi e responsabilità specifici dell'ambiente devono essere concordati tra
DBA, sistemisti e team applicativo. Nomi e canali sono definiti nella procedura
operativa dell'ambiente. Non riportare credenziali o valori dei Secret nei verbali.

Riferimenti: [modello fisico](db-modello-fisico.md), [migrazioni
expand/contract](migrazioni-expand-contract.md) e `scripts/dev-smoke.sh` per lo
smoke locale. Le verifiche seguenti non dichiarano già collaudati i grant, gli
schemi o i Secret dell'ambiente applicativo.

## 1. Preparazione database e accessi

- [ ] Concordare ambiente, finestra di intervento, responsabili e canale di
  escalation con DBA e sistemisti; verificare prerequisiti di connettività e
  disponibilità del database.
- [ ] I DBA predispongono database, schemi e utenze secondo il modello fisico:
  `catalog` (`ctla`/`ctlu`), `release` (`rlsa`/`rlsu`) e `integrations`
  (`itga`/`itgu`), rispettivamente identità di migrazione e applicativa.
- [ ] Verificare che le identità applicative non abbiano DDL o accesso agli
  schemi altrui, che l'identità di migrazione disponga dei privilegi necessari e
  che search path e grant sugli oggetti siano corretti. Le verifiche puntuali e
  il relativo script di sola lettura sono oggetto di **F2-T07.2**.
- [ ] Con i sistemisti verificare che credenziali applicative e di migrazione
  provengano da **due Secret Kubernetes distinti**, correttamente associati ai
  servizi; verificare anche URL JDBC e configurazione dello schema senza
  pubblicare i valori riservati.
- [ ] Concordare chi applica la baseline: DBA oppure servizio delegato; evitare
  esecuzioni non coordinate. Verificare che il database sia quello previsto e
  che l'identità Liquibase sia distinta da quella applicativa.

## 2. Migrazioni e avvio dei servizi

- [ ] Prima del deploy revisionare i changelog secondo le regole
  [expand/contract](migrazioni-expand-contract.md) e la checklist del
  [README](../README.md#review-delle-migrazioni-database); verificare la
  compatibilità durante la coesistenza delle versioni.
- [ ] Secondo la scelta concordata, avviare manualmente i servizi con
  `quarkus.liquibase.migrate-at-start=true`: ciascun servizio applica il proprio
  changelog all'avvio e Liquibase coordina gli avvii concorrenti tramite lock.
  Verificare configurazione effettiva e permessi nell'ambiente.
- [ ] Se i DBA hanno già applicato la baseline, verificare che i servizi usino
  la stessa cronologia Liquibase prevista e non tentino di riapplicarla.
- [ ] Se i sistemisti richiedono invece un job manuale di migrazione, concordare
  prima procedura, responsabilità e configurazione di avvio; **nessun job è
  attualmente descritto o fornito da questa checklist**.
- [ ] Controllare log ed esito delle migrazioni e il rilascio del lock. In caso
  di errore non effettuare rollback automatici: seguire la sezione errore e
  recupero del documento sulle migrazioni e coinvolgere DBA/on-call.

## 3. Health e readiness

- [ ] Verificare per ciascun servizio health e readiness tramite gli endpoint e
  il percorso di accesso concordati per l'ambiente; attendere che risultino
  verdi prima di proseguire.
- [ ] Se il database è indisponibile e la migrazione è obbligatoria all'avvio,
  lo startup può fallire: segnalare l'errore e non considerare il servizio
  pronto. Non assumere che sia disponibile una readiness HTTP `503`.

## 4. Smoke applicativo

- [ ] Concordare con i responsabili endpoint e accessi consentiti nell'ambiente;
  eseguire uno smoke manuale minimo, verificando la readiness dei tre servizi e
  registrando gli esiti senza segreti. Ulteriori controlli applicativi potranno
  essere definiti quando saranno disponibili funzionalità di dominio.
- [ ] Usare `scripts/dev-smoke.sh` come riferimento per la prova locale F1-T08,
  **non** come script già pronto per Kubernetes o ambienti condivisi: avvia e
  arresta processi locali e usa endpoint locali.
- [ ] In caso di esito negativo, interrompere la procedura e coinvolgere i
  responsabili; registrare servizio e controlli falliti.

## Decisioni e verifiche aperte

- Confermare con DBA/sistemisti responsabilità operative, canali di escalation,
  Secret, grant, schemi, accessi ed endpoint nell'ambiente reale.
- Concordare endpoint e accessi per lo smoke minimo; definire eventuali controlli
  aggiuntivi quando saranno disponibili funzionalità di dominio.
- Confermare la scelta delle migrazioni all'avvio e la relativa registrazione
  progettuale in **F2-T07.3**; un eventuale job separato richiede una decisione
  e una procedura dedicate.
- RPO/RTO, test di restore e procedure operative restano da concordare come
  indicato nel modello fisico; questa checklist non li approva né li sostituisce.
