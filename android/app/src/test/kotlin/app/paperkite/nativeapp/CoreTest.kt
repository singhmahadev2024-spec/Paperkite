package app.paperkite.nativeapp

import app.paperkite.nativeapp.core.distance
import app.paperkite.nativeapp.core.suggestions
import app.paperkite.nativeapp.core.fillTemplate
import app.paperkite.nativeapp.core.matches
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.*
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private fun grey(v: Int) = (255 shl 24) or (v shl 16) or (v shl 8) or v
private fun flat(v: Int, size: Int = 1600) = IntArray(size) { grey(v) }
private fun checker() = IntArray(1600) { grey(if ((it + it / 40) % 2 == 1) 80 else 200) }

class CoreTest {
    @Test fun findsABrightSheetOnADarkDesk() {
        val px = IntArray(100 * 100) { grey(if (it % 100 in 20..79 && it / 100 in 10..89) 230 else 30) }
        val q = detectQuad(px, 100, 100)
        assertNotNull(q)
        assertEquals(0.2, q!![0].x, 0.01)
        assertEquals(0.9, q[2].y, 0.01)
        assertNull(detectQuad(flat(50), 40, 40))
    }

    @Test fun mapsCornersAndRotates() {
        val q = listOf(Point(10.0, 20.0), Point(90.0, 25.0), Point(80.0, 120.0), Point(15.0, 110.0))
        val m = homography(50.0, 60.0, q)
        assertEquals(q[2].x, m.map(50.0, 60.0).x, 1e-6)
        assertEquals(q[3].y, m.map(0.0, 60.0).y, 1e-6)
        assertEquals(fullQuad(), rotateQuad(fullQuad(), 1))
        assertEquals(q, rotateQuad(rotateQuad(q, 1), -1).map { Point(Math.round(it.x * 1e6) / 1e6, Math.round(it.y * 1e6) / 1e6) })
    }

    @Test fun spotsBadFrames() {
        assertTrue(quality(flat(20), 40, 40).let { it.dark && it.blurry })
        assertEquals(Quality(dark = false, blurry = false, glare = false), quality(checker(), 40, 40))
        assertTrue(quality(flat(255), 40, 40).glare)
    }

    @Test fun autoCaptureFiresOnce() {
        val q = fullQuad()
        val a = signature(checker(), 40, 40)
        var r = step(Auto(), q, a, true, 0)
        r = step(r.auto, q, a, true, HOLD_MS / 2)
        assertEquals(0.5f, r.progress, 0.01f)
        r = step(r.auto, q, a, true, HOLD_MS)
        assertTrue(r.fire)
        r = step(r.auto, q, a, true, HOLD_MS * 3)
        assertTrue(!r.fire && r.progress == 0f)
        val b = signature(flat(120), 40, 40)
        r = step(r.auto, q, b, true, HOLD_MS * 4)
        assertTrue(step(r.auto, q, b, true, HOLD_MS * 5).fire)
    }

    @Test fun filtersChangePixels() {
        val bw = checker()
        applyFilter(bw, 40, 40, Filter.Bw, Adjust())
        assertTrue(bw.all { it == grey(0) || it == grey(255) })
        val same = checker()
        applyFilter(same, 40, 40, Filter.Original, Adjust())
        assertTrue(same.contentEquals(checker()))
        val bright = flat(100)
        applyFilter(bright, 40, 40, Filter.Original, Adjust(brightness = 20))
        assertEquals(grey(120), bright[0])
    }

    @Test fun booksNamesAndOrder() {
        assertEquals(0.5, splitBook(fullQuad()).first[1].x, 1e-9)
        assertEquals("a (2)", uniqueName("a", listOf("A")))
        assertEquals(listOf(2, 1, 3), listOf(1, 2, 3).moved(0, 1))
    }

    private val jpeg = Jpeg(byteArrayOf(-1, -40, -1, -39), 300, 400)
    private fun String.count(what: String) = windowed(what.length).count { it == what }

    @Test fun writesOnePageEachOrTwoPerSheet() {
        val three = listOf(jpeg, jpeg, jpeg)
        fun pages(bytes: ByteArray) = String(bytes, Charsets.ISO_8859_1).count("/Type /Page ")
        assertEquals(3, pages(buildPdf(three)))
        assertEquals(2, pages(buildPdf(three, PdfOptions(perSheet = 2))))
        assertEquals(2, pages(buildPdf(three, PdfOptions(book = true))))
        assertEquals(2, pages(buildIdSheet(three, IdSize.Id1, false)))
        assertTrue(String(buildPdf(three), Charsets.ISO_8859_1).startsWith("%PDF-"))
    }

