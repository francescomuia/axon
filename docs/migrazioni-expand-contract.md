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

## Esempio 1 — rinomina di una colonna

Esempio **illustrativo**, non parte dei changelog applicativi: si suppone che
`catalog.documento` esista già e che `old_name` sia un campo di testo. I nomi
non definiscono un modello di dominio. Prima di riutilizzare l'esempio,
verificarne tipo, vincoli, privilegi e comportamento nel proprio contesto.

### Release di expand

Nel file `v1.1.0/101-add-new-name.xml`, incluso dal changelog della release:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<databaseChangeLog xmlns="http://www.liquibase.org/xml/ns/dbchangelog"
                   xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                   xsi:schemaLocation="http://www.liquibase.org/xml/ns/dbchangelog http://www.liquibase.org/xml/ns/dbchangelog/dbchangelog-latest.xsd">
    <changeSet id="catalog-101-add-new-name" author="axon">
        <comment>Aggiunge il nuovo campo mantenendo quello precedente.</comment>
        <addColumn schemaName="catalog" tableName="documento">
            <column name="new_name" type="varchar(255)"/>
        </addColumn>
    </changeSet>
</databaseChangeLog>
```

La colonna è inizialmente nullable: non si impone un vincolo che impedisca a N
precedente di continuare a scrivere. Verificare se i grant esistenti sulla
tabella coprano la nuova colonna o servano grant specifici nel changeset.

Una possibile strategia applicativa è mantenere `old_name` come fonte durante
la coesistenza con i vecchi writer e far sì che la versione nuova aggiorni
entrambe le colonne atomicamente. Eseguire un backfill a batch, riprendibile e
idempotente, che confronti e riallinei i valori senza sovrascrivere aggiornamenti
concorrenti; progettare e testare transazioni e condizioni del caso concreto.
Dopo la dismissione di **tutti** i vecchi writer, eseguire una sincronizzazione
finale e verificare la coerenza. Il backfill non è incorporato come operazione
massiva in questi changeset.

Prima del contract occorre anche distribuire e verificare una versione che legga
e scriva **solo** `new_name`; anche tutti i processi in background devono aver
smesso di usare `old_name`. Finché la versione che scrive entrambe le colonne è
attiva, eliminarla romperebbe le sue scritture. Questa transizione può richiedere
un ulteriore deploy oltre alle release di expand e contract.

### Release successiva di contract

Solo dopo le verifiche sopra, e dopo aver chiuso la finestra di ritorno alle
versioni che richiedono `old_name`, includere in una release successiva un file
separato, ad esempio `v1.2.0/102-drop-old-name.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<databaseChangeLog xmlns="http://www.liquibase.org/xml/ns/dbchangelog"
                   xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                   xsi:schemaLocation="http://www.liquibase.org/xml/ns/dbchangelog http://www.liquibase.org/xml/ns/dbchangelog/dbchangelog-latest.xsd">
    <changeSet id="catalog-102-drop-old-name" author="axon">
        <comment>Rimuove il vecchio campo dopo la verifica del rollout.</comment>
        <dropColumn schemaName="catalog" tableName="documento" columnName="old_name"/>
    </changeSet>
</databaseChangeLog>
```

Il numero di release è indicativo: il contract può richiedere più tempo e va
eseguito solo quando tutte le condizioni di compatibilità sono soddisfatte.

## Esempio 2 — indice concorrente su tabella esistente

Esempio illustrativo per `catalog.documento(updated_at)`, da inserire in un file
incluso dal changelog della release. Prima dell'uso concordare nome, tipo e
utilità dell'indice con i DBA:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<databaseChangeLog xmlns="http://www.liquibase.org/xml/ns/dbchangelog"
                   xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                   xsi:schemaLocation="http://www.liquibase.org/xml/ns/dbchangelog http://www.liquibase.org/xml/ns/dbchangelog/dbchangelog-latest.xsd">
    <changeSet id="catalog-103-index-documento-updated" author="axon"
               runInTransaction="false">
        <comment>Crea l'indice concorrente su una tabella esistente.</comment>
        <sql splitStatements="false">CREATE INDEX CONCURRENTLY idx_documento_updated_at ON catalog.documento (updated_at)</sql>
    </changeSet>
</databaseChangeLog>
```

Tenere questa operazione isolata nel proprio changeset non transazionale: un
fallimento può lasciare effetti parziali. Controllare con i DBA stato e validità
dell'indice e la registrazione Liquibase prima di decidere come rimuovere o
riparare l'eventuale indice invalido e riprovare. Non usare `IF NOT EXISTS` come
prova di validità.

Gli esempi devono essere validati con la versione Liquibase e PostgreSQL del
progetto prima del riutilizzo; non sostituiscono test di rollout e migrazione.

## Errore e recupero

Un errore di migrazione non deve essere nascosto: con migrazione obbligatoria
all'avvio il servizio non deve risultare pronto. **Non eseguire rollback
Liquibase automatici.**

Segnalare l'errore al **DBA/on-call** attraverso il canale operativo concordato,
coinvolgendo i sistemisti quando necessario. Fornire servizio, ambiente,
changeset interessato e log pertinenti, senza condividere credenziali o altri
segreti. Il recapito effettivo e la procedura di escalation devono essere
confermati dai responsabili operativi; non sono definiti da questo documento.

Il recupero va coordinato con i DBA: secondo la valutazione del caso può
richiedere una nuova migrazione correttiva oppure un backup/restore a loro
carico. Non assumere che un restore sia immediato o senza perdita di dati;
RPO/RTO, prove di ripristino e procedure operative restano da confermare come
descritto nel [modello fisico](db-modello-fisico.md). Non rimuovere lock o
modificare i registri Liquibase senza aver verificato che non vi siano
migrazioni attive e senza coordinarsi con i DBA.

### Lock Liquibase rimasto occupato

Se un lock resta occupato dopo un errore o un'interruzione:

1. Identificare servizio, ambiente, database, schema e tabella di lock Liquibase
   effettivi; esaminare stato del lock e log senza esporre credenziali.
2. Coinvolgere il DBA/on-call. Verificare che **nessuna migrazione sia attiva**
   su alcuna replica o processo e coordinare la sospensione di nuovi avvii o
   migrazioni prima di intervenire.
3. Solo dopo la verifica, il DBA o un operatore autorizzato concorda e applica
   lo sblocco: ad esempio `liquibase release-locks` con configurazione,
   credenziali e schema corretti, oppure un intervento manuale motivato e
   autorizzato secondo la procedura DBA. Il comando richiede un'installazione
   Liquibase e una configurazione adatte: non è fornito automaticamente da
   questa guida.
4. Verificare che il lock risulti rilasciato, esaminare lo stato del changelog
   e concordare il successivo tentativo di migrazione. Registrare l'intervento;
   non alterare la cronologia per forzare il risultato.

Questa è una guida di coordinamento, non un runbook operativo approvato: canale,
responsabilità e dettagli di intervento restano da definire con DBA e sistemisti.

## Attività successive

La [checklist di review nel README](../README.md#review-delle-migrazioni-database)
recepisce le regole di **F2-T04.3**. I recapiti e le procedure operative di
escalation e ripristino restano da concordare con DBA e sistemisti.
