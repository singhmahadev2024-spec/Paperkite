package app.paperkite.nativeapp

import android.graphics.Bitmap
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.ViewModelProvider
import androidx.test.platform.app.InstrumentationRegistry
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.Page
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import java.io.File

/** A wide screen shows the library beside the open document. */
@OptIn(ExperimentalTestApi::class)
class TabletTest {
    private val instrumentation get() = InstrumentationRegistry.getInstrumentation()
    private val context get() = instrumentation.targetContext

    private fun shell(command: String) = android.os.ParcelFileDescriptor.AutoCloseInputStream(instrumentation.uiAutomation.executeShellCommand(command)).use { it.readBytes() }

    @get:Rule(order = 0) val tablet = object : ExternalResource() {
        override fun before() {
            shell("wm size 2560x1600")
            shell("wm density 320")
            File(context.filesDir, "library.json").delete()
            context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE).edit().clear().putBoolean("welcomed", true).commit()
            Thread.sleep(3000)
        }

        override fun after() {
            shell("wm size reset")
            shell("wm density reset")
            File(context.filesDir, "library.json").delete()
            context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE).edit().clear().commit()
        }
    }
    @get:Rule(order = 1) val app = createAndroidComposeRule<MainActivity>()

    @Test
    fun libraryStaysBesideTheDocument() {
        val model = ViewModelProvider(app.activity)[AppModel::class.java]
        app.runOnUiThread {
            for (name in listOf("Lease", "Bill")) {
                val image = model.images.save(Bitmap.createBitmap(60, 80, Bitmap.Config.ARGB_8888))
                model.addDoc(Doc(name, name, listOf(Page(name + "-page", image)), System.currentTimeMillis()))
            }
        }
        app.waitUntilAtLeastOneExists(hasText("Lease"), 60_000)
        app.onNodeWithText("Lease").performClick()
        app.waitUntilAtLeastOneExists(hasText("Export PDF"), 60_000)
        // the other document is still there to be picked, and replaces the open one
        app.onNodeWithText("Bill").performClick()
        app.waitForIdle()
        assertEquals(listOf(Screen.Home, Screen.Document("Bill")), model.stack.toList())
    }
}
