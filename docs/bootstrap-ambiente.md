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
  che search path e grant sugli oggetti siano corretti. Eseguire e interpretare
  con i DBA il [report di verifica](#report-di-verifica-postgresql-f2-t072).
- [ ] Con i sistemisti verificare che credenziali applicative e di migrazione
  provengano da **due Secret Kubernetes distinti**, correttamente associati ai
  servizi; verificare anche URL JDBC e configurazione dello schema senza
  pubblicare i valori riservati.
- [ ] Concordare chi applica la baseline: DBA oppure servizio delegato; evitare
  esecuzioni non coordinate. Verificare che il database sia quello previsto e
  che l'identità Liquibase sia distinta da quella applicativa.

### Report di verifica PostgreSQL (F2-T07.2)

**Stato:** l'esecuzione e validazione dello script e la verifica effettiva di
naming, isolamento e privilegi con i DBA sono rinviate su decisione del team;
restano aperte prima del deploy nell'ambiente interessato. Lo script non è stato
ancora eseguito o approvato con i DBA.

Lo script [`scripts/verifica-privilegi-db.sql`](../scripts/verifica-privilegi-db.sql)
produce un report in una transazione di sola lettura; non modifica grant od
oggetti. Eseguirlo dalla root dell'ombrello con `psql`, collegandosi al database
applicativo concordato tramite configurazione di connessione già predisposta
con i DBA, senza inserire password nella riga di comando o nei log:

```bash
psql -X -v ON_ERROR_STOP=1 -f scripts/verifica-privilegi-db.sql
```

`psql` usa i parametri di connessione dell'ambiente o altri meccanismi
configurati separatamente. Verificare nel primo risultato che database e utente
siano quelli attesi; i DBA devono autorizzare l'accesso ai metadati necessari.
Eseguire solo sull'ambiente concordato, non sui Dev Services separati.

Con i DBA esaminare schemi e owner, ruoli e membership, configurazioni
`search_path`, privilegi effettivi su schemi, tabelle e sequenze. Per le utenze
applicative, `CREATE` sul proprio schema e privilegi su schemi altrui sono
segnali da approfondire; verificare anche eventuali privilegi sugli oggetti
altrui e che i grant sul proprio schema siano limitati al necessario. Assenza
di righe sugli oggetti può semplicemente significare che non ne esistono ancora.

Il report è **diagnostico, non un verdetto automatico né una verifica esaustiva**:
non verifica ad esempio privilegi a livello di colonna, funzioni, default
privileges, possibilità di `SET ROLE`, accessi tramite viste o funzioni, né
permessi DDL derivanti da ownership e ruoli indiretti su tutti gli oggetti.
Le membership elencate sono dirette; le funzioni PostgreSQL sui privilegi
riportano i privilegi effettivi per il ruolo, inclusi quelli applicabili da
`PUBLIC` e ruoli ereditati. Il `search_path` mostrato nella prima query è quello
della sessione di controllo: le impostazioni per ruolo/database non dimostrano
da sole quello effettivo in una connessione applicativa. Con i DBA verificare
questi aspetti, gli oggetti futuri e le autorizzazioni richieste per Liquibase;
segnalare eventuali anomalie senza correggerle con questo script. L'esito
positivo del comando indica solo che le query sono state eseguite, non che i
privilegi siano conformi.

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
