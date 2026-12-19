package com.engaz.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * مصدر بيانات الـ Widget: لقطة JSON بيكتبها التطبيق (TypeScript) وفيها النسب محسوبة مسبقًا.
 * الـ Kotlin بيقرا بس، وعند الإنجاز من الـ Widget بيسجّل العملية في طابور يطبّقه التطبيق عند فتحه.
 */
object WidgetStore {
    private const val PREFS = "engaz_widget"
    private val lock = Any()

    data class TaskRow(val key: String, val title: String, val priority: String, val done: Boolean)
    data class DayView(val label: String, val percent: Int, val remaining: Int, val total: Int, val tasks: List<TaskRow>)

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** تاريخ اليوم بتوقيت القاهرة */
    fun todayKey(): String {
        val f = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        f.timeZone = TimeZone.getTimeZone("Africa/Cairo")
        return f.format(Date())
    }

    fun saveSnapshot(c: Context, json: String) {
        synchronized(lock) { prefs(c).edit().putString("snapshot", json).apply() }
    }

    private fun loadSnapshot(c: Context): JSONObject? {
        val s = prefs(c).getString("snapshot", null) ?: return null
        return try { JSONObject(s) } catch (e: Exception) { null }
    }

    fun dayView(c: Context): DayView? {
        return synchronized(lock) {
        val snap = loadSnapshot(c) ?: return null
        val day = snap.optJSONObject("days")?.optJSONObject(todayKey()) ?: return null
        val arr = day.optJSONArray("tasks") ?: JSONArray()
        val rows = ArrayList<TaskRow>()
        var done = 0
        for (i in 0 until arr.length()) {
            val t = arr.getJSONObject(i)
            val d = t.optBoolean("done")
            if (d) done++
            rows.add(TaskRow(t.getString("key"), t.optString("title"), t.optString("priority"), d))
        }
        val pbd = day.optJSONArray("percentByDone")
        val percent = if (pbd != null && done < pbd.length()) pbd.optInt(done, 0) else 0
        // المتبقية = المهام الظاهرة غير المكتملة، والمؤجلة مش بتظهر هنا
        DayView(day.optString("label"), percent, rows.count { !it.done }, day.optInt("total"), rows)
        }
    }

    /** عكس حالة مهمة من الـ Widget: تحديث اللقطة فورًا + تسجيلها في الطابور */
    fun toggle(c: Context, key: String) {
        synchronized(lock) {
            val snap = loadSnapshot(c) ?: return
            val date = key.substringAfterLast('|')
            val day = snap.optJSONObject("days")?.optJSONObject(date) ?: return
            val tasks = day.optJSONArray("tasks") ?: return
            var newDone: Boolean? = null
            for (i in 0 until tasks.length()) {
                val t = tasks.getJSONObject(i)
                if (t.getString("key") == key) {
                    newDone = !t.optBoolean("done")
                    t.put("done", newDone)
                    break
                }
            }
            if (newDone == null) return
            prefs(c).edit().putString("snapshot", snap.toString()).apply()

            val queue = JSONArray(prefs(c).getString("queue", "[]"))
            val out = JSONArray()
            for (i in 0 until queue.length()) {
                val q = queue.getJSONObject(i)
                if (q.getString("key") != key) out.put(q)
            }
            val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
            iso.timeZone = TimeZone.getTimeZone("UTC")
            out.put(JSONObject().put("key", key).put("done", newDone).put("at", iso.format(Date())))
            prefs(c).edit().putString("queue", out.toString()).apply()
        }
    }

    fun drainQueue(c: Context): String = synchronized(lock) {
        val s = prefs(c).getString("queue", "[]") ?: "[]"
        prefs(c).edit().putString("queue", "[]").apply()
        s
    }

    fun setOpenKey(c: Context, key: String) {
        prefs(c).edit().putString("open_key", key).apply()
    }

    fun consumeOpenKey(c: Context): String? {
        val k = prefs(c).getString("open_key", null)
        if (k != null) prefs(c).edit().remove("open_key").apply()
        return k
    }
}
