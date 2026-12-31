package app.paperkite.nativeapp

import android.app.Application
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.widget.Toast
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.Folder
import app.paperkite.nativeapp.core.Signature
import app.paperkite.nativeapp.core.freshText
import app.paperkite.nativeapp.core.uniqueName
import app.paperkite.nativeapp.core.mergedPages
import app.paperkite.nativeapp.core.splitAfter
import app.paperkite.nativeapp.core.withTag
import app.paperkite.nativeapp.core.Mode
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.idAspect
import app.paperkite.nativeapp.core.scanName
import app.paperkite.nativeapp.core.fillTemplate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

enum class Tool { Read, Merge, Split, Compress, Password, Watermark, Images, Sign }

val TOOL_NAMES = mapOf(
    Tool.Read to R.string.tool_read, Tool.Merge to R.string.tool_merge, Tool.Split to R.string.tool_split, Tool.Compress to R.string.tool_compress,
    Tool.Password to R.string.tool_password, Tool.Watermark to R.string.tool_watermark, Tool.Images to R.string.tool_images, Tool.Sign to R.string.tool_sign,
)

sealed interface Screen {
    data object Home : Screen
    data class FolderView(val id: String) : Screen
    data object Trash : Screen
    data object Scan : Screen
    data class Document(val id: String) : Screen
    data class Editor(val doc: String, val page: String) : Screen
    data class Text(val doc: String) : Screen
    data class Preview(val doc: String, val start: Int = 0) : Screen
    data class Sign(val doc: String, val page: String) : Screen
    data object Qr : Screen
    data object Tools : Screen
    data object Settings : Screen
    data object Help : Screen
    data class PdfTool(val tool: Tool, val start: Uri? = null) : Screen
}

class AppModel(app: Application) : AndroidViewModel(app) {
    val store = Store(app)
    val images = Images(app, store.images)
    private val reader = Reader(app, images)
    val stack = mutableStateListOf<Screen>(Screen.Home)
    var busy by mutableStateOf(false)
        private set

    fun go(screen: Screen) {
        // on a wide screen another document can be picked while one is open; it takes that one's place
        if (screen is Screen.Document && stack.last() is Screen.Document) stack[stack.lastIndex] = screen else stack.add(screen)
    }
    fun back() { if (stack.size > 1) stack.removeAt(stack.lastIndex) }
    fun toast(text: Int) = Toast.makeText(getApplication(), string(text), Toast.LENGTH_SHORT).show()
    fun string(id: Int) = Prefs.localized(getApplication<Application>()).getString(id)

    /** Images another app sent, waiting for the person to say where they go. */
    var shared by mutableStateOf<List<Uri>>(emptyList())
    /** A screen asked for by a shortcut or widget that needs the picture chooser. */
    var pick by mutableStateOf<String?>(null)

    fun openTool(tool: Tool, start: Uri? = null) {
        Prefs.toolUsed(getApplication(), tool)
        go(Screen.PdfTool(tool, start))
    }

    private fun home() { while (stack.size > 1) stack.removeAt(stack.lastIndex) }

    /** Act on what started the app: a shortcut, a widget, or a file from another app. */
    fun handle(intent: Intent) {
        val route = intent.getStringExtra(MainActivity.ROUTE)
        if (route != null) {
            home()
            when {
                route == "scan" -> startScan(null)
                route == "scanid" -> {
                    store.change { l -> if (l.draft.pages.isEmpty()) l.copy(draft = l.draft.copy(mode = Mode.IdCard)) else l }
                    startScan(null)
                }
                route == "import" || route == "totext" -> pick = route
                route == "qr" -> go(Screen.Qr)
                route == "tools" -> go(Screen.Tools)
                route.startsWith("tool:") -> Tool.entries.firstOrNull { it.name == route.removePrefix("tool:") }?.let(::openTool)
                route.startsWith("doc:") -> store.doc(route.removePrefix("doc:"))?.takeIf { it.deletedAt == null }?.let { go(Screen.Document(it.id)) }
            }
            return
        }
        @Suppress("DEPRECATION")
        val uris: List<Uri> = when (intent.action) {
            Intent.ACTION_VIEW -> listOfNotNull(intent.data)
            Intent.ACTION_SEND -> listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
            Intent.ACTION_SEND_MULTIPLE -> intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
            else -> emptyList()
        }
        // only files handed over by another app, never a path into our own storage
        val safe = uris.filter { it.scheme == "content" && it.authority?.startsWith(getApplication<Application>().packageName) != true }
        if (safe.isEmpty()) return
        home()
        val type = intent.type ?: getApplication<Application>().contentResolver.getType(safe[0])
        if (type == "application/pdf") openTool(Tool.Read, safe[0]) else shared = safe
    }

    /** Make a document from pictures, read it and show the text. */
    fun imageToText(uris: List<Uri>) = import(uris) { pages ->
        val doc = newDoc(pages).also(::addDoc)
        readText(doc.id) { go(Screen.Text(doc.id)) }
    }

    /** Run slow work off the main thread while the screen shows that it is busy. */
    fun <T> run(failure: Int, work: () -> T, done: (T) -> Unit) {
        busy = true
        viewModelScope.launch {
            try {
                done(withContext(Dispatchers.Default) { work() })
            } catch (e: Exception) {
                toast(failure)
            } finally {
                busy = false
            }
        }
    }

