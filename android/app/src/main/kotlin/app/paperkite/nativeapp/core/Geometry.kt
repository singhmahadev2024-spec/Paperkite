package app.paperkite.nativeapp.core

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt

data class Point(val x: Double, val y: Double)

/** Corners in order: top-left, top-right, bottom-right, bottom-left, each 0..1 of the source image. */
typealias Quad = List<Point>

fun fullQuad(): Quad = listOf(Point(0.0, 0.0), Point(1.0, 0.0), Point(1.0, 1.0), Point(0.0, 1.0))

/** 3x3 matrix mapping a w*h rectangle onto the quad (given in source pixels). */
fun homography(w: Double, h: Double, q: Quad): DoubleArray {
    val from = listOf(Point(0.0, 0.0), Point(w, 0.0), Point(w, h), Point(0.0, h))
    val m = Array(8) { DoubleArray(9) }
    from.forEachIndexed { i, (x, y) ->
        val (u, v) = q[i]
        m[2 * i] = doubleArrayOf(x, y, 1.0, 0.0, 0.0, 0.0, -u * x, -u * y, u)
        m[2 * i + 1] = doubleArrayOf(0.0, 0.0, 0.0, x, y, 1.0, -v * x, -v * y, v)
    }
    // Gauss-Jordan elimination with partial pivoting
    for (c in 0 until 8) {
        var p = c
        for (r in c + 1 until 8) if (abs(m[r][c]) > abs(m[p][c])) p = r
        m[c] = m[p].also { m[p] = m[c] }
        for (r in 0 until 8) {
            if (r == c) continue
            val f = m[r][c] / m[c][c]
            for (k in c until 9) m[r][k] -= f * m[c][k]
        }
    }
    return DoubleArray(9) { if (it == 8) 1.0 else m[it][8] / m[it][it] }
}

fun DoubleArray.map(x: Double, y: Double): Point {
    val d = this[6] * x + this[7] * y + this[8]
    return Point((this[0] * x + this[1] * y + this[2]) / d, (this[3] * x + this[4] * y + this[5]) / d)
}

/** Size of the straightened page, taken from the longer of each pair of edges. */
fun outputSize(q: Quad, width: Int, height: Int): Pair<Int, Int> {
    fun len(a: Point, b: Point) = hypot((a.x - b.x) * width, (a.y - b.y) * height)
    return max(1, max(len(q[0], q[1]), len(q[3], q[2])).roundToInt()) to
        max(1, max(len(q[0], q[3]), len(q[1], q[2])).roundToInt())
}

/** Rotate the quad together with its image by quarter turns clockwise. */
fun rotateQuad(q: Quad, turns: Int): Quad {
    var out = q
    repeat(Math.floorMod(turns, 4)) {
        val r = out.map { Point(1 - it.y, it.x) }
        out = listOf(r[3], r[0], r[1], r[2])
    }
    return out
}

/** Perceived brightness, 0..255, of an ARGB pixel. */
fun luma(argb: Int): Int = (((argb shr 16) and 255) * 299 + ((argb shr 8) and 255) * 587 + (argb and 255) * 114) / 1000

/** Largest bright region on a darker background (Otsu threshold, then the extreme corners). */
fun detectQuad(px: IntArray, w: Int, h: Int): Quad? {
    val size = w * h
    val gray = IntArray(size) { luma(px[it]) }
    val hist = IntArray(256)
    var total = 0L
    for (g in gray) { hist[g]++; total += g }
    var sum = 0L
    var n = 0
    var best = 0.0
    var threshold = -1
    for (t in 0 until 256) {
        n += hist[t]
        sum += t.toLong() * hist[t]
        if (n == 0 || n == size) continue
        val gap = sum.toDouble() / n - (total - sum).toDouble() / (size - n)
        val score = n.toDouble() * (size - n) * gap * gap
        if (score > best) { best = score; threshold = t }
    }
    if (threshold < 0) return null
    val seen = BooleanArray(size)
    var region = IntArray(0)
    val queue = IntArray(size)
    for (start in 0 until size) {
        if (seen[start] || gray[start] <= threshold) continue
        var end = 0
        fun add(i: Int) { if (!seen[i] && gray[i] > threshold) { seen[i] = true; queue[end++] = i } }
        add(start)
        var k = 0
        while (k < end) {
            val i = queue[k++]
            val x = i % w
            if (x > 0) add(i - 1)
            if (x < w - 1) add(i + 1)
            if (i >= w) add(i - w)
            if (i + w < size) add(i + w)
        }
        if (end > region.size) region = queue.copyOf(end)
    }
    if (region.size < size * 0.15) return null
    fun pick(score: (Int, Int) -> Int): Pair<Int, Int> {
        val i = region.maxBy { score(it % w, it / w) }
        return i % w to i / w
    }
    val tl = pick { x, y -> -x - y }
    val tr = pick { x, y -> x - y }
    val br = pick { x, y -> x + y }
    val bl = pick { x, y -> y - x }
    fun at(x: Int, y: Int) = Point(x.toDouble() / w, y.toDouble() / h)
    return listOf(at(tl.first, tl.second), at(tr.first + 1, tr.second), at(br.first + 1, br.second + 1), at(bl.first, bl.second + 1))
}
