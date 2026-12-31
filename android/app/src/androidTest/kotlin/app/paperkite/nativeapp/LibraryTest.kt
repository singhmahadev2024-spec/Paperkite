package app.paperkite.nativeapp

import com.google.android.apps.common.testing.accessibility.framework.AccessibilityCheckResult.AccessibilityCheckResultType
import com.google.android.apps.common.testing.accessibility.framework.integrations.espresso.AccessibilityValidator
import androidx.compose.ui.test.junit4.accessibility.enableAccessibilityChecks
import android.graphics.Bitmap
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.ViewModelProvider
import androidx.test.platform.app.InstrumentationRegistry
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.Page
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.rules.ExternalResource
import java.io.File
import org.junit.Test

/** Merging two documents and splitting the result again. */
@OptIn(ExperimentalTestApi::class)
class LibraryTest {
    // other tests leave things behind, so start past the welcome screen with an empty library
    @get:Rule(order = 0) val clean = object : ExternalResource() {
        override fun before() {
            File(context.filesDir, "library.json").delete()
            context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE).edit().clear().putBoolean("welcomed", true).commit()
        }
    }
    @get:Rule(order = 1) val app = createAndroidComposeRule<MainActivity>()

    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext
    private val model by lazy { ViewModelProvider(app.activity)[AppModel::class.java] }

    // the other tests expect a first run with nothing in the library
    @After
    fun forget() {
        app.runOnUiThread { model.store.erase() }
        context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE).edit().clear().commit()
    }

    private fun click(text: String) {
        app.waitUntilAtLeastOneExists(hasText(text), 60_000)
        app.onNodeWithText(text).performClick()
    }

    private fun live() = model.store.library.docs.filter { it.deletedAt == null }

    @Test
    fun mergeThenSplit() {
        // every step is also checked for missing labels, small targets and low contrast
        // collected rather than thrown, so that the failure can say what and where
        val problems = mutableSetOf<String>()
        app.enableAccessibilityChecks(
            AccessibilityValidator().setRunChecksFromRootView(true).setThrowExceptionFor(null).addCheckListener { _, results ->
                for (r in results) if (r.type == AccessibilityCheckResultType.ERROR) {
                    val e = r.element
                    problems.add("${r.getMessage(java.util.Locale.US)} [${e?.text ?: e?.contentDescription} ${e?.className} ${e?.boundsInScreen}]")
                }
            },
        )
        app.runOnUiThread {
            for (name in listOf("First", "Second")) {
                val image = model.images.save(Bitmap.createBitmap(60, 80, Bitmap.Config.ARGB_8888))
                model.addDoc(Doc(name, name, listOf(Page(name + "-page", image)), System.currentTimeMillis()))
            }
        }
        click("Select")
        app.onAllNodes(isToggleable()).let { boxes ->
            boxes[0].performClick()
            boxes[1].performClick()
        }
        click("Merge 2")
        app.waitUntilAtLeastOneExists(hasText("Split"), 60_000)
        assertEquals(3, live().size)
        app.onNodeWithText("Split").performClick()
        click("Cut between pages 1 and 2")
        click("Split into 2 documents")
        app.waitForIdle()
        assertEquals(5, live().size)
        // look at a page full screen, then export a folder
        app.runOnUiThread {
            val folder = model.newFolder("Box")
            model.store.change { l -> l.copy(docs = l.docs.map { it.copy(folderId = folder.id) }) }
            model.go(Screen.Document(live().first().id))
        }
        click("Preview")
        app.waitUntilAtLeastOneExists(hasText("1 / ", substring = true), 60_000)
        app.runOnUiThread { model.back(); model.back(); model.go(Screen.FolderView(model.store.library.folders.single().id)) }
        click("Export folder")
        click("Save as one PDF")
        app.waitUntilDoesNotExist(hasContentDescription("Working…"), 90_000)
        assertEquals("", problems.joinToString("\n"))
    }
}
