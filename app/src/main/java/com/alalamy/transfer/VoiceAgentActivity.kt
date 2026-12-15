package com.alalamy.transfer

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.view.ViewGroup
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.util.Locale

class VoiceAgentActivity : AppCompatActivity(), TextToSpeech.OnInitListener {
    private lateinit var output: TextView
    private lateinit var commandInput: EditText
    private lateinit var tts: TextToSpeech
    private var speech: SpeechRecognizer? = null
    private val audioPermissionRequest = 7301
    private var ttsReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 24)
        }
        val title = TextView(this).apply {
            text = "ALALAMY AI — المساعد الصوتي"
            textSize = 22f
            setPadding(0, 0, 0, 16)
        }
        output = TextView(this).apply {
            text = "اتكلم أو اكتب أمرًا. أقدر أفتح إعدادات Wi‑Fi وأبحث على الإنترنت وأفحص الاتصال."
            textSize = 16f
            setPadding(0, 12, 0, 18)
        }
        commandInput = EditText(this).apply {
            hint = "اكتب الأمر هنا..."
            maxLines = 3
        }
        val voiceButton = Button(this).apply {
            text = "🎙 تحدث الآن"
            setOnClickListener { startVoiceInput() }
        }
        val runButton = Button(this).apply {
            text = "تنفيذ الأمر"
            setOnClickListener { executeCommand(commandInput.text?.toString().orEmpty()) }
        }
        val stopButton = Button(this).apply {
            text = "إيقاف الصوت"
            setOnClickListener { if (ttsReady) tts.stop() }
        }
        root.addView(title, fullWidth())
        root.addView(output, fullWidth())
        root.addView(commandInput, fullWidth())
        root.addView(voiceButton, fullWidth())
        root.addView(runButton, fullWidth())
        root.addView(stopButton, fullWidth())
        setContentView(ScrollView(this).apply { addView(root) })
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            output.text = "التعرف الصوتي غير متاح على هذا الجهاز. تقدر تكتب الأوامر بدل الكلام."
        } else {
            speech = SpeechRecognizer.createSpeechRecognizer(this).also { recognizer ->
                recognizer.setRecognitionListener(object : android.speech.RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) { showMessage("سامعك، اتكلم الآن.") }
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) { showMessage("ماقدرتش أتعرف على الكلام. جرّب تاني أو اكتب الأمر.") }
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

    private fun fullWidth() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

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
            normalized.contains("إيقاف الصوت") || normalized.contains("اسكت") -> {
                if (ttsReady) tts.stop()
                showMessage("تم إيقاف الصوت.")
            }
            else -> speak("الأمر ده مش ضمن الأوامر المسموح بتنفيذها حاليًا. تقدر تطلب البحث على الإنترنت، فتح إعدادات الواي فاي، فتح المتصفح، أو فحص الاتصال.")
        }
    }

    private fun showMessage(message: String) {
        runOnUiThread { output.text = message }
    }

    private fun speak(message: String) {
        showMessage(message)
        if (ttsReady) tts.speak(message, TextToSpeech.QUEUE_FLUSH, null, "alalamy-agent")
    }

    override fun onInit(statusCode: Int) {
        if (statusCode == TextToSpeech.SUCCESS) {
            val result = tts.setLanguage(Locale("ar", "EG"))
            ttsReady = result != TextToSpeech.LANG_MISSING_DATA && result != TextToSpeech.LANG_NOT_SUPPORTED
            if (ttsReady) speak("أهلاً بك في المساعد الصوتي. قول لي عايز تعمل إيه.")
        }
    }

    override fun onDestroy() {
        speech?.destroy()
        if (::tts.isInitialized) {
            tts.stop()
            tts.shutdown()
        }
        super.onDestroy()
    }
}