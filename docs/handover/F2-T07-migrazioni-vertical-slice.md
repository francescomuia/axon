# Handover: migrazioni per i vertical slice

Ogni servizio è responsabile del proprio schema e del proprio changelog
Liquibase. La baseline F2 non introduce tabelle di dominio: outbox, inbox,
audit, membership e altre strutture saranno introdotte nei vertical slice che
le richiedono, secondo le relative decisioni progettuali.

## Convenzione obbligatoria

Per **ogni nuova migrazione**, senza eccezioni:

1. Includere il changeset nel changelog del servizio proprietario, seguendo le
   convenzioni del relativo README DB. Non condividere changeset tra servizi e
   non modificare o spostare changeset già applicati.
2. Rendere la migrazione riconoscibile nella descrizione della PR e sottoporla
   esplicitamente alla [checklist di review](../../README.md#review-delle-migrazioni-database)
   e alle [regole expand/contract](../migrazioni-expand-contract.md), inclusi
   compatibilità, grant, eventuali backfill e indici concorrenti.
3. La PR **può contenere migrazione, codice applicativo e test direttamente
   collegati**. Una PR separata per la migrazione resta possibile quando utile,
   per esempio per modifiche rischiose; non è obbligatoria. In entrambi i casi
   documentare dipendenze e ordine dei deploy.
4. Pianificare expand e contract incompatibili in **deploy distinti**: la
   divisione in PR o changeset non garantisce, da sola, un rilascio sicuro. Il
   contract avviene solo dopo sincronizzazione e ritiro di tutti i consumer e
   writer della struttura precedente, secondo F2-T04.
5. Verificare i test pertinenti, la migrazione da zero e, quando applicabile,
   l'aggiornamento dalla versione precedente; la procedura manuale N→N+1 è
   descritta nel README DB di ciascun backend. Verificare che i grant necessari
   siano previsti nel changeset che crea gli oggetti, senza attribuire DDL alle
   identità applicative.

## Rilascio e recupero

Le migrazioni sono configurate all'avvio del servizio con identità separata;
coordinare il rilascio secondo la [checklist di bootstrap](../bootstrap-ambiente.md).
In caso di errore non eseguire rollback Liquibase automatici: seguire la nota
[errore e recupero](../migrazioni-expand-contract.md#errore-e-recupero) e
coinvolgere DBA/on-call. Le verifiche operative su grant, Secret, schemi e lock
nell'ambiente applicativo restano da completare con DBA e sistemisti.
