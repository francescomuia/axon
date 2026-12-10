# Migrazioni PostgreSQL: expand/contract

## Scopo e ambito

Queste regole si applicano ai changelog Liquibase dei tre servizi Axon negli
ambienti applicativi. Ogni servizio mantiene il proprio schema e changelog,
usa l'identità di migrazione distinta e non modifica gli schemi altrui. Le
migrazioni sono previste all'avvio; il coordinamento tra repliche è affidato al
lock Liquibase. Grant e identità sono descritti nel
[modello fisico](db-modello-fisico.md).

L'obiettivo è consentire un rollout durante il quale versioni applicative
**N e N+1 possono essere contemporaneamente attive**, senza perdere dati o
interrompere le operazioni supportate. La compatibilità va verificata per ogni
modifica, anche in caso di ritorno alla versione precedente mentre questa è
ancora supportata.

## Regole vincolanti

1. **Compatibilità durante il rollout.** Ogni migrazione deve essere compatibile
   con N e N+1 mentre coesistono. Prima del deploy valutare letture, scritture,
   vincoli, grant e processi che accedono ai dati. Una modifica incompatibile non
   va applicata mentre esistono istanze che dipendono dalla struttura precedente.
2. **Expand prima di contract.** Per una rinomina, introdurre la nuova colonna o
   struttura senza eliminare quella esistente; rilasciare codice compatibile e
   predisporre la sincronizzazione dei dati. Solo in una release successiva,
   dopo aver verificato che nessuna istanza o processo supportato usi più la
   struttura precedente e che i dati siano coerenti, si può rimuoverla.
3. **Nessuna distruzione nello stesso deploy dell'introduzione.** `DROP` e
   `ALTER` distruttivi o incompatibili vanno in un **changeset separato**, in una
   release successiva, dopo la verifica delle dipendenze e della compatibilità.
   Un changeset separato ma eseguito nello stesso deploy non è sufficiente.
4. **Indici su tabelle esistenti.** Usare PostgreSQL `CREATE INDEX CONCURRENTLY`
   e un changeset Liquibase con `runInTransaction="false"`, perché l'operazione
   non può essere eseguita in un blocco transazionale. Pianificare con i DBA la
   gestione dei fallimenti: un indice non valido può rimanere presente e va
   verificato prima di riprovare; non considerare automaticamente riuscita la
   migrazione solo perché un indice con lo stesso nome esiste.
5. **Backfill:** eseguire il popolamento dei dati in batch limitati e idempotenti,
   riprendibili e monitorabili; non inserire un backfill massivo e bloccante in
   un unico changeset. Concordare con i DBA gestione del carico e avanzamento.
6. **Changelog immutabile.** Non modificare né spostare changeset già applicati;
   eventuali correzioni si aggiungono con nuovi changeset. Ogni oggetto creato
   deve ricevere i grant necessari all'identità applicativa secondo gli accordi
   DBA, senza concedere DDL all'utente applicativo.

## Rinomina: attenzione alle scritture concorrenti

Una possibile sequenza è: aggiungere la nuova struttura (**expand**), distribuire
codice compatibile, sincronizzare e verificare i dati, quindi rimuovere la
vecchia struttura in una release successiva (**contract**).

La sola doppia scrittura in N+1 **non è sufficiente** se N può ancora scrivere
solo nella vecchia colonna dopo il backfill: quelle modifiche potrebbero non
raggiungere la nuova. Per ogni migrazione definire e verificare una strategia
che mantenga coerenti anche le scritture delle vecchie istanze; in alternativa,
completare una sincronizzazione finale dopo che tutti i vecchi writer sono
stati dismessi e prima di affidarsi esclusivamente al nuovo campo. Verificare
inoltre l'eventuale compatibilità con un ritorno alla versione precedente prima
di autorizzare il contract.

## Errore e recupero

Un errore di migrazione non deve essere nascosto: con migrazione obbligatoria
all'avvio il servizio non deve risultare pronto. **Non eseguire rollback
Liquibase automatici.** Segnalare l'errore e coinvolgere DBA/sistemisti; il
recupero può richiedere la correzione con una nuova migrazione o backup/restore
in carico ai DBA, secondo la valutazione del caso. Non assumere che un restore
sia immediato o senza perdita di dati; RPO/RTO e procedure operative restano da
confermare come descritto nel modello fisico.

## Attività successive

Gli esempi Liquibase XML di rinomina e indice concorrente sono previsti in
**F2-T04.2**; la regola di review nel README in **F2-T04.3** e i dettagli di
escalation e ripristino in **F2-T04.4**. Non sono implementati da questo
documento.
