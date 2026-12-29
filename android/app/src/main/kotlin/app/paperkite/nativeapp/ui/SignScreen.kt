package app.paperkite.nativeapp.ui

import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.Mark
import app.paperkite.nativeapp.core.Signature
import app.paperkite.nativeapp.core.movedTo
import app.paperkite.nativeapp.core.placed
import app.paperkite.nativeapp.core.resized
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.text.DateFormat
import java.util.Date
import java.util.UUID
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

private val INKS = listOf(0xFF14225C.toInt() to R.string.ink_navy, 0xFF111111.toInt() to R.string.ink_black, 0xFF1550D8.toInt() to R.string.ink_blue, 0xFFC3202C.toInt() to R.string.ink_red)

/** Text drawn as a picture, so every script the phone can show also reaches the PDF. */
private fun textPicture(text: String, ink: Int): Bitmap {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 96f; color = ink; typeface = Typeface.DEFAULT_BOLD }
    val metrics = paint.fontMetrics
    val bitmap = Bitmap.createBitmap(ceil(paint.measureText(text)).toInt() + 16, ceil(metrics.bottom - metrics.top).toInt(), Bitmap.Config.ARGB_8888)
    android.graphics.Canvas(bitmap).drawText(text, 8f, -metrics.top, paint)
    return bitmap
}

private fun boxPicture(ticked: Boolean, ink: Int): Bitmap {
    val bitmap = Bitmap.createBitmap(100, 100, Bitmap.Config.ARGB_8888)
    val canvas = android.graphics.Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; style = Paint.Style.STROKE; strokeWidth = 8f }
    canvas.drawRect(6f, 6f, 94f, 94f, paint)
    if (ticked) {
        paint.strokeWidth = 12f
        canvas.drawLines(floatArrayOf(22f, 52f, 43f, 73f, 43f, 73f, 80f, 28f), paint)
    }
    return bitmap
}

/** A signature drawn with a finger, cut to its ink; null when nothing was drawn. */
private fun inkPicture(strokes: List<List<Offset>>, ink: Int, pad: IntSize): Bitmap? {
    val points = strokes.flatten()
    if (points.isEmpty() || pad.width == 0) return null
    val margin = 8f
    val left = max(0f, points.minOf { it.x } - margin)
    val top = max(0f, points.minOf { it.y } - margin)
    val right = min(pad.width.toFloat(), points.maxOf { it.x } + margin)
    val bottom = min(pad.height.toFloat(), points.maxOf { it.y } + margin)
    val bitmap = Bitmap.createBitmap(max(1, (right - left).toInt()), max(1, (bottom - top).toInt()), Bitmap.Config.ARGB_8888)
    val canvas = android.graphics.Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; style = Paint.Style.STROKE; strokeWidth = 7f; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    for (stroke in strokes) {
        val path = android.graphics.Path()
        path.moveTo(stroke[0].x - left, stroke[0].y - top)
        for (p in stroke) path.lineTo(p.x - left + 0.1f, p.y - top)
        canvas.drawPath(path, paint)
    }
    return bitmap
}

@Composable
private fun SignaturePad(onClose: () -> Unit, onSave: (List<List<Offset>>, IntSize) -> Unit) {
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val label = stringResource(R.string.draw_here)
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(stringResource(R.string.draw_signature)) },
        text = {
            Canvas(
                Modifier.fillMaxWidth().height(200.dp).background(Color.White).border(1.dp, Color.Gray)
                    .semantics { contentDescription = label }
                    .onSizeChanged { size = it }
                    .pointerInput(Unit) {
                        detectDragGestures(onDragStart = { strokes.add(listOf(it)) }) { change, _ ->
                            change.consume()
                            strokes[strokes.lastIndex] = strokes.last() + change.position
                        }
                    },
            ) {
                for (stroke in strokes) for (i in 1 until stroke.size) drawLine(Color(0xFF14225C), stroke[i - 1], stroke[i], 3.dp.toPx())
            }
        },
        confirmButton = { TextButton(enabled = strokes.isNotEmpty(), onClick = { onSave(strokes.toList(), size); onClose() }) { Text(stringResource(R.string.save)) } },
        dismissButton = { TextButton(onClick = { strokes.clear() }) { Text(stringResource(R.string.clear)) } },
    )
}

