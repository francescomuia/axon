import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { webcrypto } from 'node:crypto';
import '@angular/compiler';
import { createApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { AbstractSecurityStorage, OidcSecurityService, provideAuth, LogLevel } from 'angular-auth-oidc-client';
import { config as rxConfig, firstValueFrom } from 'rxjs';
import { SplitStore } from '../src/app/split-store.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost:4200/'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
globalThis.Storage = dom.window.Storage;
Object.defineProperty(dom.window, 'crypto', {value: webcrypto});

class TestStorage extends AbstractSecurityStorage {
  constructor() { super(); this.store = new SplitStore(dom.window.sessionStorage); this.failWrites = false; }
  read(key) { return this.store.read(key); }
  write(key, value) { if (this.failWrites) throw new Error('errore-fittizio'); this.store.write(key, value); }
  remove(key) { this.store.remove(key); }
  clear() { this.store.clear(); }
}

test('diagnostica stato reale con dati fittizi precaricati e storage in errore', async () => {
  const storageInstance = new TestStorage();
  const app = await createApplication({providers: [provideHttpClient(), provideAuth({config: {
    configId: 'test', authority: 'http://issuer.test', redirectUrl: 'http://localhost:4200/',
    clientId: 'test', responseType: 'code', scope: 'openid', logLevel: LogLevel.None,
    triggerRefreshWhenIdTokenExpired: false,
  }}), {provide: TestStorage, useValue: storageInstance}, {provide: AbstractSecurityStorage, useExisting: TestStorage}]});
  try {
    const storage = app.injector.get(TestStorage);
    const oidc = app.injector.get(OidcSecurityService);
    storage.write('test', JSON.stringify({authzData: 'accesso-fittizio', authnResult: {id_token: 'id-fittizio'}, access_token_expires_at: Date.now()+120000}));
    const result = await firstValueFrom(oidc.checkAuth('http://localhost:4200/'));
    assert.equal(result.isAuthenticated, true);
    assert.equal((await firstValueFrom(oidc.isAuthenticated$)).isAuthenticated, true);
    const oldHandler = rxConfig.onUnhandledError;
    let observedError;
    rxConfig.onUnhandledError = error => { observedError = error; };
    try {
      storage.failWrites = true;
      oidc.logoffLocal('test');
      await new Promise(resolve => setTimeout(resolve, 25));
      assert.equal(observedError?.message, 'errore-fittizio');
      assert.equal((await firstValueFrom(oidc.isAuthenticated$)).isAuthenticated, true);
      assert.equal(await firstValueFrom(oidc.getAccessToken('test')), 'accesso-fittizio');
      storage.failWrites = false;
      oidc.logoffLocal('test');
      assert.equal((await firstValueFrom(oidc.isAuthenticated$)).isAuthenticated, false);
      assert.equal(await firstValueFrom(oidc.getAccessToken('test')), '');
    } finally { rxConfig.onUnhandledError = oldHandler; }
  } finally { app.destroy(); }
});
