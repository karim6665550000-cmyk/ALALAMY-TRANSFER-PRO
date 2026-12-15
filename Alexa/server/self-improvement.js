import { randomUUID } from 'node:crypto';

const ALLOWED_CATEGORIES = new Set(['conversation', 'voice', 'reliability', 'performance', 'accessibility', 'feature']);
const HIGH_RISK_WORDS = /permission|microphone|background|payment|purchase|message|delete|credential|secret|deploy|publish|security|privacy|api.?key/i;

export function createImprovementEngine({ store, now = () => new Date().toISOString() }) {
  function addFeedback({ category = 'conversation', message, rating = 0 }) {
    if (!ALLOWED_CATEGORIES.has(category)) throw new Error('Unsupported feedback category');
    if (typeof message !== 'string' || !message.trim() || message.length > 2000) throw new Error('Feedback must be 1–2000 characters');
    if (![-1, 0, 1].includes(Number(rating))) throw new Error('Rating must be -1, 0, or 1');
    const item = { id: randomUUID(), category, message: message.trim(), rating: Number(rating), createdAt: now() };
    store.feedback.push(item);
    store.save();
    return item;
  }

  function createProposal({ title, rationale, steps, risk = 'low', sourceFeedbackIds = [] }) {
    if (typeof title !== 'string' || title.trim().length < 5 || title.length > 120) throw new Error('Proposal title must be 5–120 characters');
    if (typeof rationale !== 'string' || rationale.trim().length < 10 || rationale.length > 1500) throw new Error('Proposal rationale must be 10–1500 characters');
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 8 || steps.some(s => typeof s !== 'string' || s.length > 240)) throw new Error('Provide 1–8 short implementation steps');
    const text = [title, rationale, ...steps].join(' ');
    const riskLevel = HIGH_RISK_WORDS.test(text) ? 'high' : risk;
    const proposal = {
      id: randomUUID(), title: title.trim(), rationale: rationale.trim(), steps,
      risk: ['low', 'medium', 'high'].includes(riskLevel) ? riskLevel : 'medium',
      sourceFeedbackIds, status: 'pending_approval', createdAt: now(),
      guardrails: ['No code is executed by the planner', 'No deployment occurs automatically', 'Owner approval is required before implementation']
    };
    store.proposals.push(proposal);
    store.save();
    return proposal;
  }

  function approveProposal(id, ownerConfirmed) {
    if (ownerConfirmed !== true) throw new Error('Explicit owner confirmation is required');
    const proposal = store.proposals.find(p => p.id === id);
    if (!proposal) throw new Error('Proposal not found');
    if (proposal.risk === 'high') throw new Error('High-risk changes require a separate manual review and cannot be auto-approved');
    if (proposal.status !== 'pending_approval') throw new Error('Proposal is not awaiting approval');
    proposal.status = 'approved_for_review';
    proposal.approvedAt = now();
    store.save();
    return proposal;
  }

  return {
    addFeedback,
    listFeedback: () => [...store.feedback].reverse(),
    createProposal,
    listProposals: () => [...store.proposals].reverse(),
    approveProposal
  };
}
