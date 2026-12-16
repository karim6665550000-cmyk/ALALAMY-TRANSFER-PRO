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

test('automatically falls back to the next configured provider after an upstream failure', async () => {
  const oldKeys = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY
  };
  const oldFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-openai-key';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    if (String(url).includes('api.openai.com')) {
      return { ok: false, status: 503, json: async () => ({ error: { message: 'temporarily unavailable' } }) };
    }
    return {
      ok: true, status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'أهلاً، أنا ألكسا.' }] } }] })
    };
  };

  try {
    const result = await chatWithAssistant({ messages: [{ role: 'user', content: 'أهلاً' }] });
    assert.equal(result.provider, 'gemini');
    assert.equal(result.fallbackUsed, true);
    assert.deepEqual(result.attemptedProviders, ['openai', 'gemini']);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKeys.OPENAI_API_KEY === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKeys.OPENAI_API_KEY;
    if (oldKeys.GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKeys.GEMINI_API_KEY;
  }
});

test('an explicitly selected provider does not silently switch to another provider', async () => {
  const oldKeys = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY
  };
  const oldFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-openai-key';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: false, status: 503, json: async () => ({ error: { message: 'temporarily unavailable' } }) };
  };

  try {
    await assert.rejects(
      () => chatWithAssistant({ provider: 'openai', messages: [{ role: 'user', content: 'أهلاً' }] }),
      /تعذر الحصول على رد/
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKeys.OPENAI_API_KEY === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKeys.OPENAI_API_KEY;
    if (oldKeys.GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKeys.GEMINI_API_KEY;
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
