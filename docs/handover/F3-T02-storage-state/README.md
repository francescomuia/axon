# F3-T02.2 — test storage indisponibile e state errato

Patch di soli test basato su `axon-web` `46c6295fae7db1581b899ecc6c03e65d42e01d35`.
Usa il servizio e la libreria reali, backend fittizio e valori fittizi; non
cambia il comportamento applicativo né aggiunge dipendenze.

## Applicazione

Dopo l'aggiornamento dell'ombrello, in `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-storage-state/storage-state.patch
git apply ../docs/handover/F3-T02-storage-state/storage-state.patch
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o se ci sono modifiche locali in conflitto.
Sulla copia isolata: **58 test**, lint e build produzione e integrated verdi.

## Cosa verifica

- Callback con `state` diverso: non autenticato, nessuno scambio del codice,
  transazione e URL puliti.
- Fallimento di `sessionStorage.setItem` sulla chiave OIDC durante l'avvio
  login: discovery eseguita, scrittura effettivamente fallita, nessuna
  navigazione, quarantena e token negato. `localStorage` è invariato rispetto
  all'inizio della prova, quindi non viene usato come ripiego in questo caso.

Sono test d'integrazione in jsdom, non prove con browser o Keycloak veri. Non
coprono tutti gli errori storage, i cookie, schede multiple né richieste già
inviate. I test precedenti coprono anche `removeItem` fallito. Continuano a
servire prove negative browser, firma errata nell'integrazione, gestione di
storage indisponibile e schede multiple. Non condividere valori OIDC, token,
cookie, URL di callback o payload nei risultati.

F3-T02.2 rimane aperto; refresh automatico disabilitato e da riprogettare in
T02.3. Nessuna approvazione al deploy deriva da questi test.
