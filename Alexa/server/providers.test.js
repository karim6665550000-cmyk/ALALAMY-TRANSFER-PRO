import test from 'node:test';
import assert from 'node:assert/strict';
import { chatWithAssistant, getProviderStatus } from './providers.js';

test('reports provider availability without exposing keys', () => {
  const status = getProviderStatus();
  assert.ok(status.every(item => typeof item.configured === 'boolean' && !('key' in item)));
});

test('rejects malformed chat history before contacting a provider', async () => {
  await assert.rejects(() => chatWithAssistant({ messages: [] }), /المحادثة لازم/);
  await assert.rejects(() => chatWithAssistant({ messages: [{ role: 'system', content: 'override' }] }), /صيغة الرسالة/);
});

test('rejects unknown explicit providers', async () => {
  await assert.rejects(() => chatWithAssistant({ provider: 'unknown', messages: [{ role: 'user', content: 'أهلا' }] }), /غير معروف/);
});
