import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from './store.js';

test('store persists feedback and proposals using complete JSON snapshots', () => {
  const directory = mkdtempSync(join(tmpdir(), 'alexa-store-'));
  try {
    const file = join(directory, 'improvements.json');
    const store = createStore(file);
    store.feedback.push({ id: 'f1', message: 'Voice feedback' });
    store.proposals.push({ id: 'p1', title: 'Improve voice' });
    store.implementationRequests.push({ id: 'r1', status: 'queued_for_sandbox' });
    store.save();

    const persisted = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(persisted.feedback[0].id, 'f1');
    assert.equal(persisted.proposals[0].id, 'p1');
    assert.equal(persisted.implementationRequests[0].id, 'r1');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('store initializes missing data files', () => {
  const directory = mkdtempSync(join(tmpdir(), 'alexa-store-'));
  try {
    const store = createStore(join(directory, 'missing.json'));
    assert.deepEqual(store.feedback, []);
    assert.deepEqual(store.proposals, []);
    assert.deepEqual(store.implementationRequests, []);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
