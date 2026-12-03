# Toolchain & Requisiti di Sistema (Baseline)

Questo documento definisce la baseline ufficiale dei linguaggi, runtime, framework e strumenti di build adottati nel progetto. Tutte le configurazioni CI/CD e gli ambienti di sviluppo locali devono allinearsi rigorosamente a queste versioni.

## Matrice delle Versioni

| Componente | Versione Baseline | Note / Vincoli |
| :--- | :--- | :--- |
| **Java** | `21` (LTS) | JDK standard per compilazione e runtime backend. |
| **Node.js** | `22 LTS` (≥ `22.22.3`) | **Obbligatorio**: Rispetta il vincolo `engines` di Angular 22 (Rif. task **T-29**). |
| **npm** | `≥ 10.x` | Fornito in bundle con Node 22 o aggiornato via npm. |
| **Angular** | `22.3.x` | Valido sia per `@angular/cli` che per il framework (`@angular/core`, ecc.). |
| **Quarkus** | `4.0.1` | **Nota PoC:** La versione `4.0.1` del PoC **NON** è baseline. Utilizzare l'ultima versione stabile/LTS verificata e concordata con i sistemisti. |
| **Apache Maven** | `3.3.4` | Non è richiesta l'installazione globale di Maven: utilizzare sempre il wrapper incluso nella root. |
