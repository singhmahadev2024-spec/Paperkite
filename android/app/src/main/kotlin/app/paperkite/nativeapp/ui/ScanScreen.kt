package app.paperkite.nativeapp.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.SystemClock
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.Auto
import app.paperkite.nativeapp.core.IdSize
import app.paperkite.nativeapp.core.Mode
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.Quad
import app.paperkite.nativeapp.core.Quality
import app.paperkite.nativeapp.core.detectQuad
import app.paperkite.nativeapp.core.quality
import app.paperkite.nativeapp.core.signature
import app.paperkite.nativeapp.core.splitBook
import app.paperkite.nativeapp.core.step
import app.paperkite.nativeapp.fit
import app.paperkite.nativeapp.pixels
import app.paperkite.nativeapp.turned
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

private data class Seen(val quad: Quad? = null, val quality: Quality = Quality(false, false, false), val progress: Float = 0f)

/** The CameraX objects behind one scanning screen. */
private class Scanner(context: Context) {
    val view = PreviewView(context).apply {
        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        scaleType = PreviewView.ScaleType.FIT_CENTER
    }
    private val ratio = ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build()
    val preview = Preview.Builder().setResolutionSelector(ratio).build().also { it.setSurfaceProvider(view.surfaceProvider) }
    val capture = ImageCapture.Builder().setResolutionSelector(ratio).setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).build()
    val analysis = ImageAnalysis.Builder().setResolutionSelector(ratio).setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
    val worker = Executors.newSingleThreadExecutor()
    var camera: Camera? = null
    var auto = Auto()
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ScanScreen(model: AppModel) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val library = model.store.library
    val draft = library.draft
    var granted by remember { mutableStateOf(context.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }
    var failed by remember { mutableStateOf(false) }
    var seen by remember { mutableStateOf(Seen()) }
    var frame by remember { mutableFloatStateOf(0.75f) }
    var torch by remember { mutableStateOf(false) }
    var hasTorch by remember { mutableStateOf(false) }
    var retake by remember { mutableStateOf<Int?>(null) }
    var shooting by remember { mutableStateOf(false) }
    var discarding by remember { mutableStateOf(false) }
    val full = draft.mode == Mode.IdCard && draft.pages.size >= 2 && retake == null
    val scanner = remember { Scanner(context) }

    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it }
    val pick = pickImages { uris -> model.import(uris) { model.addToDraft(it) } }

    fun capture() {
        if (shooting || full || scanner.camera == null) return
        shooting = true
        val file = File(context.cacheDir, "capture-${UUID.randomUUID()}.jpg")
        scanner.capture.takePicture(
            ImageCapture.OutputFileOptions.Builder(file).build(), ContextCompat.getMainExecutor(context),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(results: ImageCapture.OutputFileResults) {
                    model.import(listOf(Uri.fromFile(file))) { pages ->
                        val page = pages[0]
                        val book = model.store.library.draft.mode == Mode.Book
                        val made: List<Page> = if (book) splitBook(page.quad).toList().map { page.copy(id = UUID.randomUUID().toString(), quad = it) } else listOf(page)
                        model.addToDraft(made, retake, if (book) 2 else 1)
                        retake = null
                        file.delete()
                    }
                    shooting = false
                }
                override fun onError(e: ImageCaptureException) {
                    shooting = false
                    model.toast(R.string.photo_failed)
                }
            },
        )
    }

    // the analyser runs for as long as the screen does, so it must see the latest values
    val shoot by rememberUpdatedState(::capture)
    val armed by rememberUpdatedState(library.settings.autoCapture && !full && !shooting && !model.busy)

    if (granted) DisposableEffect(owner) {
        val main = ContextCompat.getMainExecutor(context)
        val future = ProcessCameraProvider.getInstance(context)
        var alive = true
        scanner.analysis.setAnalyzer(scanner.worker) { proxy ->
            val turn = proxy.imageInfo.rotationDegrees
            val small = proxy.toBitmap().fit(240).turned(turn)
            proxy.close()
            val px = small.pixels()
            val quad = detectQuad(px, small.width, small.height)
            val check = quality(px, small.width, small.height)
            val sig = signature(px, small.width, small.height)
            main.execute {
                if (!alive) return@execute
                val result = step(scanner.auto, quad, sig, armed && !check.dark && !check.blurry, SystemClock.elapsedRealtime())
                scanner.auto = result.auto
                frame = small.width.toFloat() / small.height
                seen = Seen(quad, check, result.progress)
                if (result.fire) shoot()
            }
        }
        future.addListener({
            if (!alive) return@addListener
            try {
                val provider = future.get()
                val selector = if (provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
                provider.unbindAll()
                scanner.camera = provider.bindToLifecycle(owner, selector, scanner.preview, scanner.capture, scanner.analysis)
                hasTorch = scanner.camera?.cameraInfo?.hasFlashUnit() == true
            } catch (e: Exception) {
                failed = true
            }
        }, main)
        onDispose {
            alive = false
            scanner.analysis.clearAnalyzer()
            if (future.isDone) runCatching { future.get().unbindAll() }
            scanner.camera = null
            torch = false
        }
    }
    DisposableEffect(Unit) { onDispose { scanner.worker.shutdown() } }

    val hint = when {
        full -> stringResource(R.string.both_done)
        seen.quality.dark -> stringResource(R.string.too_dark)
        seen.quality.glare && draft.mode == Mode.IdCard -> stringResource(R.string.glare)
        seen.quad == null -> stringResource(R.string.darker)
        seen.quality.blurry -> stringResource(R.string.steady)
        !library.settings.autoCapture -> stringResource(R.string.ready_tap)
        seen.progress > 0 -> stringResource(R.string.hold)
        else -> stringResource(R.string.ready)
    }
    val side = when (draft.mode) {
        Mode.IdCard -> stringResource(if ((retake ?: draft.pages.size) == 0) R.string.front else R.string.back_side)
        Mode.Book -> stringResource(R.string.facing)
        Mode.Document -> stringResource(R.string.page_n, (retake ?: draft.pages.size) + 1)
    }

    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        Header(stringResource(R.string.scan), stringResource(R.string.cancel)) {
            if (draft.pages.isEmpty()) model.back() else discarding = true
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((mode, label) in listOf(Mode.Document to R.string.mode_document, Mode.IdCard to R.string.mode_id, Mode.Book to R.string.mode_book)) {
                FilterChip(draft.mode == mode, { model.store.change { it.copy(draft = it.draft.copy(mode = mode)) } }, { Text(stringResource(label)) }, enabled = draft.pages.isEmpty() || draft.mode == mode)
            }
        }
        if (draft.mode == Mode.IdCard && draft.pages.isEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((size, label) in listOf(IdSize.Id1 to R.string.card_standard, IdSize.Passport to R.string.card_passport, IdSize.Id2 to R.string.card_id2)) {
                FilterChip(draft.idSize == size, { model.store.change { it.copy(draft = it.draft.copy(idSize = size)) } }, { Text(stringResource(label)) })
            }
            FilterChip(draft.portrait, { model.store.change { it.copy(draft = it.draft.copy(portrait = !it.draft.portrait)) } }, { Text(stringResource(R.string.portrait_card)) })
        }
        if (!granted) {
            Text(stringResource(R.string.camera_needed))
            Button(onClick = { ask.launch(Manifest.permission.CAMERA) }) { Text(stringResource(R.string.allow_camera)) }
        } else if (failed) {
            Text(stringResource(R.string.no_camera))
        } else {
            // short screens keep the Capture button in view
            Box(Modifier.height((LocalConfiguration.current.screenHeightDp * 0.45f).dp).aspectRatio(frame, matchHeightConstraintsFirst = true)) {
                AndroidView({ scanner.view }, Modifier.fillMaxSize())
                Canvas(Modifier.fillMaxSize().pointerInput(Unit) {
                    detectTapGestures { at ->
                        val point = scanner.view.meteringPointFactory.createPoint(at.x, at.y)
                        scanner.camera?.cameraControl?.startFocusAndMetering(FocusMeteringAction.Builder(point).build())
                    }
                }) {
                    val w = size.width
                    val h = size.height
                    if (library.settings.grid) for (k in 1..2) {
                        drawLine(Color(0x88FFFFFF), Offset(w * k / 3, 0f), Offset(w * k / 3, h))
                        drawLine(Color(0x88FFFFFF), Offset(0f, h * k / 3), Offset(w, h * k / 3))
                    }
                    seen.quad?.let { quad ->
                        fun at(x: Double, y: Double) = Offset((x * w).toFloat(), (y * h).toFloat())
                        val path = Path().apply {
                            val first = at(quad[0].x, quad[0].y)
                            moveTo(first.x, first.y)
                            quad.drop(1).forEach { val p = at(it.x, it.y); lineTo(p.x, p.y) }
                            close()
                        }
                        drawPath(path, Coral.copy(alpha = 0.15f))
                        drawPath(path, Coral, style = Stroke(3.dp.toPx()))
                        if (draft.mode == Mode.Book) {
                            val left = splitBook(quad).first
                            drawLine(Color.White, at(left[1].x, left[1].y), at(left[2].x, left[2].y), 2.dp.toPx())
                        }
                    }
                }
            }
        }
        if (granted && !failed) {
            Text(if (full) hint else "$side. $hint")
            LinearProgressIndicator(progress = { seen.progress }, Modifier.fillMaxWidth())
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = ::capture, enabled = granted && !failed && !full && !shooting) { Text(stringResource(R.string.capture)) }
            FilterChip(library.settings.autoCapture, { model.store.change { it.copy(settings = it.settings.copy(autoCapture = !it.settings.autoCapture)) } }, { Text(stringResource(R.string.auto)) })
            FilterChip(library.settings.grid, { model.store.change { it.copy(settings = it.settings.copy(grid = !it.settings.grid)) } }, { Text(stringResource(R.string.grid)) })
            if (hasTorch) FilterChip(torch, { torch = !torch; scanner.camera?.cameraControl?.enableTorch(torch) }, { Text(stringResource(R.string.torch)) })
            OutlinedButton(onClick = pick) { Text(stringResource(R.string.import_short)) }
        }
        if (draft.pages.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                draft.pages.forEachIndexed { i, page ->
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        PageImage(model.images, page, 240, stringResource(R.string.page_n, i + 1), Modifier.size(80.dp, 104.dp))
                        TextButton(onClick = { retake = if (retake == i) null else if (draft.mode == Mode.Book) i - i % 2 else i }) {
                            Text(if (retake == i) "✓ " + stringResource(R.string.retake) else stringResource(R.string.retake))
                        }
                        TextButton(onClick = {
                            model.store.change { l -> l.copy(draft = l.draft.copy(pages = l.draft.pages.filter { it.id != page.id })) }
                            retake = null
                        }) { Text(stringResource(R.string.remove)) }
                    }
                }
            }
            Button(onClick = { model.finishScan() }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.done_pages, draft.pages.size)) }
        }
    }
    if (discarding) Confirm(stringResource(R.string.discard), stringResource(R.string.discard_yes), {
        model.store.change { it.copy(draft = app.paperkite.nativeapp.core.Draft()) }
        model.back()
    }) { discarding = false }
}
