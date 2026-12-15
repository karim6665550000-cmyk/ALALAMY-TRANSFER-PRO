package com.alalamy.transfer

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Bundle
import android.provider.MediaStore
import android.view.Gravity
import android.view.View
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.zxing.BarcodeFormat
import com.google.zxing.MultiFormatWriter
import com.google.zxing.integration.android.IntentIntegrator
import java.io.*
import java.net.*
import java.security.SecureRandom
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private lateinit var status: TextView
    private lateinit var qrImage: ImageView
    private lateinit var receiveButton: Button
    private lateinit var sendButton: Button
    private var server: TransferServer? = null
    private var receiverToken: String? = null
    private val pool = Executors.newCachedThreadPool()
    private val port = 8988
    private val pickFiles = 410
    private val cameraRequest = 411

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AppContextHolder.resolver = contentResolver
        buildUi()
    }

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 28, 24, 24)
            setBackgroundColor(Color.rgb(7, 21, 34))
            gravity = Gravity.CENTER_HORIZONTAL
        }
        val title = TextView(this).apply {
            text = "ALALAMY TRANSFER PRO"
            textSize = 23f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        }
        val subtitle = TextView(this).apply {
            text = "نقل ملفاتك بسهولة عبر شبكة Wi‑Fi"
            textSize = 15f
            setTextColor(Color.rgb(170, 190, 205))
            gravity = Gravity.CENTER
            setPadding(0, 10, 0, 26)
        }
        status = TextView(this).apply {
            text = "جاهز للاتصال"
            textSize = 15f
            setTextColor(Color.rgb(22, 199, 183))
            gravity = Gravity.CENTER
            setPadding(8, 12, 8, 12)
        }
        receiveButton = Button(this).apply {
            text = "استقبال الملفات عبر QR"
            setOnClickListener { startReceiving() }
        }
        sendButton = Button(this).apply {
            text = "إرسال الملفات — امسح QR"
            setOnClickListener { scanReceiver() }
        }
        qrImage = ImageView(this).apply {
            visibility = View.GONE
            adjustViewBounds = true
            setPadding(12, 12, 12, 12)
            setBackgroundColor(Color.WHITE)
        }
        val hint = TextView(this).apply {
            text = "للاستقبال: اضغط استقبال واعرض الرمز للجهاز المُرسل.\nللإرسال: امسح رمز الجهاز المستقبل ثم اختر الملفات."
            textSize = 13f
            setTextColor(Color.LTGRAY)
            gravity = Gravity.CENTER
            setPadding(8, 22, 8, 8)
        }
        root.addView(title, match())
        root.addView(subtitle, match())
        root.addView(status, match())
        root.addView(receiveButton, match())
        root.addView(sendButton, match())
        val agentButton = Button(this).apply {
            text = "ALALAMY AI AGENT — المساعد الذكي"
            setOnClickListener { showAgentDialog() }
        }
        root.addView(agentButton, match())
        val voiceButton = Button(this).apply {
            text = "🎙 المساعد الصوتي وتنفيذ الأوامر"
            setOnClickListener { startActivity(Intent(this@MainActivity, VoiceAgentActivity::class.java)) }
        }
        root.addView(voiceButton, match())
        root.addView(qrImage, LinearLayout.LayoutParams(260, 260).apply { gravity = Gravity.CENTER; topMargin = 18 })
        root.addView(hint, match())
        setContentView(root)
    }


    private fun showAgentDialog() {
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(20, 12, 20, 8)
        }
        val conversation = TextView(this).apply {
            text = "ALALAMY AI AGENT\nأهلاً بك. أقدر أفحص الاتصال وأساعدك في تشغيل الإرسال والاستقبال."
            textSize = 15f
            setTextColor(Color.rgb(20, 35, 50))
            setPadding(8, 8, 8, 16)
        }
        val input = EditText(this).apply {
            hint = "اكتب سؤالك أو الأمر..."
            minLines = 1
            maxLines = 3
        }
        val send = Button(this).apply { text = "إرسال للمساعد" }
        val diagnose = Button(this).apply { text = "فحص الاتصال الآن" }
        val receive = Button(this).apply { text = "تشغيل الاستقبال" }
        val scan = Button(this).apply { text = "مسح QR للإرسال" }
        panel.addView(conversation, match())
        panel.addView(input, match())
        panel.addView(send, match())
        panel.addView(diagnose, match())
        panel.addView(receive, match())
        panel.addView(scan, match())
        val dialog = androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle("ALALAMY AI AGENT")
            .setView(panel)
            .setNegativeButton("إغلاق", null)
            .create()

        fun appendAgentReply(question: String) {
            val q = question.trim().lowercase()
            val ip = wifiIp()
            val reply = when {
                q.isBlank() -> "اكتب سؤالك الأول."
                q.contains("فحص") || q.contains("اتصال") || q.contains("واي") || q.contains("wifi") ->
                    if (ip != null) "الفحص المحلي: Wi‑Fi متصل وعنوان الجهاز $ip. حالة الاستقبال: " +
                        if (server != null && receiverToken != null) "تم بدء جلسة استقبال؛ لو رمز QR ظاهر فالجهاز جاهز." else "لم تبدأ جلسة استقبال بعد."
                    else "الفحص المحلي: لا يوجد عنوان Wi‑Fi متاح. اتصل بنفس شبكة Wi‑Fi على الجهازين ثم أعد الفحص."
                q.contains("استقبال") || q.contains("استلم") ->
                    "أقدر أشغّل الاستقبال. اضغط زر «تشغيل الاستقبال» للتنفيذ، وبعد ظهور QR امسحه من الجهاز المُرسل."
                q.contains("ارسال") || q.contains("إرسال") || q.contains("ابعت") ->
                    "لبدء الإرسال لازم تمسح QR المعروض على جهاز الاستقبال، ثم تختار الملفات. اضغط «مسح QR للإرسال»."
                q.contains("qr") || q.contains("كيو") || q.contains("رمز") ->
                    "جهاز الاستقبال يعرض QR بعد تشغيل الاستقبال. جهاز الإرسال يمسح الرمز بالكاميرا."
                q.contains("خطأ") || q.contains("مشكلة") || q.contains("فشل") ->
                    "خلّينا نشخّصها: افحص إن الجهازين على نفس شبكة Wi‑Fi، وإن شاشة الاستقبال تعرض QR. اكتب رسالة الخطأ كما ظهرت."
                else ->
                    "أقدر حاليًا أساعد في تشخيص Wi‑Fi وشرح خطوات النقل. جرّب «فحص الاتصال» أو اكتب تفاصيل المشكلة. المساعد الحالي يعمل محليًا ولا يتصل بخدمة ذكاء اصطناعي سحابية بعد."
            }
            conversation.append("\n\nأنت: $question\nالمساعد: $reply")
            input.text.clear()
        }

        send.setOnClickListener { appendAgentReply(input.text?.toString().orEmpty()) }
        diagnose.setOnClickListener { appendAgentReply("فحص الاتصال") }
        receive.setOnClickListener {
            dialog.dismiss()
            if (wifiIp() == null) {
                setStatus("اتصل بشبكة Wi‑Fi أولاً")
                android.widget.Toast.makeText(this, "لا يوجد اتصال Wi‑Fi متاح", android.widget.Toast.LENGTH_LONG).show()
            } else {
                androidx.appcompat.app.AlertDialog.Builder(this)
                    .setTitle("تأكيد تشغيل الاستقبال")
                    .setMessage("سيتم تشغيل استقبال الملفات على شبكة Wi‑Fi وعرض رمز QR. هل تريد المتابعة؟")
                    .setNegativeButton("إلغاء", null)
                    .setPositiveButton("تشغيل") { _, _ -> startReceiving() }
                    .show()
            }
        }
        scan.setOnClickListener {
            dialog.dismiss()
            androidx.appcompat.app.AlertDialog.Builder(this)
                .setTitle("تأكيد بدء الإرسال")
                .setMessage("سيتم فتح قارئ QR لمسح رمز جهاز الاستقبال. هل تريد المتابعة؟")
                .setNegativeButton("إلغاء", null)
                .setPositiveButton("فتح القارئ") { _, _ -> scanReceiver() }
                .show()
        }
        dialog.show()
    }

    private fun match() = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)

    private fun startReceiving() {
        val ip = wifiIp()
        if (ip == null) {
            setStatus("اتصل بشبكة Wi‑Fi أولاً")
            return
        }
        val token = ByteArray(18).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
        receiverToken = token
        server?.stop()
        qrImage.visibility = View.GONE
        setStatus("جاري تجهيز الاستقبال...")
        val newServer = TransferServer(port, token) { message ->
            runOnUiThread {
                if (message == "الاستقبال يعمل — امسح رمز QR من الجهاز الآخر") {
                    showReceiverQr(ip, token)
                } else {
                    setStatus(message)
                }
            }
        }
        server = newServer
        pool.execute { newServer.start() }
    }

    private fun showReceiverQr(ip: String, token: String) {
        val payload = "http://$ip:$port/?token=$token"
        try {
            val matrix = MultiFormatWriter().encode(payload, BarcodeFormat.QR_CODE, 640, 640)
            val bmp = Bitmap.createBitmap(640, 640, Bitmap.Config.RGB_565)
            for (x in 0 until 640) for (y in 0 until 640) {
                bmp.setPixel(x, y, if (matrix[x, y]) Color.BLACK else Color.WHITE)
            }
            qrImage.setImageBitmap(bmp)
            qrImage.visibility = View.VISIBLE
            setStatus("جهازك جاهز للاستقبال — $ip")
        } catch (e: Exception) {
            setStatus("تعذر إنشاء QR: ${e.message}")
        }
    }

    private fun scanReceiver() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), cameraRequest)
            return
        }
        IntentIntegrator(this).setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
            .setPrompt("امسح رمز الاستقبال من الجهاز الآخر")
            .setBeepEnabled(false).setOrientationLocked(false).initiateScan()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == cameraRequest && grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) scanReceiver()
        else if (requestCode == cameraRequest) setStatus("يلزم السماح بالكاميرا لمسح QR")
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val scan = IntentIntegrator.parseActivityResult(requestCode, resultCode, data)
        if (scan != null) {
            val raw = scan.contents ?: return
            val uri = Uri.parse(raw)
            val host = uri.host
            val token = uri.getQueryParameter("token")
            if (uri.scheme != "http" || host.isNullOrBlank() || uri.port != port ||
                uri.path !in listOf("", "/") || token.isNullOrBlank() || !token.matches(Regex("[a-fA-F0-9]{36}"))) {
                setStatus("رمز QR غير صالح")
                return
            }
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                type = "*/*"
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                addCategory(Intent.CATEGORY_OPENABLE)
            }
            pendingHost = host
            pendingToken = token
            startActivityForResult(pick, pickFiles)
            return
        }
        if (requestCode == pickFiles && resultCode == Activity.RESULT_OK && data != null) {
            val uris = mutableListOf<Uri>()
            data.clipData?.let { clip -> for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri) }
            data.data?.let { if (uris.isEmpty()) uris.add(it) }
            if (uris.isNotEmpty()) pool.execute { uploadFiles(uris) }
        }
    }

    @Volatile private var pendingHost: String? = null
    @Volatile private var pendingToken: String? = null

    private fun uploadFiles(uris: List<Uri>) {
        var sent = 0
        for (uri in uris) {
            var connection: HttpURLConnection? = null
            try {
                val name = queryName(uri)
                val host = pendingHost ?: throw IOException("انتهت جلسة الاتصال؛ امسح QR مرة أخرى")
                val token = pendingToken ?: throw IOException("رمز الجلسة غير موجود")
                val fileSize = querySize(uri)
                if (fileSize < 0L) throw IOException("تعذر تحديد حجم الملف من مصدره")
                val activeConnection = (URL("http://$host:$port/upload?token=$token&name=${URLEncoder.encode(name, "UTF-8")}").openConnection() as HttpURLConnection)
                connection = activeConnection
                activeConnection.requestMethod = "POST"
                activeConnection.doOutput = true
                activeConnection.connectTimeout = 10000
                activeConnection.readTimeout = 300000
                activeConnection.setFixedLengthStreamingMode(fileSize)
                activeConnection.setRequestProperty("Content-Type", "application/octet-stream")
                contentResolver.openInputStream(uri)?.use { input ->
                    activeConnection.outputStream.use { output ->
                        val buffer = ByteArray(64 * 1024)
                        var remaining = fileSize
                        var copied = 0L
                        while (remaining > 0L) {
                            val count = input.read(buffer, 0, minOf(buffer.size.toLong(), remaining).toInt())
                            if (count < 0) throw EOFException("الملف انتهى قبل اكتمال الإرسال")
                            if (count == 0) continue
                            output.write(buffer, 0, count)
                            remaining -= count
                            copied += count
                            if (copied == fileSize || copied % (1024L * 1024L) < buffer.size) {
                                val percent = (copied * 100 / fileSize).toInt()
                                runOnUiThread { setStatus("جاري إرسال $name — $percent%") }
                            }
                        }
                        if (input.read() != -1) throw IOException("حجم الملف اتغير أثناء الإرسال")
                    }
                } ?: throw IOException("تعذر قراءة الملف")
                val code = activeConnection.responseCode
                if (code !in 200..299) throw IOException("رفض جهاز الاستقبال الملف (HTTP $code)")
                sent++
                runOnUiThread { setStatus("تم إرسال $sent من ${uris.size} ملف") }
            } catch (e: Exception) {
                runOnUiThread { setStatus("فشل إرسال الملف: ${e.message ?: "خطأ غير معروف"}") }
            } finally {
                connection?.disconnect()
            }
        }
        runOnUiThread { setStatus("اكتمل الإرسال: $sent من ${uris.size} ملف") }
    }

    private fun querySize(uri: Uri): Long {
        contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                val i = c.getColumnIndex(android.provider.OpenableColumns.SIZE)
                if (i >= 0 && !c.isNull(i)) return c.getLong(i)
            }
        }
        return try {
            contentResolver.openAssetFileDescriptor(uri, "r")?.use { descriptor ->
                descriptor.length.takeIf { it >= 0L } ?: -1L
            } ?: -1L
        } catch (_: Exception) {
            -1L
        }
    }

    private fun queryName(uri: Uri): String {
        var name = "file_${System.currentTimeMillis()}"
        contentResolver.query(uri, null, null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                val i = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                if (i >= 0) name = c.getString(i) ?: name
            }
        }
        return name
    }

    private fun wifiIp(): String? {
        val wifi = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
        val ip = wifi.connectionInfo.ipAddress
        if (ip == 0) return null
        return String.format("%d.%d.%d.%d", ip and 255, ip shr 8 and 255, ip shr 16 and 255, ip shr 24 and 255)
    }

    private fun setStatus(value: String) { status.text = value }

    override fun onDestroy() {
        server?.stop()
        pool.shutdownNow()
        super.onDestroy()
    }
}
