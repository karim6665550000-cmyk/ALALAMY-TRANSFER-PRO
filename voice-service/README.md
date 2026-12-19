# ALALAMY Cloud Voice

خدمة خلفية مستقلة لتحويل ردود مساعد ALALAMY إلى صوت مصري نسائي باستخدام Microsoft Azure AI Speech voice `ar-EG-SalmaNeural`.

## المتطلبات
- Node.js 20 أو أحدث، أو Docker.
- مورد Azure AI Speech ومفتاحه والمنطقة (Region).
- لا تضع مفتاح Azure داخل تطبيق Android أو GitHub.

## التشغيل محليًا
1. انسخ `.env.example` إلى `.env`.
2. أدخل `SPEECH_KEY` و`SPEECH_REGION` من إعدادات مورد Speech.
3. شغّل:

```bash
npm install
npm start
```

الخدمة تعمل افتراضيًا على المنفذ 8080.

## الواجهات
- `GET /health` — حالة الخدمة، من غير كشف بيانات سرية.
- `POST /api/tts` — يستقبل JSON مثل `{"text":"أهلاً بيك"}` ويرجع ملف MP3.

مثال:

```bash
curl -X POST http://localhost:8080/api/tts \
  -H "Content-Type: application/json" \
  -d '{"text":"أهلاً بيك، أنا مساعدتك من العالمي."}' \
  --output reply.mp3
```

## إعدادات البيئة
- `SPEECH_KEY`: مفتاح مورد Azure Speech.
- `SPEECH_REGION`: اسم المنطقة، مثل `eastus`، وليس رابطًا كاملًا.
- `PORT`: منفذ HTTP (الافتراضي 8080).
- `MAX_TEXT_LENGTH`: أقصى طول للنص (الافتراضي 1200).
- `ALLOWED_ORIGINS`: نطاقات الويب المسموح بها مفصولة بفواصل؛ تطبيق Android لا يحتاج CORS.

## الأمان والتشغيل
- المفتاح محفوظ في متغيرات بيئة الخادم فقط.
- حدود طول الرسالة ومعدل الطلبات مفعّلة.
- لا تُسجّل نصوص المستخدم أو مفاتيح الخدمة في السجلات.
- انشر الخدمة خلف HTTPS فقط، وفعّل حدود استخدام/تنبيهات تكلفة في حساب مزود الصوت.
- حد المعدل هنا حماية أساسية على مستوى العملية الواحدة؛ في النشر متعدد النسخ استخدم حدًا موزعًا على مستوى بوابة API أو منصة الاستضافة.
- قبل إتاحة الخدمة للعامة، أضف آلية مصادقة مناسبة لتطبيقك ومراقبة إساءة الاستخدام.

## ربط Android
بعد نشر الخادم على عنوان HTTPS، يضبط عنوان `/api/tts` في إعدادات بناء Android. لا تستخدم عنوان HTTP عام، ولا تضع مفتاح Azure في التطبيق.

## وكيل التطوير الذاتي لألكسا

الواجهة `POST /api/agent/develop` تستقبل طلب تطوير، وترسل ملفات محددة إلى Claude، ثم تنشئ فرعًا منفصلًا وطلب مراجعة Draft على GitHub وتشغّل Workflow بناء Android. لا يتم الدمج إلى فرع التطوير الأساسي أو `main` تلقائيًا.

مثال طلب:

```http
POST /api/agent/develop
Authorization: Bearer YOUR_AGENT_API_TOKEN
Content-Type: application/json

{"task":"حسّن شاشة ألكسا وأصلح مشكلة محددة"}
```

### متغيرات الخادم المطلوبة

- `ANTHROPIC_API_KEY`: مفتاح Claude API.
- `GITHUB_TOKEN`: رمز GitHub محفوظ على الخادم فقط، بصلاحيات Contents (read/write)، Pull requests (write)، وActions (write).
- `AGENT_API_TOKEN`: رمز عشوائي طويل (32 بايت أو أكثر) لحماية نقطة التطوير.
- `GITHUB_REPOSITORY`: اختياري؛ الافتراضي هو `karim6665550000-cmyk/ALALAMY-TRANSFER-PRO`.
- `ANTHROPIC_MODEL`: اختياري؛ الافتراضي `claude-sonnet-4-20250514`.

لا تضع أيًا من هذه المفاتيح داخل APK أو ملفات المستودع. أضفها في Secrets/Environment Variables على منصة استضافة خدمة Node. اضبط أيضًا GitHub Actions Variable باسم `VOICE_API_BASE_URL` على عنوان HTTPS الأساسي للخدمة حتى يصل التطبيق إليها.

عند قول «طوّري نفسك»، يطلب التطبيق رمز الوصول في نافذة مخفية، ويرسله للطلب الحالي فقط ولا يحفظه. ضع نفس قيمة `AGENT_API_TOKEN` في إعدادات الخادم. حد الطلبات حاليًا طلبان في الساعة، والوكيل مقيد بملفات Kotlin الخاصة بألكسا وملف التوثيق. راجع طلب المراجعة ونتيجة البناء قبل قبول أي تغيير.

### حدود مهمة

- نقطة التطوير لا تعمل قبل نشر خدمة Node على HTTPS وإعداد المتغيرات السابقة.
- رمز GitHub ومفتاح Claude لا يغادران الخادم.
- التعديلات تُرفع إلى فرع `agent/alexa-*` وطلب مراجعة Draft؛ لا يوجد دمج تلقائي.
- يجب أن يكون رمز GitHub محدود الصلاحيات، ويمكن إلغاؤه من GitHub في أي وقت.
