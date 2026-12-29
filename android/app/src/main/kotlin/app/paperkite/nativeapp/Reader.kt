package app.paperkite.nativeapp

import android.content.Context
import app.paperkite.nativeapp.core.Filter
import app.paperkite.nativeapp.core.Adjust
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.PageText
import app.paperkite.nativeapp.core.Word
import app.paperkite.nativeapp.core.textKey
import com.googlecode.tesseract.android.TessBaseAPI
import java.io.File

/** Reads text from pages with Tesseract, entirely on the phone. */
class Reader(private val context: Context, private val images: Images) {
    private val root = File(context.filesDir, "tesseract")

    /** Tesseract needs real files, so each language is copied out of the app the first time it is used. */
    private fun prepare(language: String) {
        val file = File(root, "tessdata/$language.traineddata")
        // copied again after an update, which may bring new data
        val installed = context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime
        if (file.exists() && file.lastModified() >= installed) return
        file.parentFile!!.mkdirs()
        val part = File(file.path + ".part")
        context.assets.open("tessdata/$language.traineddata").use { from -> part.outputStream().use { from.copyTo(it) } }
        check(part.renameTo(file))
    }

    /** One engine is made for the whole batch; it is not safe to share between threads. */
    @Synchronized
    fun read(pages: List<Page>, languages: List<String>): Map<String, PageText> {
        languages.forEach(::prepare)
        val api = TessBaseAPI()
        try {
            check(api.init(root.path, languages.joinToString("+")))
            return pages.associate { it.id to PageText(textKey(it), words(api, it)) }
        } finally {
            api.recycle()
        }
    }

    private fun words(api: TessBaseAPI, page: Page): List<Word> {
        val image = images.render(page.copy(filter = Filter.Auto, adjust = Adjust(), marks = emptyList()), 2000)
        try {
            api.setImage(image)
            api.getUTF8Text() // runs the recognition
            val found = mutableListOf<Word>()
            val it = api.resultIterator ?: return found
            val level = TessBaseAPI.PageIteratorLevel.RIL_WORD
            var line = -1
            it.begin()
            do {
                if (it.isAtBeginningOf(TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE)) line++
                val text = it.getUTF8Text(level)?.trim().orEmpty()
                if (text.isNotEmpty()) {
                    val box = it.getBoundingRect(level)
                    found += Word(
                        text, maxOf(line, 0), box.left.toDouble() / image.width, box.top.toDouble() / image.height,
                        box.width().toDouble() / image.width, box.height().toDouble() / image.height,
                    )
                }
            } while (it.next(level))
            it.delete()
            return found
        } finally {
            api.clear()
            image.recycle()
        }
    }
}
