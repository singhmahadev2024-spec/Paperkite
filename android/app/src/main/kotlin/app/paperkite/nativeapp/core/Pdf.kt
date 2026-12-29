package app.paperkite.nativeapp.core

import java.io.ByteArrayOutputStream
import java.util.Locale
import kotlin.math.min

/** A small PDF writer: JPEG pages are stored as they are, so files stay small and nothing is re-encoded. */
class Jpeg(val bytes: ByteArray, val width: Int, val height: Int, val words: List<Word> = emptyList())

enum class PageSize(val w: Double, val h: Double) { A4(595.28, 841.89), Letter(612.0, 792.0), Legal(612.0, 1008.0), Fit(0.0, 0.0) }
enum class Orientation { Auto, Portrait, Landscape }

data class PdfOptions(
    val size: PageSize = PageSize.A4,
    val orientation: Orientation = Orientation.Auto,
    val margin: Int = 24,
    val numbers: Boolean = false,
    val perSheet: Int = 1,
    val book: Boolean = false,
    /** Points for each picture pixel when the sheet fits the picture. */
    val scale: Double = 0.36,
)

private class Placed(val image: Int, val x: Double, val y: Double, val w: Double, val h: Double)
private class Sheet(val w: Double, val h: Double, val images: List<Placed>, val number: Int?)

private fun n(v: Double) = String.format(Locale.US, "%.2f", v)

private const val PER_FONT = 60000

/** Tells a reader which characters each code of the invisible font stands for. */
private fun unicodeMap(words: List<String>) = buildString {
    append("/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Paperkite def /CMapType 2 def\n")
    append("1 begincodespacerange <0000> <ffff> endcodespacerange\n")
    words.withIndex().chunked(100).forEach { group ->
        append("${group.size} beginbfchar\n")
        for ((i, word) in group) {
            append(String.format(Locale.US, "<%04x> <", i + 1))
            // the space keeps words apart when text is copied or searched
            for (c in word.take(200) + " ") append(String.format(Locale.US, "%04x", c.code))
            append(">\n")
        }
        append("endbfchar\n")
    }
    append("endcmap CMapName currentdict /CMap defineresource pop end end")
}.toByteArray(Charsets.ISO_8859_1)

private fun write(images: List<Jpeg>, sheets: List<Sheet>): ByteArray {
    val out = ByteArrayOutputStream()
    val offsets = mutableListOf<Int>()
    fun text(s: String) = out.write(s.toByteArray(Charsets.ISO_8859_1))
    fun obj(dictionary: String, stream: ByteArray? = null) {
        offsets += out.size()
        text("${offsets.size} 0 obj\n$dictionary\n")
        if (stream != null) { text("stream\n"); out.write(stream); text("\nendstream\n") }
        text("endobj\n")
    }
    text("%PDF-1.5\n%âãÏÓ\n")
    // Each different word gets one code, so scripts that join or reorder letters are kept exactly.
    val words = images.flatMap { i -> i.words.map { it.text } }.distinct()
    val codes = words.withIndex().associate { (i, w) -> w to (i / PER_FONT to i % PER_FONT + 1) }
    val fonts = words.chunked(PER_FONT)
    // 1 catalog, 2 page tree, 3 font, then four objects for each text font, the pictures, and a page and its content for each sheet
    val firstImage = 4 + fonts.size * 4
    val firstPage = firstImage + images.size
    obj("<< /Type /Catalog /Pages 2 0 R >>")
    obj("<< /Type /Pages /Count ${sheets.size} /Kids [${sheets.indices.joinToString(" ") { "${firstPage + it * 2} 0 R" }}] >>")
    obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    fonts.forEachIndexed { k, group ->
        val base = 4 + k * 4
        obj("<< /Type /Font /Subtype /Type0 /BaseFont /PaperkiteText /Encoding /Identity-H /DescendantFonts [${base + 1} 0 R] /ToUnicode ${base + 3} 0 R >>")
        obj("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /PaperkiteText /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${base + 2} 0 R /DW 1000 /CIDToGIDMap /Identity >>")
        obj("<< /Type /FontDescriptor /FontName /PaperkiteText /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>")
        val map = unicodeMap(group)
        obj("<< /Length ${map.size} >>", map)
    }
    val textFonts = fonts.indices.joinToString("") { " /T$it ${4 + it * 4} 0 R" }
    for (i in images) obj(
        "<< /Type /XObject /Subtype /Image /Width ${i.width} /Height ${i.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${i.bytes.size} >>",
        i.bytes,
    )
    sheets.forEachIndexed { s, sheet ->
        val names = sheet.images.joinToString(" ") { "/I${it.image} ${firstImage + it.image} 0 R" }
        obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(sheet.w)} ${n(sheet.h)}] /Resources << /XObject << $names >> /Font << /F 3 0 R$textFonts >> >> /Contents ${firstPage + s * 2 + 1} 0 R >>")
        val content = buildString {
            for (p in sheet.images) {
                append("q ${n(p.w)} 0 0 ${n(p.h)} ${n(p.x)} ${n(p.y)} cm /I${p.image} Do Q\n")
                // drawn invisibly (mode 3) over the picture: there to be searched and selected
                for (w in images[p.image].words) {
                    val (font, code) = codes.getValue(w.text)
                    val size = (w.h * p.h).coerceAtLeast(1.0)
                    val stretch = 100 * w.w * p.w / size
                    append("BT 3 Tr /T$font ${n(size)} Tf ${n(stretch)} Tz ${n(p.x + w.x * p.w)} ${n(p.y + (1 - w.y - w.h * 0.8) * p.h)} Td <${String.format(Locale.US, "%04x", code)}> Tj ET\n")
                }
            }
            sheet.number?.let { append("BT /F 10 Tf 0.3 g ${n(sheet.w / 2 - 3)} 10 Td ($it) Tj ET\n") }
        }.toByteArray(Charsets.ISO_8859_1)
        obj("<< /Length ${content.size} >>", content)
    }
    val xref = out.size()
    text("xref\n0 ${offsets.size + 1}\n0000000000 65535 f \n")
    for (o in offsets) text(String.format(Locale.US, "%010d 00000 n \n", o))
    text("trailer\n<< /Size ${offsets.size + 1} /Root 1 0 R >>\nstartxref\n$xref\n%%EOF\n")
    return out.toByteArray()
}

