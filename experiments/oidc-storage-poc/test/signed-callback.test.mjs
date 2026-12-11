// Diagnostica: replica il ramo di pulizia, non esegue il servizio di axon-web.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, webcrypto } from 'node:crypto';
import { JSDOM } from 'jsdom';
import '@angular/compiler';
import { createApplication } from '@angular/platform-browser';
import { HttpBackend, HttpResponse, provideHttpClient } from '@angular/common/http';
import { AbstractSecurityStorage, LogLevel, OidcSecurityService, provideAuth } from 'angular-auth-oidc-client';
import { firstValueFrom, of, throwError } from 'rxjs';
import { SplitStore } from '../src/app/split-store.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4200/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
globalThis.Storage = dom.window.Storage;
Object.defineProperty(dom.window, 'crypto', { value: webcrypto });
const issuer = 'http://issuer.test';
const state = 'stato-fittizio';
const nonce = 'nonce-fittizio';
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
function createIssuer() {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'chiave-test', alg: 'RS256', use: 'sig' };
  const now = Math.floor(Date.now() / 1000);
  const input = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'chiave-test' })}.${b64({ iss: issuer, sub: 'utente-fittizio', aud: 'test', iat: now, exp: now + 300, nonce })}`;
  return { jwk, idToken: `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}` };
}
class TestStorage extends AbstractSecurityStorage {
  constructor() {
    super();
    this.failRemove = false;
    const self = this;
    const session = dom.window.sessionStorage;
    this.store = new SplitStore({
      get length() { return session.length; },
      key: i => session.key(i),
      getItem: key => session.getItem(key),
      setItem: (key, value) => session.setItem(key, value),
      removeItem: key => {
        if (self.failRemove) throw new Error('pulizia-fittizia-fallita');
        session.removeItem(key);
      },
    });
  }
  read(key) { return this.store.read(key); }
  write(key, value) { this.store.write(key, value); }
  remove(key) { this.store.remove(key); }
  clear() { this.store.clear(); }
}
async function setup(wrongKey = false) {
  dom.window.sessionStorage.clear();
  dom.window.history.replaceState(null, '', '/');
  const issued = createIssuer();
  const jwk = wrongKey ? createIssuer().jwk : issued.jwk;
  const requests = [];
  const backend = { handle(request) {
    requests.push(`${request.method} ${request.url}`);
    let body;
    if (request.method === 'GET' && request.url === `${issuer}/.well-known/openid-configuration`) body = {
      issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/jwks`,
    };
    else if (request.method === 'POST' && request.url === `${issuer}/token`) {
      const params = new URLSearchParams(request.body);
      assert.equal(params.get('code'), 'codice-fittizio');
      assert.equal(params.get('code_verifier'), 'verifier-fittizio');
      body = { access_token: 'accesso-fittizio', id_token: issued.idToken, token_type: 'Bearer', expires_in: 300 };
    }
    else if (request.method === 'GET' && request.url === `${issuer}/jwks`) body = { keys: [jwk] };
    else return throwError(() => new Error('Richiesta non prevista dal provider fittizio'));
    return of(new HttpResponse({ status: 200, body, url: request.url }));
  } };
  const storage = new TestStorage();
  const app = await createApplication({ providers: [provideHttpClient(), {provide: HttpBackend, useValue: backend}, provideAuth({config: {
    configId: 'test', authority: issuer, redirectUrl: 'http://localhost:4200/', clientId: 'test',
    responseType: 'code', scope: 'openid', logLevel: LogLevel.None,
    triggerAuthorizationResultEvent: true, autoUserInfo: false, silentRenew: false,
  }}), {provide: AbstractSecurityStorage, useValue: storage}] });
  storage.write('test', JSON.stringify({ authStateControl: state, authNonce: nonce, codeVerifier: 'verifier-fittizio', storageCodeFlowInProgress: true }));
  return { app, oidc: app.injector.get(OidcSecurityService), storage, requests };
}
async function callback(ctx) {
  await firstValueFrom(ctx.oidc.preloadAuthWellKnownDocument());
  return firstValueFrom(ctx.oidc.checkAuth(`http://localhost:4200/?code=codice-fittizio&state=${state}`));
}
test('callback firmato: controllo positivo e JWKS errata', async () => {
  for (const wrong of [false, true]) {
    const ctx = await setup(wrong);
    try {
      const result = await callback(ctx);
      assert.equal(result.isAuthenticated, !wrong);
      assert.equal((await firstValueFrom(ctx.oidc.isAuthenticated$)).isAuthenticated, !wrong);
      assert.ok(ctx.requests.includes(`POST ${issuer}/token`));
      assert.ok(ctx.requests.includes(`GET ${issuer}/jwks`));
    } finally { ctx.app.destroy(); }
  }
});
test('callback valido, errore pulizia: memoria vuota ma emissione autenticata', async () => {
  const ctx = await setup();
  try {
    const result = await callback(ctx);
    assert.equal(result.isAuthenticated, true);
    assert.equal((await firstValueFrom(ctx.oidc.isAuthenticated$)).isAuthenticated, true);
    // Simulazione del ramo nel frontend: non esegue NewOidcFlowService.
    let appStatus = 'authenticated';
    // Lascia una chiave temporanea perché la pulizia debba invocare removeItem.
    dom.window.sessionStorage.setItem('axon.poc.oidc.test', JSON.stringify({authStateControl: state}));
    ctx.storage.failRemove = true;
    try { ctx.storage.store.clearTransaction(); } catch { appStatus = 'callback-error'; }
    ctx.storage.failRemove = false;
    ctx.storage.clear();
    assert.equal(appStatus, 'callback-error');
    assert.equal(await firstValueFrom(ctx.oidc.getAccessToken('test')), '');
    assert.equal((await firstValueFrom(ctx.oidc.isAuthenticated$)).isAuthenticated, true);
  } finally { ctx.app.destroy(); }
});
