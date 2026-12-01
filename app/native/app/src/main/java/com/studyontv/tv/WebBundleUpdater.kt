package com.studyontv.tv

import android.content.Context
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.ZipInputStream
import javax.net.ssl.HttpsURLConnection

/**
 * 电视端前端 Web 资源（web 目录）云端热更新引擎：
 * - 从云端拉取 manifest 与 bundle.zip（~65KB），严格校验 SHA-256 与 Zip Slip；
 * - 校验核心入口文件完好后原子切换 active.json，仅保留当前 + 上一版；
 * - 任意单文件缺失、读取失败或 APK 升级后自动回落 APK 内置 assets/，杜绝白屏变砖。
 */
object WebBundleUpdater {
    private const val ROOT_NAME = "web_ota"
    private const val ACTIVE_FILE = "active.json"
    private const val MAX_ZIP_BYTES = 5 * 1024 * 1024
    private const val MAX_EXTRACT_BYTES = 15 * 1024 * 1024
    private const val MAX_FILES = 200
    private const val CHECK_COOLDOWN_MS = 6 * 3600_000L

    private val REQUIRED_FILES = listOf(
        "web/index.html",
        "web/assets/js/lesson.js",
        "web/assets/css/features.css"
    )

    @Volatile private var cachedLoaded = false
    @Volatile private var cachedVersion = ""
    @Volatile private var cachedDir: File? = null
    @Volatile private var lastCheckAt = 0L

    data class UpdateResult(val updated: Boolean, val version: String, val message: String)

    private fun rootDir(context: Context): File = File(context.applicationContext.filesDir, ROOT_NAME)

    @Synchronized
    private fun ensureLoaded(context: Context) {
        if (cachedLoaded) return
        cachedLoaded = true
        val root = rootDir(context)
        val metaFile = File(root, ACTIVE_FILE)
        if (!metaFile.isFile) {
            cachedVersion = ""
            cachedDir = null
            return
        }
        try {
            val obj = JSONObject(metaFile.readText(Charsets.UTF_8))
            val ver = obj.optString("version", "").trim()
            val apkCode = obj.optInt("apkCode", 0)
            // 如果重装了更高版本号的 APK，优先使用新 APK 内置网页，直到云端发布新包
            if (ver.isEmpty() || apkCode < BuildConfig.VERSION_CODE) {
                cachedVersion = ""
                cachedDir = null
                return
            }
            val dir = File(root, "v_$ver")
            if (REQUIRED_FILES.all { File(dir, it).isFile }) {
                cachedVersion = ver
                cachedDir = dir
            } else {
                cachedVersion = ""
                cachedDir = null
            }
        } catch (_: Throwable) {
            cachedVersion = ""
            cachedDir = null
        }
    }

    fun activeVersion(context: Context): String {
        ensureLoaded(context)
        return cachedVersion
    }

    /** 优先从已激活的热更新目录读取 web 目录文件，缺失或失败返回 null（由 LanServer 无缝回落 APK assets）。 */
    fun readFileBytes(context: Context, assetPath: String): ByteArray? {
        if (!assetPath.startsWith("web/") || assetPath.contains("..")) return null
        ensureLoaded(context)
        val dir = cachedDir ?: return null
        return try {
            val target = File(dir, assetPath)
            val canonRoot = dir.canonicalPath
            val canonTarget = target.canonicalPath
            if (!canonTarget.startsWith(canonRoot + File.separator) || !target.isFile) return null
            target.readBytes()
        } catch (_: Throwable) {
            null
        }
    }

    @Synchronized
    fun rollback(context: Context): Boolean {
        val app = context.applicationContext
        val root = rootDir(app)
        try {
            File(root, ACTIVE_FILE).delete()
        } catch (_: Throwable) { }
        cachedVersion = ""
        cachedDir = null
        cachedLoaded = true
        DeviceRuntime.lanServer()?.invalidateStaticCache()
        LessonStore.pushCloudEvent("web_updated", JSONObject().put("version", "").put("rollback", true))
        Diag.info("WebOTA", "rolled back to built-in APK web assets")
        return true
    }

