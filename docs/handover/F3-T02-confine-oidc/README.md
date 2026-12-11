# F3-T02.2 — confine lint per API OIDC grezze

Patch preparato su `axon-web` `19344881ce46081ad32b96f32bfad65a15607f7d`.
Aggiunge un controllo ESLint, senza modificare il comportamento runtime, per
limitare l'import diretto della libreria OIDC nel codice applicativo. I consumer
usano la facciata `NewOidcFlowService`, in particolare `getAccessToken()` per
il controllo prima dell'uso; `authenticated$` è solo informativa per la UI.

Il bootstrap, la configurazione, l'adapter di storage, l'implementazione della
facciata e i file `*.spec.ts` restano autorizzati. Sono verificati import ed
export statici, import dinamici e `require` con percorso letterale. Un test
Node dedicato controlla i divieti, le eccezioni e l'import della facciata.

## Applicazione

Dopo aver aggiornato l'ombrello, da `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-confine-oidc/confine-oidc.patch
git apply ../docs/handover/F3-T02-confine-oidc/confine-oidc.patch
npm run test:oidc-boundary
npm test -- --watch=false
npm run lint
npm run build
npx ng build --configuration integrated
```

Fermarsi se il controllo fallisce o ci sono modifiche in conflitto. Sulla copia
isolata sono passati 3 test del confine, 58 test Angular, lint e due build; un
file temporaneo con import diretto è stato respinto anche da `npm run lint`.
Nessuna nuova dipendenza. Il nuovo comando è separato da `npm test`: va incluso
esplicitamente nei controlli locali e, quando disponibile, in CI.

## Limiti

È una protezione statica contro errori accidentali, **non una sandbox né un
confine di sicurezza runtime**. Dipende dall'esecuzione del lint e può essere
aggirata, per esempio con percorsi calcolati, alias, modifiche alla regola o
all'interno dei file esclusi. Non impedisce l'uso dell'altra libreria OIDC
legacy ancora presente, né accessi indiretti arbitrari. Non verifica che i
consumer usino correttamente la facciata o che le richieste già inviate siano
revocate. Questi aspetti vanno considerati nello sviluppo di guard/interceptor.

Il refresh resta disattivato in attesa della riprogettazione T02.3; F3-T02.2
resta aperto e il deploy bloccato.
