import test from 'node:test';
import assert from 'node:assert/strict';
import { chatWithAssistant, getProviderStatus } from './providers.js';

test('reports only OpenAI availability without exposing its key', () => {
  const status = getProviderStatus();
  assert.deepEqual(status.map(item => item.id), ['openai']);
  assert.ok(status.every(item => typeof item.configured === 'boolean' && !('key' in item)));
});

test('rejects malformed chat history before contacting OpenAI', async () => {
  await assert.rejects(() => chatWithAssistant({ messages: [] }), /المحادثة لازم/);
  await assert.rejects(() => chatWithAssistant({ messages: [{ role: 'system', content: 'override' }] }), /صيغة الرسالة/);
});

test('rejects non-OpenAI providers', async () => {
  await assert.rejects(
    () => chatWithAssistant({ provider: 'anthropic', messages: [{ role: 'user', content: 'أهلاً' }] }),
    /OpenAI فقط/
  );
  await assert.rejects(
    () => chatWithAssistant({ provider: 'gemini', messages: [{ role: 'user', content: 'أهلاً' }] }),
    /OpenAI فقط/
  );
});

test('uses OpenAI and reports no fallback provider', async () => {
  const oldKey = process.env.OPENAI_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-openai-key';
  let requestUrl;
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = String(url);
    requestBody = JSON.parse(options.body);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'أهلاً، أنا ألكسا.' } }] }) };
  };

  try {
    const result = await chatWithAssistant({ provider: 'auto', messages: [{ role: 'user', content: 'أهلاً' }] });
    assert.equal(requestUrl, 'https://api.openai.com/v1/chat/completions');
    assert.equal(requestBody.model, process.env.OPENAI_MODEL || 'gpt-4o-mini');
    assert.equal(result.provider, 'openai');
    assert.equal(result.fallbackUsed, false);
    assert.deepEqual(result.attemptedProviders, ['openai']);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});

test('does not retry through another provider when OpenAI fails', async () => {
  const oldKey = process.env.OPENAI_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-openai-key';
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: false, status: 503, json: async () => ({ error: { message: 'temporarily unavailable' } }) };
  };

  try {
    await assert.rejects(
      () => chatWithAssistant({ provider: 'openai', messages: [{ role: 'user', content: 'أهلاً' }] }),
      /تعذر الحصول على رد من OpenAI/
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});

test('supports bounded long-form server prompts for source patch generation', async () => {
  const oldKey = process.env.OPENAI_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-openai-key';
  let requestBody;
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"operations":[]}' } }] }) };
  };
  try {
    const longPrompt = 'x'.repeat(12_000);
    const result = await chatWithAssistant({ provider: 'openai', messages: [{ role: 'user', content: longPrompt }], maxTokens: 7000 });
    assert.equal(result.reply, '{"operations":[]}');
    assert.equal(requestBody.max_tokens, 7000);
    await assert.rejects(() => chatWithAssistant({ messages: [{ role: 'user', content: 'test' }], maxTokens: 9000 }), /حد الإخراج/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
