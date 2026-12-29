package app.paperkite.nativeapp

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.paperkite.nativeapp.core.Filter
import app.paperkite.nativeapp.core.Jpeg
import app.paperkite.nativeapp.core.Mark
import app.paperkite.nativeapp.core.buildPdf
import app.paperkite.nativeapp.core.fold
import app.paperkite.nativeapp.core.fullQuad
import app.paperkite.nativeapp.core.plainText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/** Reads a drawn page with the bundled English and Hindi data. */
@RunWith(AndroidJUnit4::class)
class ReaderTest {
    @Test
    fun readsEnglishAndHindi() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val bitmap = Bitmap.createBitmap(1200, 1600, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.WHITE)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK; textSize = 80f }
        canvas.drawText("Electricity bill for March", 100f, 300f, paint)
        canvas.drawText("भारत सरकार", 100f, 500f, paint)
        val file = File(context.cacheDir, "drawn.jpg").apply { writeBytes(bitmap.jpeg(95)) }

        val images = Images(context, File(context.cacheDir, "read").apply { mkdirs() })
        val page = images.import(Uri.fromFile(file)).copy(quad = fullQuad())
        val words = Reader(context, images).read(listOf(page), listOf("eng", "hin")).getValue(page.id).words
        val text = plainText(words)
        println("Read: $text")
        assertTrue(text, "electricity" in fold(text) && "march" in fold(text))
        assertTrue(text, "भारत" in text)
        assertTrue(words.all { it.x in 0.0..1.0 && it.y in 0.0..1.0 && it.w > 0 && it.h > 0 })
    }

    @Test
    fun codesReadBackAndMarksAreDrawn() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("https://example.com/नमस्ते", decodeCode(makeCode("https://example.com/नमस्ते")))

        val images = Images(context, File(context.cacheDir, "marks").apply { mkdirs() })
        val white = Bitmap.createBitmap(400, 600, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
        val file = File(context.cacheDir, "white.jpg").apply { writeBytes(white.jpeg(95)) }
        val ink = images.save(Bitmap.createBitmap(10, 10, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.RED) })
        val page = images.import(Uri.fromFile(file)).copy(quad = fullQuad(), filter = Filter.Original, marks = listOf(Mark("m", ink, 0.25, 0.25, 0.5, 0.5)))
        val drawn = images.render(page, 600)
        assertEquals(Color.RED, drawn.getPixel(drawn.width / 2, drawn.height / 2))
        assertTrue(Color.green(drawn.getPixel(5, 5)) > 240)
    }

    @Test
    fun pdfToolsWorkOnRealFiles() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val white = Bitmap.createBitmap(200, 300, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
        val jpeg = Jpeg(white.jpeg(), 200, 300)
        fun open(bytes: ByteArray, name: String, password: String = "") =
            PdfTools.open(context, File(context.cacheDir, name).apply { writeBytes(bytes) }, name, password)

        val two = open(buildPdf(listOf(jpeg, jpeg)), "two")
        assertEquals(4, open(PdfTools.merge(context, listOf(two, two)), "merged").pages)
        assertEquals(listOf(1, 1), PdfTools.split(two, listOf(listOf(2), listOf(1))).mapIndexed { i, b -> open(b, "part$i").pages })
        assertEquals(2, open(PdfTools.compress(context, two, 100, 50), "small").pages)

        val locked = PdfTools.protect(two, "secret", true)
        try {
            open(locked, "locked")
            fail("opened without the password")
        } catch (e: PasswordNeeded) {
        }
        val opened = open(locked, "locked", "secret")
        assertEquals(2, open(PdfTools.unlock(opened), "unlocked").pages)

        val red = Bitmap.createBitmap(40, 20, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.RED) }
        val signed = open(PdfTools.sign(two, 0, red, 0.25, 0.25, 0.5), "signed")
        PdfTools.Pictures(context, signed).use {
            val page = it.draw(0, 72)!!
            assertTrue(Color.green(page.getPixel(page.width / 2, (page.height * 0.3).toInt())) < 80)
        }
        val marked = open(PdfTools.watermark(two, red, 50, 100, false, false, true), "marked")
        PdfTools.Pictures(context, marked).use {
            val page = it.draw(0, 72)!!
            assertTrue(Color.green(page.getPixel(page.width / 2, page.height / 2)) < 80)
        }
    }
}
