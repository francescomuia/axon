import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RefreshExperiment } from '../refresh-experiment/coordinator.mjs';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('un solo refresh per chiamate concorrenti; poi un nuovo ciclo', async () => {
  let calls = 0;
  const pending = deferred();
  const flow = new RefreshExperiment({ refresh: () => { calls++; return pending.promise; }, quarantine: () => assert.fail() });
  const first = flow.refreshOnce();
  const second = flow.refreshOnce();
  assert.equal(first, second);
  await Promise.resolve();
  assert.equal(calls, 1);
  pending.resolve(true);
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.equal(flow.active, true);
  assert.equal(await flow.refreshOnce(), true);
  assert.equal(calls, 2);
});

test('errore ambiguo revoca, non riprova e non propaga dettagli', async () => {
  let calls = 0, quarantines = 0;
  const flow = new RefreshExperiment({
    refresh: () => { calls++; throw new Error('dato-fittizio'); },
    quarantine: () => { quarantines++; },
  });
  assert.equal(await flow.refreshOnce(), false);
  assert.equal(flow.active, false);
  assert.equal(await flow.refreshOnce(), false);
  assert.equal(calls, 1);
  assert.equal(quarantines, 1);
  assert.equal(flow.cleanupFailed, false);
});

test('revoca durante refresh impedisce il risultato tardivo e nuovi tentativi', async () => {
  let calls = 0, quarantines = 0;
  const pending = deferred();
  const flow = new RefreshExperiment({ refresh: () => { calls++; return pending.promise; }, quarantine: () => { quarantines++; } });
  const result = flow.refreshOnce();
  await Promise.resolve();
  flow.revoke();
  pending.resolve(true);
  assert.equal(await result, false);
  assert.equal(await flow.refreshOnce(), false);
  assert.equal(calls, 1);
  assert.equal(quarantines, 1);
});

test('revoca prima del microtask impedisce anche linvio della richiesta', async () => {
  let calls = 0;
  const flow = new RefreshExperiment({ refresh: () => { calls++; return true; }, quarantine: () => {} });
  const result = flow.refreshOnce();
  flow.revoke();
  assert.equal(await result, false);
  assert.equal(calls, 0);
});

test('esito non positivo e pulizia fallita restano visibili senza nuovi tentativi', async () => {
  let calls = 0;
  const flow = new RefreshExperiment({ refresh: () => { calls++; return false; }, quarantine: () => { throw new Error('pulizia-fittizia'); } });
  assert.equal(await flow.refreshOnce(), false);
  assert.equal(flow.active, false);
  assert.equal(flow.cleanupFailed, true);
  assert.equal(await flow.refreshOnce(), false);
  assert.equal(calls, 1);
});