    @Test
    fun libraryRules() {
        val day = 24 * 60 * 60 * 1000L
        val doc = Doc("a", "Résumé 2026", emptyList(), 5, tags = listOf("Work"))
        assertTrue(matches(doc, "resume"))
        assertTrue(matches(doc, "work 2026"))
        assertFalse(matches(doc, "resume -work"))
        assertFalse(matches(doc, "invoice"))
        assertEquals(30, daysLeft(0, 0))
        assertEquals(1, daysLeft(0, 29 * day + 1))
        assertFalse(expired(doc.copy(deletedAt = 0), 29 * day))
        assertTrue(expired(doc.copy(deletedAt = 0), 30 * day))
        assertFalse(expired(doc, 90 * day))
        assertEquals(listOf("Work", "Home"), withTag(withTag(listOf("Work"), "work"), " Home "))
        val other = Doc("b", "Apple", emptyList(), 1)
        assertEquals(listOf(other, doc), sorted(listOf(doc, other), Sort.Name))
        assertEquals(listOf(doc, other), sorted(listOf(other, doc), Sort.Updated))
    }

    @Test
    fun readTextIsSearchedUntilThePageChanges() {
        val page = Page("p", "img")
        val words = listOf(Word("Electricity", 0, 0.1, 0.1, 0.4, 0.05), Word("बिल", 0, 0.55, 0.1, 0.2, 0.05), Word("Total", 1, 0.1, 0.2, 0.2, 0.05))
        val doc = Doc("d", "Scan", listOf(page.copy(text = PageText(textKey(page), words))), 0)
        assertEquals("Electricity बिल\nTotal", doc.plainText())
        assertTrue(matches(doc, "electric total"))
        assertTrue(matches(doc, "बिल"))
        assertFalse(matches(doc, "scan -total"))
        assertEquals("Total", snippet(doc, "tota"))
        assertEquals(listOf(words[1]), found(words, "बिल -total"))
        // turning the page puts the boxes in the wrong places, so the old text is not used
        assertFalse(matches(doc.copy(pages = doc.pages.map { it.copy(turns = 1) }), "total"))
    }

    @Test
    fun searchablePdfCarriesEveryScript() {
        val words = listOf(Word("Hello", 0, 0.1, 0.1, 0.3, 0.05), Word("बिल", 0, 0.5, 0.1, 0.2, 0.05), Word("Hello", 1, 0.1, 0.3, 0.3, 0.05))
        val pdf = buildPdf(listOf(Jpeg(byteArrayOf(1, 2, 3), 100, 140, words)))
        File("out").takeIf { it.isDirectory }?.resolve("words.pdf")?.writeBytes(pdf)
        val text = String(pdf, Charsets.ISO_8859_1)
        assertTrue("<0002> <092c093f09320020>" in text)
        assertEquals(3, Regex("BT 3 Tr").findAll(text).count())
        assertFalse("/ToUnicode" in String(buildPdf(listOf(Jpeg(byteArrayOf(1), 10, 10))), Charsets.ISO_8859_1))
    }

    @Test
    fun readingLanguages() {
        assertEquals(listOf("hin", "eng"), defaultLanguages("hi"))
        assertEquals(listOf("eng"), defaultLanguages("ja"))
        assertEquals(listOf("eng"), toggleLanguage(listOf("eng"), "eng"))
        assertEquals(listOf("eng", "tam"), toggleLanguage(listOf("eng"), "tam"))
    }

    @Test
    fun codesAreRecognisedAndBuilt() {
        assertEquals(QrKind.Link, parseQr("https://example.com/a").kind)
        assertEquals("yes", parseQr("http://example.com")["insecure"])
        val wifi = buildQr(QrMake.Wifi, mapOf("network" to "Home;1", "password" to "p:a\\ss"))!!
        assertEquals("Home;1", parseQr(wifi)["network"])
        assertEquals("p:a\\ss", parseQr(wifi)["password"])
        val pay = buildQr(QrMake.Upi, mapOf("id" to "a@bank", "payee" to "Asha Rao", "amount" to "10"))!!
        assertEquals("Asha Rao", parseQr(pay)["payee"])
        assertEquals(null, buildQr(QrMake.Upi, mapOf("id" to "nobank")))
        assertEquals("Ravi", parseQr(buildQr(QrMake.Contact, mapOf("name" to "Ravi", "phone" to "123"))!!)["name"])
        assertEquals(QrKind.Text, parseQr("just words").kind)
    }

