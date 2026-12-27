package app.paperkite.nativeapp.core

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min

enum class Mode { Document, IdCard, Book }

/** Card sizes in millimetres, long side first. ID-1 covers most bank, licence and national ID cards. */
enum class IdSize(val w: Double, val h: Double) { Id1(85.6, 53.98), Passport(125.0, 88.0), Id2(105.0, 74.0) }

fun idAspect(size: IdSize, portrait: Boolean) = if (portrait) size.h / size.w else size.w / size.h

data class Quality(val dark: Boolean, val blurry: Boolean, val glare: Boolean)

fun quality(px: IntArray, w: Int, h: Int): Quality {
    val gray = IntArray(w * h) { luma(px[it]) }
    val sum = gray.sumOf { it.toLong() }
    val hot = gray.count { it >= 253 }
    var total = 0.0
    var squares = 0.0
    var n = 0
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
        val i = y * w + x
        val l = (4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]).toDouble()
        total += l
        squares += l * l
        n++
    }
    val mean = total / n
    return Quality(dark = sum.toDouble() / (w * h) < 60, blurry = squares / n - mean * mean < 20, glare = hot.toDouble() / (w * h) > 0.08)
}

/** Coarse 12x12 brightness grid, used to notice that the page changed. */
fun signature(px: IntArray, w: Int, h: Int): DoubleArray {
    val out = DoubleArray(144)
    val count = IntArray(144)
    for (y in 0 until h) for (x in 0 until w) {
        val c = (y * 12 / h) * 12 + x * 12 / w
        out[c] += ((px[y * w + x] shr 8) and 255).toDouble()
        count[c]++
    }
    return DoubleArray(144) { out[it] / maxOf(1, count[it]) }
}

private fun changed(a: DoubleArray, b: DoubleArray) = a.indices.sumOf { abs(a[it] - b[it]) } / a.size > 6
private fun moved(a: Quad, b: Quad) = a.indices.maxOf { hypot(a[it].x - b[it].x, a[it].y - b[it].y) }

const val HOLD_MS = 1500L

data class Auto(val quad: Quad? = null, val since: Long = 0, val lastQuad: Quad? = null, val lastSig: DoubleArray? = null)

/** progress runs 0..1 while the page is held still; fire is true once. */
data class Step(val auto: Auto, val progress: Float, val fire: Boolean)

fun step(auto: Auto, quad: Quad?, sig: DoubleArray, ready: Boolean, now: Long): Step {
    var lastQuad = auto.lastQuad
    var lastSig = auto.lastSig
    // after a capture, wait until the page is taken away, moved or turned over
    if (lastQuad != null && (quad == null || moved(quad, lastQuad) > 0.08 || changed(sig, lastSig!!))) {
        lastQuad = null
        lastSig = null
    }
    if (quad == null || !ready || lastQuad != null) return Step(Auto(null, 0, lastQuad, lastSig), 0f, false)
    if (auto.quad == null || moved(quad, auto.quad) > 0.025) return Step(Auto(quad, now), 0f, false)
    val progress = min(1f, (now - auto.since).toFloat() / HOLD_MS)
    if (progress < 1f) return Step(Auto(auto.quad, auto.since), progress, false)
    return Step(Auto(null, 0, quad, sig), 1f, true)
}

/** Cut an open book down its middle, following the perspective. */
fun splitBook(q: Quad): Pair<Quad, Quad> {
    val m = homography(1.0, 1.0, q)
    val top = m.map(0.5, 0.0)
    val bottom = m.map(0.5, 1.0)
    return listOf(q[0], top, bottom, q[3]) to listOf(top, q[1], q[2], bottom)
}
