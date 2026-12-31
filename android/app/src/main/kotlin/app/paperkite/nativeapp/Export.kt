package app.paperkite.nativeapp

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.provider.MediaStore
import androidx.core.content.FileProvider
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.Jpeg
import app.paperkite.nativeapp.core.PdfOptions
import app.paperkite.nativeapp.core.buildIdSheet
import app.paperkite.nativeapp.core.buildPdf
import app.paperkite.nativeapp.core.freshText
import app.paperkite.nativeapp.core.uniqueName
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

fun safeName(name: String) = name.replace(Regex("[\\\\/:*?\"<>|]"), " ").trim().trimStart('.').take(100).ifEmpty { "document" }

fun pdfOf(images: Images, doc: Doc, options: PdfOptions, realSize: Boolean, searchable: Boolean = false): ByteArray {
    val pages = doc.pages.map { page ->
        val bitmap = images.render(page, 2000)
        Jpeg(bitmap.jpeg(), bitmap.width, bitmap.height, if (searchable) page.freshText()?.words.orEmpty() else emptyList()).also { bitmap.recycle() }
    }
    val card = doc.idSize
    return if (realSize && card != null) buildIdSheet(pages, card, doc.idPortrait) else buildPdf(pages, options)
}

fun zipOf(images: Images, doc: Doc): ByteArray {
    val out = ByteArrayOutputStream()
    ZipOutputStream(out).use { zip ->
        doc.pages.forEachIndexed { i, page ->
            zip.putNextEntry(ZipEntry("page-%03d.jpg".format(i + 1)))
            zip.write(images.render(page, 2480).jpeg())
            zip.closeEntry()
        }
    }
    return out.toByteArray()
}

fun folderPdf(images: Images, docs: List<Doc>, searchable: Boolean): ByteArray {
    val all = Doc("folder", "folder", docs.flatMap { it.pages }, 0)
    return pdfOf(images, all, PdfOptions(), realSize = false, searchable = searchable)
}

/** One PDF per document. */
fun folderZip(images: Images, docs: List<Doc>, searchable: Boolean): ByteArray {
    val out = ByteArrayOutputStream()
    val used = mutableListOf<String>()
    ZipOutputStream(out).use { zip ->
        for (doc in docs) {
            val name = uniqueName(safeName(doc.name), used).also(used::add)
            zip.putNextEntry(ZipEntry("$name.pdf"))
            zip.write(pdfOf(images, doc, PdfOptions(book = doc.book), doc.idSize != null, searchable))
            zip.closeEntry()
        }
    }
    return out.toByteArray()
}

fun shareText(context: Context, text: String) {
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text.take(100_000))
    context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

fun saveToDownloads(context: Context, name: String, mime: String, bytes: ByteArray) {
    val values = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, name)
        put(MediaStore.Downloads.MIME_TYPE, mime)
    }
    val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
    context.contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
}

fun shareFile(context: Context, name: String, mime: String, bytes: ByteArray) {
    val folder = File(context.cacheDir, "share").apply { deleteRecursively(); mkdirs() }
    val file = File(folder, name).apply { writeBytes(bytes) }
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
    val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
