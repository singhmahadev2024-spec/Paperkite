package app.paperkite.nativeapp.core

import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder

enum class QrKind { Link, Upi, Wifi, Contact, Email, Phone, Text }

data class QrData(val kind: QrKind, val fields: Map<String, String>) {
    operator fun get(key: String) = fields[key].orEmpty()
}

private fun escape(s: String) = s.replace(Regex("([\\\\;,:\"])"), "\\\\$1")
private fun unescape(s: String) = s.replace(Regex("\\\\(.)"), "$1")

/** KEY:value; pairs whose values may contain escaped separators. */
private fun pairs(body: String) = Regex("(?:\\\\.|[^;])+").findAll(body).associate {
    val part = it.value
    val at = part.indexOf(':')
    part.take(at.coerceAtLeast(0)).uppercase() to unescape(part.substring(at + 1))
}

/** What a scanned code is for. Anything not recognised is plain text. */
fun parseQr(raw: String): QrData {
    val text = raw.trim()
    fun make(kind: QrKind, vararg fields: Pair<String, String>) = QrData(kind, mapOf(*fields))
    fun starts(prefix: String) = text.startsWith(prefix, ignoreCase = true)
    if (Regex("https?://\\S+", RegexOption.IGNORE_CASE).matches(text)) {
        val host = runCatching { URI(text).host }.getOrNull() ?: return make(QrKind.Text, "text" to raw)
        return make(QrKind.Link, "url" to text, "domain" to host, "insecure" to if (starts("http:")) "yes" else "")
    }
    if (starts("upi://pay?")) {
        val query = text.substringAfter('?').split('&').associate {
            it.substringBefore('=') to runCatching { URLDecoder.decode(it.substringAfter('=', ""), "UTF-8") }.getOrDefault("")
        }
        return make(QrKind.Upi, "payee" to query["pn"].orEmpty(), "id" to query["pa"].orEmpty(), "amount" to query["am"].orEmpty(), "url" to text)
    }
    if (starts("WIFI:")) {
        val f = pairs(text.drop(5))
        return make(QrKind.Wifi, "network" to f["S"].orEmpty(), "password" to f["P"].orEmpty(), "security" to (f["T"] ?: "nopass"))
    }
    if (starts("BEGIN:VCARD")) {
        fun line(key: String) = Regex("^$key[^:\\n]*:(.*)$", setOf(RegexOption.IGNORE_CASE, RegexOption.MULTILINE)).find(text)?.groupValues?.get(1)?.trim().orEmpty()
        return make(QrKind.Contact, "name" to line("FN").ifEmpty { line("N").replace(';', ' ').trim() }, "phone" to line("TEL"), "email" to line("EMAIL"))
    }
    if (starts("MECARD:")) {
        val f = pairs(text.drop(7))
        return make(QrKind.Contact, "name" to f["N"].orEmpty().replace(',', ' '), "phone" to f["TEL"].orEmpty(), "email" to f["EMAIL"].orEmpty())
    }
    if (starts("mailto:")) return make(QrKind.Email, "address" to text.drop(7).substringBefore('?'), "url" to text)
    if (starts("tel:")) return make(QrKind.Phone, "number" to text.drop(4), "url" to text)
    return make(QrKind.Text, "text" to raw)
}

enum class QrMake { Link, Text, Wifi, Upi, Contact }

private fun encoded(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

/** The content of a new code, or null while something needed is missing or wrong. */
fun buildQr(kind: QrMake, fields: Map<String, String>): String? {
    fun v(key: String) = fields[key].orEmpty().trim()
    return when (kind) {
        QrMake.Link -> v("url").takeIf { it.isNotEmpty() }?.let { if (Regex("^[a-z]+://.*", RegexOption.IGNORE_CASE).matches(it)) it else "https://$it" }
        QrMake.Text -> v("text").ifEmpty { null }
        QrMake.Wifi -> {
            val password = fields["password"].orEmpty()
            if (v("network").isEmpty()) null
            else "WIFI:T:${if (password.isEmpty()) "nopass" else "WPA"};S:${escape(v("network"))};P:${escape(password)};;"
        }
        QrMake.Upi -> {
            val amount = v("amount")
            val bad = !Regex("[\\w.-]+@[\\w.-]+").matches(v("id")) || (amount.isNotEmpty() && (amount.toDoubleOrNull() ?: 0.0) <= 0)
            if (bad) null
            else "upi://pay?" + listOfNotNull("pa=${v("id")}", v("payee").takeIf { it.isNotEmpty() }?.let { "pn=${encoded(it)}" }, amount.takeIf { it.isNotEmpty() }?.let { "am=$it" }, "cu=INR").joinToString("&")
        }
        QrMake.Contact -> v("name").takeIf { it.isNotEmpty() }?.let { name ->
            listOfNotNull("BEGIN:VCARD", "VERSION:3.0", "FN:$name", v("phone").takeIf { it.isNotEmpty() }?.let { "TEL:$it" }, v("email").takeIf { it.isNotEmpty() }?.let { "EMAIL:$it" }, "END:VCARD").joinToString("\n")
        }
    }
}
