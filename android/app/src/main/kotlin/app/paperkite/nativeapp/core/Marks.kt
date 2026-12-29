package app.paperkite.nativeapp.core

/** Something placed on a page: a signature, text, a date or a tick, kept as a picture. Fractions of the straightened page. */
data class Mark(val id: String, val image: String, val x: Double, val y: Double, val w: Double, val h: Double)

data class Signature(val id: String, val image: String)

/** A mark of the given shape, in the middle of the page, `width` of the page wide. */
fun placed(id: String, image: String, imageW: Int, imageH: Int, pageW: Int, pageH: Int, width: Double): Mark {
    var w = width
    var h = w * pageW / imageW * imageH / pageH
    if (h > 0.9) { w *= 0.9 / h; h = 0.9 }
    return Mark(id, image, (1 - w) / 2, (1 - h) / 2, w, h)
}

/** Kept wholly on the page. */
fun Mark.movedTo(x: Double, y: Double) = copy(x = x.coerceIn(0.0, (1 - w).coerceAtLeast(0.0)), y = y.coerceIn(0.0, (1 - h).coerceAtLeast(0.0)))

fun Mark.resized(factor: Double): Mark {
    val k = factor.coerceIn(0.03 / w, maxOf(0.03 / w, minOf(1 / w, 1 / h)))
    return copy(w = w * k, h = h * k).let { it.movedTo(it.x, it.y) }
}