/** Put signatures, text, dates and tick boxes on one page. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SignScreen(model: AppModel, docId: String, pageId: String) {
    val doc = model.store.doc(docId) ?: return
    val page = doc.pages.firstOrNull { it.id == pageId } ?: return
    val signatures = model.store.library.signatures
    var ink by remember { mutableStateOf(INKS[0].first) }
    var chosen by remember { mutableStateOf<String?>(null) }
    var drawing by remember { mutableStateOf(false) }
    var writing by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<Signature?>(null) }
    // the page without its marks; they are drawn over it so that they can be dragged
    val bare = page.copy(marks = emptyList())
    val shown by produceState<ImageBitmap?>(null, bare) {
        value = withContext(Dispatchers.Default) { model.images.render(bare, 1200).asImageBitmap() }
    }
    fun marks(change: (List<Mark>) -> List<Mark>) =
        model.store.update(docId) { d -> d.copy(pages = d.pages.map { if (it.id == pageId) it.copy(marks = change(it.marks)) else it }) }
    fun change(id: String, edit: (Mark) -> Mark) = marks { all -> all.map { if (it.id == id) edit(it) else it } }
    fun place(picture: Bitmap, image: String?, width: Double) {
        val page1 = shown ?: return
        val mark = placed(UUID.randomUUID().toString(), image ?: model.images.save(picture), picture.width, picture.height, page1.width, page1.height, width)
        marks { it + mark }
        chosen = mark.id
    }

    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.sign), stringResource(R.string.done)) { model.back() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((color, label) in INKS) FilterChip(ink == color, { ink = color }, { Text(stringResource(label)) })
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = shown != null, onClick = { drawing = true }) { Text(stringResource(R.string.draw_signature)) }
            OutlinedButton(enabled = shown != null, onClick = { writing = true }) { Text(stringResource(R.string.add_text)) }
            OutlinedButton(enabled = shown != null, onClick = { place(textPicture(DateFormat.getDateInstance().format(Date()), ink), null, 0.25) }) { Text(stringResource(R.string.add_date)) }
            OutlinedButton(enabled = shown != null, onClick = { place(boxPicture(true, ink), null, 0.04) }) { Text(stringResource(R.string.add_tick)) }
            OutlinedButton(enabled = shown != null, onClick = { place(boxPicture(false, ink), null, 0.04) }) { Text(stringResource(R.string.add_box)) }
        }
        if (signatures.isNotEmpty()) {
            Text(stringResource(R.string.saved_signatures), style = MaterialTheme.typography.titleMedium)
            Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                signatures.forEachIndexed { i, signature ->
                    val picture = remember(signature.image) { model.images.picture(signature.image) } ?: return@forEachIndexed
                    val label = stringResource(R.string.signature_n, i + 1)
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Image(picture.asImageBitmap(), label, Modifier.size(120.dp, 60.dp).background(Color.White).clickable { place(picture, signature.image, 0.3) })
                        TextButton(onClick = { removing = signature }) { Text(stringResource(R.string.remove)) }
                    }
                }
            }
        }
        chosen?.takeIf { id -> page.marks.any { it.id == id } }?.let { id ->
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { change(id) { it.resized(0.8) } }) { Text(stringResource(R.string.smaller)) }
                OutlinedButton(onClick = { change(id) { it.resized(1.25) } }) { Text(stringResource(R.string.larger)) }
                OutlinedButton(onClick = { marks { all -> all.filter { it.id != id } }; chosen = null }) { Text(stringResource(R.string.remove_mark)) }
            }
        }
        shown?.let { picture ->
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val density = LocalDensity.current
                val width = with(density) { maxWidth.toPx() }
                val height = width * picture.height / picture.width
                val label = stringResource(R.string.page_to_sign)
                Box(with(density) { Modifier.size(maxWidth, height.toDp()) }.semantics { contentDescription = label }.pointerInput(Unit) { detectTapGestures { chosen = null } }) {
                    Image(picture, null, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds)
                    for (mark in page.marks) {
                        val stamp = remember(mark.image) { model.images.picture(mark.image)?.asImageBitmap() } ?: continue
                        val current by rememberUpdatedState(mark)
                        val place = with(density) {
                            Modifier.offset((mark.x * width).toFloat().toDp(), (mark.y * height).toFloat().toDp())
                                .size((mark.w * width).toFloat().toDp(), (mark.h * height).toFloat().toDp())
                        }
                        Box(place.pointerInput(mark.id, width) {
                            var x = 0.0
                            var y = 0.0
                            detectDragGestures(onDragStart = { chosen = current.id; x = current.x; y = current.y }) { touch, move ->
                                touch.consume()
                                x += move.x / width
                                y += move.y / height
                                change(current.id) { it.movedTo(x, y) }
                            }
                        }.clickable { chosen = mark.id }) {
                            Image(stamp, stringResource(R.string.mark), Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds)
                            if (chosen == mark.id) Canvas(Modifier.fillMaxSize()) { drawRect(Coral, style = Stroke(2.dp.toPx())) }
                        }
                    }
                }
            }
        }
    }
    if (drawing) SignaturePad({ drawing = false }) { strokes, size ->
        val picture = inkPicture(strokes, ink, size) ?: return@SignaturePad
        val image = model.images.save(picture)
        model.store.change { it.copy(signatures = it.signatures + Signature(UUID.randomUUID().toString(), image)) }
        place(picture, image, 0.3)
    }
    if (writing) NameDialog("", { writing = false }) { place(textPicture(it.trim(), ink), null, min(0.8, 0.025 * it.trim().length)) }
    removing?.let { signature ->
        // marks already on pages keep their picture
        Confirm(stringResource(R.string.delete_signature_q), stringResource(R.string.delete), {
            model.store.change { l -> l.copy(signatures = l.signatures - signature) }
        }) { removing = null }
    }
}
