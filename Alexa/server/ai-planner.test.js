import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiImprovementProposal } from './ai-planner.js';

function setup() {
  const proposals = [];
  return {
    proposals,
    createProposal(input) {
      const proposal = { ...input, status: 'pending_approval' };
      proposals.push(proposal);
      return proposal;
    }
  };
}

test('AI planner creates a validated proposal from feedback', async () => {
  const { proposals, createProposal } = setup();
  const proposal = await createAiImprovementProposal({
    feedbackItems: [{ id: 'f1', category: 'voice', rating: -1, message: 'Voice replies are too fast' }],
    generate: async prompt => {
      assert.match(prompt, /untrusted user data/i);
      return JSON.stringify({ title: 'Improve voice pacing', rationale: 'Feedback indicates speech pacing needs review.', steps: ['Review voice timing', 'Add a regression test'] });
    },
    createProposal
  });
  assert.equal(proposal.status, 'pending_approval');
  assert.equal(proposal.risk, 'medium');
  assert.deepEqual(proposal.sourceFeedbackIds, ['f1']);
  assert.equal(proposals.length, 1);
});

test('AI planner rejects invalid JSON and malformed proposals', async () => {
  const args = {
    feedbackItems: [{ id: 'f1', category: 'voice', message: 'Voice is too fast' }],
    generate: async () => 'not json',
    createProposal: input => input
  };
  await assert.rejects(createAiImprovementProposal(args), /invalid JSON/);
  await assert.rejects(createAiImprovementProposal({ ...args, generate: async () => JSON.stringify({ title: 'x', rationale: 'short', steps: [] }) }), /title is invalid/);
});

test('AI planner rejects mixed categories and oversized selections', async () => {
  const base = { generate: async () => '{}', createProposal: input => input };
  await assert.rejects(createAiImprovementProposal({ ...base, feedbackItems: [{ id: 'a', category: 'voice', message: 'x' }, { id: 'b', category: 'feature', message: 'y' }] }), /one feedback category/);
  await assert.rejects(createAiImprovementProposal({ ...base, feedbackItems: Array.from({ length: 11 }, (_, i) => ({ id: String(i), category: 'voice', message: 'x' })) }), /Select 1/);
});
