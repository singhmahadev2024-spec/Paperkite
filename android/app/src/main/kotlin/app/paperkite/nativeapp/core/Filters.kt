package app.paperkite.nativeapp.core

import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

enum class Filter { Original, Auto, Magic, Natural, Grayscale, Bw, Whiteboard, Faded, Vivid, Screen }

data class Adjust(val intensity: Int = 100, val brightness: Int = 0, val contrast: Int = 0, val saturation: Int = 0, val sharpness: Int = 0)

private val FLATTENED = setOf(Filter.Magic, Filter.Natural, Filter.Grayscale, Filter.Bw, Filter.Whiteboard, Filter.Faded)

/** Brightness of the paper around each pixel: block maxima, smoothed by bilinear sampling. */
private fun lighting(px: IntArray, w: Int, h: Int): (Int, Int) -> Float {
    val cell = max(8, (max(w, h) / 32.0).roundToInt())
    val cw = (w + cell - 1) / cell
    val ch = (h + cell - 1) / cell
    val grid = IntArray(cw * ch)
    for (y in 0 until h) for (x in 0 until w) {
        val c = (y / cell) * cw + x / cell
        grid[c] = max(grid[c], luma(px[y * w + x]))
    }
    return { x, y ->
        val gx = min(cw - 1f, max(0f, x.toFloat() / cell - 0.5f))
        val gy = min(ch - 1f, max(0f, y.toFloat() / cell - 0.5f))
        val x0 = gx.toInt()
        val y0 = gy.toInt()
        val x1 = min(cw - 1, x0 + 1)
        val y1 = min(ch - 1, y0 + 1)
        val fx = gx - x0
        val fy = gy - y0
        val top = grid[y0 * cw + x0] * (1 - fx) + grid[y0 * cw + x1] * fx
        val bottom = grid[y1 * cw + x0] * (1 - fx) + grid[y1 * cw + x1] * fx
        max(40f, top * (1 - fy) + bottom * fy)
    }
}

private fun pickAuto(px: IntArray): Filter {
    var colour = 0
    var light = 0L
    for (p in px) {
        val r = (p shr 16) and 255
        val g = (p shr 8) and 255
        val b = p and 255
        if (maxOf(r, g, b) - minOf(r, g, b) > 50) colour++
        light += luma(p)
    }
    if (colour.toDouble() / px.size > 0.08) return Filter.Magic
    return if (light.toDouble() / px.size > 120) Filter.Grayscale else Filter.Natural
}

private class Rgb(var r: Float = 0f, var g: Float = 0f, var b: Float = 0f) {
    fun brightness() = 0.299f * r + 0.587f * g + 0.114f * b
    fun tone(contrast: Float, saturation: Float, lift: Float = 0f) {
        val l = brightness()
        r = (l + (r - l) * saturation - 128) * contrast + 128 + lift
        g = (l + (g - l) * saturation - 128) * contrast + 128 + lift
        b = (l + (b - l) * saturation - 128) * contrast + 128 + lift
    }
}

private fun pack(r: Float, g: Float, b: Float) =
    (255 shl 24) or (r.coerceIn(0f, 255f).roundToInt() shl 16) or (g.coerceIn(0f, 255f).roundToInt() shl 8) or b.coerceIn(0f, 255f).roundToInt()

/** Edits ARGB pixels in place. */
fun applyFilter(px: IntArray, w: Int, h: Int, id: Filter, a: Adjust) {
    val filter = if (id == Filter.Auto) pickAuto(px) else id
    val light = if (filter in FLATTENED) lighting(px, w, h) else null
    val mix = a.intensity / 100f
    val c = Rgb()
    for (y in 0 until h) for (x in 0 until w) {
        val i = y * w + x
        val sr = ((px[i] shr 16) and 255).toFloat()
        val sg = ((px[i] shr 8) and 255).toFloat()
        val sb = (px[i] and 255).toFloat()
        c.r = sr; c.g = sg; c.b = sb
        if (light != null) {
            val amount = if (filter == Filter.Natural) 0.6f else 1f
            val k = 1 + (245f / light(x, y) - 1) * amount
            c.r *= k; c.g *= k; c.b *= k
        }
        when (filter) {
            Filter.Magic -> c.tone(1.25f, 1.3f)
            Filter.Natural -> c.tone(1.05f, 1f)
            Filter.Grayscale -> c.tone(1.2f, 0f)
            Filter.Bw -> { val v = if (c.brightness() > 180) 255f else 0f; c.r = v; c.g = v; c.b = v }
            Filter.Whiteboard -> c.tone(1.6f, 1.5f, 15f)
            Filter.Faded -> { c.tone(1f, 0f); val v = 255 * (max(0f, c.r) / 255).pow(2.4f); c.r = v; c.g = v; c.b = v }
            Filter.Vivid -> c.tone(1.2f, 1.6f)
            Filter.Screen -> c.tone(1.15f, 0.85f, -4f)
            Filter.Original, Filter.Auto -> {}
        }
        // intensity blends between the capture and the filtered look
        if (filter != Filter.Original) {
            c.r = sr + (c.r - sr) * mix
            c.g = sg + (c.g - sg) * mix
            c.b = sb + (c.b - sb) * mix
        }
        if (a.brightness != 0 || a.contrast != 0 || a.saturation != 0) c.tone(1 + a.contrast / 100f, 1 + a.saturation / 100f, a.brightness.toFloat())
        px[i] = pack(c.r, c.g, c.b)
    }
    if (a.sharpness > 0) sharpen(px, w, h, a.sharpness / 100f)
}

private fun sharpen(px: IntArray, w: Int, h: Int, amount: Float) {
    val s = px.copyOf()
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
        val i = y * w + x
        var out = 255 shl 24
        for (shift in intArrayOf(16, 8, 0)) {
            fun at(j: Int) = (s[j] shr shift) and 255
            val v = at(i) + amount * (4 * at(i) - at(i - 1) - at(i + 1) - at(i - w) - at(i + w))
            out = out or (v.roundToInt().coerceIn(0, 255) shl shift)
        }
        px[i] = out
    }
}
