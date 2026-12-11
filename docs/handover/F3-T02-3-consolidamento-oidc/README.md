# Candidato consolidamento OIDC

Base `axon-web` `9677bad82902c8ca96d77c9a049bf30b68c071d4`, validazione tecnica
F3-T02.3 completata. Questa patch consolida i nomi e rimuove il prototipo non
collegato `refresh-cycles`; non abilita il refresh.

## Modifiche

- `NewOidcFlowService` / `new-oidc-flow.*` → `OidcSessionService` /
  `oidc-session.*`; `new-oidc.config` → `oidc.config`.
- Il codice refresh collegato all'app (`refresh-integration`, coordinator,
  policy, timer, window, guard) passa da suffisso `.experimental` a nomi stabili;
  `IntegratedRefreshExperiment` → `RefreshSessionManager`.
- `EXPERIMENTAL_REFRESH` diventa `OIDC_REFRESH_ENABLED`, sempre `false` di
  default: è un release gate, non una modifica d'attivazione.
- Helpers usati esclusivamente dai test spostati in `auth/testing/` con nome
  `*.test-support`; il prototipo `refresh-cycles` non usato dal runtime e i suoi
  7 test duplicativi rimossi. Gli altri test di policy, timer, coordinator,
  storage, teardown, discovery e rotazione simulata restano.
- L'import boundary ESLint è aggiornato ai nomi nuovi. `angular-oauth2-oidc`
  non è presente nella dependency list già alla base; resta solo
  `angular-auth-oidc-client@22.0.3`.
- Documenti storici/handover non rimossi né riscritti; si riferiscono alle
  versioni storiche in modo intenzionale.

## Verifiche sulla copia isolata

- 175 test Angular, 17 file: verdi (7 test del prototipo non collegato rimossi).
- 3 boundary test verdi; lint verde.
- build default e `ng build --configuration integrated` verdi.
- `git diff --check` e `git apply --check` sulla base esatta verdi.
- Ricerca sorgenti: nessun nome `NewOidc*`, `new-oidc-*`, `.experimental`,
  `EXPERIMENTAL_REFRESH` o `refresh-cycles` rimasto nel runtime/test target.

La patch cambia nomi/import e rimuove il codice isolato, ma non cambia la
semantica del refresh, non modifica la configurazione Keycloak e non abilita il
refresh. L'attivazione fuori dai test richiede comunque il gate di rilascio.

## Applicazione

Da `axon-web` alla base indicata:

```bash
git apply --check ../docs/handover/F3-T02-3-consolidamento-oidc/candidato.patch
git apply ../docs/handover/F3-T02-3-consolidamento-oidc/candidato.patch
npm test -- --watch=false
npm run test:oidc-boundary
npm run lint
npm run build
npx ng build --configuration integrated
```

## Correzione patch distribuita inizialmente

La prima copia di `candidato.patch` ometteva le eliminazioni dei vecchi file
perché le cancellazioni erano staged separatamente nel git diff locale. Il
risultato poteva lasciare versioni nuove e vecchie affiancate (duplicando test)
e far fallire lint sugli import OIDC nei vecchi file. La patch `candidato.patch`
ora è stata rigenerata includendo sia aggiunte/modifiche sia eliminazioni; il
controllo `git apply --check` sulla base `9677bad` passa.

Per chi ha già applicato la versione incompleta e vede vecchi file duplicati,
`correzione-applicazione-parziale.patch` contiene **solo le eliminazioni mancanti**.
Dalla root di `axon-web`, controllare e applicare:

```bash
git apply --check ../docs/handover/F3-T02-3-consolidamento-oidc/correzione-applicazione-parziale.patch
git apply ../docs/handover/F3-T02-3-consolidamento-oidc/correzione-applicazione-parziale.patch
```

Poi rieseguire tutti i comandi di verifica sopra. Non pushare se il boundary test
o il lint fallisce; la patch completa corretta deve rimuovere ogni file vecchio.

## Esito utente della correzione

L'utente ha applicato `correzione-applicazione-parziale.patch`, pushato
`axon-web` al commit `44e3743f11ea9460b8267fadb8ae31d661ca1593` e confermato:
175 test Angular, 3 boundary, lint, build default e build integrated verdi.
Il superproject remoto ora punta a quel commit. La duplicazione della prima
applicazione è stata risolta rimuovendo i vecchi file.
