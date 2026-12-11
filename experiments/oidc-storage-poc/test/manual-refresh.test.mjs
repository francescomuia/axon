// Esperimento isolato: API pubblica della libreria, non servizio/coordinatore axon-web.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, webcrypto } from 'node:crypto';
import { JSDOM } from 'jsdom';
import '@angular/compiler';
import { createApplication } from '@angular/platform-browser';
import { HttpBackend, HttpErrorResponse, HttpResponse, provideHttpClient } from '@angular/common/http';
import { AbstractSecurityStorage, LogLevel, OidcSecurityService, provideAuth } from 'angular-auth-oidc-client';
import { firstValueFrom, of, throwError, Subject } from 'rxjs';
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
  const issue = tokenNonce => {
    const now = Math.floor(Date.now() / 1000);
    const input = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'chiave-test' })}.${b64({ iss: issuer, sub: 'utente-fittizio', aud: 'test', iat: now, exp: now + 300, nonce: tokenNonce })}`;
    return `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
  };
  return { jwk, issue };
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
async function setup(wrongKey = false, failDiscovery = false, refreshMode = 'success') {
  dom.window.sessionStorage.clear();
  dom.window.history.replaceState(null, '', '/');
  const issued = createIssuer();
  const jwk = wrongKey ? createIssuer().jwk : issued.jwk;
  const requests = [];
  const refreshInputs = [];
  let issuedRefresh = 0;
  const response = new Subject();
  const backend = { handle(request) {
    requests.push(`${request.method} ${request.url}`);
    if (failDiscovery && request.url === `${issuer}/.well-known/openid-configuration`) return throwError(() => new Error('discovery-fittizio-fallito'));
    let body;
    if (request.method === 'GET' && request.url === `${issuer}/.well-known/openid-configuration`) body = {
      issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/jwks`,
    };
    else if (request.method === 'POST' && request.url === `${issuer}/token`) {
      const params = new URLSearchParams(request.body);
      if (params.get('grant_type') === 'refresh_token') {
        refreshInputs.push(params.get('refresh_token'));
        assert.equal(params.get('refresh_token'), `refresh-fittizio-${issuedRefresh}`);
        issuedRefresh++;
        if (refreshMode === 'network-error') return throwError(() => new HttpErrorResponse({ status: 0, statusText: 'errore-fittizio' }));
        if (refreshMode === 'delayed') return response;
        body = { access_token: `accesso-fittizio-${issuedRefresh}`, refresh_token: `refresh-fittizio-${issuedRefresh}`, token_type: 'Bearer', expires_in: 300 };
      } else {
        assert.equal(params.get('code'), 'codice-fittizio');
        const transaction = JSON.parse(storage.read('test'));
        assert.equal(params.get('code_verifier'), transaction.codeVerifier);
        body = { access_token: 'accesso-fittizio-0', refresh_token: 'refresh-fittizio-0', id_token: issued.issue(transaction.authNonce), token_type: 'Bearer', expires_in: 300 };
      }
    }
    else if (request.method === 'GET' && request.url === `${issuer}/jwks`) body = { keys: [jwk] };
    else return throwError(() => new Error('Richiesta non prevista dal provider fittizio'));
    return of(new HttpResponse({ status: 200, body, url: request.url }));
  } };
  const storage = new TestStorage();
  const app = await createApplication({ providers: [provideHttpClient(), {provide: HttpBackend, useValue: backend}, provideAuth({config: {
    configId: 'test', authority: issuer, redirectUrl: 'http://localhost:4200/', clientId: 'test',
    responseType: 'code', scope: 'openid', logLevel: LogLevel.None,
    triggerAuthorizationResultEvent: true, autoUserInfo: false, silentRenew: false, useRefreshToken: true,
  }}), {provide: AbstractSecurityStorage, useValue: storage}] });
  storage.write('test', JSON.stringify({ authStateControl: state, authNonce: nonce, codeVerifier: 'verifier-fittizio', storageCodeFlowInProgress: true }));
  return { app, oidc: app.injector.get(OidcSecurityService), storage, requests, refreshInputs, response };
}
async function callback(ctx) {
  await firstValueFrom(ctx.oidc.preloadAuthWellKnownDocument());
  return firstValueFrom(ctx.oidc.checkAuth(`http://localhost:4200/?code=codice-fittizio&state=${state}`));
}

test('API pubblica: due rinnovi sequenziali senza timer interno, con rotazione simulata', async () => {
  const ctx = await setup();
  try {
    assert.equal((await callback(ctx)).isAuthenticated, true);
    for (const n of [1, 2]) {
      const result = await firstValueFrom(ctx.oidc.forceRefreshSession(undefined, 'test'));
      assert.equal(result.isAuthenticated, true);
      assert.equal(result.accessToken, `accesso-fittizio-${n}`);
      assert.equal(await firstValueFrom(ctx.oidc.getRefreshToken('test')), `refresh-fittizio-${n}`);
    }
    assert.deepEqual(ctx.refreshInputs, ['refresh-fittizio-0', 'refresh-fittizio-1']);
    assert.equal(ctx.requests.filter(value => value === `POST ${issuer}/token`).length, 3);
    const persisted = JSON.stringify(dom.window.sessionStorage);
    assert.ok(!persisted.includes('accesso-fittizio'));
    assert.ok(!persisted.includes('refresh-fittizio'));
    assert.equal(dom.window.document.querySelectorAll('iframe').length, 0);
  } finally { ctx.app.destroy(); }
});

test('errore HTTP simulato dopo consumo del refresh: la libreria propaga errore e pulisce i token', async () => {
  const ctx = await setup(false, false, 'network-error');
  try {
    assert.equal((await callback(ctx)).isAuthenticated, true);
    await assert.rejects(firstValueFrom(ctx.oidc.forceRefreshSession(undefined, 'test')));
    assert.deepEqual(ctx.refreshInputs, ['refresh-fittizio-0']);
    assert.equal(await firstValueFrom(ctx.oidc.getAccessToken('test')), '');
    assert.equal(await firstValueFrom(ctx.oidc.getRefreshToken('test')), '');
    assert.equal((await firstValueFrom(ctx.oidc.isAuthenticated$)).isAuthenticated, false);
  } finally { ctx.app.destroy(); }
});

test('unsubscribe su refresh sospeso: risposta simulata tardiva non viene applicata nel backend controllato', async () => {
  const ctx = await setup(false, false, 'delayed');
  try {
    assert.equal((await callback(ctx)).isAuthenticated, true);
    let emissions = 0;
    const sub = ctx.oidc.forceRefreshSession(undefined, 'test').subscribe({ next: () => emissions++ });
    assert.deepEqual(ctx.refreshInputs, ['refresh-fittizio-0']);
    sub.unsubscribe();
    ctx.response.next(new HttpResponse({ status: 200, url: `${issuer}/token`, body: {
      access_token: 'accesso-fittizio-1', refresh_token: 'refresh-fittizio-1', token_type: 'Bearer', expires_in: 300,
    }}));
    ctx.response.complete();
    assert.equal(emissions, 0);
    assert.equal(await firstValueFrom(ctx.oidc.getAccessToken('test')), 'accesso-fittizio-0');
    assert.equal(await firstValueFrom(ctx.oidc.getRefreshToken('test')), 'refresh-fittizio-0');
  } finally { ctx.app.destroy(); }
});

test('caratterizzazione: risultato tardivo dopo revoca senza annullare la sottoscrizione', async () => {
  const ctx = await setup(false, false, 'delayed');
  try {
    assert.equal((await callback(ctx)).isAuthenticated, true);
    const { RefreshExperiment } = await import('../refresh-experiment/coordinator.mjs');
    const coordinator = new RefreshExperiment({
      refresh: () => firstValueFrom(ctx.oidc.forceRefreshSession(undefined, 'test')).then(result => result.isAuthenticated),
      quarantine: () => ctx.storage.clear(),
    });
    const pending = coordinator.refreshOnce();
    await Promise.resolve();
    assert.deepEqual(ctx.refreshInputs, ['refresh-fittizio-0']);
    coordinator.revoke();
    ctx.response.next(new HttpResponse({ status: 200, url: `${issuer}/token`, body: {
      access_token: 'accesso-fittizio-1', refresh_token: 'refresh-fittizio-1', token_type: 'Bearer', expires_in: 300,
    }}));
    ctx.response.complete();
    assert.equal(await pending, false);
    assert.equal(coordinator.active, false);
    // Caratterizza anche lo stato grezzo: non equivale a sicurezza della facciata.
    assert.equal(await firstValueFrom(ctx.oidc.getAccessToken('test')), '');
    assert.equal(await firstValueFrom(ctx.oidc.getRefreshToken('test')), '');
  } finally { ctx.app.destroy(); }
});


test('caratterizzazione: pulizia interamente fallita non impedisce scritture tardive della libreria', async () => {
  const ctx = await setup(false, false, 'delayed');
  try {
    assert.equal((await callback(ctx)).isAuthenticated, true);
    const { RefreshExperiment } = await import('../refresh-experiment/coordinator.mjs');
    const coordinator = new RefreshExperiment({
      refresh: () => firstValueFrom(ctx.oidc.forceRefreshSession(undefined, 'test')).then(result => result.isAuthenticated),
      quarantine: () => { throw new Error('errore-fittizio'); },
    });
    const pending = coordinator.refreshOnce();
    await Promise.resolve();
    assert.deepEqual(ctx.refreshInputs, ['refresh-fittizio-0']);
    coordinator.revoke();
    ctx.response.next(new HttpResponse({ status: 200, url: `${issuer}/token`, body: {
      access_token: 'accesso-fittizio-1', refresh_token: 'refresh-fittizio-1', token_type: 'Bearer', expires_in: 300,
    }}));
    ctx.response.complete();
    assert.equal(await pending, false);
    assert.equal(coordinator.active, false);
    assert.equal(coordinator.cleanupFailed, true);
    assert.equal(await firstValueFrom(ctx.oidc.getAccessToken('test')), 'accesso-fittizio-1');
    assert.equal(await firstValueFrom(ctx.oidc.getRefreshToken('test')), 'refresh-fittizio-1');
  } finally { ctx.app.destroy(); }
});