fun buildPdf(images: List<Jpeg>, options: PdfOptions = PdfOptions()): ByteArray {
    require(images.isNotEmpty())
    // a book is two facing pages on each landscape sheet, meeting at the spine
    val o = if (options.book) options.copy(perSheet = 2, orientation = Orientation.Landscape, size = if (options.size == PageSize.Fit) PageSize.A4 else options.size) else options
    val sheets = images.indices.chunked(o.perSheet).mapIndexed { number, group ->
        val first = images[group[0]]
        val foot = if (o.numbers) 18.0 else 0.0
        val margin = o.margin.toDouble()
        var w: Double
        var h: Double
        if (o.size == PageSize.Fit && o.perSheet == 1) {
            w = first.width * o.scale + margin * 2
            h = first.height * o.scale + margin * 2 + foot
        } else {
            val size = if (o.size == PageSize.Fit) PageSize.A4 else o.size
            val wide = o.orientation == Orientation.Landscape || (o.orientation == Orientation.Auto && o.perSheet == 1 && first.width > first.height)
            w = if (wide) size.h else size.w
            h = if (wide) size.w else size.h
        }
        val columns = if (o.perSheet == 2 && w > h) 2 else 1
        val rows = o.perSheet / columns
        val cw = (w - margin * 2) / columns
        val ch = (h - margin * 2 - foot) / rows
        val placed = group.mapIndexed { k, i ->
            val image = images[i]
            val scale = min(cw / image.width, ch / image.height)
            val width = image.width * scale
            val height = image.height * scale
            val inset = if (o.book) (if (k == 0) cw - width else 0.0) else (cw - width) / 2
            Placed(i, margin + (k % columns) * cw + inset, h - margin - (k / columns + 1) * ch + (ch - height) / 2, width, height)
        }
        Sheet(w, h, placed, if (o.numbers) number + 1 else null)
    }
    return write(images, sheets)
}

/** Cards at their real size, front and back on one A4 sheet. */
fun buildIdSheet(images: List<Jpeg>, size: IdSize, portrait: Boolean): ByteArray {
    val mm = 72 / 25.4
    val w = (if (portrait) size.h else size.w) * mm
    val h = (if (portrait) size.w else size.h) * mm
    val a4 = PageSize.A4
    val sheets = images.indices.chunked(2).map { group ->
        Sheet(a4.w, a4.h, group.mapIndexed { k, i -> Placed(i, (a4.w - w) / 2, a4.h - 72 - h - k * (h + 36), w, h) }, null)
    }
    return write(images, sheets)
}
