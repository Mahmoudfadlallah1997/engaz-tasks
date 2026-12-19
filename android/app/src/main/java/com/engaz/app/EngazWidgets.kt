package com.engaz.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import java.text.NumberFormat
import java.util.Locale

private fun ar(n: Int): String = NumberFormat.getInstance(Locale("ar", "EG")).format(n.toLong())

private fun openApp(c: Context): PendingIntent =
    PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

abstract class BaseWidgetProvider : AppWidgetProvider() {
    override fun onEnabled(context: Context) {
        WidgetRefresh.scheduleMidnight(context)
    }

    override fun onDisabled(context: Context) {
        WidgetRefresh.scheduleMidnight(context)
    }
}

/** صغيرة: العنوان + النسبة + المتبقي + شريط التقدم */
class SmallWidgetProvider : BaseWidgetProvider() {
    override fun onUpdate(context: Context, mgr: AppWidgetManager, ids: IntArray) {
        val v = WidgetStore.dayView(context)
        for (id in ids) {
            val rv = RemoteViews(context.packageName, R.layout.engaz_widget_small)
            if (v == null || v.total == 0) {
                rv.setTextViewText(R.id.percent, if (v == null) "—" else "٠")
                rv.setTextViewText(R.id.remaining, if (v == null) "افتح إنجاز للتحديث" else "لا توجد مهام لليوم")
                rv.setProgressBar(R.id.progress, 100, 0, false)
            } else {
                rv.setTextViewText(R.id.percent, ar(v.percent) + "٪")
                rv.setTextViewText(R.id.remaining, "المتبقي: " + ar(v.remaining))
                rv.setProgressBar(R.id.progress, 100, v.percent, false)
            }
            rv.setOnClickPendingIntent(R.id.root, openApp(context))
            mgr.updateAppWidget(id, rv)
        }
    }
}

/** متوسطة وكبيرة: التاريخ + النسبة + قائمة مهام بمربعات إنجاز */
abstract class ListWidgetProvider(private val limit: Int) : BaseWidgetProvider() {
    override fun onUpdate(context: Context, mgr: AppWidgetManager, ids: IntArray) {
        val v = WidgetStore.dayView(context)
        for (id in ids) {
            val rv = RemoteViews(context.packageName, R.layout.engaz_widget_list)
            rv.setTextViewText(R.id.date_label, v?.label ?: "إنجاز")
            if (v == null || v.total == 0) {
                rv.setTextViewText(R.id.percent, if (v == null) "—" else "٠٪")
                rv.setTextViewText(R.id.remaining, if (v == null) "افتح إنجاز للتحديث" else "لا توجد مهام لليوم")
                rv.setProgressBar(R.id.progress, 100, 0, false)
            } else {
                rv.setTextViewText(R.id.percent, ar(v.percent) + "٪")
                rv.setTextViewText(R.id.remaining, "المتبقي: " + ar(v.remaining) + " من " + ar(v.total))
                rv.setProgressBar(R.id.progress, 100, v.percent, false)
            }

            val svc = Intent(context, TaskListService::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                .putExtra("limit", limit)
            svc.data = Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME))
            rv.setRemoteAdapter(R.id.task_list, svc)
            rv.setEmptyView(R.id.task_list, R.id.empty)

            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val template = PendingIntent.getActivity(context, 2, Intent(context, WidgetActionActivity::class.java), flags)
            rv.setPendingIntentTemplate(R.id.task_list, template)
            rv.setOnClickPendingIntent(R.id.header, openApp(context))

            mgr.updateAppWidget(id, rv)
            mgr.notifyAppWidgetViewDataChanged(id, R.id.task_list)
        }
    }
}

class MediumWidgetProvider : ListWidgetProvider(3)
class LargeWidgetProvider : ListWidgetProvider(0)
