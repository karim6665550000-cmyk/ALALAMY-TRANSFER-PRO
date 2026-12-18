import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createImprovementHistory } from './improvement-history.js';

test('persists proposals across instances and deduplicates within cooldown', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'alexa-history-'));
  try {
    const filePath = join(dir, 'history.json');
    const now = () => new Date('2026-12-18T12:00:00.000Z');
    const first = createImprovementHistory({ filePath, now, cooldownMs: 60_000 });
    const proposal = { title: 'Improve voice reliability', rationale: 'Aggregate error metrics justify a regression test.', steps: ['Add a stream interruption test'] };
    const created = await first.createProposal(proposal);
    assert.equal(created.created, true);
    const second = createImprovementHistory({ filePath, now, cooldownMs: 60_000 });
    const duplicate = await second.createProposal(proposal);
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.duplicateOf, created.record.id);
    assert.equal((await second.list()).length, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('bounds retained records and records lifecycle changes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'alexa-history-'));
  try {
    let tick = 0;
    const history = createImprovementHistory({
      filePath: join(dir, 'history.json'),
      maxRecords: 2,
      cooldownMs: 0,
      now: () => new Date(Date.UTC(2026, 11, 18, 0, 0, tick++))
    });
    const one = await history.createProposal({ title: 'One', rationale: 'First proposal', steps: ['Test one'] });
    await history.createProposal({ title: 'Two', rationale: 'Second proposal', steps: ['Test two'] });
    await history.createProposal({ title: 'Three', rationale: 'Third proposal', steps: ['Test three'] });
    const records = await history.list();
    assert.equal(records.length, 2);
    await history.updateStatus(records[1].id, 'approved_for_sandbox', 'Owner approved sandbox run');
    const updated = (await history.list()).find(item => item.id === records[1].id);
    assert.equal(updated.status, 'approved_for_sandbox');
    assert.equal(updated.events.at(-1).type, 'status_changed');
    assert.ok(one.record.id);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('rejects malformed persisted schema rather than silently overwriting it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'alexa-history-'));
  try {
    const filePath = join(dir, 'history.json');
    await import('node:fs/promises').then(fs => fs.writeFile(filePath, JSON.stringify({ schemaVersion: 99, records: [] })));
    const history = createImprovementHistory({ filePath });
    await assert.rejects(history.list(), /schema is invalid/);
    const raw = JSON.parse(await readFile(filePath, 'utf8'));
    assert.equal(raw.schemaVersion, 99);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
