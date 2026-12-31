package app.paperkite.nativeapp

import android.content.Context
import android.util.AtomicFile
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.paperkite.nativeapp.core.Adjust
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.Draft
import app.paperkite.nativeapp.core.Filter
import app.paperkite.nativeapp.core.Mark
import app.paperkite.nativeapp.core.PageText
import app.paperkite.nativeapp.core.Signature
import app.paperkite.nativeapp.core.Word
import app.paperkite.nativeapp.core.defaultLanguages
import app.paperkite.nativeapp.core.Folder
import app.paperkite.nativeapp.core.expired
import app.paperkite.nativeapp.core.IdSize
import app.paperkite.nativeapp.core.Mode
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.Point
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors

data class Settings(val autoCapture: Boolean = true, val grid: Boolean = false, val ocr: List<String> = defaultLanguages(Locale.getDefault().language), val template: String = "", val templates: List<String> = emptyList())
data class Library(val docs: List<Doc> = emptyList(), val draft: Draft = Draft(), val settings: Settings = Settings(), val folders: List<Folder> = emptyList(), val signatures: List<Signature> = emptyList(), val codes: List<String> = emptyList())

/** Everything the app remembers, kept in one JSON file beside a folder of photos. */
class Store(context: Context, readOnly: Boolean = false) {
    val images = File(context.filesDir, "images").apply { mkdirs() }
    private val file = AtomicFile(File(context.filesDir, "library.json"))
    private val writer = Executors.newSingleThreadExecutor()

    var library by mutableStateOf(load())
        private set

    init {
        if (!readOnly) tidy()
    }

    private fun tidy() {
        val now = System.currentTimeMillis()
        if (library.docs.any { expired(it, now) }) change { l -> l.copy(docs = l.docs.filterNot { expired(it, now) }) }
        collectGarbage()
    }

    /** Forget everything: documents, signatures, codes and photos. */
    fun erase() {
        change { Library() }
        images.listFiles()?.forEach { it.delete() }
    }

    fun change(edit: (Library) -> Library) {
        val next = edit(library)
        library = next
        writer.execute {
            val out = file.startWrite()
            try {
                out.write(encode(next).toString().toByteArray())
                file.finishWrite(out)
            } catch (e: Exception) {
                file.failWrite(out)
            }
        }
    }

    fun doc(id: String) = library.docs.firstOrNull { it.id == id }

    fun update(id: String, edit: (Doc) -> Doc) = change { l ->
        l.copy(docs = l.docs.map { if (it.id == id) edit(it).copy(updated = System.currentTimeMillis()) else it })
    }

    /** Photos that no document or unfinished scan refers to. */
    private fun collectGarbage() {
        val pages = library.docs.flatMap { it.pages } + library.draft.pages
        val used = (pages.map { it.image } + pages.flatMap { p -> p.marks.map { it.image } } + library.signatures.map { it.image }).toSet()
        images.listFiles()?.filter { it.name !in used }?.forEach { it.delete() }
    }

    private fun load(): Library = try {
        decode(JSONObject(String(file.readFully())))
    } catch (e: java.io.FileNotFoundException) {
        Library()
    }

    private fun <T> JSONArray.list(item: (JSONObject) -> T) = List(length()) { item(getJSONObject(it)) }

    private fun encode(p: Page) = JSONObject()
        .put("id", p.id).put("image", p.image).put("turns", p.turns).put("filter", p.filter.name).put("review", p.needsReview)
        .put("aspect", p.aspect ?: 0.0)
        .put("marks", JSONArray(p.marks.map { JSONArray(listOf(it.id, it.image, it.x, it.y, it.w, it.h)) }))
        .putOpt("text", p.text?.let { t ->
            JSONObject().put("key", t.key).putOpt("edited", t.edited).put("words", JSONArray(t.words.map { JSONArray(listOf(it.text, it.line, it.x, it.y, it.w, it.h)) }))
        })
        .put("quad", JSONArray(p.quad.flatMap { listOf(it.x, it.y) }))
        .put("adjust", JSONArray(listOf(p.adjust.intensity, p.adjust.brightness, p.adjust.contrast, p.adjust.saturation, p.adjust.sharpness)))