    @Synchronized
    fun checkAndUpdate(context: Context, force: Boolean = false, hintedVersion: String = ""): UpdateResult {
        val app = context.applicationContext
        val origin = Prefs.cloudOrigin(app).trim().trimEnd('/')
        if (origin.isEmpty()) return UpdateResult(false, activeVersion(app), "未配置云端地址")

        val curVer = activeVersion(app)
        val now = System.currentTimeMillis()
        val hintDiffers = hintedVersion.isNotBlank() && hintedVersion != curVer
        if (!force && !hintDiffers && now - lastCheckAt < CHECK_COOLDOWN_MS) {
            return UpdateResult(false, curVer, "cooldown")
        }
        lastCheckAt = now

        try {
            val manifestText = httpGetBytes(app, "$origin/ziyin/tv/web-bundle/manifest", 256 * 1024).toString(Charsets.UTF_8)
            val rootJson = JSONObject(manifestText)
            val data = rootJson.optJSONObject("data") ?: return UpdateResult(false, curVer, "清单为空")
            if (!data.optBoolean("available", false)) {
                return UpdateResult(false, curVer, "云端暂未发布热更新包")
            }
            val newVer = data.optString("version", "").trim()
            val expectedSha = data.optString("sha256", "").trim().lowercase()
            val minAppCode = data.optInt("minAppCode", 1)
            val relUrl = data.optString("url", "/ziyin/tv/web-bundle/bundle.zip").trim()

            if (newVer.isEmpty() || !newVer.matches(Regex("[a-zA-Z0-9._-]{4,40}"))) {
                return UpdateResult(false, curVer, "版本号非法")
            }
            if (minAppCode > BuildConfig.VERSION_CODE) {
                return UpdateResult(false, curVer, "需先升级 APK (minAppCode=$minAppCode)")
            }
            if (newVer == curVer && !force) {
                return UpdateResult(false, curVer, "已是最新前端版本 $curVer")
            }

            val fullUrl = if (relUrl.startsWith("http://") || relUrl.startsWith("https://")) relUrl else "$origin$relUrl"
            val zipBytes = httpGetBytes(app, fullUrl, MAX_ZIP_BYTES)
            val actualSha = sha256Hex(zipBytes)
            if (expectedSha.isNotEmpty() && actualSha != expectedSha) {
                Diag.warn("WebOTA", "sha256 mismatch expected=$expectedSha actual=$actualSha")
                return UpdateResult(false, curVer, "校验失败(SHA256不匹配)")
            }

            val root = rootDir(app).apply { mkdirs() }
            val staging = File(root, "staging_${System.currentTimeMillis()}").apply { mkdirs() }
            try {
                extractZipSafely(zipBytes, staging)
                for (req in REQUIRED_FILES) {
                    if (!File(staging, req).isFile) {
                        throw IllegalStateException("缺少核心文件 $req")
                    }
                }
                val targetDir = File(root, "v_$newVer")
                if (targetDir.exists()) targetDir.deleteRecursively()
                if (!staging.renameTo(targetDir)) {
                    staging.copyRecursively(targetDir, overwrite = true)
                    staging.deleteRecursively()
                }
                val meta = JSONObject()
                    .put("version", newVer)
                    .put("sha256", actualSha)
                    .put("apkCode", BuildConfig.VERSION_CODE)
                    .put("activatedAt", System.currentTimeMillis())
                val tmpMeta = File(root, "$ACTIVE_FILE.tmp")
                tmpMeta.writeText(meta.toString(), Charsets.UTF_8)
                val finalMeta = File(root, ACTIVE_FILE)
                if (!tmpMeta.renameTo(finalMeta)) {
                    finalMeta.writeText(meta.toString(), Charsets.UTF_8)
                    tmpMeta.delete()
                }

                cachedVersion = newVer
                cachedDir = targetDir
                cachedLoaded = true
                pruneOldDirs(root, keepNames = setOf(targetDir.name, "v_$curVer"))
                DeviceRuntime.lanServer()?.invalidateStaticCache()
                LessonStore.pushCloudEvent("web_updated", JSONObject().put("version", newVer).put("reload", true))
                Diag.info("WebOTA", "activated web bundle $newVer (${zipBytes.size}B)")
                return UpdateResult(true, newVer, "已热更新至 $newVer")
            } finally {
                if (staging.exists()) staging.deleteRecursively()
            }
        } catch (e: Throwable) {
            Diag.warn("WebOTA", "update failed: ${e.message}")
            return UpdateResult(false, curVer, "热更失败: ${e.message?.take(60)}")
        }
    }

    private fun httpGetBytes(app: Context, url: String, maxBytes: Int): ByteArray {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            if (this is HttpsURLConnection) sslSocketFactory = CloudCerts.sslSocketFactory(app)
            requestMethod = "GET"
            connectTimeout = 6000
            readTimeout = 15000
        }
        return try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            BufferedInputStream(conn.inputStream).use { ins ->
                val out = java.io.ByteArrayOutputStream()
                val buf = ByteArray(8192)
                var total = 0
                while (true) {
                    val n = ins.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > maxBytes) throw IllegalStateException("包体积超限")
                    out.write(buf, 0, n)
                }
                out.toByteArray()
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun extractZipSafely(zipBytes: ByteArray, destDir: File) {
        val canonDest = destDir.canonicalPath + File.separator
        var fileCount = 0
        var totalBytes = 0L
        ZipInputStream(zipBytes.inputStream()).use { zis ->
            val buf = ByteArray(8192)
            while (true) {
                val entry = zis.nextEntry ?: break
                val name = entry.name.replace('\\', '/').trimStart('/')
                if (name.isEmpty() || name.contains("..") || !name.startsWith("web/")) {
                    zis.closeEntry()
                    continue
                }
                val outFile = File(destDir, name)
                if (!outFile.canonicalPath.startsWith(canonDest)) {
                    throw SecurityException("Zip Slip blocked: $name")
                }
                if (entry.isDirectory) {
                    outFile.mkdirs()
                } else {
                    fileCount++
                    if (fileCount > MAX_FILES) throw IllegalStateException("文件数超限")
                    outFile.parentFile?.mkdirs()
                    FileOutputStream(outFile).use { fos ->
                        while (true) {
                            val n = zis.read(buf)
                            if (n <= 0) break
                            totalBytes += n
                            if (totalBytes > MAX_EXTRACT_BYTES) throw IllegalStateException("解压体积超限")
                            fos.write(buf, 0, n)
                        }
                    }
                }
                zis.closeEntry()
            }
        }
    }

    private fun pruneOldDirs(root: File, keepNames: Set<String>) {
        root.listFiles()?.forEach { f ->
            if (f.isDirectory && f.name.startsWith("v_") && f.name !in keepNames) {
                try { f.deleteRecursively() } catch (_: Throwable) { }
            }
        }
    }

    private fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) sb.append(String.format("%02x", b.toInt() and 0xff))
        return sb.toString()
    }
}
