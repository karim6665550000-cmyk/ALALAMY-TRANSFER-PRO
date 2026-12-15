package com.alalamy.transfer

import android.Manifest
import android.app.AlertDialog
import android.text.InputType
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.wifi.WifiManager
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.util.Locale
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class VoiceAgentActivity : AppCompatActivity(), TextToSpeech.OnInitListener {
    private lateinit var output: TextView
    private lateinit var commandInput: EditText
    private lateinit var statusLabel: TextView
    private lateinit var tts: TextToSpeech
    private lateinit var cloudVoicePlayer: CloudVoicePlayer
    private var speech: SpeechRecognizer? = null
    private val audioPermissionRequest = 7301
    private var ttsReady = false
    private val agentWorker = Executors.newSingleThreadExecutor()

    private val bg = Color.rgb(7, 17, 30)
    private val panel = Color.rgb(16, 31, 49)
    private val panelSoft = Color.rgb(22, 42, 62)
    private val mint = Color.rgb(42, 218, 192)
    private val gold = Color.rgb(238, 190, 103)
    private val white = Color.rgb(244, 248, 252)
    private val muted = Color.rgb(151, 172, 193)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        cloudVoicePlayer = CloudVoicePlayer(this, BuildConfig.VOICE_API_BASE_URL)
        window.statusBarColor = bg
        window.navigationBarColor = bg
        window.decorView.layoutDirection = View.LAYOUT_DIRECTION_RTL

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(18), dp(20), dp(28))
            setBackgroundColor(bg)
            layoutDirection = View.LAYOUT_DIRECTION_RTL
        }

        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val brand = column().apply {
            addView(label("ALALAMY", 13f, mint, true))
            addView(label("ALEXA ASSISTANT", 10f, muted, false))
        }
        val back = pillButton("رجوع", panelSoft, white).apply {
            setOnClickListener { finish() }
        }
        top.addView(brand, LinearLayout.LayoutParams(0, -2, 1f))
        top.addView(back, wrapParams())
        root.addView(top, fullParams())

        val hero = column().apply {
            gravity = Gravity.CENTER
            setPadding(dp(18), dp(24), dp(18), dp(22))
            background = rounded(panel, 26)
        }
        val orb = FrameLayout(this).apply {
            background = GradientDrawable(GradientDrawable.Orientation.TL_BR,
                intArrayOf(Color.rgb(26, 111, 112), Color.rgb(18, 48, 68))).apply {
                shape = GradientDrawable.OVAL
                setStroke(dp(2), mint)
            }
        }
        val orbIcon = TextView(this).apply {
            text = "✦"
            textSize = 48f
            setTextColor(mint)
            gravity = Gravity.CENTER
            typeface = Typeface.DEFAULT_BOLD
        }
        orb.addView(orbIcon, FrameLayout.LayoutParams(-1, -1))
        hero.addView(orb, LinearLayout.LayoutParams(dp(104), dp(104)).apply { bottomMargin = dp(14) })
        hero.addView(label("ألكسا", 22f, white, true))
        hero.addView(label("اتكلم معايا أو اكتب طلبك", 13f, muted, false).apply {
            setPadding(0, dp(6), 0, dp(12))
        })
        statusLabel = label("●  جاهز للمساعدة", 12f, mint, true).apply {
            setPadding(dp(14), dp(8), dp(14), dp(8))
            background = rounded(Color.rgb(17, 61, 62), 30)
        }
        hero.addView(statusLabel)
        root.addView(hero, fullParams().apply { topMargin = dp(22) })

        val responseCard = column().apply {
            setPadding(dp(16), dp(15), dp(16), dp(16))
            background = rounded(panel, 20)
        }
        val responseHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        responseHeader.addView(label("المحادثة", 15f, white, true),
            LinearLayout.LayoutParams(0, -2, 1f))
        responseHeader.addView(label("ALEXA", 10f, mint, true))
        responseCard.addView(responseHeader)
        output = label("أهلاً بيك! أنا ألكسا، مساعدتك الذكية. أقدر أساعدك في البحث على الإنترنت وفتح إعدادات الاتصال وفحص شبكة Wi‑Fi.", 15f, white, false).apply {
            setLineSpacing(dp(4).toFloat(), 1f)
            setPadding(0, dp(14), 0, dp(2))
        }
        responseCard.addView(output, fullParams())
        root.addView(responseCard, fullParams().apply { topMargin = dp(14) })

        val inputCard = column().apply {
            setPadding(dp(14), dp(13), dp(14), dp(14))
            background = rounded(panel, 20)
        }
        inputCard.addView(label("اكتب رسالتك", 13f, muted, true))
        commandInput = EditText(this).apply {
            hint = "مثال: افتح إعدادات الواي فاي"
            textSize = 14f
            setTextColor(white)
            setHintTextColor(Color.rgb(112, 135, 157))
            setPadding(dp(13), dp(12), dp(13), dp(12))
            maxLines = 3
            background = rounded(panelSoft, 13)
            layoutDirection = View.LAYOUT_DIRECTION_RTL
        }
        inputCard.addView(commandInput, fullParams().apply { topMargin = dp(9) })

        val actions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val voiceButton = pillButton("🎙  تحدث الآن", mint, Color.rgb(5, 28, 35), true).apply {
            setOnClickListener { startVoiceInput() }
        }
        val runButton = pillButton("إرسال  ➤", gold, Color.rgb(39, 29, 13), true).apply {
            setOnClickListener { executeCommand(commandInput.text?.toString().orEmpty()) }
        }
        actions.addView(voiceButton, LinearLayout.LayoutParams(0, dp(50), 1f).apply { marginEnd = dp(7) })
        actions.addView(runButton, LinearLayout.LayoutParams(0, dp(50), 1f).apply { marginStart = dp(7) })
        inputCard.addView(actions, fullParams().apply { topMargin = dp(12) })
        root.addView(inputCard, fullParams().apply { topMargin = dp(14) })

        val footer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val stopButton = pillButton("إيقاف الصوت", panelSoft, muted).apply {
            setOnClickListener {
                cloudVoicePlayer.stop()
                if (ttsReady) tts.stop()
                showMessage("تم إيقاف الصوت.")
            }
        }
        footer.addView(label("خصوصيتك أولاً • الأوامر تنفذ بعد طلبك", 10f, muted, false),
            LinearLayout.LayoutParams(0, -2, 1f))
        footer.addView(stopButton, wrapParams())
        root.addView(footer, fullParams().apply { topMargin = dp(13) })

        val scroll = ScrollView(this).apply {
            setFillViewport(true)
            isVerticalScrollBarEnabled = false
            addView(root)
            setBackgroundColor(bg)
        }
        setContentView(scroll)

        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            statusLabel.text = "●  الكتابة متاحة — التعرف الصوتي غير متاح"
            statusLabel.setTextColor(gold)
        } else {
            speech = SpeechRecognizer.createSpeechRecognizer(this).also { recognizer ->
                recognizer.setRecognitionListener(object : android.speech.RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        statusLabel.text = "●  سامعك... اتكلم الآن"
                        showMessage("سامعك، اتكلم الآن.")
                    }
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {
                        statusLabel.text = "●  جاري فهم كلامك"
                    }
                    override fun onError(error: Int) {
                        statusLabel.text = "●  جاهز للمساعدة"
                        showMessage("ماقدرتش أتعرف على الكلام. جرّب تاني أو اكتب الأمر.")
                    }
                    override fun onResults(results: Bundle?) {
                        val spoken = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                        runOnUiThread {
                            commandInput.setText(spoken)
                            executeCommand(spoken)
                        }
                    }
                    override fun onPartialResults(partialResults: Bundle?) {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
            }
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun rounded(color: Int, radius: Int): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radius).toFloat()
        }

    private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

    private fun label(textValue: String, size: Float, color: Int, bold: Boolean) =
        TextView(this).apply {
            text = textValue
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER_VERTICAL
        }

    private fun fullParams() = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
    )

    private fun wrapParams() = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
    )

    private fun pillButton(textValue: String, color: Int, textColor: Int, bold: Boolean = false) =
        TextView(this).apply {
            text = textValue
            textSize = 13f
            setTextColor(textColor)
            gravity = Gravity.CENTER
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(dp(15), dp(11), dp(15), dp(11))
            background = rounded(color, 14)
            isClickable = true
            isFocusable = true
        }

    private fun startVoiceInput() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), audioPermissionRequest)
            return
        }
        beginListening()
    }

    private fun beginListening() {
        val recognizer = speech ?: run {
            speak("التعرف الصوتي غير متاح على الجهاز.")
            return
        }
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-EG")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "اتكلم بالأمر اللي عايز تنفذه")
        }
        try {
            recognizer.startListening(intent)
        } catch (_: Exception) {
            speak("تعذر تشغيل الميكروفون. راجع صلاحية الميكروفون.")
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == audioPermissionRequest && grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) beginListening()
        else if (requestCode == audioPermissionRequest) speak("لازم تسمح باستخدام الميكروفون لتشغيل الأوامر الصوتية.")
    }

    private fun executeCommand(raw: String) {
        val command = raw.trim()
        if (command.isBlank()) {
            speak("اكتب الأمر أو اضغط تحدث الآن.")
            return
        }
        val normalized = command.lowercase(Locale.ROOT)
        when {
            normalized.contains("ابحث عن") || normalized.startsWith("search ") -> {
                val query = if (normalized.contains("ابحث عن")) command.substringAfter("ابحث عن").trim() else command.substringAfter(" ")
                if (query.isBlank()) speak("قول لي أبحث عن إيه.") else {
                    speak("هفتح البحث على الإنترنت عن $query")
                    val search = Intent(Intent.ACTION_WEB_SEARCH).putExtra(android.app.SearchManager.QUERY, query)
                    try { startActivity(search) } catch (_: Exception) {
                        startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.google.com/search?q=" + android.net.Uri.encode(query))))
                    }
                }
            }
            normalized.contains("إعدادات الواي") || normalized.contains("اعدادات الواي") || normalized.contains("wifi settings") -> {
                speak("هفتح إعدادات الواي فاي.")
                startActivity(Intent(Settings.ACTION_WIFI_SETTINGS))
            }
            normalized.contains("إعدادات التطبيق") || normalized.contains("اعدادات التطبيق") -> {
                speak("هفتح إعدادات التطبيق.")
                startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:$packageName")))
            }
            normalized.contains("فحص الاتصال") || normalized.contains("افحص الاتصال") || normalized.contains("حالة النت") -> {
                val wifi = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
                val ip = wifi.connectionInfo.ipAddress
                val reply = if (ip == 0) "مش قادر أحدد عنوان واي فاي حالي. راجع اتصال الشبكة." else {
                    val address = String.format("%d.%d.%d.%d", ip and 255, ip shr 8 and 255, ip shr 16 and 255, ip shr 24 and 255)
                    "عنوان الواي فاي الحالي هو $address. ده فحص محلي، مش اختبار لسرعة الإنترنت."
                }
                speak(reply)
            }
            normalized.contains("افتح المتصفح") || normalized.contains("افتح الإنترنت") || normalized.contains("افتح الانترنت") -> {
                speak("هفتح المتصفح.")
                startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.google.com")))
            }
            normalized.contains("اسمك") || normalized.contains("اسم المساعد") ||
                normalized.contains("مين انتي") || normalized.contains("مين أنت") ||
                normalized.contains("انت مين") || normalized.contains("انتي مين") -> {
                speak("أنا ألكسا، مساعدتك الصوتية. أقدر أساعدك في الأوامر المتاحة على جهازك.")
            }
            normalized.contains("طوري نفسك") || normalized.contains("طوّري نفسك") ||
                normalized.contains("طور نفسك") || normalized.contains("ابدئي التطوير") ||
                normalized.contains("طوري") && normalized.contains("نفسك") -> {
                startSelfDevelopment(command)
            }
            normalized.contains("إيقاف الصوت") || normalized.contains("اسكت") -> {
                cloudVoicePlayer.stop()
                if (ttsReady) tts.stop()
                showMessage("تم إيقاف الصوت.")
            }
            else -> speak("الأمر ده مش ضمن الأوامر المسموح بتنفيذها حاليًا. تقدر تطلب البحث على الإنترنت، فتح إعدادات الواي فاي، فتح المتصفح، أو فحص الاتصال.")
        }
    }

    private fun startSelfDevelopment(task: String) {
        val base = BuildConfig.VOICE_API_BASE_URL.trim().trimEnd('/')
        if (!base.startsWith("https://", ignoreCase = true)) {
            speak("خدمة التطوير السحابي لسه مش متوصلة. لازم إعداد رابط الخادم الآمن الأول.")
            return
        }

        val tokenInput = EditText(this).apply {
            hint = "مفتاح ألكسا من مسؤول الخادم"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setSingleLine(true)
        }
        AlertDialog.Builder(this)
            .setTitle("تأكيد التطوير الذاتي")
            .setMessage("هحلل طلبك وأجهز تغييرات على فرع منفصل، وبعدها أشغل اختبار البناء. أدخل مفتاح الوصول المخصص للخادم.")
            .setView(tokenInput)
            .setNegativeButton("إلغاء", null)
            .setPositiveButton("ابدئي") { _, _ ->
                val token = tokenInput.text?.toString()?.trim().orEmpty()
                if (token.length < 20) {
                    speak("مفتاح الوصول غير مكتمل.")
                    return@setPositiveButton
                }
                showMessage("ألكسا بتحلل طلب التطوير وبتجهز التغييرات...")
                statusLabel.text = "●  جاري التطوير"
                agentWorker.execute {
                    var connection: HttpURLConnection? = null
                    try {
                        connection = (URL("$base/api/agent/develop").openConnection() as HttpURLConnection).apply {
                            requestMethod = "POST"
                            connectTimeout = 15_000
                            readTimeout = 150_000
                            doOutput = true
                            setRequestProperty("Content-Type", "application/json; charset=utf-8")
                            setRequestProperty("Authorization", "Bearer $token")
                        }
                        val body = org.json.JSONObject().put("task", task).toString().toByteArray(Charsets.UTF_8)
                        connection.outputStream.use { it.write(body) }
                        val code = connection.responseCode
                        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                        val payload = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                        val result = org.json.JSONObject(payload.ifBlank { "{}" })
                        runOnUiThread {
                            statusLabel.text = "●  جاهز للمساعدة"
                            when (result.optString("status")) {
                                "submitted" -> {
                                    val summary = result.optString("summary", "تم إرسال اقتراح التطوير.")
                                    val pr = result.optString("pull_request")
                                    output.text = "$summary\\n\\nطلب المراجعة: $pr\\n\\nالبناء بدأ على GitHub. راجع النتيجة قبل دمج أي تغيير."
                                    speak("جهزت اقتراح التطوير ورفعته للمراجعة. البناء بدأ، ومش هادمج أي تغيير تلقائيًا.")
                                }
                                "no_changes" -> speak(result.optString("summary", "ملقتش تعديل مناسب أطبقه."))
                                else -> speak(result.optString("error", "حصلت مشكلة أثناء التطوير."))
                            }
                        }
                    } catch (_: Exception) {
                        runOnUiThread {
                            statusLabel.text = "●  جاهز للمساعدة"
                            speak("تعذر الاتصال بخدمة التطوير. راجع اتصال الإنترنت وإعدادات الخادم.")
                        }
                    } finally {
                        connection?.disconnect()
                    }
                }
            }
            .show()
    }

    private fun showMessage(message: String) {
        runOnUiThread { output.text = message }
    }

    private fun speak(message: String) {
        showMessage(message)
        cloudVoicePlayer.speak(message) {
            if (ttsReady) tts.speak(message, TextToSpeech.QUEUE_FLUSH, null, "alalamy-agent")
        }
    }

    override fun onInit(statusCode: Int) {
        if (statusCode == TextToSpeech.SUCCESS) {
            configureEgyptianVoice()
            if (ttsReady) speak("أهلاً بيك! أنا ألكسا. قولي تحب أساعدك في إيه؟")
        }
    }

    private fun configureEgyptianVoice() {
        // Prefer an explicitly female Arabic/Egyptian voice when the installed
        // Android TTS engine exposes one. Voice gender metadata is not standard,
        // so names are checked best-effort and a local Arabic fallback is used.
        val available = try { tts.voices.orEmpty() } catch (_: Exception) { emptySet() }
        val arabic = available.filter { it.locale.language.equals("ar", true) }
        val egyptian = arabic.filter { it.locale.country.equals("EG", true) }
        val femaleMarkers = listOf("female", "woman", "feminine", "amira", "laila", "layla", "hoda", "sara")
        val preferred = (egyptian + arabic)
            .distinctBy { it.name }
            .firstOrNull { voice ->
                val name = voice.name.lowercase(Locale.ROOT)
                femaleMarkers.any { marker -> name.contains(marker) }
            }
            ?: egyptian.firstOrNull()
            ?: arabic.firstOrNull()

        try {
            if (preferred != null) {
                tts.voice = preferred
                ttsReady = true
            } else {
                val result = tts.setLanguage(Locale("ar", "EG"))
                ttsReady = result != TextToSpeech.LANG_MISSING_DATA &&
                    result != TextToSpeech.LANG_NOT_SUPPORTED
            }
            tts.setPitch(1.12f)
            tts.setSpeechRate(0.94f)
        } catch (_: Exception) {
            val result = tts.setLanguage(Locale("ar", "EG"))
            ttsReady = result != TextToSpeech.LANG_MISSING_DATA &&
                result != TextToSpeech.LANG_NOT_SUPPORTED
        }
    }

    override fun onDestroy() {
        speech?.destroy()
        agentWorker.shutdownNow()
        if (::cloudVoicePlayer.isInitialized) cloudVoicePlayer.close()
        if (::tts.isInitialized) {
            tts.stop()
            tts.shutdown()
        }
        super.onDestroy()
    }
}