# F3-T02.3 — caratterizzazione della scadenza

Patch di soli test basato su `axon-web` `6957bed7a92865cf1f6f1a3dc6943f8fe5e5a620`. Non attiva refresh o modifica il servizio; non usare la scadenza interna come API pubblica.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-3-scadenza/scadenza.patch
git apply ../docs/handover/F3-T02-3-scadenza/scadenza.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi in caso di conflitti o se il controllo fallisce. Copia isolata: 71
test Angular, 3 test del confine, lint e due build verdi. Nessuna dipendenza
aggiunta. I test verdi caratterizzano comportamenti della libreria, non
approvano la gestione della scadenza.

## Risultato

Con libreria/adapter reali, callback firmato e endpoint HTTP fittizio:

- `getAuthenticationResult()` espone `expires_in` del risultato corrente.
  Con refresh fittizio che restituisce `expires_in: 60`, il campo interno
  `access_token_expires_at` risulta aggiornato circa 60 secondi dopo la
  risposta; il test controlla un intervallo che include l'arrotondamento a
  secondi della libreria. Il campo interno non è un contratto pubblico.
- Se nel refresh fittizio `expires_in` manca, la chiamata di refresh risulta
  autenticata ma il campo di scadenza interna rimane quello precedente.
  Questo è un risultato specifico della versione 22.0.3 e del caso simulato;
  **non dimostra che la durata del nuovo token sia quella precedente**.

L'oggetto restituito da `getAuthenticationResult()` può contenere token: non
loggarlo, persisterlo o esporlo ai consumer. La durata è relativa, non una
scadenza assoluta pubblica; bisogna ancora definire un riferimento temporale
prudente e gestire clock, sospensione e risposte mancanti/malformate.

La proposta per il futuro coordinatore è richiedere una durata valida e
strettamente positiva per ogni risultato di login/rinnovo, fallendo chiuso con
nuovo login se non è disponibile. Questo aggiungerebbe un requisito di prodotto
rispetto a provider che omettono la durata: è da concordare prima di applicarlo.
Sono necessarie prove con la risposta effettiva di Keycloak, senza condividere
payload. F3-T02.3 resta aperto e il deploy bloccato.
