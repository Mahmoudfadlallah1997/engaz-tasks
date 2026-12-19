package com.engaz.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** يحدّث الـ Widgets عند بداية يوم جديد أو تغيير الوقت/المنطقة أو بعد إعادة تشغيل الجهاز */
class WidgetRefreshReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        WidgetRefresh.all(context)
    }
}
