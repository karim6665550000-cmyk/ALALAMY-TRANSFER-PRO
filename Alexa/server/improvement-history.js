import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const SCHEMA_VERSION = 1;
const DEFAULT_MAX_RECORDS = 500;
const DEFAULT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\\u0000-\\u001f\\u007f]/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, max);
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
    value.records.every(record => record && typeof record.id === 'string' &&
      typeof record.fingerprint === 'string' && typeof record.createdAt === 'string' &&
      typeof record.status === 'string' && record.proposal && typeof record.proposal.title === 'string');
}

/**
 * Durable, bounded proposal history. Keep this store separate from request telemetry:
 * only normalized proposal metadata and lifecycle events are persisted here.
 */
export function createImprovementHistory({
  filePath,
  maxRecords = DEFAULT_MAX_RECORDS,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  now = () => new Date()
} = {}) {
  if (typeof filePath !== 'string' || !filePath) throw new Error('A persistent filePath is required');
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 10000) throw new Error('maxRecords is invalid');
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
      try { await import('node:fs/promises').then(fs => fs.unlink(tempPath)); } catch {}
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
        const duplicate = document.records.find(record =>
          record.fingerprint === hash &&
          currentMs - new Date(record.createdAt).getTime() <= cooldownMs
        );
        if (duplicate) return { created: false, duplicateOf: duplicate.id, record: duplicate };

        const record = {
          id: randomUUID(),
          fingerprint: hash,
          proposal,
          status: 'pending_approval',
          createdAt: new Date(currentMs).toISOString(),
          updatedAt: new Date(currentMs).toISOString(),
          events: [{ type: 'created', at: new Date(currentMs).toISOString() }]
        };
        document.records.push(record);
        document.records = document.records.slice(-maxRecords);
        await save(document);
        return { created: true, record };
      });
    },
    updateStatus(id, status, note = '') {
      return serialize(async () => {
        const allowed = new Set(['pending_approval', 'approved_for_sandbox', 'testing', 'passed', 'failed', 'rejected', 'awaiting_merge_approval', 'merged', 'awaiting_deploy_approval', 'deployed', 'rolled_back']);
        if (!allowed.has(status)) throw new Error('Invalid improvement status');
        const document = await load();
        const record = document.records.find(item => item.id === id);
        if (!record) throw new Error('Improvement record not found');
        const timestamp = now();
        const at = (timestamp instanceof Date ? timestamp : new Date(timestamp)).toISOString();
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
