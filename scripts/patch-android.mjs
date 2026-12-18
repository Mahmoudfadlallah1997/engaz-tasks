// يجهّز مشروع Android المولَّد من Capacitor: يضيف Kotlin والـ Widgets والـ Plugin ويعدّل الـ Manifest وGradle.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const android = join(root, 'android');
const app = join(android, 'app');
const main = join(app, 'src/main');
const overlay = join(root, 'native/android');
if (!existsSync(app)) throw new Error('android/ غير موجود — شغّل: npx cap add android');

// 1) ملفات Kotlin والموارد
rmSync(join(main, 'java/com/engaz/app/MainActivity.java'), { force: true });
cpSync(join(overlay, 'java'), join(main, 'java'), { recursive: true });
cpSync(join(overlay, 'res'), join(main, 'res'), { recursive: true });

// 2) أيقونة التطبيق: PNG قديمة بدل adaptive
for (const d of readdirSync(join(overlay, 'icons'))) cpSync(join(overlay, 'icons', d), join(main, 'res', d), { recursive: true });
rmSync(join(main, 'res/mipmap-anydpi-v26'), { recursive: true, force: true });

// 3) AndroidManifest
const mPath = join(main, 'AndroidManifest.xml');
let m = readFileSync(mPath, 'utf8');
if (!m.includes('SmallWidgetProvider')) {
  const widgets = ['Small', 'Medium', 'Large']
    .map(
      (n) => `
        <receiver android:name=".${n}WidgetProvider" android:exported="true">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/engaz_widget_${n.toLowerCase()}_info" />
        </receiver>`,
    )
    .join('');
  const extra = `${widgets}
        <receiver android:name=".WidgetRefreshReceiver" android:exported="true">
            <intent-filter>
                <action android:name="com.engaz.app.REFRESH" />
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.intent.action.DATE_CHANGED" />
            </intent-filter>
        </receiver>
        <service android:name=".TaskListService" android:permission="android.permission.BIND_REMOTEVIEWS" android:exported="false" />
        <activity android:name=".WidgetActionActivity" android:exported="false" android:excludeFromRecents="true" android:taskAffinity="" android:theme="@android:style/Theme.Translucent.NoTitleBar" />
    `;
  m = m.replace('</application>', `${extra}</application>`);
  m = m.replace('</manifest>', `    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n</manifest>`);
  writeFileSync(mPath, m);
}

// 4) Gradle: تفعيل Kotlin
const rootGradle = join(android, 'build.gradle');
let rg = readFileSync(rootGradle, 'utf8');
if (!rg.includes('kotlin-gradle-plugin')) {
  rg = rg.replace(/(classpath ['"]com\.android\.tools\.build:gradle:[^'"]+['"])/, `$1\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.24'`);
  writeFileSync(rootGradle, rg);
}
const appGradle = join(app, 'build.gradle');
let ag = readFileSync(appGradle, 'utf8');
if (!ag.includes('kotlin-android')) {
  ag = ag.replace(/apply plugin: ['"]com\.android\.application['"]/, `apply plugin: 'com.android.application'\napply plugin: 'kotlin-android'`);
  ag = ag.replace(/android\s*\{/, `android {\n    compileOptions {\n        sourceCompatibility JavaVersion.VERSION_17\n        targetCompatibility JavaVersion.VERSION_17\n    }\n    kotlinOptions {\n        jvmTarget = '17'\n    }`);
  writeFileSync(appGradle, ag);
}
console.log('Android project patched.');
