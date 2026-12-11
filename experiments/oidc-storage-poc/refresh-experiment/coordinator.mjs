// Prototipo di concorrenza isolato: non è un componente di produzione.
// La revoca non annulla le richieste già inviate al provider.
export class RefreshExperiment {
  #refresh;
  #quarantine;
  #generation = 0;
  #pending = null;
  #active = true;
  #cleanupFailed = false;

  constructor({ refresh, quarantine }) {
    this.#refresh = refresh;
    this.#quarantine = quarantine;
  }

  get active() { return this.#active; }
  get cleanupFailed() { return this.#cleanupFailed; }

  revoke() {
    if (!this.#active) return;
    this.#active = false;
    this.#generation++;
    try { this.#quarantine(); } catch { this.#cleanupFailed = true; }
  }

  refreshOnce() {
    if (!this.#active) return Promise.resolve(false);
    if (this.#pending) return this.#pending;
    const generation = this.#generation;
    const run = Promise.resolve().then(() => {
      // La revoca può avvenire prima dell'avvio effettivo del microtask.
      if (!this.#active || this.#generation !== generation) return false;
      return this.#refresh();
    }).then(result => {
      if (!this.#active || this.#generation !== generation) return false;
      if (result !== true) {
        this.revoke();
        return false;
      }
      return true;
    }, () => {
      if (this.#generation === generation) this.revoke();
      return false;
    });
    this.#pending = run.finally(() => { this.#pending = null; });
    return this.#pending;
  }
}
