# Inventario iniziale — macro-applicazione Tutor

**Fonte:** dati forniti dall'utente

**Stato di verifica:** non interrogati direttamente da GitLab o Jira; repository, tag e filtri sono riportati come ricevuti.

> I tag sono riportati come identificatori letterali, senza riordinarli né interpretarli come SemVer. Per i componenti con tag `1.0`, `1.11`, `1.2` ecc. l'ordine numerico/cronologico non va dedotto dall'ordinamento testuale.

## Componenti

### `tutor-anagrafiche`

- **Repository:** `git@tch-gitlab01.gruppo.autostrade.it:sistemi-tech/tutor/tutor-be/tutor-anagrafiche.git`
- **Tag forniti:** `1.0`, `1.1`, `1.11`, `1.2`, `1.3`, `1.6`, `1.7`
- **Filtro Jira (JQL):**

```jql
project = TUT
AND issuetype = Bug
AND "component[select list (cascading)]" IN cascadeOption(22677, 22678)
```

### `tutor-infrazioni`

- **Repository:** `git@tch-gitlab01.gruppo.autostrade.it:sistemi-tech/tutor/tutor-be/tutor-infrazioni.git`
- **Tag selezionato per il manifest iniziale:** `1.0` (indicato dall'utente). La presenza effettiva del tag nel repository GitLab non è ancora stata verificata; se non è presente, va creato con il flusso GitLab esistente.
- **Filtro Jira (JQL):**

```jql
project = TUT
AND issuetype = Bug
AND "component[select list (cascading)]" IN cascadeOption(22187, 22188)
```

> **Verifica necessaria prima della prima Release:** `1.0` è il tag scelto per `tutor-infrazioni`. Lo snapshot completo può essere creato quando il tag risulta presente in GitLab; se non è ancora stato pubblicato, va creato con il processo GitLab esistente.

### `tutor-portali`

- **Repository:** `git@tch-gitlab01.gruppo.autostrade.it:sistemi-tech/tutor/tutor-be/tutor-portali.git`
- **Tag forniti:**

```text
1.11, 1.12, 1.13, 1.15, 1.16, 1.17, 1.18, 1.19, 1.2, 1.20, 1.21, 1.22, 1.23,
1.25, 1.26, 1.28, 1.29, 1.3, 1.31, 1.33, 1.35, 1.36, 1.37, 1.39, 1.4,
1.40, 1.41, 1.42, 1.43, 1.44, 1.45, 1.46, 1.47, 1.48, 1.49, 1.5, 1.50,
1.53, 1.54, 1.55, 1.56, 1.58, 1.6, 1.66, 1.7, 1.70, 1.73, 1.75, 1.76,
1.77, 1.8, 1.9
```

- **Filtro Jira (JQL):**

```jql
project = TUT
AND issuetype = Bug
AND "component[select list (cascading)]" IN cascadeOption(22178, 22179)
```

### `admin-tutor`

- **Repository:** `git@tch-gitlab01.gruppo.autostrade.it:sistemi-tech/tutor/tutor-gui/admintutor.git`
- **Tag forniti:**

```text
0.0.0,
1.0.0, 1.0.1, 1.0.10, 1.0.11, 1.0.12, 1.0.13, 1.0.14, 1.0.15, 1.0.16,
1.0.17, 1.0.18, 1.0.19, 1.0.2, 1.0.20, 1.0.21, 1.0.22, 1.0.23, 1.0.24,
1.0.25, 1.0.26, 1.0.27, 1.0.28, 1.0.29, 1.0.3, 1.0.30, 1.0.31, 1.0.32,
1.0.33, 1.0.34, 1.0.35, 1.0.36, 1.0.37, 1.0.38, 1.0.39, 1.0.4, 1.0.40,
1.0.41, 1.0.43, 1.0.44, 1.0.45, 1.0.46, 1.0.47, 1.0.48, 1.0.49, 1.0.5,
1.0.50, 1.0.51, 1.0.52, 1.0.53, 1.0.54, 1.0.55, 1.0.56, 1.0.57, 1.0.58,
1.0.59, 1.0.6, 1.0.60, 1.0.61, 1.0.62, 1.0.63, 1.0.64, 1.0.65, 1.0.66,
1.0.67, 1.0.68, 1.0.69, 1.0.70, 1.0.71, 1.0.72, 1.0.73, 1.0.74, 1.0.75,
1.0.76, 1.0.77, 1.0.78, 1.0.79, 1.0.8, 1.0.80, 1.0.81, 1.0.82, 1.0.83,
1.0.84, 1.0.85, 1.0.86, 1.0.87, 1.0.88, 1.0.89, 1.0.9, 1.0.90, 1.0.91,
1.0.92, 1.0.93, 1.0.94, 1.0.95
```

- **Filtro Jira (JQL):**

```jql
project = TUT
AND issuetype = Bug
AND "component[select list (cascading)]" IN cascadeOption(22181, 22182)
```

### `admin-ps`

- **Repository:** `git@tch-gitlab01.gruppo.autostrade.it:sistemi-tech/tutor/tutor-gui/adminps.git`
- **Tag forniti:** `0.0.0`, `0.0.1`, `0.0.2`, `0.0.3`, `0.0.4`, `0.0.5`, `0.0.6`, `0.0.7`, `0.1.0`, `0.1.1`, `0.1.2`
- **Filtro Jira (JQL):**

```jql
project = TUT
AND issuetype = Bug
AND "component[select list (cascading)]" IN cascadeOption(22181, 22596)
```

## Manifest selezionato per la prima Release Tutor

| Campo | Valore |
|---|---|
| Versione Release | `1.0.0` |
| Release di base | Nessuna (prima Release) |
| Target | `TEST` |

| Componente | Tag selezionato |
|---|---|
| `tutor-anagrafiche` | `1.1` |
| `tutor-infrazioni` | `1.0` |
| `tutor-portali` | `1.12` |
| `admin-tutor` | `1.0.17` |
| `admin-ps` | `0.0.3` |

Questi tag sono la selezione dell'utente per il manifest; non sono stati verificati direttamente nei repository GitLab. In particolare, l'esistenza del tag `1.0` di `tutor-infrazioni` deve essere confermata prima di procedere.

## Note per la configurazione del pilota

- I filtri sono specifici per componente, ma condividono progetto Jira `TUT` e tipo issue `Bug`; devono comunque essere validati contro Jira Cloud.
- Gli ID `cascadeOption(...)` sono riportati come coppie associate al rispettivo componente; mantenere ogni coppia integra e validarla con Jira, senza scambiare valori tra filtri.
- I tag sono una fotografia fornita dall'utente, non una lettura live del repository. Prima di usarli per una Release occorre verificare che siano ancora presenti e scegliere i tag effettivi.
- Non è stato fornito il token tecnico Jira né la sua data di scadenza; non inserire mai il token nel repository. Il token va configurato nella piattaforma tramite un canale sicuro.
