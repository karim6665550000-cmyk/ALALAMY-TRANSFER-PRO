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

test('bounds records and enforces the explicit lifecycle state machine', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'alexa-history-'));
  try {
    let tick = 0;
    const history = createImprovementHistory({
      filePath: join(dir, 'history.json'),
      maxRecords: 2,
      cooldownMs: 0,
      now: () => new Date(Date.UTC(2026, 11, 18, 0, 0, tick++))
    });
    await history.createProposal({ title: 'One', rationale: 'First proposal', steps: ['Test one'] });
    await history.createProposal({ title: 'Two', rationale: 'Second proposal', steps: ['Test two'] });
    await history.createProposal({ title: 'Three', rationale: 'Third proposal', steps: ['Test three'] });
    const records = await history.list();
    assert.equal(records.length, 2);
    const id = records[1].id;
    await assert.rejects(history.updateStatus(id, 'merged'), /Invalid lifecycle transition/);
    await history.updateStatus(id, 'approved_for_review', 'Owner approved proposal review');
    await history.updateStatus(id, 'approved_for_sandbox', 'Owner separately approved sandbox dispatch');
    await history.updateStatus(id, 'testing');
    await history.updateStatus(id, 'passed', 'All mandatory tests passed');
    await history.updateStatus(id, 'awaiting_merge_approval');
    const updated = (await history.list()).find(item => item.id === id);
    assert.equal(updated.status, 'awaiting_merge_approval');
    assert.equal(updated.events.at(-1).type, 'status_changed');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('sanitizes control characters and whitespace from proposal metadata', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'alexa-history-'));
  try {
    const history = createImprovementHistory({ filePath: join(dir, 'history.json') });
    const created = await history.createProposal({
      title: '  Improve\u0000   voice  ',
      rationale: 'Keep\u0007 metrics   safe.',
      steps: ['  Add\u0001 a test  ']
    });
    assert.equal(created.record.proposal.title, 'Improve voice');
    assert.equal(created.record.proposal.rationale, 'Keep metrics safe.');
    assert.equal(created.record.proposal.steps[0], 'Add a test');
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

test('links durable history to the corresponding engine proposal', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'alexa-history-'));
  try {
    const history = createImprovementHistory({ filePath: join(dir, 'history.json') });
    const created = await history.createProposal({
      title: 'Link proposal history',
      rationale: 'Keep the owner decision connected to its proposal record.',
      steps: ['Persist the reference identifier']
    });
    await history.linkReference(created.record.id, 'proposal-123');
    const found = await history.findByReference('proposal-123');
    assert.equal(found.id, created.record.id);
    assert.equal(found.referenceId, 'proposal-123');
    await assert.rejects(history.linkReference(created.record.id, ''));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
