package app.paperkite.nativeapp

import android.content.Context
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import app.paperkite.nativeapp.core.Jpeg
import app.paperkite.nativeapp.core.PageSize
import app.paperkite.nativeapp.core.PdfOptions
import app.paperkite.nativeapp.core.Spot
import app.paperkite.nativeapp.core.buildPdf
import app.paperkite.nativeapp.core.placement
import app.paperkite.nativeapp.core.watermarkSpots
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.multipdf.PDFMergerUtility
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory
import com.tom_roush.pdfbox.pdmodel.graphics.state.PDExtendedGraphicsState
import com.tom_roush.pdfbox.util.Matrix
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** A PDF the person opened, copied where it can be read as often as needed. */
class PdfFile(val file: File, val name: String, val password: String, val pages: Int)

class PasswordNeeded : Exception()

/** The PDF tools. Everything happens on the phone. */
object PdfTools {
    private fun ready(context: Context) = PDFBoxResourceLoader.init(context.applicationContext)

    private fun folder(context: Context) = File(context.cacheDir, "pdf").apply { mkdirs() }

    private fun load(file: File, password: String = ""): PDDocument = try {
        PDDocument.load(file, password, MemoryUsageSetting.setupTempFileOnly())
    } catch (e: InvalidPasswordException) {
        throw PasswordNeeded()
    }

    private fun PDDocument.bytes() = ByteArrayOutputStream().also { save(it) }.toByteArray()

    fun copy(context: Context, uri: Uri): File {
        val file = File(folder(context), UUID.randomUUID().toString())
        context.contentResolver.openInputStream(uri)!!.use { from -> file.outputStream().use { from.copyTo(it) } }
        return file
    }

    fun nameOf(context: Context, uri: Uri): String =
        (context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
            ?: "document").removeSuffix(".pdf").removeSuffix(".PDF")

    fun open(context: Context, file: File, name: String, password: String = ""): PdfFile {
        ready(context)
        return load(file, password).use { PdfFile(file, name, password, it.numberOfPages) }
    }

    /** A copy without encryption, which Android's page renderer needs. */
    private fun plain(context: Context, pdf: PdfFile): File {
        if (load(pdf.file, pdf.password).use { !it.isEncrypted }) return pdf.file
        val out = File(folder(context), pdf.file.name + ".plain")
        if (!out.exists()) load(pdf.file, pdf.password).use { it.isAllSecurityToBeRemoved = true; it.save(out) }
        return out
    }

    /** Draws pages one at a time. */
    class Pictures(context: Context, pdf: PdfFile) : AutoCloseable {
        private val renderer = PdfRenderer(ParcelFileDescriptor.open(plain(context, pdf), ParcelFileDescriptor.MODE_READ_ONLY))
        private var closed = false

        /** Page `index` on white, `dpi` dots to the inch, no side longer than maxSide. */
        @Synchronized
        fun draw(index: Int, dpi: Int, maxSide: Int = 3000): Bitmap? {
            if (closed) return null
            return renderer.openPage(index).use { page ->
                val k = min(dpi / 72f, maxSide.toFloat() / max(page.width, page.height))
                val bitmap = Bitmap.createBitmap(max(1, (page.width * k).roundToInt()), max(1, (page.height * k).roundToInt()), Bitmap.Config.ARGB_8888)
                bitmap.eraseColor(android.graphics.Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                bitmap
            }
        }

        @Synchronized
        override fun close() {
            if (!closed) renderer.close()
            closed = true
        }
    }

    fun merge(context: Context, files: List<PdfFile>): ByteArray {
        val opened = mutableListOf<PDDocument>()
        try {
            PDDocument().use { out ->
                val merger = PDFMergerUtility()
                for (f in files) {
                    val source = load(f.file, f.password).also(opened::add)
                    source.isAllSecurityToBeRemoved = true
                    merger.appendDocument(out, source)
                }
                return out.bytes()
            }
        } finally {
            opened.forEach { it.close() }
        }
    }

    /** One file for each group of page numbers, counted from 1. */
    fun split(pdf: PdfFile, groups: List<List<Int>>): List<ByteArray> = load(pdf.file, pdf.password).use { source ->
        groups.map { group ->
            PDDocument().use { out ->
                for (number in group) {
                    val page: PDPage = source.getPage(number - 1)
                    val made = out.importPage(page)
                    made.resources = page.resources
                    made.mediaBox = page.mediaBox
                    made.cropBox = page.cropBox
                    made.rotation = page.rotation
                }
                out.bytes()
            }
        }
    }

