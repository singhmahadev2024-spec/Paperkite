package app.paperkite.nativeapp.core

import java.text.Normalizer
import kotlin.math.ceil

const val TRASH_DAYS = 30
private const val DAY = 24 * 60 * 60 * 1000L

fun daysLeft(deletedAt: Long, now: Long) = ceil(TRASH_DAYS - (now - deletedAt).toDouble() / DAY).toInt().coerceAtLeast(0)

fun expired(doc: Doc, now: Long) = doc.deletedAt != null && now - doc.deletedAt >= TRASH_DAYS * DAY

private val marks = Regex("[\\u0300-\\u036f]")

/** Lower case without Latin accents, so that "resume" finds "Résumé". */
fun fold(text: String) = Normalizer.normalize(text, Normalizer.Form.NFD).replace(marks, "").lowercase()

fun terms(query: String) = fold(query).split(Regex("\\s+")).filter { it.isNotEmpty() }

/** Every word must appear in the name, a tag or the text read from the pages; a word written as -word must not. */
fun matches(doc: Doc, query: String): Boolean {
    val text = fold((listOf(doc.name) + doc.tags + doc.plainText()).joinToString(" "))
    return terms(query).all {
        if (it.length > 1 && it.startsWith("-")) it.drop(1) !in text else it in text
    }
}

enum class Sort { Updated, Name, Pages }

fun sorted(docs: List<Doc>, sort: Sort) = when (sort) {
    Sort.Updated -> docs.sortedByDescending { it.updated }
    Sort.Name -> docs.sortedBy { fold(it.name) }
    Sort.Pages -> docs.sortedByDescending { it.pages.size }
}

/** A tag as typed, tidied; adding one that differs only in case changes nothing. */
fun withTag(tags: List<String>, typed: String): List<String> {
    val tag = typed.trim().take(30)
    return if (tag.isEmpty() || tags.any { fold(it) == fold(tag) }) tags else tags + tag
}

/** The pages of several documents, in the order given, as copies that can be changed on their own. */
fun mergedPages(docs: List<Doc>, newId: () -> String): List<Page> = docs.flatMap { it.pages }.map { it.copy(id = newId()) }

/** Cut a list after each of the given positions, counted from 0. */
fun <T> splitAfter(items: List<T>, cuts: Set<Int>): List<List<T>> {
    val out = mutableListOf<List<T>>()
    var from = 0
    for (cut in cuts.filter { it in 0 until items.size - 1 }.sorted()) {
        out.add(items.subList(from, cut + 1))
        from = cut + 1
    }
    if (from < items.size) out.add(items.subList(from, items.size))
    return out
}

/** Rename a tag on a document; a blank name takes it off, and a name it already has is not repeated. */
fun renamedTag(tags: List<String>, from: String, to: String): List<String> {
    if (tags.none { fold(it) == fold(from) }) return tags
    return tags.fold(emptyList()) { out, t -> withTag(out, if (fold(t) == fold(from)) to else t) }
}

/** A name taken from the first line of the text that looks like a heading. */
fun suggestedName(lines: Sequence<String>): String? = lines
    .map { line -> line.replace(Regex("[\\\\/:*?\"<>|]+"), " ").replace(Regex("\\s+"), " ").trim() }
    .firstOrNull { line -> line.count { it.isLetter() } >= 3 }
    ?.take(60)?.trim()
