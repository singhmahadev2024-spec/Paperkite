package app.paperkite.nativeapp.core

/** A word found on a page. The box is in fractions of the straightened page, so it fits any size. */
data class Word(val text: String, val line: Int, val x: Double, val y: Double, val w: Double, val h: Double)

/** What was read from a page, and which crop and turn it was read from. */
data class PageText(val key: String, val words: List<Word>, val edited: String? = null) {
    /** The text as the person left it, or as it was read. */
    val plain get() = edited ?: plainText(words)
}

/** The text is out of date once the page is cropped or turned differently. */
fun textKey(page: Page) = page.image + "|" + page.turns + "|" + page.quad.joinToString(",") { "${it.x};${it.y}" } + "|" + page.aspect

fun Page.freshText(): PageText? = text?.takeIf { it.key == textKey(this) }

fun plainText(words: List<Word>) = words.groupBy { it.line }.values.joinToString("\n") { line -> line.joinToString(" ") { it.text } }

fun Doc.plainText() = pages.mapNotNull { p -> p.freshText()?.plain }.filter { it.isNotEmpty() }.joinToString("\n\n")

private fun wanted(query: String) = alternatives(query).map(::parseQuery).flatMap { q -> q.terms + q.phrases.flatMap { it.split(" ") } }

/** The words to mark for a search: those containing any wanted term. */
fun found(words: List<Word>, query: String): List<Word> {
    val terms = wanted(query)
    return words.filter { w -> fold(w.text).let { text -> terms.any { holds(text, it) } } }
}

/** The first line of the document's text that has a wanted term, to show under a search result. */
fun snippet(doc: Doc, query: String): String? {
    val terms = wanted(query)
    if (terms.isEmpty()) return null
    return doc.plainText().lineSequence().firstOrNull { line -> fold(line).let { f -> terms.any { holds(f, it) } } }?.take(120)
}
