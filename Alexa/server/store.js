import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function createStore(filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
  let data;
  try {
    data = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    data = { feedback: [], proposals: [] };
  }
  data.feedback ??= [];
  data.proposals ??= [];
  return {
    feedback: data.feedback,
    proposals: data.proposals,
    save: () => writeFileSync(filePath, JSON.stringify({ feedback: data.feedback, proposals: data.proposals }, null, 2), { mode: 0o600 })
  };
}
