import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 8080);
const maxTextLength = Math.min(4000, Math.max(100, Number(process.env.MAX_TEXT_LENGTH || 1200)));
const speechKey = process.env.SPEECH_KEY;
const speechRegion = process.env.SPEECH_REGION;

app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "16kb" }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map((value) => value.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"]
}));

const ttsLimiter = rateLimit({
  windowMs: 60_000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "طلبات كتير في وقت قصير. حاول بعد دقيقة." }
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "ALALAMY Cloud Voice", configured: Boolean(speechKey && speechRegion) });
});

app.post("/api/tts", ttsLimiter, async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "النص مطلوب." });
  if (text.length > maxTextLength) {
    return res.status(413).json({ error: `النص أطول من الحد المسموح (${maxTextLength} حرف).` });
  }
  if (!speechKey || !speechRegion) {
    return res.status(503).json({ error: "خدمة الصوت غير مهيأة على الخادم." });
  }

  const safeText = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&apos;");
  const ssml = `<speak version="1.0" xml:lang="ar-EG"><voice name="ar-EG-SalmaNeural">${safeText}</voice></speak>`;
  const endpoint = `https://${encodeURIComponent(speechRegion)}.tts.speech.microsoft.com/cognitiveservices/v1`;

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": speechKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "ALALAMY-TRANSFER-PRO"
      },
      body: ssml,
      signal: AbortSignal.timeout(25_000)
    });

    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      console.error("Speech provider returned status:", upstream.status);
      return res.status(status).json({ error: "تعذر إنشاء الصوت السحابي حاليًا." });
    }

    const audio = Buffer.from(await upstream.arrayBuffer());
    res.set({
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audio.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    return res.status(200).send(audio);
  } catch (error) {
    console.error("TTS request failed:", error?.name || "unknown");
    return res.status(502).json({ error: "الاتصال بخدمة الصوت فشل." });
  }
});


const agentLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 2,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "تم الوصول للحد المسموح من طلبات التطوير. حاول لاحقًا." }
});

const agentFiles = [
  "app/src/main/java/com/alalamy/transfer/VoiceAgentActivity.kt",
  "app/src/main/java/com/alalamy/transfer/CloudVoicePlayer.kt",
  "voice-service/README.md",
  "voice-service/README.md"
];
const githubApi = "https://api.github.com";
const repository = process.env.GITHUB_REPOSITORY || "karim6665550000-cmyk/ALALAMY-TRANSFER-PRO";
const baseBranch = "rebuild/android-native-v1";