    private fun page(o: JSONObject): Page {
        val q = o.getJSONArray("quad")
        val a = o.getJSONArray("adjust")
        return Page(
            o.getString("id"), o.getString("image"), List(4) { Point(q.getDouble(it * 2), q.getDouble(it * 2 + 1)) },
            o.getInt("turns"), Filter.valueOf(o.getString("filter")), Adjust(a.getInt(0), a.getInt(1), a.getInt(2), a.getInt(3), a.getInt(4)),
            o.getDouble("aspect").takeIf { it > 0 }, o.getBoolean("review"),
            o.optJSONObject("text")?.let { t ->
                val words = t.getJSONArray("words")
                PageText(t.getString("key"), List(words.length()) {
                    val w = words.getJSONArray(it)
                    Word(w.getString(0), w.getInt(1), w.getDouble(2), w.getDouble(3), w.getDouble(4), w.getDouble(5))
                }, if (t.has("edited")) t.getString("edited") else null)
            },
            o.optJSONArray("marks")?.let { marks ->
                List(marks.length()) {
                    val m = marks.getJSONArray(it)
                    Mark(m.getString(0), m.getString(1), m.getDouble(2), m.getDouble(3), m.getDouble(4), m.getDouble(5))
                }
            }.orEmpty(),
        )
    }

    private fun encode(l: Library) = JSONObject()
        .put("docs", JSONArray(l.docs.map { d ->
            JSONObject().put("id", d.id).put("name", d.name).put("updated", d.updated).put("idSize", d.idSize?.name ?: "")
                .put("idPortrait", d.idPortrait).put("book", d.book).put("pages", JSONArray(d.pages.map(::encode)))
                .put("folder", d.folderId ?: "").put("tags", JSONArray(d.tags)).put("deleted", d.deletedAt ?: 0L)
        }))
        .put("draft", JSONObject().put("mode", l.draft.mode.name).put("idSize", l.draft.idSize.name).put("portrait", l.draft.portrait)
            .put("into", l.draft.into ?: "").put("folder", l.draft.folder ?: "").put("pages", JSONArray(l.draft.pages.map(::encode))))
        .put("auto", l.settings.autoCapture).put("grid", l.settings.grid).put("ocr", JSONArray(l.settings.ocr))
        .put("template", l.settings.template).put("templates", JSONArray(l.settings.templates))
        .put("folders", JSONArray(l.folders.map { JSONObject().put("id", it.id).put("name", it.name) }))
        .put("signatures", JSONArray(l.signatures.map { JSONObject().put("id", it.id).put("image", it.image) }))
        .put("codes", JSONArray(l.codes))

    private fun decode(o: JSONObject): Library {
        val draft = o.getJSONObject("draft")
        return Library(
            o.getJSONArray("docs").list { d ->
                Doc(
                    d.getString("id"), d.getString("name"), d.getJSONArray("pages").list(::page), d.getLong("updated"),
                    d.getString("idSize").takeIf { it.isNotEmpty() }?.let(IdSize::valueOf), d.getBoolean("idPortrait"), d.getBoolean("book"),
                    d.optString("folder").takeIf { it.isNotEmpty() },
                    d.optJSONArray("tags")?.let { t -> List(t.length()) { t.getString(it) } }.orEmpty(),
                    d.optLong("deleted").takeIf { it > 0 },
                )
            },
            Draft(
                draft.getJSONArray("pages").list(::page), Mode.valueOf(draft.getString("mode")), IdSize.valueOf(draft.getString("idSize")),
                draft.getBoolean("portrait"), draft.getString("into").takeIf { it.isNotEmpty() },
                draft.optString("folder").takeIf { it.isNotEmpty() },
            ),
            Settings(
                o.getBoolean("auto"), o.getBoolean("grid"),
                o.optJSONArray("ocr")?.let { a -> List(a.length()) { a.getString(it) } } ?: Settings().ocr,
                o.optString("template"),
                o.optJSONArray("templates")?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty(),
            ),
            o.optJSONArray("folders")?.list { Folder(it.getString("id"), it.getString("name")) }.orEmpty(),
            o.optJSONArray("signatures")?.list { Signature(it.getString("id"), it.getString("image")) }.orEmpty(),
            o.optJSONArray("codes")?.let { c -> List(c.length()) { c.getString(it) } }.orEmpty(),
        )
    }
}
