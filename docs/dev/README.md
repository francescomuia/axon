# Realm Keycloak per sviluppo locale

`realm-axon.json` in questa directory è la **copia di riferimento** del realm
Keycloak di sviluppo. Le tre copie operative sono nei repository backend, in
`src/main/resources/dev/realm-axon.json`; ogni servizio mantiene il proprio
file per poter essere avviato anche da un clone autonomo. La configurazione
`quarkus.keycloak.devservices.realm-path=dev/realm-axon.json` continua a
riferirsi alla risorsa locale del servizio, non al file nell'ombrello.

Il realm contiene utenti e credenziali **fittizi, solo per sviluppo locale**.
Non riutilizzarli né promuovere questo realm in ambienti condivisi, collaudo o
produzione. Non inserire credenziali reali nei file o nei log.

## Aggiornamento e verifica delle copie

1. Aggiornare la copia di riferimento nell'ombrello e revisionare il contenuto,
   assicurandosi che credenziali e impostazioni restino adatte solo al locale.
2. Copiarla in ciascun backend da un checkout dell'ombrello con i tre submodule
   inizializzati:

   ```bash
   for service in axon-catalog axon-release axon-integrations; do
     cp docs/dev/realm-axon.json "$service/src/main/resources/dev/realm-axon.json"
   done
   ```

3. Verificare che siano identiche byte per byte:

   ```bash
   for service in axon-catalog axon-release axon-integrations; do
     cmp docs/dev/realm-axon.json "$service/src/main/resources/dev/realm-axon.json" || echo "Copia diversa o mancante: $service"
   done
   ```

4. Revisionare e pubblicare le modifiche nei singoli repository e aggiornare i
   gitlink nell'ombrello secondo il normale flusso del progetto. Un cambiamento
   del file non aggiorna automaticamente un realm già importato: pianificare
   la ricreazione del Dev Service e verificare l'importazione.

Questa è una verifica manuale, non un controllo automatico già attivo. La
configurazione e il contenuto richiesti per il realm sono trattati nei successivi
sotto-task F3-T01.2–T01.4.
