const CONFIG = {
  openai: { key: 'OPENAI_API_KEY', model: process.env.OPENAI_MODEL || 'gpt-4o-mini' },
  anthropic: { key: 'ANTHROPIC_API_KEY', model: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest' },
  gemini: { key: 'GEMINI_API_KEY', model: process.env.GEMINI_MODEL || 'gemini-2.0-flash' }
};

const SYSTEM_PROMPT = 'أنت ألكسا، مساعد ذكي عام تتحدث بالعربية المصرية بشكل طبيعي وواضح. أجب عن مختلف الموضوعات بصدق. لا تدّعِ أنك نفذت إجراءً على جهاز أو حساب أو الإنترنت إلا إذا أعادت أداة موثوقة نتيجة نجاح فعلية. إذا طلب المستخدم إجراءً لا تملك له أداة متصلة، وضّح ذلك واقترح ما يمكنك فعله. لا تطلب كلمات المرور أو مفاتيح API.';

function classifyTask(messages) {
  const last = messages.at(-1)?.content || '';
  if (/\b(code|debug|program|build|api|برمج|كود|صلح|طور|مشكلة تقنية)\b/i.test(last)) return 'reasoning';
  if (/\b(search|latest|today|news|weather|ابحث|آخر|النهارده|الآن|الأخبار|الطقس)\b/i.test(last)) return 'research';
  return 'general';
}

function chooseProvider(requested, messages) {
  const available = Object.keys(CONFIG).filter(name => Boolean(process.env[CONFIG[name].key]));
  if (requested && requested !== 'auto') {
    if (!CONFIG[requested]) throw Object.assign(new Error('مزود الذكاء الاصطناعي غير معروف.'), { statusCode: 400 });
    if (!process.env[CONFIG[requested].key]) throw Object.assign(new Error(`مفتاح ${requested} غير مضبوط على الخادم.`), { statusCode: 503 });
    return requested;
  }
  if (!available.length) throw Object.assign(new Error('لم يتم إعداد أي مزود ذكاء اصطناعي على الخادم بعد.'), { statusCode: 503 });
  const task = classifyTask(messages);
  const preference = task === 'reasoning' ? ['anthropic', 'openai', 'gemini'] : task === 'research' ? ['gemini', 'openai', 'anthropic'] : ['openai', 'gemini', 'anthropic'];
  return preference.find(name => available.includes(name));
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
    throw Object.assign(new Error('المحادثة لازم تحتوي من رسالة واحدة إلى 30 رسالة.'), { statusCode: 400 });
  }
  const clean = messages.map(item => {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string' || !item.content.trim() || item.content.length > 6000) {
      throw Object.assign(new Error('صيغة الرسالة غير صحيحة.'), { statusCode: 400 });
    }
    return { role: item.role, content: item.content.trim() };
  });
  if (clean.at(-1).role !== 'user') throw Object.assign(new Error('آخر رسالة لازم تكون من المستخدم.'), { statusCode: 400 });
  return clean;
}

async function callOpenAI(messages) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: CONFIG.openai.model, messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages], temperature: 0.7 })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'OpenAI request failed');
  return data.choices?.[0]?.message?.content || '';
}

async function callAnthropic(messages) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: CONFIG.anthropic.model, max_tokens: 1400, system: SYSTEM_PROMPT, messages })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Anthropic request failed');
  return (data.content || []).filter(part => part.type === 'text').map(part => part.text).join('\n');
}

async function callGemini(messages) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.gemini.model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const contents = messages.map(item => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: [{ text: item.content }] }));
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents, generationConfig: { temperature: 0.7, maxOutputTokens: 1400 } })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Gemini request failed');
  return (data.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('');
}

export function getProviderStatus() {
  return Object.entries(CONFIG).map(([id, config]) => ({ id, configured: Boolean(process.env[config.key]), model: config.model }));
}

export async function chatWithAssistant({ messages, provider = 'auto' }) {
  const clean = normalizeMessages(messages);
  const selected = chooseProvider(provider, clean);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    // fetch timeout is applied per request through the signal below.
    const call = selected === 'openai' ? callOpenAI : selected === 'anthropic' ? callAnthropic : callGemini;
    const reply = await Promise.race([
      call(clean, controller.signal),
      new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(Object.assign(new Error('Provider timeout'), { statusCode: 504 })), { once: true }))
    ]);
    if (!reply.trim()) throw Object.assign(new Error('مزود الذكاء الاصطناعي رجّع ردًا فارغًا.'), { statusCode: 502 });
    return { reply, provider: selected, task: classifyTask(clean) };
  } catch (error) {
    if (error.name === 'AbortError') throw Object.assign(new Error('انتهت مهلة الرد. حاول مرة تانية.'), { statusCode: 504 });
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
