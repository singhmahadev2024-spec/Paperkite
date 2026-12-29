package app.paperkite.nativeapp

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.paperkite.nativeapp.core.fold
import app.paperkite.nativeapp.core.fullQuad
import app.paperkite.nativeapp.core.plainText
import org.junit.Assert.assertTrue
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
}
