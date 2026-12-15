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

app.use((error, _req, res, _next) => {
  if (error?.type === "entity.parse.failed") return res.status(400).json({ error: "صيغة الطلب غير صحيحة." });
  if (error?.message === "Origin not allowed") return res.status(403).json({ error: "Origin not allowed." });
  console.error("Unhandled request error:", error?.message || "unknown");
  return res.status(500).json({ error: "حدث خطأ داخلي." });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`ALALAMY Cloud Voice listening on port ${port}`);
});
