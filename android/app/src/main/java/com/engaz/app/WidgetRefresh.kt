package com.engaz.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import java.util.Calendar
import java.util.TimeZone

object WidgetRefresh {
    const val ACTION = "com.engaz.app.REFRESH"

    private val providers = listOf(
        SmallWidgetProvider::class.java,
        MediumWidgetProvider::class.java,
        LargeWidgetProvider::class.java,
    )

    /** تحديث كل الـ Widgets الموجودة */
    fun all(c: Context) {
        val mgr = AppWidgetManager.getInstance(c)
        for (cls in providers) {
            val ids = mgr.getAppWidgetIds(ComponentName(c, cls))
            if (ids.isEmpty()) continue
            val i = Intent(c, cls).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            c.sendBroadcast(i)
            // القوائم: أعد تحميل البيانات
            mgr.notifyAppWidgetViewDataChanged(ids, R.id.task_list)
        }
        scheduleMidnight(c)
    }

    fun hasAny(c: Context): Boolean {
        val mgr = AppWidgetManager.getInstance(c)
        return providers.any { mgr.getAppWidgetIds(ComponentName(c, it)).isNotEmpty() }
    }

    private fun pending(c: Context): PendingIntent {
        val i = Intent(c, WidgetRefreshReceiver::class.java).setAction(ACTION)
        return PendingIntent.getBroadcast(c, 77, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    /** تحديث مع بداية اليوم الجديد بتوقيت القاهرة (يظهر مهام اليوم الجديد حتى لو التطبيق مقفول) */
    fun scheduleMidnight(c: Context) {
        val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        if (!hasAny(c)) {
            am.cancel(pending(c))
            return
        }
        val cal = Calendar.getInstance(TimeZone.getTimeZone("Africa/Cairo"))
        cal.add(Calendar.DAY_OF_YEAR, 1)
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 20)
        cal.set(Calendar.MILLISECOND, 0)
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pending(c))
    }
}
