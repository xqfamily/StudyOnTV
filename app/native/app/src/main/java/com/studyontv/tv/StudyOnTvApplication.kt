package com.studyontv.tv

import android.app.Application
import android.os.Build
import android.webkit.WebView

/**
 * Android 9+ (API 28+) 禁止主进程（GateOverlay / ParentActivity）与 :gate 子进程（MainActivity / GateActivity）
 * 共用同一个 WebView 数据目录，否则在任一进程持有目录锁时另一进程启动 WebView 会直接崩溃（crbug.com/558377）。
 * 在 Application.onCreate() 最早期为非主进程设置独立 suffix 即可彻底根治。
 */
class StudyOnTvApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val proc = try { Application.getProcessName() } catch (_: Throwable) { null }
            if (!proc.isNullOrBlank() && proc != packageName) {
                val suffix = proc.substringAfter(':', proc)
                    .replace(Regex("[^a-zA-Z0-9._-]"), "_")
                    .ifBlank { "sub" }
                try {
                    WebView.setDataDirectorySuffix(suffix)
                } catch (_: Throwable) {
                }
            }
        }
    }
}
