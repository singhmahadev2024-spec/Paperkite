package app.paperkite.nativeapp.core

// Indic Unicode blocks share one layout, so a character is looked up by its Devanagari twin.
private val vowels = mapOf('अ' to "a", 'आ' to "a", 'इ' to "i", 'ई' to "i", 'उ' to "u", 'ऊ' to "u", 'ऋ' to "ri", 'ऍ' to "e", 'ऎ' to "e", 'ए' to "e", 'ऐ' to "ai", 'ऑ' to "o", 'ऒ' to "o", 'ओ' to "o", 'औ' to "au")
private val signs = mapOf('ा' to "a", 'ि' to "i", 'ी' to "i", 'ु' to "u", 'ू' to "u", 'ृ' to "ri", 'ॅ' to "e", 'ॆ' to "e", 'े' to "e", 'ै' to "ai", 'ॉ' to "o", 'ॊ' to "o", 'ो' to "o", 'ौ' to "au")
private val consonants: Map<Char, String> =
    "क:k ख:kh ग:g घ:gh ङ:n च:ch छ:chh ज:j झ:jh ञ:n ट:t ठ:th ड:d ढ:dh ण:n त:t थ:th द:d ध:dh न:n ऩ:n प:p फ:ph ब:b भ:bh म:m य:y र:r ऱ:r ल:l ळ:l ऴ:zh व:v श:sh ष:sh स:s ह:h"
        .split(" ").associate { it[0] to it.substringAfter(':') }
// letters with no twin: Bengali khanda ta, Gurmukhi tippi and addak, Malayalam chillu forms
private val own = mapOf('ৎ' to "t", 'ੰ' to "n", 'ੱ' to "", 'ൺ' to "n", 'ൻ' to "n", 'ർ' to "r", 'ൽ' to "l", 'ൾ' to "l", 'ൿ' to "k")
private val nukta = Regex("[\u093c\u09bc\u0a3c\u0abc\u0b3c\u0cbc]")
private const val VIRAMA = '\u094d'

private fun twin(c: Char?): Char? = c?.code?.takeIf { it in 0x900 until 0xd80 }?.let { (0x900 + it % 128).toChar() }

/** Indic text to casual Latin spelling, so "kiraya" finds किराया. */
fun romanize(text: String): String {
    val chars = java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFC).replace(nukta, "")
    val out = StringBuilder()
    chars.forEachIndexed { i, c ->
        val d = twin(c)
        val letter = own[c]
        when {
            letter != null -> out.append(letter)
            d == null -> out.append(c)
            d in consonants -> {
                val next = twin(chars.getOrNull(i + 1))
                // northern scripts drop the last inherent vowel; southern ones say it
                val dropped = next == null && c.code < 0xb00
                out.append(consonants[d])
                if (!(next in signs || next == VIRAMA || dropped)) out.append('a')
            }
            else -> out.append(vowels[d] ?: signs[d] ?: when (d) { 'ं', 'ँ' -> "n"; 'ः' -> "h"; VIRAMA -> ""; else -> c.toString() })
        }
    }
    return out.toString()
}

/** Edits, counting two swapped letters as one. */
fun distance(a: String, b: String): Int {
    var before = IntArray(b.length + 1)
    var previous = IntArray(b.length + 1) { it }
    for (i in 1..a.length) {
        val row = IntArray(b.length + 1)
        row[0] = i
        for (j in 1..b.length) {
            row[j] = minOf(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
            if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) row[j] = minOf(row[j], before[j - 2] + 1)
        }
        before = previous
        previous = row
    }
    return previous[b.length]
}

private val word = Regex("[\\p{L}\\p{M}\\p{N}]+")
fun wordsOf(text: String) = word.findAll(text).map { it.value }.toList()

private fun allowed(term: String) = if (term.length >= 8) 2 else if (term.length >= 4) 1 else 0

data class Query(val terms: List<String>, val phrases: List<String>, val excluded: List<String>)

private val token = Regex("(-?)\"([^\"]+)\"|(\\S+)")

fun parseQuery(input: String): Query {
    val terms = mutableListOf<String>()
    val phrases = mutableListOf<String>()
    val excluded = mutableListOf<String>()
    for (m in token.findAll(input)) {
        val (minus, phrase, plain) = m.destructured
        when {
            phrase.isNotEmpty() -> (if (minus.isEmpty()) phrases else excluded).add(fold(phrase))
            plain == "OR" -> {}
            plain.length > 1 && plain.startsWith("-") -> excluded.add(fold(plain.drop(1)))
            else -> terms.add(fold(plain))
        }
    }
    return Query(terms, phrases, excluded)
}

private val either = Regex("\\s+OR\\s+(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)")

/** `a OR b` (capitals, outside quotes) gives the choices. */
fun alternatives(input: String) = input.split(either)

private fun textOf(doc: Doc) = fold((listOf(doc.name) + doc.tags + doc.plainText()).joinToString(" ")).replace(Regex("\\s+"), " ")

/** Whether a piece of folded text holds the term, as written or in Latin spelling. */
fun holds(folded: String, term: String) = term in folded || term in romanize(folded)

/**
 * Every word and quoted phrase must appear in the name, a tag or the text of the pages, and nothing
 * written after a minus may. A longer word may be a letter or two off.
 */
fun matches(doc: Doc, query: String): Boolean {
    val parts = alternatives(query)
    if (parts.size > 1) return parts.any { matches(doc, it) }
    val q = parseQuery(query)
    val text = textOf(doc)
    val roman = romanize(text)
    val has = { term: String -> term in text || term in roman }
    if (q.excluded.any(has) || !q.phrases.all(has)) return false
    val words by lazy { wordsOf(text) }
    return q.terms.all { term -> has(term) || (allowed(term) > 0 && words.any { distance(term, it) <= allowed(term) }) }
}

private val typed = Regex("(^|\\s)-?([^\\s\"]{2,})$")

/** Words in the library that finish the one being typed, commonest first. */
fun suggestions(docs: List<Doc>, input: String, count: Int = 5): List<String> {
    val last = typed.find(input)?.groupValues?.get(2) ?: return emptyList()
    if (last == "OR") return emptyList()
    val start = fold(last)
    val seen = docs.flatMap { wordsOf(textOf(it)) }.filter { it.length > start.length && it.startsWith(start) }.groupingBy { it }.eachCount()
    return seen.entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
        .take(count).map { input.dropLast(last.length) + it.key }
}