function authorizedAgentRequest(req) {
  const expected = process.env.AGENT_API_TOKEN || "";
  const supplied = (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  if (!expected || !supplied || expectedBytes.length !== suppliedBytes.length) return false;
  return crypto.timingSafeEqual(expectedBytes, suppliedBytes);
}

async function githubRequest(path, options = {}) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is not configured on the server.");
  const response = await fetch(`${githubApi}/repos/${repository}${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(25_000)
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`GitHub request failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

app.post("/api/agent/develop", agentLimiter, async (req, res) => {
  if (!authorizedAgentRequest(req)) {
    return res.status(401).json({ error: "مفتاح ألكسا غير صحيح أو غير مهيأ." });
  }
  const task = typeof req.body?.task === "string" ? req.body.task.trim() : "";
  if (task.length < 5 || task.length > 1000) {
    return res.status(400).json({ error: "اكتب طلب تطوير واضحًا من 5 إلى 1000 حرف." });
  }
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (!anthropicKey || !process.env.GITHUB_TOKEN) {
    return res.status(503).json({ error: "خدمة التطوير غير مهيأة. يلزم إعداد مفاتيح الخادم." });
  }

  try {
    const files = {};
    for (const path of agentFiles) {
      const data = await githubRequest(`/contents/${path}?ref=${encodeURIComponent(baseBranch)}`);
      if (data?.type === "file" && data.content) {
        files[path] = Buffer.from(data.content, "base64").toString("utf8");
      }
    }

    const prompt = [
      "You are a cautious coding agent for the ALALAMY-TRANSFER-PRO Android project.",
      "Return ONLY valid JSON with this exact shape: {\\"summary\\":string,\\"changes\\":[{\\"path\\":string,\\"content\\":string,\\"reason\\":string}]}",
      "Make the smallest complete changes needed for the user's task. Use only these existing paths:",
      agentFiles.join("\n"),
      "Never modify CI workflows, Gradle files, manifests, permissions, secrets, authentication, or files outside this allowlist.",
      "Do not add telemetry, tracking, hidden behavior, destructive actions, or arbitrary command execution.",
      "Keep Android network operations off the UI thread. Preserve Egyptian Arabic UI wording.",
      "Return at most 3 changed files, each under 60000 characters, and do not return unchanged files.",
      "If the task is unsafe, impossible, or requires unavailable credentials, return an empty changes array and explain in summary.",
      "User request: " + task,
      "Current source files (JSON): " + JSON.stringify(files)
    ].join("\n\n");

    const aiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
        max_tokens: 12000,
        temperature: 0,
        messages: [{ role: "user", content: prompt }]
      }),
      signal: AbortSignal.timeout(90_000)
    });
    if (!aiResponse.ok) {
      console.error("Coding provider status:", aiResponse.status);
      return res.status(502).json({ error: "تعذر على خدمة الذكاء الاصطناعي إعداد التعديل." });
    }
    const aiData = await aiResponse.json();
    const raw = (aiData.content || []).filter(item => item.type === "text").map(item => item.text).join("\n").trim();
    const jsonText = raw.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
    const proposal = JSON.parse(jsonText);
    const changes = Array.isArray(proposal.changes) ? proposal.changes : [];
    if (changes.length === 0) {
      return res.status(200).json({ status: "no_changes", summary: String(proposal.summary || "لم يقترح الوكيل تعديلات.") });
    }
    if (changes.length > 3 || changes.some(change =>
      !agentFiles.includes(change.path) ||
      typeof change.content !== "string" ||
      change.content.length > 60_000
    )) {
      return res.status(422).json({ error: "رفض الخادم اقتراحًا خارج حدود الملفات المسموحة." });
    }

    const branch = `agent/alexa-${Date.now()}`;
    const base = await githubRequest(`/git/ref/heads/${baseBranch}`);
    await githubRequest("/git/refs", {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: base.object.sha })
    });

    const changed = [];
    for (const change of changes) {
      const existing = await githubRequest(`/contents/${change.path}?ref=${encodeURIComponent(baseBranch)}`);
      const updated = await githubRequest(`/contents/${change.path}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `Alexa agent: ${String(change.reason || task).slice(0, 100)}`,
          content: Buffer.from(change.content, "utf8").toString("base64"),
          sha: existing.sha,
          branch
        })
      });
      changed.push({ path: change.path, commit: updated.commit.sha });
    }

    await githubRequest("/actions/workflows/android-build.yml/dispatches", {
      method: "POST",
      body: JSON.stringify({ ref: branch })
    });
    const pull = await githubRequest("/pulls", {
      method: "POST",
      body: JSON.stringify({
        title: `Alexa self-improvement: ${String(proposal.summary || task).slice(0, 100)}`,
        body: [
          "## اقتراح تطوير تلقائي من ألكسا",
          "",
          String(proposal.summary || "تعديلات مقترحة."),
          "",
          "### الملفات المعدلة",
          ...changed.map(item => `- \`${item.path}\``),
          "",
          "تم تشغيل بناء Android على الفرع المقترح. راجع التغييرات ونتيجة البناء قبل الدمج."
        ].join("\n"),
        head: branch,
        base: baseBranch,
        draft: true
      })
    });

    return res.status(202).json({
      status: "submitted",
      summary: String(proposal.summary || "تم إعداد اقتراح التطوير."),
      branch,
      pull_request: pull.html_url,
      changed_files: changed.map(item => item.path),
      workflow: `https://github.com/${repository}/actions?query=branch%3A${encodeURIComponent(branch)}`
    });
  } catch (error) {
    console.error("Agent development failed:", error?.message || "unknown");
    return res.status(502).json({ error: "فشلت عملية التطوير قبل اكتمالها. راجع إعدادات الخادم وسجلاته." });
  }
});

app.use((error, _req, res, _next) => {
  if (error?.type === "entity.parse.failed") return res.status(400).json({ error: "صيغة الطلب غير صحيحة." });
  if (error?.message === "Origin not allowed") return res.status(403).json({ error: "Origin not allowed." });
  console.error("Unhandled request error:", error?.message || "unknown");
  return res.status(500).json({ error: "حدث خطأ داخلي." });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`ALALAMY Cloud Voice listening on port ${port}`);
});
