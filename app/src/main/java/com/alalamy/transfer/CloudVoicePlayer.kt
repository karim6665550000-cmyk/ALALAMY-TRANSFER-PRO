package com.alalamy.transfer

import android.content.Context
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Requests Egyptian neural speech from the ALALAMY backend.
 * The Azure credential is never stored in or sent from this Android app.
 */
class CloudVoicePlayer(context: Context, private val serviceBaseUrl: String) {
    private val appContext = context.applicationContext
    private val worker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val generation = AtomicInteger(0)
    private var player: MediaPlayer? = null
    @Volatile private var closed = false

    fun speak(text: String, onFallback: () -> Unit) {
        val requestId = generation.incrementAndGet()
        val base = serviceBaseUrl.trim().trimEnd('/')
        if (closed || !base.startsWith("https://", ignoreCase = true)) {
            onFallback()
            return
        }

        worker.execute {
            var audioFile: File? = null
            try {
                val connection = (URL("$base/api/tts").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 8_000
                    readTimeout = 30_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    setRequestProperty("Accept", "audio/mpeg")
                }
                try {
                    val body = JSONObject().put("text", text).toString().toByteArray(Charsets.UTF_8)
                    connection.outputStream.use { it.write(body) }
                    if (connection.responseCode != HttpURLConnection.HTTP_OK ||
                        !connection.contentType.orEmpty().startsWith("audio/")) {
                        throw IllegalStateException("Cloud voice service returned an invalid response")
                    }
                    audioFile = File.createTempFile("alalamy-voice-", ".mp3", appContext.cacheDir)
                    connection.inputStream.use { input ->
                        audioFile.outputStream().use { output -> input.copyTo(output) }
                    }
                } finally {
                    connection.disconnect()
                }

                val readyFile = audioFile
                mainHandler.post {
                    if (closed || generation.get() != requestId || readyFile == null) {
                        readyFile?.delete()
                        return@post
                    }
                    releasePlayer()
                    try {
                        player = MediaPlayer().apply {
                            setDataSource(readyFile.absolutePath)
                            setOnPreparedListener { media ->
                                if (generation.get() == requestId && !closed) media.start()
                                else {
                                    media.release()
                                    readyFile.delete()
                                }
                            }
                            setOnCompletionListener { media ->
                                media.release()
                                if (player === media) player = null
                                readyFile.delete()
                            }
                            setOnErrorListener { media, _, _ ->
                                media.release()
                                if (player === media) player = null
                                readyFile.delete()
                                if (generation.get() == requestId && !closed) onFallback()
                                true
                            }
                            prepareAsync()
                        }
                    } catch (_: Exception) {
                        releasePlayer()
                        readyFile.delete()
                        if (generation.get() == requestId && !closed) onFallback()
                    }
                }
            } catch (_: Exception) {
                audioFile?.delete()
                mainHandler.post {
                    if (generation.get() == requestId && !closed) onFallback()
                }
            }
        }
    }

    fun stop() {
        generation.incrementAndGet()
        if (Looper.myLooper() == Looper.getMainLooper()) releasePlayer()
        else mainHandler.post { releasePlayer() }
    }

    private fun releasePlayer() {
        try {
            player?.setOnCompletionListener(null)
            player?.setOnErrorListener(null)
            player?.release()
        } catch (_: Exception) {
            // Best-effort cleanup.
        } finally {
            player = null
        }
    }

    fun close() {
        closed = true
        stop()
        worker.shutdownNow()
    }
}
