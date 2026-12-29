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
