import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SplitStore } from '../src/app/split-store.mjs';

class MemorySession {
  data = new Map();
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  getItem(k) { return this.data.get(k) ?? null; }
  setItem(k, v) { this.data.set(k, String(v)); }
  removeItem(k) { this.data.delete(k); }
}

test('persist only transaction whitelist; reconstruct without tokens after reload', () => {
  const session = new MemorySession();
  const s = new SplitStore(session);
  s.write('axon-poc', JSON.stringify({ authNonce: 'nonce-fittizio', authStateControl: 'state-fittizio', codeVerifier: 'verifier-fittizio', storageCodeFlowInProgress: true, authzData: 'token-fittizio', authnResult: { refresh_token: 'refresh-fittizio' } }));
  const persisted = session.getItem('axon.poc.oidc.axon-poc');
  assert.deepEqual(Object.keys(JSON.parse(persisted)).sort(), ['authNonce', 'authStateControl', 'codeVerifier', 'storageCodeFlowInProgress'].sort());
  assert.equal(persisted.includes('token-fittizio'), false);
  assert.equal(persisted.includes('refresh-fittizio'), false);
  assert.equal(JSON.parse(s.read('axon-poc')).authzData, 'token-fittizio');
  assert.equal(JSON.parse(new SplitStore(session).read('axon-poc')).authzData, undefined);
});

test('cleanup removes only PoC keys; memory token remains until clear', () => {
  const session = new MemorySession();
  session.setItem('unrelated', 'keep');
  const s = new SplitStore(session);
  s.write('config', JSON.stringify({ codeVerifier: 'test', authzData: 'token' }));
  s.clearTransaction();
  assert.equal(session.getItem('unrelated'), 'keep');
  assert.equal(session.getItem('axon.poc.oidc.config'), null);
  assert.equal(JSON.parse(s.read('config')).authzData, 'token');
  s.clear();
  assert.equal(s.read('config'), null);
});

test('rejects unexpected persisted fields and invalid whitelisted values', () => {
  const session = new MemorySession();
  const s = new SplitStore(session);
  session.setItem('axon.poc.oidc.config', JSON.stringify({ authzData: 'token' }));
  assert.throws(() => s.read('config'));
  assert.throws(() => s.write('config', JSON.stringify({ codeVerifier: { token: 'bad' } })));
});

test('library can clear authNonce with null after token validation', () => {
  const session = new MemorySession();
  const s = new SplitStore(session);
  s.write('config', JSON.stringify({ authNonce: 'nonce-fittizio', codeVerifier: 'verifier-fittizio' }));
  s.write('config', JSON.stringify({ authNonce: null, codeVerifier: 'verifier-fittizio', authnResult: { access_token: 'token-fittizio' } }));
  const persisted = JSON.parse(session.getItem('axon.poc.oidc.config'));
  assert.equal('authNonce' in persisted, false);
  assert.equal(persisted.codeVerifier, 'verifier-fittizio');
  assert.equal(JSON.parse(s.read('config')).authnResult.access_token, 'token-fittizio');
});
