package com.engaz.app

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import androidx.core.content.ContextCompat

class TaskListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        Factory(applicationContext, intent.getIntExtra("limit", 0))

    private class Factory(private val ctx: Context, private val limit: Int) : RemoteViewsFactory {
        private var rows: List<WidgetStore.TaskRow> = emptyList()

        override fun onCreate() {}
        override fun onDestroy() {}

        override fun onDataSetChanged() {
            val all = WidgetStore.dayView(ctx)?.tasks ?: emptyList()
            // غير المكتملة الأول، وبعدين المكتملة
            val sorted = all.filter { !it.done } + all.filter { it.done }
            rows = if (limit > 0) sorted.take(limit) else sorted
        }

        override fun getCount() = rows.size
        override fun getViewTypeCount() = 1
        override fun getItemId(position: Int) = position.toLong()
        override fun hasStableIds() = false
        override fun getLoadingView(): RemoteViews? = null

        override fun getViewAt(position: Int): RemoteViews {
            val row = rows[position]
            val rv = RemoteViews(ctx.packageName, R.layout.engaz_widget_row)
            rv.setTextViewText(R.id.row_title, row.title)
            rv.setTextColor(
                R.id.row_title,
                if (row.done) ContextCompat.getColor(ctx, R.color.engaz_muted) else ContextCompat.getColor(ctx, R.color.engaz_text),
            )
            rv.setImageViewResource(R.id.row_check, if (row.done) R.drawable.engaz_check_on else R.drawable.engaz_check_off)
            rv.setInt(R.id.row_bar, "setBackgroundColor", priorityColor(row.priority))
            rv.setOnClickFillInIntent(R.id.row_check, Intent().putExtra("op", "toggle").putExtra("key", row.key))
            rv.setOnClickFillInIntent(R.id.row_title, Intent().putExtra("op", "open").putExtra("key", row.key))
            return rv
        }

        private fun priorityColor(p: String): Int = when (p) {
            "high" -> Color.parseColor("#C2410C")
            "low" -> Color.parseColor("#2F855A")
            else -> Color.parseColor("#B7791F")
        }
    }
}
