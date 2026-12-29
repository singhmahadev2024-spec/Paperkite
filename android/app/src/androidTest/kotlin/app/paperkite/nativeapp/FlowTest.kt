package app.paperkite.nativeapp

import android.Manifest
import android.content.ContentValues
import android.graphics.Bitmap
import android.provider.MediaStore
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Runs on an emulator with its pretend camera: capture, crop, filter, export. */
@OptIn(ExperimentalTestApi::class)
class FlowTest {
    @get:Rule(order = 0) val camera: GrantPermissionRule = GrantPermissionRule.grant(Manifest.permission.CAMERA)
    @get:Rule(order = 1) val app = createAndroidComposeRule<MainActivity>()

    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext

    private fun click(text: String, scroll: Boolean = false) {
        app.waitUntilAtLeastOneExists(hasText(text), 60_000)
        val node = app.onNodeWithText(text)
        if (scroll) node.performScrollTo()
        node.performClick()
    }

    private fun downloads(): Int =
        context.contentResolver.query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, arrayOf("_id"), "_display_name LIKE '%.pdf'", null, null)?.use { it.count } ?: 0

    /** A small copy of the screen, left in Downloads for the workflow to collect. */
    private fun shoot(name: String) {
        app.waitForIdle()
        val full = app.onAllNodes(isRoot()).let { it[it.fetchSemanticsNodes().size - 1] }.captureToImage().asAndroidBitmap()
        val small = Bitmap.createScaledBitmap(full, 270, full.height * 270 / full.width, true)
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, "shot-$name.jpg")
            put(MediaStore.Downloads.MIME_TYPE, "image/jpeg")
        }
        val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
        context.contentResolver.openOutputStream(uri)!!.use { small.compress(Bitmap.CompressFormat.JPEG, 60, it) }
    }

    @Test
    fun scanCropFilterAndExport() {
        shoot("0-welcome")
        click("Skip")
        shoot("1-home")
        click("Scan")
        // the camera screen
        app.waitUntilAtLeastOneExists(hasText("Capture"), 60_000)
        Thread.sleep(4000)
        shoot("2-scan")
        click("Capture", scroll = true)
        app.waitUntilAtLeastOneExists(hasText("Done (", substring = true), 90_000)
        app.onNode(hasText("Done (", substring = true)).performScrollTo().performClick()

        app.waitUntilAtLeastOneExists(hasContentDescription("Page 1"), 60_000)
        Thread.sleep(2000)
        shoot("3-document")
        app.onAllNodes(hasContentDescription("Page 1"))[0].performClick()
        click("Grayscale", scroll = true)
        Thread.sleep(2000)
        shoot("4-page")
        click("Crop", scroll = true)
        app.waitUntilAtLeastOneExists(hasContentDescription("Drag the corners to the edges of the page."), 60_000)
        Thread.sleep(1500)
        shoot("5-crop")
        click("Apply crop", scroll = true)

        click("Sign", scroll = true)
        app.waitUntilAtLeastOneExists(hasContentDescription("Page being signed. Drag an item to move it."), 60_000)
        click("Add date", scroll = true)
        app.waitUntilAtLeastOneExists(hasText("Remove from page"), 30_000)
        shoot("5-sign")
        click("Done", scroll = true)
        click("Back", scroll = true)

        click("Read text")
        app.waitUntilAtLeastOneExists(hasText("Read again"), 90_000)
        click("Back", scroll = true)

        val before = downloads()
        click("Export PDF")
        app.waitUntilAtLeastOneExists(hasText("Save PDF"), 30_000)
        shoot("6-export")
        click("Save PDF", scroll = true)
        app.waitUntil(90_000) { downloads() > before }
        assertTrue(downloads() > before)

        // the PDF can appear before the busy screen goes away, and that screen swallows taps
        app.waitUntilDoesNotExist(hasContentDescription("Working…"), 60_000)
        app.waitUntilDoesNotExist(hasText("Save PDF"), 30_000)
        // file it in a new folder, delete it and bring it back
        click("Move")
        click("New folder")
        app.onNode(hasSetTextAction()).performTextInput("Bills")
        click("Save")
        click("Tags")
        app.onNode(hasSetTextAction()).performTextInput("home")
        click("Add tag")
        click("Done")
        click("Delete")
        app.waitUntilAtLeastOneExists(hasText("to Recently deleted?", substring = true), 30_000)
        app.onAllNodes(hasText("Delete")).let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
        click("Recently deleted", scroll = true)
        app.waitUntilAtLeastOneExists(hasText("Days left: 30"), 30_000)
        shoot("7-trash")
        click("Restore")
        click("Back")
        app.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Bills (1)"))
        shoot("8-library")
        click("Bills (1)")
        app.waitUntilAtLeastOneExists(hasText("#home", substring = true), 30_000)
    }
}
