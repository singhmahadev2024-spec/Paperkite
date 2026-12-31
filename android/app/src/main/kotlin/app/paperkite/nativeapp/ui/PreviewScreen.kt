package app.paperkite.nativeapp.ui

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R

/** The pages one at a time, filling the screen: swipe to turn, pinch or double tap to look closer. */
@Composable
fun PreviewScreen(model: AppModel, id: String, start: Int) {
    val doc = model.store.doc(id) ?: return
    val pager = rememberPagerState(start) { doc.pages.size }
    var zoomed by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Header(doc.name, stringResource(R.string.back)) { model.back() }
        HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth(), userScrollEnabled = !zoomed) { i ->
            var size by remember { mutableStateOf(IntSize.Zero) }
            var scale by remember { mutableFloatStateOf(1f) }
            var offset by remember { mutableStateOf(Offset.Zero) }
            fun set(next: Float, moved: Offset) {
                scale = next.coerceIn(1f, 5f)
                val x = size.width * (scale - 1) / 2
                val y = size.height * (scale - 1) / 2
                offset = Offset(moved.x.coerceIn(-x, x), moved.y.coerceIn(-y, y))
                zoomed = scale > 1f
            }
            PageImage(
                model.images, doc.pages[i], 2000, stringResource(R.string.page_n, i + 1),
                Modifier.fillMaxSize().clipToBounds()
                    .onSizeChanged { size = it }
                    .pointerInput(Unit) { detectTapGestures(onDoubleTap = { if (scale > 1f) set(1f, Offset.Zero) else set(2.5f, Offset.Zero) }) }
                    .pointerInput(Unit) {
                        // one finger is left to the pager until the page is larger than the screen
                        awaitEachGesture {
                            awaitFirstDown(requireUnconsumed = false)
                            do {
                                val event = awaitPointerEvent()
                                if (event.changes.count { it.pressed } > 1 || scale > 1f) {
                                    set(scale * event.calculateZoom(), offset + event.calculatePan())
                                    event.changes.forEach { if (it.positionChanged()) it.consume() }
                                }
                            } while (event.changes.any { it.pressed })
                        }
                    }
                    .graphicsLayer { scaleX = scale; scaleY = scale; translationX = offset.x; translationY = offset.y },
            )
        }
        Text("${pager.currentPage + 1} / ${doc.pages.size}")
    }
}
