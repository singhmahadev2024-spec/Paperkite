package app.paperkite.nativeapp.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.Screen
import app.paperkite.nativeapp.core.Adjust
import app.paperkite.nativeapp.core.Filter
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.Point
import app.paperkite.nativeapp.core.Quad
import app.paperkite.nativeapp.core.fullQuad
import app.paperkite.nativeapp.core.rotateQuad
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.roundToInt

@Composable
fun filterName(filter: Filter) = stringResource(
    when (filter) {
        Filter.Original -> R.string.f_original
        Filter.Auto -> R.string.f_auto
        Filter.Magic -> R.string.f_magic
        Filter.Natural -> R.string.f_natural
        Filter.Grayscale -> R.string.f_grayscale
        Filter.Bw -> R.string.f_bw
        Filter.Whiteboard -> R.string.f_whiteboard
        Filter.Faded -> R.string.f_faded
        Filter.Vivid -> R.string.f_vivid
        Filter.Screen -> R.string.f_screen
    }
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Crop(model: AppModel, page: Page, onDone: (Quad, Int) -> Unit) {
    var quad by remember { mutableStateOf(page.quad) }
    var turns by remember { mutableStateOf(page.turns) }
    val bitmap by produceState<ImageBitmap?>(null, page.image, turns) {
        value = null
        value = withContext(Dispatchers.Default) { model.images.source(page.image, turns, 1400).asImageBitmap() }
    }
    fun rotate(by: Int) { quad = rotateQuad(quad, by); turns = Math.floorMod(turns + by, 4) }
    val help = stringResource(R.string.crop_help)
    Text(help)
    bitmap?.let { shown ->
        BoxWithConstraints(Modifier.fillMaxWidth().height(420.dp), contentAlignment = Alignment.Center) {
            val density = LocalDensity.current
            val scale = with(density) { min(maxWidth.toPx() / shown.width, maxHeight.toPx() / shown.height) }
            val width = shown.width * scale
            val height = shown.height * scale
            val size = with(density) { Modifier.size(width.toDp(), height.toDp()) }
            Image(shown, null, size)
            val current by rememberUpdatedState(quad)
            Canvas(size.semantics { contentDescription = help }.pointerInput(width, height) {
                var corner = 0
                detectDragGestures(onDragStart = { at ->
                    // the corner nearest to the finger follows it
                    corner = current.indices.minBy { hypot(current[it].x * width - at.x, current[it].y * height - at.y) }
                }) { change, _ ->
                    change.consume()
                    val to = Point((change.position.x / width).toDouble().coerceIn(0.0, 1.0), (change.position.y / height).toDouble().coerceIn(0.0, 1.0))
                    quad = current.mapIndexed { i, p -> if (i == corner) to else p }
                }
            }) {
                val points = quad.map { Offset((it.x * width).toFloat(), (it.y * height).toFloat()) }
                val path = Path().apply { moveTo(points[0].x, points[0].y); points.drop(1).forEach { lineTo(it.x, it.y) }; close() }
                drawPath(path, Coral.copy(alpha = 0.15f))
                drawPath(path, Coral, style = Stroke(3.dp.toPx()))
                for (p in points) drawCircle(Coral, 12.dp.toPx(), p)
            }
        }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = {
            model.run(R.string.no_edges, { model.images.detect(page.image, turns) }) { found -> if (found != null) quad = found else model.toast(R.string.no_edges) }
        }) { Text(stringResource(R.string.detect)) }
        OutlinedButton(onClick = { rotate(-1) }) { Text(stringResource(R.string.rotate_left)) }
        OutlinedButton(onClick = { rotate(1) }) { Text(stringResource(R.string.rotate_right)) }
        OutlinedButton(onClick = { quad = fullQuad() }) { Text(stringResource(R.string.reset_crop)) }
        Button(onClick = { onDone(quad, turns) }) { Text(stringResource(R.string.apply_crop)) }
    }
}

