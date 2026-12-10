import { Component, Injectable, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { AbstractSecurityStorage, LogLevel, OidcSecurityService, provideAuth } from 'angular-auth-oidc-client';
import { finalize, switchMap } from 'rxjs';
import { SplitStore } from './app/split-store.mjs';

@Injectable()
class PocStorage extends AbstractSecurityStorage {
  private readonly store = new SplitStore(window.sessionStorage);
  override read(key: string): string | null { return this.store.read(key); }
  override write(key: string, value: string): void { this.store.write(key, value); }
  override remove(key: string): void { this.store.remove(key); }
  override clear(): void { this.store.clear(); }
  clearTransaction(): void { this.store.clearTransaction(); }
}

@Component({
  selector: 'poc-root',
  template: `
    <main>
      <h1>PoC OIDC locale — non per produzione</h1>
      <p>Stato: {{ status() }}</p>
      <p>La pagina non mostra token, nonce o verifier.</p>
      <button type="button" (click)="login()" [disabled]="busy()">Login Keycloak locale</button>
      <button type="button" (click)="clearLocal()">Cancella sessione locale PoC</button>
      <p>Il reset locale non effettua logout dalla sessione Keycloak.</p>
    </main>
  `,
})
class App {
  private readonly oidc = inject(OidcSecurityService);
  private readonly storage = inject(PocStorage);
  readonly status = signal('controllo callback');
  readonly busy = signal(true);

  constructor() {
    // Discovery metadata is memory-only and must be reloaded after redirect.
    this.oidc.preloadAuthWellKnownDocument().pipe(
      switchMap(() => this.oidc.checkAuth()),
      finalize(() => {
        this.storage.clearTransaction();
        this.busy.set(false);
        this.cleanCallbackUrl();
      }),
    ).subscribe({
      next: result => {
        if (result.isAuthenticated) this.status.set('autenticato');
        else {
          this.storage.clear();
          this.status.set('non autenticato o callback rifiutato');
        }
      },
      error: () => {
        this.storage.clear();
        this.status.set('errore callback');
      },
    });
  }

  login(): void {
    this.storage.clear();
    this.busy.set(true);
    this.status.set('avvio login');
    try { this.oidc.authorize(); }
    catch { this.storage.clear(); this.busy.set(false); this.status.set('errore avvio login'); }
  }

  clearLocal(): void {
    this.oidc.logoffLocal();
    this.storage.clear();
    this.status.set('non autenticato');
  }

  private cleanCallbackUrl(): void {
    const url = new URL(window.location.href);
    for (const k of ['code', 'state', 'session_state', 'scope', 'error', 'error_description', 'error_uri', 'iss']) url.searchParams.delete(k);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }
}

bootstrapApplication(App, {
  providers: [
    provideHttpClient(),
    provideAuth({ config: {
      configId: 'axon-poc',
      authority: 'http://localhost:8180/realms/axon',
      redirectUrl: 'http://localhost:4200/',
      clientId: 'axon-web-dev',
      responseType: 'code',
      scope: 'openid profile email',
      silentRenew: true,
      useRefreshToken: true,
      disableRefreshTokenOfflineAccessScopeWarning: true,
      // This PoC has no application routes; handle callback outcome locally.
      triggerAuthorizationResultEvent: true,
      logLevel: LogLevel.None,
    } }),
    PocStorage,
    { provide: AbstractSecurityStorage, useExisting: PocStorage },
  ],
}).catch(() => console.error('Avvio PoC fallito'));
