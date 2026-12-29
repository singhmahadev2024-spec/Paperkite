package app.paperkite.nativeapp

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.net.Uri
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.Quad
import app.paperkite.nativeapp.core.applyFilter
import app.paperkite.nativeapp.core.detectQuad
import app.paperkite.nativeapp.core.fullQuad
import app.paperkite.nativeapp.core.homography
import app.paperkite.nativeapp.core.outputSize
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

fun Bitmap.pixels() = IntArray(width * height).also { getPixels(it, 0, width, 0, 0, width, height) }

fun Bitmap.fit(maxSide: Int): Bitmap {
    val k = min(1f, maxSide.toFloat() / max(width, height))
    if (k == 1f) return this
    return Bitmap.createScaledBitmap(this, max(1, (width * k).roundToInt()), max(1, (height * k).roundToInt()), true)
}

fun Bitmap.turned(degrees: Int): Bitmap =
    if (degrees % 360 == 0) this else Bitmap.createBitmap(this, 0, 0, width, height, Matrix().apply { postRotate(degrees.toFloat()) }, true)

fun Bitmap.jpeg(quality: Int = 90): ByteArray = ByteArrayOutputStream().also { compress(Bitmap.CompressFormat.JPEG, quality, it) }.toByteArray()

class Images(private val context: Context, private val folder: File) {
    /** The stored photo, turned, no larger than maxSide. */
    fun source(image: String, turns: Int, maxSide: Int): Bitmap {
        val path = File(folder, image).path
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
        val bitmap = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
        return bitmap.fit(maxSide).turned(turns * 90)
    }

    fun detect(image: String, turns: Int): Quad? {
        val small = source(image, turns, 300)
        return detectQuad(small.pixels(), small.width, small.height)
    }

    /** The page as it looks: straightened and filtered. */
    fun render(page: Page, maxSide: Int): Bitmap {
        val src = source(page.image, page.turns, maxSide)
        val sw = src.width
        val sh = src.height
        val from = src.pixels()
        val size = outputSize(page.quad, sw, sh)
        val w = size.first
        val h = page.aspect?.let { max(1, (w / it).roundToInt()) } ?: size.second
        val m = homography(w.toDouble(), h.toDouble(), page.quad.map { it.copy(x = it.x * sw, y = it.y * sh) })
        val out = IntArray(w * h)
        for (y in 0 until h) for (x in 0 until w) {
            val d = m[6] * (x + 0.5) + m[7] * (y + 0.5) + 1
            val sx = ((m[0] * (x + 0.5) + m[1] * (y + 0.5) + m[2]) / d - 0.5).coerceIn(0.0, sw - 1.0)
            val sy = ((m[3] * (x + 0.5) + m[4] * (y + 0.5) + m[5]) / d - 0.5).coerceIn(0.0, sh - 1.0)
            val x0 = sx.toInt()
            val y0 = sy.toInt()
            val x1 = min(sw - 1, x0 + 1)
            val y1 = min(sh - 1, y0 + 1)
            val fx = (sx - x0).toFloat()
            val fy = (sy - y0).toFloat()
            val a = from[y0 * sw + x0]
            val b = from[y0 * sw + x1]
            val c = from[y1 * sw + x0]
            val e = from[y1 * sw + x1]
            var pixel = 255 shl 24
            for (shift in 0..16 step 8) {
                val top = ((a shr shift) and 255) * (1 - fx) + ((b shr shift) and 255) * fx
                val bottom = ((c shr shift) and 255) * (1 - fx) + ((e shr shift) and 255) * fx
                pixel = pixel or ((top * (1 - fy) + bottom * fy).roundToInt() shl shift)
            }
            out[y * w + x] = pixel
        }
        applyFilter(out, w, h, page.filter, page.adjust)
        val made = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { setPixels(out, 0, w, 0, 0, w, h) }
        // marks go on top, so that filters do not change their ink
        val canvas = Canvas(made)
        for (mark in page.marks) {
            val ink = BitmapFactory.decodeFile(File(folder, mark.image).path) ?: continue
            val box = RectF((mark.x * w).toFloat(), (mark.y * h).toFloat(), ((mark.x + mark.w) * w).toFloat(), ((mark.y + mark.h) * h).toFloat())
            canvas.drawBitmap(ink, null, box, Paint(Paint.FILTER_BITMAP_FLAG))
            ink.recycle()
        }
        return made
    }

    /** Keep a picture with transparency (a signature or a piece of text) and return its name. */
    fun save(bitmap: Bitmap): String {
        val name = UUID.randomUUID().toString()
        File(folder, name).outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return name
    }

    /** Keep a finished JPEG as a new photo and return its name. */
    fun add(jpeg: ByteArray): String = UUID.randomUUID().toString().also { File(folder, it).writeBytes(jpeg) }

    fun picture(name: String): Bitmap? = BitmapFactory.decodeFile(File(folder, name).path)

    /** A picture from elsewhere, turned the right way and no larger than 2480 pixels. */
    fun bitmap(uri: Uri): Bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, info, _ ->
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        val k = min(1f, 2480f / max(info.size.width, info.size.height))
        decoder.setTargetSize(max(1, (info.size.width * k).roundToInt()), max(1, (info.size.height * k).roundToInt()))
    }

    /** Store a picture as a new page, finding its edges. ImageDecoder applies the photo's orientation. */
    fun import(uri: Uri): Page {
        val bitmap = bitmap(uri)
        val image = UUID.randomUUID().toString()
        File(folder, image).writeBytes(bitmap.jpeg(92))
        val quad = detect(image, 0)
        return Page(UUID.randomUUID().toString(), image, quad ?: fullQuad(), needsReview = quad == null)
    }
}
