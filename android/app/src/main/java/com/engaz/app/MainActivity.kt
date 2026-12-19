package com.engaz.app

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(EngazNativePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
