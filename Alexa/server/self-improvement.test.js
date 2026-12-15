import test from 'node:test';
import assert from 'node:assert/strict';
import { createImprovementEngine } from './self-improvement.js';

function fixture() {
  const store = { feedback: [], proposals: [], save() {} };
  return { store, engine: createImprovementEngine({ store, now: () => '2026-12-16T00:00:00.000Z' }) };
}

test('records valid feedback', () => {
  const { engine } = fixture();
  const item = engine.addFeedback({ category: 'voice', message: 'Please speak more slowly', rating: 1 });
  assert.equal(item.category, 'voice');
  assert.equal(engine.listFeedback().length, 1);
});

test('rejects invalid feedback', () => {
  const { engine } = fixture();
  assert.throws(() => engine.addFeedback({ category: 'unknown', message: 'x' }));
  assert.throws(() => engine.addFeedback({ category: 'voice', message: '' }));
});

test('proposal remains pending until explicit owner confirmation', () => {
  const { engine } = fixture();
  const p = engine.createProposal({ title: 'Improve voice response', rationale: 'Users need clearer voice feedback.', steps: ['Review voice UX', 'Add a regression test'] });
  assert.equal(p.status, 'pending_approval');
  assert.throws(() => engine.approveProposal(p.id, false));
  assert.equal(engine.approveProposal(p.id, true).status, 'approved_for_review');
});

test('high-risk changes cannot be approved through the API', () => {
  const { engine } = fixture();
  const p = engine.createProposal({ title: 'Change microphone permissions', rationale: 'Adjust background microphone permissions for the application.', steps: ['Change permission behavior'] });
  assert.equal(p.risk, 'high');
  assert.throws(() => engine.approveProposal(p.id, true));
});