    /** Read the pages of a document that have no up to date text, then carry on. */
    fun readText(id: String, again: Boolean = false, done: () -> Unit = {}) {
        val pages = store.doc(id)?.pages.orEmpty().filter { again || it.freshText() == null }
        if (pages.isEmpty()) return done()
        val languages = store.library.settings.ocr
        run(R.string.read_failed, { reader.read(pages, languages) }) { read ->
            store.update(id) { d -> d.copy(pages = d.pages.map { p -> read[p.id]?.let { p.copy(text = it) } ?: p }) }
            done()
        }
    }

    fun import(uris: List<Uri>, use: (List<Page>) -> Unit) {
        if (uris.isEmpty()) return
        run(R.string.import_failed, {
            uris.take(50).mapNotNull { runCatching { images.import(it) }.getOrNull() }
        }) { pages ->
            if (pages.size < minOf(uris.size, 50)) toast(R.string.import_failed)
            if (pages.isNotEmpty()) use(pages)
        }
    }

    fun newDoc(pages: List<Page>, folder: String? = null): Doc {
        val now = System.currentTimeMillis()
        val existing = store.library.docs.map { it.name }
        val template = store.library.settings.template
        val name = if (template.isEmpty()) scanName(string(R.string.scan_name), now, existing) else fillTemplate(template, now, existing)
        // the folder may have been deleted while the camera was open
        return Doc(UUID.randomUUID().toString(), name, pages, now, folderId = folder?.takeIf { id -> store.library.folders.any { it.id == id } })
    }

    fun newFolder(name: String): Folder {
        val folder = Folder(UUID.randomUUID().toString(), uniqueName(name.trim(), store.library.folders.map { it.name }))
        store.change { it.copy(folders = it.folders + folder) }
        return folder
    }

    /** Keep a signature for later and return the name of its picture. */
    fun addSignature(picture: Bitmap): String {
        val image = images.save(picture)
        store.change { it.copy(signatures = it.signatures + Signature(UUID.randomUUID().toString(), image)) }
        return image
    }

    fun addDoc(doc: Doc) = store.change { it.copy(docs = listOf(doc) + it.docs) }

    /** A new document holding the pages of several others, which are kept. */
    fun merge(ids: List<String>, folder: String?) {
        val docs = ids.mapNotNull(store::doc)
        if (docs.size < 2) return
        val name = uniqueName(docs[0].name, store.library.docs.map { it.name })
        val tags = docs.fold(emptyList<String>()) { all, d -> d.tags.fold(all, ::withTag) }
        val doc = Doc(UUID.randomUUID().toString(), name, mergedPages(docs) { UUID.randomUUID().toString() }, System.currentTimeMillis(), folderId = folder, tags = tags)
        addDoc(doc)
        go(Screen.Document(doc.id))
    }

    /** Make each part of a cut document into its own; the original is kept or goes to Recently deleted. */
    fun split(id: String, cuts: Set<Int>, keep: Boolean) {
        val doc = store.doc(id) ?: return
        val parts = splitAfter(doc.pages, cuts)
        if (parts.size < 2) return
        val names = store.library.docs.map { it.name }.toMutableList()
        val now = System.currentTimeMillis()
        val made = parts.map { pages ->
            val name = uniqueName(doc.name, names).also(names::add)
            doc.copy(id = UUID.randomUUID().toString(), name = name, pages = pages.map { it.copy(id = UUID.randomUUID().toString()) }, updated = now, idSize = null, deletedAt = null)
        }
        store.change { l ->
            l.copy(docs = made + l.docs.map { if (it.id == id && !keep) it.copy(deletedAt = now) else it })
        }
        home()
        doc.folderId?.let { go(Screen.FolderView(it)) }
    }

    fun startScan(into: String?, folder: String? = null) {
        // an unfinished scan is resumed rather than lost
        store.change { l -> if (l.draft.pages.isEmpty()) l.copy(draft = l.draft.copy(into = into, folder = folder)) else l }
        go(Screen.Scan)
    }

    /** Cards keep their true shape and are not filtered. */
    fun addToDraft(pages: List<Page>, replaceAt: Int? = null, replaceCount: Int = 1) = store.change { l ->
        val d = l.draft
        val made = if (d.mode == Mode.IdCard) pages.map { it.copy(filter = app.paperkite.nativeapp.core.Filter.Original, aspect = idAspect(d.idSize, d.portrait)) } else pages
        val all = if (replaceAt == null) d.pages + made else d.pages.take(replaceAt) + made + d.pages.drop(replaceAt + replaceCount)
        l.copy(draft = d.copy(pages = all))
    }

    fun finishScan() {
        val draft = store.library.draft
        if (draft.pages.isEmpty()) return
        val existing = draft.into?.let(store::doc)
        val extra: (Doc) -> Doc = {
            when (draft.mode) {
                Mode.IdCard -> it.copy(idSize = draft.idSize, idPortrait = draft.portrait)
                Mode.Book -> it.copy(book = true)
                Mode.Document -> it
            }
        }
        val id = if (existing != null) {
            store.update(existing.id) { extra(it.copy(pages = it.pages + draft.pages)) }
            existing.id
        } else {
            extra(newDoc(draft.pages, draft.folder)).also(::addDoc).id
        }
        store.change { it.copy(draft = app.paperkite.nativeapp.core.Draft()) }
        stack.removeAll { it != Screen.Home }
        go(Screen.Document(id))
    }
}
