import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';

const SCHEMA_VERSION = 1;
const DEFAULT_MAX_RECORDS = 500;
const DEFAULT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const TRANSITIONS = {
  pending_approval: new Set(['approved_for_review', 'rejected']),
  approved_for_review: new Set(['approved_for_sandbox', 'rejected']),
  approved_for_sandbox: new Set(['testing', 'rejected']),
  testing: new Set(['passed', 'failed']),
  passed: new Set(['awaiting_merge_approval', 'rejected']),
  failed: new Set(['rejected']),
  awaiting_merge_approval: new Set(['merged', 'rejected']),
  merged: new Set(['awaiting_deploy_approval']),
  awaiting_deploy_approval: new Set(['deployed', 'rejected']),
  deployed: new Set(['rolled_back']),
  rejected: new Set(),
  rolled_back: new Set()
};

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function normalizeProposal(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Proposal must be an object');
  const title = cleanText(input.title, 160);
  const rationale = cleanText(input.rationale, 1200);
  const steps = Array.isArray(input.steps) ? input.steps.slice(0, 8).map(step => cleanText(step, 240)).filter(Boolean) : [];
  if (!title || !rationale || steps.length === 0) throw new Error('Proposal title, rationale, and steps are required');
  return { title, rationale, steps, risk: ['low', 'medium', 'high'].includes(input.risk) ? input.risk : 'medium' };
}

function fingerprint(proposal) {
  const canonical = JSON.stringify({
    title: proposal.title.toLowerCase(),
    rationale: proposal.rationale.toLowerCase(),
    steps: proposal.steps.map(step => step.toLowerCase())
  });
  return createHash('sha256').update(canonical).digest('hex');
}

function validDocument(value) {
  return value && value.schemaVersion === SCHEMA_VERSION && Array.isArray(value.records) &&
    value.records.length <= DEFAULT_MAX_RECORDS &&
    value.records.every(record => record && typeof record.id === 'string' &&
      typeof record.fingerprint === 'string' && typeof record.createdAt === 'string' &&
      Number.isFinite(Date.parse(record.createdAt)) &&
      typeof record.updatedAt === 'string' && Number.isFinite(Date.parse(record.updatedAt)) &&
      typeof record.status === 'string' && record.proposal &&
      typeof record.proposal.title === 'string' && Array.isArray(record.events));
}

/**
 * Durable bounded proposal history. Store only normalized proposal metadata,
 * explicit owner decisions, and lifecycle events; never pass request payloads here.
 * Use a persistent mounted volume for restart durability.
 */
export function createImprovementHistory({
  filePath,
  maxRecords = DEFAULT_MAX_RECORDS,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  now = () => new Date()
} = {}) {
  if (typeof filePath !== 'string' || !filePath) throw new Error('A persistent filePath is required');
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > DEFAULT_MAX_RECORDS) throw new Error('maxRecords is invalid');
  if (!Number.isFinite(cooldownMs) || cooldownMs < 0) throw new Error('cooldownMs is invalid');

  let queue = Promise.resolve();
  const serialize = operation => {
    const next = queue.then(operation, operation);
    queue = next.catch(() => {});
    return next;
  };

  async function load() {
    try {
      const parsed = JSON.parse(await readFile(filePath, 'utf8'));
      if (!validDocument(parsed)) throw new Error('Improvement history schema is invalid');
      return parsed;
    } catch (error) {
      if (error.code === 'ENOENT') return { schemaVersion: SCHEMA_VERSION, records: [] };
      throw error;
    }
  }

  async function save(document) {
    await mkdir(dirname(filePath), { recursive: true });
    const tempPath = filePath + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(tempPath, JSON.stringify(document, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      await rename(tempPath, filePath);
    } catch (error) {
      try { await unlink(tempPath); } catch {}
      throw error;
    }
  }

  return {
    createProposal(input) {
      return serialize(async () => {
        const proposal = normalizeProposal(input);
        const hash = fingerprint(proposal);
        const document = await load();
        const timestamp = now();
        const currentMs = timestamp instanceof Date ? timestamp.getTime() : new Date(timestamp).getTime();
        if (!Number.isFinite(currentMs)) throw new Error('Clock returned an invalid date');
        const duplicate = document.records.find(record => {
          const createdMs = Date.parse(record.createdAt);
          return record.fingerprint === hash && Number.isFinite(createdMs) &&
            currentMs >= createdMs && currentMs - createdMs <= cooldownMs;
        });
        if (duplicate) return { created: false, duplicateOf: duplicate.id, record: duplicate };

        const at = new Date(currentMs).toISOString();
        const record = {
          id: randomUUID(),
          fingerprint: hash,
          proposal,
          status: 'pending_approval',
          createdAt: at,
          updatedAt: at,
          events: [{ type: 'created', at }]
        };
        document.records.push(record);
        document.records = document.records.slice(-maxRecords);
        await save(document);
        return { created: true, record };
      });
    },
    linkReference(id, referenceId) {
      return serialize(async () => {
        if (typeof referenceId !== 'string' || !referenceId || referenceId.length > 80) throw new Error('Invalid proposal reference');
        const document = await load();
        const record = document.records.find(item => item.id === id);
        if (!record) throw new Error('Improvement record not found');
        if (document.records.some(item => item.referenceId === referenceId && item.id !== id)) throw new Error('Proposal reference already linked');
        record.referenceId = referenceId;
        await save(document);
        return record;
      });
    },
    findByReference(referenceId) {
      return serialize(async () => (await load()).records.find(item => item.referenceId === referenceId) || null);
    },
    updateStatus(id, status, note = '') {
      return serialize(async () => {
        if (!Object.hasOwn(TRANSITIONS, status)) throw new Error('Invalid improvement status');
        const document = await load();
        const record = document.records.find(item => item.id === id);
        if (!record) throw new Error('Improvement record not found');
        if (!TRANSITIONS[record.status]?.has(status)) {
          throw new Error('Invalid lifecycle transition: ' + record.status + ' -> ' + status);
        }
        const timestamp = now();
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        if (!Number.isFinite(date.getTime())) throw new Error('Clock returned an invalid date');
        const at = date.toISOString();
        record.status = status;
        record.updatedAt = at;
        record.events.push({ type: 'status_changed', status, note: cleanText(note, 300), at });
        await save(document);
        return record;
      });
    },
    list() {
      return serialize(async () => (await load()).records);
    }
  };
}
