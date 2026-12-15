package com.alalamy.transfer

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.*
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.RejectedExecutionException

class TransferServer(
    private val port: Int,
    private val token: String,
    private val report: (String) -> Unit
) {
    @Volatile private var running = false
    private var socket: ServerSocket? = null
    private val clients = ThreadPoolExecutor(4, 4, 0L, TimeUnit.MILLISECONDS, ArrayBlockingQueue(8))

    fun start() {
        try {
            socket = ServerSocket(port)
            running = true
            report("الاستقبال يعمل — امسح رمز QR من الجهاز الآخر")
            while (running) {
                val client = socket?.accept() ?: break
                try { clients.execute { handle(client) } } catch (_: RejectedExecutionException) {
                    try { respond(client, 503, "Server busy") } catch (_: Exception) {}
                    try { client.close() } catch (_: Exception) {}
                }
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
                val requestParts = request.split(" ")
                if (requestParts.size != 3 || requestParts[0] != "POST" ||
                    requestParts[2] != "HTTP/1.1" || requestParts[1].isBlank()) {
                    respond(s, 400, "Invalid request")
                    return
                }
                val path = requestParts[1]
                if (path.substringBefore("?") != "/upload") {
                    respond(s, 404, "Not found")
                    return
                }
                val parsedHeaders = mutableMapOf<String, MutableList<String>>()
                for (line in lines.drop(1).filter { it.isNotEmpty() }) {
                    val separator = line.indexOf(':')
                    if (separator <= 0) {
                        respond(s, 400, "Malformed header")
                        return
                    }
                    val key = line.substring(0, separator).trim().lowercase()
                    val value = line.substring(separator + 1).trim()
                    parsedHeaders.getOrPut(key) { mutableListOf() }.add(value)
                }
                if (parsedHeaders.containsKey("transfer-encoding")) {
                    respond(s, 400, "Transfer-Encoding is not supported")
                    return
                }
                val lengths = parsedHeaders["content-length"]
                if (lengths == null || lengths.size != 1 ||
                    lengths[0].isBlank() || !lengths[0].all { it.isDigit() }) {
                    respond(s, 400, "Invalid Content-Length")
                    return
                }
                val length = lengths[0].toLongOrNull() ?: -1L
                if (length < 0L || length > 1024L * 1024L * 1024L) {
                    respond(s, 400, "Invalid file size")
                    return
                }
                val query = path.substringAfter("?", "")
                val params = mutableMapOf<String, String>()
                for (item in query.split("&").filter { it.isNotEmpty() }) {
                    val pair = item.split("=", limit = 2)
                    if (pair.size != 2) {
                        respond(s, 400, "Malformed query")
                        return
                    }
                    val key = URLDecoder.decode(pair[0], "UTF-8")
                    val value = URLDecoder.decode(pair[1], "UTF-8")
                    if (params.put(key, value) != null) {
                        respond(s, 400, "Duplicate query parameter")
                        return
                    }
                }
                if (params["token"] != token) {
                    respond(s, 403, "Invalid session")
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
            503 -> "Service Unavailable"
            else -> "Bad Request"
        }
        val header = "HTTP/1.1 $code $reason\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
        socket.getOutputStream().apply { write(header.toByteArray(Charsets.US_ASCII)); write(bytes); flush() }
    }

    fun stop() {
        running = false
        try { socket?.close() } catch (_: Exception) {}
        clients.shutdownNow()
    }
}