    /** Pages redrawn as pictures: smaller for scans, but the text in them can no longer be selected. */
    fun compress(context: Context, pdf: PdfFile, dpi: Int, quality: Int): ByteArray = Pictures(context, pdf).use { pictures ->
        val pages = List(pdf.pages) {
            val bitmap = pictures.draw(it, dpi)!!
            Jpeg(bitmap.jpeg(quality), bitmap.width, bitmap.height).also { bitmap.recycle() }
        }
        // each page keeps its own size
        buildPdf(pages, PdfOptions(size = PageSize.Fit, margin = 0, scale = 72.0 / dpi))
    }

    fun protect(pdf: PdfFile, password: String, restrictEditing: Boolean): ByteArray = load(pdf.file, pdf.password).use { doc ->
        doc.isAllSecurityToBeRemoved = false
        val rights = AccessPermission()
        if (restrictEditing) {
            rights.setCanModify(false)
            rights.setCanModifyAnnotations(false)
            rights.setCanFillInForm(false)
            rights.setCanAssembleDocument(false)
        }
        // without a separate random owner password, the opener would also get the owner's rights
        val policy = StandardProtectionPolicy(if (restrictEditing) UUID.randomUUID().toString() else password, password, rights)
        policy.encryptionKeyLength = 256
        policy.setPreferAES(true)
        doc.protect(policy)
        doc.bytes()
    }

    fun unlock(pdf: PdfFile): ByteArray = load(pdf.file, pdf.password).use {
        it.isAllSecurityToBeRemoved = true
        it.bytes()
    }

    /** Draw a picture at a spot described on the page as it is seen. */
    private fun stamp(doc: PDDocument, page: PDPage, picture: com.tom_roush.pdfbox.pdmodel.graphics.image.PDImageXObject, spot: Spot, opacity: Float) {
        val box = page.cropBox
        val (x, y, angle) = placement(box.width.toDouble(), box.height.toDouble(), page.rotation, spot)
        PDPageContentStream(doc, page, PDPageContentStream.AppendMode.APPEND, true, true).use { out ->
            out.setGraphicsStateParameters(PDExtendedGraphicsState().apply { nonStrokingAlphaConstant = opacity })
            out.transform(Matrix.getTranslateInstance(box.lowerLeftX + x.toFloat(), box.lowerLeftY + y.toFloat()))
            out.transform(Matrix.getRotateInstance(angle, 0f, 0f))
            out.drawImage(picture, 0f, 0f, spot.w.toFloat(), spot.h.toFloat())
        }
    }

    private fun seen(page: PDPage): Pair<Double, Double> {
        val box = page.cropBox
        return if (page.rotation % 180 != 0) box.height.toDouble() to box.width.toDouble() else box.width.toDouble() to box.height.toDouble()
    }

    /** `words` is the text already drawn as a picture, so any script works. */
    fun watermark(pdf: PdfFile, words: Bitmap, size: Int, opacity: Int, tiled: Boolean, diagonal: Boolean, firstOnly: Boolean): ByteArray =
        load(pdf.file, pdf.password).use { doc ->
            val picture = LosslessFactory.createFromImage(doc, words)
            for (index in 0 until if (firstOnly) 1 else doc.numberOfPages) {
                val page = doc.getPage(index)
                val (w, h) = seen(page)
                for (spot in watermarkSpots(w, h, words.width.toDouble() / words.height, size, tiled, diagonal)) {
                    stamp(doc, page, picture, spot, opacity / 100f)
                }
            }
            doc.bytes()
        }

    /** Put a picture on one page. The box is in fractions of the page as seen, from the top left. */
    fun sign(pdf: PdfFile, index: Int, ink: Bitmap, x: Double, y: Double, width: Double): ByteArray = load(pdf.file, pdf.password).use { doc ->
        val page = doc.getPage(index)
        val (pw, ph) = seen(page)
        val w = width * pw
        val h = w * ink.height / ink.width
        stamp(doc, page, LosslessFactory.createFromImage(doc, ink), Spot(x * pw + w / 2, ph - y * ph - h / 2, w, h, 0.0), 1f)
        doc.bytes()
    }
}