@Composable
private fun Level(label: String, value: Int, range: IntRange, onChange: (Int) -> Unit) {
    Text("$label: $value")
    Slider(value.toFloat(), { onChange(it.roundToInt()) }, valueRange = range.first.toFloat()..range.last.toFloat(), modifier = Modifier.semantics { contentDescription = label })
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EditorScreen(model: AppModel, docId: String, pageId: String) {
    val doc = model.store.doc(docId) ?: return
    val index = doc.pages.indexOfFirst { it.id == pageId }
    if (index < 0) return
    val page = doc.pages[index]
    var cropping by remember(pageId) { mutableStateOf(false) }
    var adjusting by remember { mutableStateOf(false) }
    var comparing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var zoom by remember(pageId) { mutableFloatStateOf(1f) }
    var pan by remember(pageId) { mutableStateOf(Offset.Zero) }
    fun edit(change: (Page) -> Page) = model.store.update(docId) { d -> d.copy(pages = d.pages.map { if (it.id == pageId) change(it) else it }) }

    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.page_n, index + 1) + " / ${doc.pages.size}", stringResource(R.string.back)) { model.back() }
        if (cropping) {
            Crop(model, page) { quad, turns -> edit { it.copy(quad = quad, turns = turns, needsReview = false) }; cropping = false }
            return@Column
        }
        val shown = if (comparing) page.copy(filter = Filter.Original, adjust = Adjust()) else page
        PageImage(
            model.images, shown, 1400, stringResource(R.string.page_n, index + 1),
            Modifier.fillMaxWidth().height(420.dp).clipToBounds()
                .pointerInput(pageId) {
                    detectTransformGestures { _, move, change, _ ->
                        zoom = (zoom * change).coerceIn(1f, 5f)
                        pan = if (zoom == 1f) Offset.Zero else pan + move
                    }
                }
                .graphicsLayer(scaleX = zoom, scaleY = zoom, translationX = pan.x, translationY = pan.y),
        )
        Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
            for (f in Filter.entries) FilterChip(page.filter == f, { edit { it.copy(filter = f) } }, { Text(filterName(f)) })
        }
        TextButton(onClick = { adjusting = !adjusting }) { Text(stringResource(R.string.adjust)) }
        if (adjusting) {
            val a = page.adjust
            Level(stringResource(R.string.intensity), a.intensity, 0..150) { v -> edit { it.copy(adjust = it.adjust.copy(intensity = v)) } }
            Level(stringResource(R.string.brightness), a.brightness, -100..100) { v -> edit { it.copy(adjust = it.adjust.copy(brightness = v)) } }
            Level(stringResource(R.string.contrast), a.contrast, -100..100) { v -> edit { it.copy(adjust = it.adjust.copy(contrast = v)) } }
            Level(stringResource(R.string.saturation), a.saturation, -100..100) { v -> edit { it.copy(adjust = it.adjust.copy(saturation = v)) } }
            Level(stringResource(R.string.sharpness), a.sharpness, 0..100) { v -> edit { it.copy(adjust = it.adjust.copy(sharpness = v)) } }
            val compare = stringResource(R.string.compare)
            Surface(
                Modifier.pointerInput(Unit) { detectTapGestures(onPress = { comparing = true; tryAwaitRelease(); comparing = false }) },
                color = MaterialTheme.colorScheme.secondaryContainer, shape = MaterialTheme.shapes.large,
            ) { Text(compare, Modifier.padding(16.dp)) }
            TextButton(onClick = { edit { it.copy(adjust = Adjust()) } }) { Text(stringResource(R.string.reset_adjust)) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { cropping = true }) { Text(stringResource(R.string.crop)) }
            Button(onClick = { model.go(Screen.Sign(docId, pageId)) }) { Text(stringResource(R.string.sign)) }
            OutlinedButton(onClick = { model.store.update(docId) { d -> d.copy(pages = d.pages.map { it.copy(filter = page.filter, adjust = page.adjust) }) } }) { Text(stringResource(R.string.apply_all)) }
            OutlinedButton(onClick = { deleting = true }) { Text(stringResource(R.string.delete_page)) }
        }
    }
    if (deleting) Confirm(stringResource(R.string.delete_page_q), stringResource(R.string.delete), {
        model.back()
        model.store.update(docId) { d -> d.copy(pages = d.pages.filter { it.id != pageId }) }
    }) { deleting = false }
}
