package app.paperkite.nativeapp.core

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/** "1-3, 6, 8-7" becomes [[1,2,3],[6],[8,7]]. Null when anything is wrong. */
fun parseRanges(text: String, count: Int): List<List<Int>>? {
    val out = mutableListOf<List<Int>>()
    for (part in text.split(',').map { it.trim() }.filter { it.isNotEmpty() }) {
        val match = Regex("(\\d{1,6})(?:\\s*-\\s*(\\d{1,6}))?").matchEntire(part) ?: return null
        val a = match.groupValues[1].toInt()
        val b = match.groupValues[2].ifEmpty { match.groupValues[1] }.toInt()
        if (a !in 1..count || b !in 1..count) return null
        out += List(abs(b - a) + 1) { if (a < b) a + it else a - it }
    }
    return out.takeIf { it.isNotEmpty() }
}

fun everyN(count: Int, n: Int): List<List<Int>> = (1..count).chunked(n.coerceAtLeast(1))

/** Where one stamp goes on a page as it is seen: its centre from the bottom left, size and tilt. */
data class Spot(val x: Double, val y: Double, val w: Double, val h: Double, val angle: Double)

fun watermarkSpots(pageW: Double, pageH: Double, shape: Double, size: Int, tiled: Boolean, diagonal: Boolean): List<Spot> {
    val angle = if (diagonal) kotlin.math.atan2(pageH, pageW) else 0.0
    var w = pageW * size / 100
    var h = w / shape
    if (!tiled) {
        // shrink until the turned stamp fits on the page
        val fit = min(1.0, min(pageW / (w * cos(angle) + h * sin(angle)), pageH / (w * sin(angle) + h * cos(angle))))
        w *= fit
        h *= fit
        return listOf(Spot(pageW / 2, pageH / 2, w, h, angle))
    }
    val reach = hypot(pageW, pageH) / 2
    val stepU = w * 1.4
    val stepV = h * 4
    val rows = ceil(reach / stepV).toInt()
    val columns = ceil(reach / stepU).toInt()
    return (-rows..rows).flatMap { row ->
        (-columns..columns).map { column ->
            val a = column * stepU + if (row % 2 != 0) stepU / 2 else 0.0
            val b = row * stepV
            Spot(pageW / 2 + a * cos(angle) - b * sin(angle), pageH / 2 + a * sin(angle) + b * cos(angle), w, h, angle)
        }
    }
}

/**
 * Where to start drawing, in the page's own coordinates, so that a stamp appears at `spot` on a page turned by
 * `rotation` degrees whose stored size is boxW by boxH. Returns x, y and the angle in radians.
 */
fun placement(boxW: Double, boxH: Double, rotation: Int, spot: Spot): Triple<Double, Double, Double> {
    val r = ((rotation % 360) + 360) % 360
    val t = spot.angle
    val u = spot.x - (spot.w / 2) * cos(t) + (spot.h / 2) * sin(t)
    val v = spot.y - (spot.w / 2) * sin(t) - (spot.h / 2) * cos(t)
    val (x, y) = when (r) {
        90 -> boxW - v to u
        180 -> boxW - u to boxH - v
        270 -> v to boxH - u
        else -> u to v
    }
    return Triple(x, y, t + Math.toRadians(r.toDouble()))
}
