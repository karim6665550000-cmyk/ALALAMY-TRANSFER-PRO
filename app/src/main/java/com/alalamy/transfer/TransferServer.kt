package com.alalamy.transfer

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.*
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder

class TransferServer(
    private val port: Int,
    private val token: String,
    private val report: (String) -> Unit
) {
    @Volatile private var running = false
    private var socket: ServerSocket? = null

    fun start() {
        try {
            socket = ServerSocket(port)
            running = true
            report("الاستقبال يعمل — امسح رمز QR من الجهاز الآخر")
            while (running) {
                val client = socket?.accept() ?: break
                Thread { handle(client) }.start()
            }
        } catch (e: Exception) {
            if (running) report("تعذر تشغيل الاستقبال: ${e.message}")
        } finally {
            running = false
            try { socket?.close() } catch (_: Exception) {}
        }
    }

    private fun handle(client: Socket) {
        client.use { s ->
            try {
                s.soTimeout = 300000
                val input = s.getInputStream()
                val headerBytes = ByteArrayOutputStream()
                var matched = 0
                val marker = intArrayOf(13, 10, 13, 10)
                while (headerBytes.size() < 16384 && matched < 4) {
                    val b = input.read()
                    if (b < 0) return
                    headerBytes.write(b)
                    if (b == marker[matched]) matched++ else matched = if (b == 13) 1 else 0
                }
                if (matched < 4) {
                    respond(s, 400, "Invalid headers")
                    return
                }
                val headers = headerBytes.toString("ISO-8859-1")
                val lines = headers.split("\r\n")
                val request = lines.firstOrNull() ?: ""
                if (!request.startsWith("POST ")) {
                    respond(s, 200, "ALALAMY TRANSFER PRO READY")
                    return
                }
                val path = request.split(" ").getOrNull(1) ?: ""
                if (path.substringBefore("?") != "/upload") {
                    respond(s, 404, "Not found")
                    return
                }
                val query = path.substringAfter("?", "")
                val params = query.split("&").mapNotNull {
                    val p = it.split("=", limit = 2)
                    if (p.size == 2) p[0] to URLDecoder.decode(p[1], "UTF-8") else null
                }.toMap()
                if (params["token"] != token) {
                    respond(s, 403, "Invalid session")
                    return
                }
                val length = lines.firstOrNull { it.startsWith("Content-Length:", true) }
                    ?.substringAfter(":")?.trim()?.toLongOrNull() ?: -1L
                if (length < 0L || length > 1024L * 1024L * 1024L) {
                    respond(s, 400, "Invalid file size")
                    return
                }
                val rawName = params["name"] ?: "received_${System.currentTimeMillis()}"
                val safeName = rawName.substringAfterLast('/').substringAfterLast('\\')
                    .replace(Regex("[\\\\/\\u0000-\\u001F\\u007F]"), "_")
                    .trim().take(100).ifBlank { "received_file" }
                saveFile(safeName, input, length)
                respond(s, 200, "OK")
                report("تم استقبال الملف: $safeName")
            } catch (e: Exception) {
                report("خطأ أثناء استقبال ملف: ${e.message}")
                try { respond(s, 500, "Transfer failed") } catch (_: Exception) {}
            }
        }
    }

    private fun saveFile(name: String, input: InputStream, length: Long) {
        val resolver = AppContextHolder.resolver ?: throw IOException("Storage unavailable")
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream")
            if (Build.VERSION.SDK_INT >= 29) put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ALALAMY TRANSFER")
        }
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: throw IOException("Cannot create destination file")
        try {
            resolver.openOutputStream(uri)?.use { out ->
                val buffer = ByteArray(64 * 1024)
                var remaining = length
                while (remaining > 0) {
                    val n = input.read(buffer, 0, minOf(buffer.size.toLong(), remaining).toInt())
                    if (n < 0) throw EOFException("Connection ended before file completed")
                    out.write(buffer, 0, n)
                    remaining -= n
                }
            } ?: throw IOException("Cannot open destination")
        } catch (e: Exception) {
            resolver.delete(uri, null, null)
            throw e
        }
    }

    private fun respond(socket: Socket, code: Int, body: String) {
        val bytes = body.toByteArray(Charsets.UTF_8)
        val reason = when (code) {
            200 -> "OK"
            403 -> "Forbidden"
            404 -> "Not Found"
            500 -> "Internal Server Error"
            else -> "Bad Request"
        }
        val header = "HTTP/1.1 $code $reason\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
        socket.getOutputStream().apply { write(header.toByteArray(Charsets.US_ASCII)); write(bytes); flush() }
    }

    fun stop() {
        running = false
        try { socket?.close() } catch (_: Exception) {}
    }
}