package com.engaz.app

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

/** الجسر بين الواجهة (TypeScript) والتخزين الأصلي والـ Widgets. */
@CapacitorPlugin(name = "EngazNative")
class EngazNativePlugin : Plugin() {

    private fun stateFile() = File(context.filesDir, "engaz_state.json")

    @PluginMethod
    fun getState(call: PluginCall) {
        val ret = JSObject()
        val f = stateFile()
        if (f.exists()) ret.put("value", f.readText(Charsets.UTF_8))
        call.resolve(ret)
    }

    @PluginMethod
    fun setState(call: PluginCall) {
        val value = call.getString("value")
        if (value == null) {
            call.reject("value required")
            return
        }
        try {
            val f = stateFile()
            val tmp = File(f.parentFile, f.name + ".tmp")
            tmp.writeText(value, Charsets.UTF_8)
            if (!tmp.renameTo(f)) {
                f.writeText(value, Charsets.UTF_8)
                tmp.delete()
            }
            call.resolve()
        } catch (e: Exception) {
            call.reject("write failed: " + e.message)
        }
    }

    @PluginMethod
    fun clearState(call: PluginCall) {
        stateFile().delete()
        call.resolve()
    }

    @PluginMethod
    fun setSnapshot(call: PluginCall) {
        val value = call.getString("value")
        if (value == null) {
            call.reject("value required")
            return
        }
        WidgetStore.saveSnapshot(context, value)
        WidgetRefresh.all(context)
        call.resolve()
    }

    @PluginMethod
    fun drainQueue(call: PluginCall) {
        val ret = JSObject()
        ret.put("value", WidgetStore.drainQueue(context))
        call.resolve(ret)
    }

    @PluginMethod
    fun consumeOpenKey(call: PluginCall) {
        val ret = JSObject()
        val k = WidgetStore.consumeOpenKey(context)
        if (k != null) ret.put("value", k)
        call.resolve(ret)
    }
}
