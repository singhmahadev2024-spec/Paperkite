package app.paperkite.nativeapp.core

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** One captured page. The photo is never changed; crop, turn and look are applied when it is shown. */
data class Page(
    val id: String,
    val image: String,
    val quad: Quad = fullQuad(),
    val turns: Int = 0,
    val filter: Filter = Filter.Auto,
    val adjust: Adjust = Adjust(),
    val aspect: Double? = null,
    val needsReview: Boolean = false,
    val text: PageText? = null,
    val marks: List<Mark> = emptyList(),
)

data class Doc(
    val id: String,
    val name: String,
    val pages: List<Page>,
    val updated: Long,
    val idSize: IdSize? = null,
    val idPortrait: Boolean = false,
    val book: Boolean = false,
    val folderId: String? = null,
    val tags: List<String> = emptyList(),
    /** When it was moved to Recently deleted; null while it is in the library. */
    val deletedAt: Long? = null,
)

data class Folder(val id: String, val name: String)

/** Pages of a scan that has not been finished yet. */
data class Draft(
    val pages: List<Page> = emptyList(),
    val mode: Mode = Mode.Document,
    val idSize: IdSize = IdSize.Id1,
    val portrait: Boolean = false,
    val into: String? = null,
    val folder: String? = null,
)

fun uniqueName(name: String, existing: List<String>): String {
    val taken = existing.map { it.lowercase() }.toSet()
    var out = name
    var n = 2
    while (out.lowercase() in taken) out = "$name (${n++})"
    return out
}

fun scanName(prefix: String, at: Long, existing: List<String>) =
    uniqueName("$prefix ${SimpleDateFormat("yyyy-MM-dd HH.mm", Locale.US).format(Date(at))}", existing)

fun <T> List<T>.moved(from: Int, to: Int): List<T> =
    if (from !in indices || to !in indices) this else toMutableList().apply { add(to, removeAt(from)) }
