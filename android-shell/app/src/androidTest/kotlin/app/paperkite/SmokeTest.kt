package app.paperkite

import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.provider.MediaStore
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Runs on an emulator: the bundled app loads, reads text from a picture and saves a PDF. */
@RunWith(AndroidJUnit4::class)
class SmokeTest {
    private lateinit var scenario: ActivityScenario<MainActivity>

    private fun js(code: String): String {
        var result = ""
        val done = CountDownLatch(1)
        scenario.onActivity { it.web.evaluateJavascript(code) { value -> result = value; done.countDown() } }
        assertTrue("no answer from the page", done.await(20, TimeUnit.SECONDS))
        return result
    }

    private fun waitFor(what: String, code: String, seconds: Int = 60) {
        repeat(seconds * 2) {
            if (js(code) == "true") return
            Thread.sleep(500)
        }
        throw AssertionError("timed out waiting for $what; page shows: " + js("document.body.innerText.slice(0, 400)"))
    }

    private fun click(label: String) {
        val find = "[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '$label')"
        waitFor("button $label", "!!$find")
        js("$find.click()")
    }

    @Test
    fun loadsReadsAndSaves() {
        scenario = ActivityScenario.launch(MainActivity::class.java)
        click("Skip")
        assertEquals("\"function\"", js("typeof window.PaperkiteAndroid?.postMessage"))
        assertEquals("\"function\"", js("typeof navigator.mediaDevices?.getUserMedia"))
        js(
            """(() => {
              const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), x = c.getContext('2d')
              x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#000'; x.font = '80px serif'; x.fillText('giraffe report', 100, 300)
              c.toBlob(b => {
                const data = new DataTransfer(); data.items.add(new File([b], 'p.jpg', { type: 'image/jpeg' }))
                const input = document.querySelector('input[type=file]'); input.files = data.files
                input.dispatchEvent(new Event('change', { bubbles: true }))
              }, 'image/jpeg')
            })()"""
        )
        waitFor("the imported page", "!!document.querySelector('img[alt=\"Page 1\"]')")
        js(
            """window.read = false; setInterval(() => { const r = indexedDB.open('paperkite'); r.onsuccess = () => {
              const g = r.result.transaction('state').objectStore('state').get('main')
              g.onsuccess = () => { window.read = JSON.stringify(g.result.docs[0]?.pages[0].text?.words ?? '').includes('giraffe'); r.result.close() } } }, 1000)"""
        )
        waitFor("text recognition", "window.read", 180)

        val before = downloads()
        click("Export PDF")
        click("Save PDF")
        for (i in 1..120) {
            if (downloads() > before) break
            Thread.sleep(500)
        }
        assertTrue("no PDF in Downloads", downloads() > before)

        // the recent document reaches the widgets
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        // Android's JSON writes "/" as "\/", so parse rather than search the text
        fun recent(): String {
            val saved = context.getSharedPreferences("paperkite", 0).getString("widgets", null) ?: return ""
            return JSONObject(saved).getJSONArray("recent").optJSONObject(0)?.getString("route") ?: ""
        }
        for (i in 1..40) {
            if (recent().startsWith("doc/")) break
            Thread.sleep(500)
        }
        assertTrue("widgets got no recent document", recent().startsWith("doc/"))

        // an image shared from outside can be added to that document
        val shared = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, "shared.jpg")
            put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
        })!!
        context.contentResolver.openOutputStream(shared)!!.use {
            Bitmap.createBitmap(600, 800, Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.WHITE) }.compress(Bitmap.CompressFormat.JPEG, 90, it)
        }
        context.startActivity(Intent(context, MainActivity::class.java).setAction(Intent.ACTION_SEND).setType("image/jpeg")
            .putExtra(Intent.EXTRA_STREAM, shared).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val add = "[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Add to '))"
        waitFor("the question where to put the image", "!!$add")
        js("$add.click()")
        waitFor("the second page", "!!document.querySelector('img[alt=\"Page 2\"]')")
        shoot("home")
        scenario.close()
    }

    private fun downloads(): Int {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        return context.contentResolver.query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, null, null, null, null)?.use { it.count } ?: 0
    }

    private fun shoot(name: String) {
        val bitmap = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot() ?: return
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        context.openFileOutput("$name.png", 0).use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
