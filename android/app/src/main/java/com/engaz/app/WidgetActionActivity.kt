package com.engaz.app

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/** نشاط شفاف بيستقبل ضغطات الـ Widget: إنجاز مهمة أو فتحها في التطبيق ثم يقفل نفسه فورًا. */
class WidgetActionActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val key = intent.getStringExtra("key")
        when (intent.getStringExtra("op")) {
            "toggle" -> if (key != null) {
                WidgetStore.toggle(this, key)
                WidgetRefresh.all(this)
            }
            "open" -> {
                if (key != null) WidgetStore.setOpenKey(this, key)
                startActivity(
                    Intent(this, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                )
            }
        }
        finish()
    }
}
