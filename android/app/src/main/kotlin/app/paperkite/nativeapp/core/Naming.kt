package app.paperkite.nativeapp.core

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

val TEMPLATES = listOf("Document {date}", "{weekday} {date}", "Scan {n}")

/** A name made from a template such as "Bill {date}"; {n} is the first number not yet used. */
fun fillTemplate(template: String, at: Long, existing: List<String>, locale: Locale = Locale.getDefault()): String {
    val date = Date(at)
    fun part(pattern: String, l: Locale = Locale.US) = SimpleDateFormat(pattern, l).format(date)
    val values = mapOf(
        "date" to part("yyyy-MM-dd"), "time" to part("HH.mm"), "datetime" to part("yyyy-MM-dd HH.mm"), "iso" to part("yyyy-MM-dd'T'HH.mm"),
        "year" to part("yyyy"), "month" to part("MM"), "day" to part("dd"), "weekday" to part("EEEE", locale),
    )
    val filled = Regex("\\{(\\w+)\\}").replace(template) { values[it.groupValues[1]] ?: it.value }.trim()
    if ("{n}" !in filled) return uniqueName(filled.ifEmpty { "Scan " + values.getValue("datetime") }, existing)
    val taken = existing.map { it.lowercase() }.toSet()
    var n = 1
    while (filled.replace("{n}", n.toString()).lowercase() in taken) n++
    return filled.replace("{n}", n.toString())
}