    @Test
    fun marksStayOnThePage() {
        val mark = placed("m", "i", 200, 100, 1000, 2000, 0.4)
        assertEquals(0.1, mark.h, 1e-9)
        assertEquals(0.6, mark.movedTo(2.0, -1.0).x, 1e-9)
        assertEquals(0.0, mark.movedTo(2.0, -1.0).y, 1e-9)
        assertEquals(1.0, mark.resized(99.0).w, 1e-9)
        assertEquals(0.03, mark.resized(0.0001).w, 1e-9)
    }

    @Test
    fun pageRangesAndStamps() {
        assertEquals(listOf(listOf(1, 2, 3), listOf(6), listOf(8, 7)), parseRanges("1-3, 6, 8-7", 8))
        assertEquals(null, parseRanges("9", 8))
        assertEquals(null, parseRanges("", 8))
        assertEquals(listOf(listOf(1, 2), listOf(3)), everyN(3, 2))
        val spot = watermarkSpots(600.0, 800.0, 4.0, 100, false, false).single()
        assertEquals(600.0, spot.w, 1e-9)
        assertTrue(watermarkSpots(600.0, 800.0, 4.0, 30, true, true).size > 4)
        // on a page turned a quarter, the stamp starts from the other side and turns with it
        val (x, y, angle) = placement(800.0, 600.0, 90, Spot(100.0, 50.0, 20.0, 10.0, 0.0))
        assertEquals(755.0, x, 1e-9)
        assertEquals(90.0, y, 1e-9)
        assertEquals(Math.PI / 2, angle, 1e-9)
    }

    @Test
    fun mergingSplittingAndTags() {
        assertEquals(listOf(listOf(1), listOf(2, 3), listOf(4)), splitAfter(listOf(1, 2, 3, 4), setOf(2, 0, 9, 3)))
        assertEquals(listOf(listOf(1, 2)), splitAfter(listOf(1, 2), emptySet()))
        val a = Doc("a", "A", listOf(Page("p", "x")), 0)
        var n = 0
        val merged = mergedPages(listOf(a, a)) { "n${n++}" }
        assertEquals(listOf("n0", "n1"), merged.map { it.id })
        assertEquals(listOf("x", "x"), merged.map { it.image })
        assertEquals(listOf("Tax", "home"), renamedTag(listOf("bills", "home"), "Bills", "Tax"))
        assertEquals(listOf("Home"), renamedTag(listOf("bills", "home"), "bills", "Home"))
        assertEquals(listOf("home"), renamedTag(listOf("bills", "home"), "bills", " "))
        assertEquals("Invoice 12 2026", suggestedName(sequenceOf("12/04", "  Invoice 12/2026  ", "Total")))
        assertEquals(null, suggestedName(sequenceOf("--", "42")))
    }

    @Test
    fun smarterSearch() {
        val doc = Doc("a", "किराया Electricity receipt", emptyList(), 0)
        assertTrue(matches(doc, "kiraya"))
        assertTrue(matches(doc, "electrcity"))
        assertTrue(matches(doc, "\"electricity receipt\""))
        assertFalse(matches(doc, "\"receipt electricity\""))
        assertTrue(matches(doc, "water OR receipt"))
        assertFalse(matches(doc, "receipt -kiraya"))
        assertEquals(1, distance("form", "from"))
        assertEquals(listOf("my electricity"), suggestions(listOf(doc), "my elec"))
        assertEquals(emptyList<String>(), suggestions(listOf(doc), "e"))
    }

    @Test
    fun namingTemplates() {
        val at = java.util.Calendar.getInstance().apply { set(2026, 11, 26, 14, 5) }.timeInMillis
        assertEquals("Bill 2026-12-26 14.05", fillTemplate("Bill {date} {time}", at, emptyList()))
        assertEquals("Scan 2", fillTemplate("Scan {n}", at, listOf("scan 1")))
        assertEquals("Saturday {what}", fillTemplate("{weekday} {what}", at, emptyList(), java.util.Locale.US))
        assertEquals("Fixed (2)", fillTemplate("Fixed", at, listOf("Fixed")))
    }
}
