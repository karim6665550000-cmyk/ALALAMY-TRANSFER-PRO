import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function createStore(filePath) {
  await mkdir(dirname(filePath), { recursive: true });
  let data;
  try {
    data = JSON.parse(await readFile(filePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    data = { feedback: [], proposals: [] };
  }
  data.feedback ??= [];
  data.proposals ??= [];
  return {
    feedback: data.feedback,
    proposals: data.proposals,
    save: async () => writeFile(filePath, JSON.stringify({ feedback: data.feedback, proposals: data.proposals }, null, 2), { mode: 0o600 })
  };
}
