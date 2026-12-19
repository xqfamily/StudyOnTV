package com.studyontv.tv

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.view.KeyEvent
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import javax.net.ssl.HttpsURLConnection








class WebShell(private val context: Context) {

    var onBackPressed: (() -> Unit)? = null

    @SuppressLint("SetJavaScriptEnabled")
    fun create(url: String): WebView {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val web = WebView(context)
        web.setBackgroundColor(TvUi.background(context))
        web.isFocusable = true
        web.isFocusableInTouchMode = true

        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        
        
        s.cacheMode = WebSettings.LOAD_NO_CACHE
        s.loadsImagesAutomatically = true
        s.blockNetworkImage = false
        s.mediaPlaybackRequiresUserGesture = false
        s.allowFileAccess = false
        s.setSupportZoom(false)
        s.builtInZoomControls = false
        s.displayZoomControls = false
        // #141：电视把系统字体调大后，WebView 会把学习页的字再放大一遍，题干被顶出屏幕；
        // 页面自己按 0.5208vw 和「学习页字号」缩放，这里固定 100%，只认家长设置的值
        s.textZoom = 100
        s.useWideViewPort = true
        s.loadWithOverviewMode = false
        s.userAgentString = s.userAgentString + " StudyOnTV/0.1 (AndroidTV)"

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                return !isAllowed(url)
            }

            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                if (request?.method?.equals("GET", ignoreCase = true) == false) return null
                val reqUrl = request?.url?.toString() ?: return null
                if (!shouldProxyCloudMedia(reqUrl)) return null
                return fetchWithCloudCerts(reqUrl)
            }
        }
        web.webChromeClient = WebChromeClient()
        web.loadUrl(url)
        return web
    }

    
    /** Android 5/6 老电视 WebView 缺失 ISRG Root X1/X2，对已绑定云端域名的 HTTPS 图片/媒体走 CloudCerts 严格校验证书代理 */
    private fun shouldProxyCloudMedia(rawUrl: String): Boolean {
        if (Build.VERSION.SDK_INT >= 26) return false
        if (!rawUrl.startsWith("https://")) return false
        return try {
            val targetHost = URL(rawUrl).host.lowercase()
            val allowedHosts = listOf(Prefs.cloudOrigin(context), Prefs.audioBaseUrl(context), "https://tv.icodebug.cn")
                .mapNotNull { try { URL(it).host.lowercase() } catch (_: Throwable) { null } }
                .toSet()
            targetHost in allowedHosts
        } catch (_: Throwable) {
            false
        }
    }

    private fun fetchWithCloudCerts(rawUrl: String): WebResourceResponse? {
        return try {
            val conn = (URL(rawUrl).openConnection() as HttpURLConnection).apply {
                if (this is HttpsURLConnection) {
                    sslSocketFactory = CloudCerts.sslSocketFactory(context)
                    hostnameVerifier = CloudCerts.hostnameVerifier
                }
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 15000
                instanceFollowRedirects = true
            }
            val code = conn.responseCode
            val rawCt = conn.contentType ?: guessMime(rawUrl)
            val mime = rawCt.substringBefore(';').trim().ifEmpty { guessMime(rawUrl) }
            val bytes = (if (code in 200..299) conn.inputStream else conn.errorStream)?.use { it.readBytes() } ?: ByteArray(0)
            conn.disconnect()
            if (code !in 200..299) return null
            val headers = mapOf(
                "Access-Control-Allow-Origin" to "*",
                "Cache-Control" to "public, max-age=86400",
            )
            WebResourceResponse(mime, "utf-8", code, "OK", headers, ByteArrayInputStream(bytes))
        } catch (t: Throwable) {
            Diag.warn("WebShell", "cloud media proxy failed url=${rawUrl.take(80)} err=${t.message}")
            null
        }
    }

    private fun guessMime(url: String): String {
        val path = url.substringBefore('?').lowercase()
        return when {
            path.endsWith(".webp") -> "image/webp"
            path.endsWith(".png") -> "image/png"
            path.endsWith(".gif") -> "image/gif"
            path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
            path.endsWith(".svg") -> "image/svg+xml"
            path.endsWith(".mp3") -> "audio/mpeg"
            else -> "application/octet-stream"
        }
    }

    fun warmUp(url: String) {
        Thread {
            try {
                val c = URL(url).openConnection() as HttpURLConnection
                c.requestMethod = "HEAD"
                c.connectTimeout = 3000
                c.readTimeout = 3000
                c.connect()
                c.inputStream?.close()
                c.disconnect()
            } catch (t: Throwable) {
                
            }
        }.apply { isDaemon = true }.start()
    }

    fun dispatchKey(web: WebView, keyCode: Int, event: KeyEvent?): Boolean {
        val longPress = event?.repeatCount ?: 0
        val js = when (keyCode) {
            KeyEvent.KEYCODE_DPAD_LEFT -> "window.TV&&TV.move('left')"
            KeyEvent.KEYCODE_DPAD_RIGHT -> "window.TV&&TV.move('right')"
            KeyEvent.KEYCODE_DPAD_UP -> "window.TV&&TV.move('up')"
            KeyEvent.KEYCODE_DPAD_DOWN -> "window.TV&&TV.move('down')"
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER ->
                "window.TV&&TV.select()"
            KeyEvent.KEYCODE_BACK -> {
                if (longPress > 2) return false
                web.evaluateJavascript("window.TV&&TV.back()", null)
                return true
            }
            else -> return false
        }
        web.evaluateJavascript(js, null)
        return true
    }

    companion object {
        
        fun isAllowed(url: String?): Boolean {
            if (url == null || url == "about:blank") return true
            val base = PrefsHolder.baseUrl ?: return false
            return try {
                val target = URL(url)
                val source = URL(base)
                target.protocol == source.protocol && target.host == source.host && target.port == source.port
            } catch (t: Throwable) {
                false
            }
        }
    }

    
    object PrefsHolder {
        @Volatile
        var baseUrl: String? = null
    }
}
