package app.paperkite.nativeapp.ui

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.PasswordNeeded
import app.paperkite.nativeapp.PdfFile
import app.paperkite.nativeapp.PdfTools
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.Screen
import app.paperkite.nativeapp.Tool
import app.paperkite.nativeapp.core.Filter
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.everyN
import app.paperkite.nativeapp.core.parseRanges
import app.paperkite.nativeapp.jpeg
import app.paperkite.nativeapp.safeName
import app.paperkite.nativeapp.saveToDownloads
import app.paperkite.nativeapp.shareFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

private val TOOL_NAMES = mapOf(
    Tool.Read to R.string.tool_read, Tool.Merge to R.string.tool_merge, Tool.Split to R.string.tool_split, Tool.Compress to R.string.tool_compress,
    Tool.Password to R.string.tool_password, Tool.Watermark to R.string.tool_watermark, Tool.Images to R.string.tool_images, Tool.Sign to R.string.tool_sign,
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ToolsScreen(model: AppModel) {
    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.tools), stringResource(R.string.back)) { model.back() }
        for ((tool, name) in TOOL_NAMES) OutlinedButton(onClick = { model.go(Screen.PdfTool(tool)) }, Modifier.fillMaxWidth()) { Text(stringResource(name)) }
    }
}

/** A finished file, waiting to be saved or shared. */
private class Output(val name: String, val mime: String, val bytes: ByteArray)

@Composable
private fun Outputs(model: AppModel, outputs: List<Output>) {
    if (outputs.isEmpty()) return
    val context = LocalContext.current.applicationContext
    Text(stringResource(R.string.ready_files, outputs.size), style = MaterialTheme.typography.titleMedium)
    for (o in outputs.take(5)) Text(o.name)
    Button(onClick = {
        model.run(R.string.export_failed, { outputs.forEach { saveToDownloads(context, it.name, it.mime, it.bytes) } }) { model.toast(R.string.saved_downloads) }
    }) { Text(stringResource(R.string.save_all)) }
    if (outputs.size == 1) OutlinedButton(onClick = { shareFile(context, outputs[0].name, outputs[0].mime, outputs[0].bytes) }) { Text(stringResource(R.string.share)) }
}

@Composable
private fun Check(label: String, value: Boolean, onChange: (Boolean) -> Unit) = FilterChip(value, { onChange(!value) }, { Text(label) })

/** Choose PDF files; asks for the password of a locked one. */
@Composable
private fun Picker(model: AppModel, start: Uri?, many: Boolean, onOpened: (PdfFile) -> Unit): () -> Unit {
    val context = LocalContext.current.applicationContext
    var locked by remember { mutableStateOf<Pair<java.io.File, String>?>(null) }
    var password by remember { mutableStateOf("") }
    fun open(uris: List<Uri>) {
        model.run(R.string.pdf_failed, {
            uris.take(20).map { uri ->
                val file = PdfTools.copy(context, uri)
                val name = PdfTools.nameOf(context, uri)
                try {
                    PdfTools.open(context, file, name) to null
                } catch (e: PasswordNeeded) {
                    null to (file to name)
                }
            }
        }) { results ->
            for ((opened, needs) in results) {
                if (opened != null) onOpened(opened) else locked = needs
            }
        }
    }
    val one = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { if (it != null) open(listOf(it)) }
    val several = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { if (it.isNotEmpty()) open(it) }
    LaunchedEffect(start) { if (start != null) open(listOf(start)) }
    locked?.let { (file, name) ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { locked = null },
            title = { Text(name) },
            text = { OutlinedTextField(password, { password = it }, label = { Text(stringResource(R.string.password)) }, singleLine = true, visualTransformation = PasswordVisualTransformation()) },
            confirmButton = {
                TextButton(enabled = password.isNotEmpty(), onClick = {
                    val typed = password
                    password = ""
                    locked = null
                    model.run(R.string.wrong_password, { PdfTools.open(context, file, name, typed) }, onOpened)
                }) { Text(stringResource(R.string.open)) }
            },
            dismissButton = { TextButton(onClick = { locked = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    return { if (many) several.launch(arrayOf("application/pdf")) else one.launch(arrayOf("application/pdf")) }
}

@Composable
private fun rememberPictures(pdf: PdfFile): PdfTools.Pictures? {
    val context = LocalContext.current.applicationContext
    val pictures by produceState<PdfTools.Pictures?>(null, pdf) {
        value = withContext(Dispatchers.Default) { runCatching { PdfTools.Pictures(context, pdf) }.getOrNull() }
    }
    DisposableEffect(pictures) { val made = pictures; onDispose { made?.close() } }
    return pictures
}

@Composable
private fun PdfPage(pictures: PdfTools.Pictures, index: Int, modifier: Modifier = Modifier) {
    val bitmap by produceState<ImageBitmap?>(null, pictures, index) {
        value = withContext(Dispatchers.Default) { runCatching { pictures.draw(index, 150, 1800)?.asImageBitmap() }.getOrNull() }
    }
    val shown = bitmap
    if (shown == null) Box(modifier.fillMaxWidth().aspectRatio(0.71f), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    else Image(shown, stringResource(R.string.page_n, index + 1), modifier.fillMaxWidth().aspectRatio(shown.width.toFloat() / shown.height), contentScale = ContentScale.Fit)
}

@Composable
private fun PdfReader(model: AppModel, pdf: PdfFile) {
    val pictures = rememberPictures(pdf) ?: return
    var zoom by remember { mutableFloatStateOf(1f) }
    var across by remember { mutableFloatStateOf(0f) }
    Text("${pdf.name} · ${stringResource(R.string.pages, pdf.pages)}")
    Box(Modifier.fillMaxSize().clipToBounds().pointerInput(pdf) {
        detectTransformGestures { _, pan, change, _ ->
            zoom = (zoom * change).coerceIn(1f, 4f)
            val limit = size.width * (zoom - 1) / 2
            across = (across + pan.x).coerceIn(-limit, limit)
        }
    }) {
        LazyColumn(Modifier.fillMaxSize().graphicsLayer(scaleX = zoom, scaleY = zoom, translationX = across), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(pdf.pages) { PdfPage(pictures, it) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SplitTool(model: AppModel, pdf: PdfFile, done: (List<Output>) -> Unit) {
    var every by remember { mutableStateOf(false) }
    var text by remember { mutableStateOf("") }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!every, { every = false; text = "" }, { Text(stringResource(R.string.by_ranges)) })
        FilterChip(every, { every = true; text = "1" }, { Text(stringResource(R.string.every_n)) })
    }
    OutlinedTextField(text, { text = it.take(200) }, Modifier.fillMaxWidth(), label = { Text(stringResource(if (every) R.string.pages_each else R.string.ranges_hint)) }, singleLine = true)
    val groups = if (every) text.toIntOrNull()?.takeIf { it > 0 }?.let { everyN(pdf.pages, it) } else parseRanges(text, pdf.pages)
    if (groups != null) Text(stringResource(R.string.ready_files, groups.size))
    Button(enabled = groups != null, onClick = {
        model.run(R.string.pdf_failed, {
            PdfTools.split(pdf, groups!!).mapIndexed { i, bytes -> Output("${safeName(pdf.name)} ${i + 1}.pdf", "application/pdf", bytes) }
        }, done)
    }) { Text(stringResource(R.string.tool_split)) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WatermarkTool(model: AppModel, pdf: PdfFile, done: (List<Output>) -> Unit) {
    var words by remember { mutableStateOf("") }
    var size by remember { mutableIntStateOf(60) }
    var opacity by remember { mutableIntStateOf(30) }
    var tiled by remember { mutableStateOf(false) }
    var diagonal by remember { mutableStateOf(true) }
    var firstOnly by remember { mutableStateOf(false) }
    OutlinedTextField(words, { words = it.take(60) }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.watermark_text)) }, singleLine = true)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Check(stringResource(R.string.diagonal), diagonal) { diagonal = it }
        Check(stringResource(R.string.tiled), tiled) { tiled = it }
        Check(stringResource(R.string.first_only), firstOnly) { firstOnly = it }
    }
    Text(stringResource(R.string.size_percent, size))
    Slider(size.toFloat(), { size = it.roundToInt() }, valueRange = 10f..100f)
    Text(stringResource(R.string.opacity_percent, opacity))
    Slider(opacity.toFloat(), { opacity = it.roundToInt() }, valueRange = 5f..100f)
    Button(enabled = words.isNotBlank(), onClick = {
        model.run(R.string.pdf_failed, {
            val bytes = PdfTools.watermark(pdf, textPicture(words.trim(), 0xFF555555.toInt()), size, opacity, tiled, diagonal, firstOnly)
            listOf(Output("${safeName(pdf.name)} watermarked.pdf", "application/pdf", bytes))
        }, done)
    }) { Text(stringResource(R.string.tool_watermark)) }
}

/** Put a saved signature on one page, keeping the rest of the PDF as it is. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SignTool(model: AppModel, pdf: PdfFile, done: (List<Output>) -> Unit) {
    val pictures = rememberPictures(pdf) ?: return
    var page by remember { mutableIntStateOf(0) }
    var chosen by remember { mutableStateOf<String?>(null) }
    var drawing by remember { mutableStateOf(false) }
    var width by remember { mutableFloatStateOf(0.3f) }
    var at by remember { mutableStateOf(Offset(0.6f, 0.8f)) }
    val signatures = model.store.library.signatures
    val ink: Bitmap? = remember(chosen) { chosen?.let { model.images.picture(it) } }
    Text(stringResource(R.string.sign_help))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        signatures.forEachIndexed { i, s -> FilterChip(chosen == s.image, { chosen = s.image }, { Text(stringResource(R.string.signature_n, i + 1)) }) }
        OutlinedButton(onClick = { drawing = true }) { Text(stringResource(R.string.draw_signature)) }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = { page-- }, enabled = page > 0) { Text(stringResource(R.string.previous)) }
        Text("${page + 1} / ${pdf.pages}")
        OutlinedButton(onClick = { page++ }, enabled = page < pdf.pages - 1) { Text(stringResource(R.string.next)) }
    }
    Text(stringResource(R.string.size_percent, (width * 100).roundToInt()))
    Slider(width, { width = it }, valueRange = 0.05f..0.8f)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val density = LocalDensity.current
        val wide = with(density) { maxWidth.toPx() }
        var tall by remember { mutableFloatStateOf(0f) }
        Box(Modifier.fillMaxWidth()) {
            PdfPage(pictures, page, Modifier.pointerInput(pdf) {
                detectTapGestures { tap ->
                    tall = size.height.toFloat()
                    // the signature is centred where the page was tapped
                    at = Offset(tap.x / size.width, tap.y / size.height)
                }
            })
            if (ink != null && tall > 0) with(density) {
                val w = width * wide
                val h = w * ink.height / ink.width
                Image(ink.asImageBitmap(), stringResource(R.string.mark), Modifier.offset((at.x * wide - w / 2).toDp(), (at.y * tall - h / 2).toDp()).size(w.toDp(), h.toDp()), contentScale = ContentScale.FillBounds)
            }
        }
    }
    Button(enabled = ink != null, onClick = {
        val picture = ink ?: return@Button
        model.run(R.string.pdf_failed, {
            val sheet = pictures.draw(page, 72)!!
            val h = width * picture.height / picture.width * sheet.width / sheet.height
            val bytes = PdfTools.sign(pdf, page, picture, (at.x - width / 2).toDouble().coerceIn(0.0, 1.0), (at.y - h / 2).toDouble().coerceIn(0.0, 1.0), width.toDouble())
            listOf(Output("${safeName(pdf.name)} signed.pdf", "application/pdf", bytes))
        }, done)
    }) { Text(stringResource(R.string.tool_sign)) }
    if (drawing) SignaturePad({ drawing = false }) { strokes, pad ->
        chosen = model.addSignature(inkPicture(strokes, 0xFF14225C.toInt(), pad) ?: return@SignaturePad)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PdfToolScreen(model: AppModel, tool: Tool, start: Uri?) {
    var files by remember { mutableStateOf<List<PdfFile>>(emptyList()) }
    var outputs by remember { mutableStateOf<List<Output>>(emptyList()) }
    var password by remember { mutableStateOf("") }
    var restrict by remember { mutableStateOf(false) }
    val context = LocalContext.current.applicationContext
    val choose = Picker(model, start, tool == Tool.Merge) { opened ->
        files = if (tool == Tool.Merge) files + opened else listOf(opened)
        outputs = emptyList()
    }
    val done = { made: List<Output> -> outputs = made }
    val pdf = files.firstOrNull()
    val reading = tool == Tool.Read && pdf != null
    Column(Modifier.fillMaxSize().padding(16.dp).then(if (reading) Modifier else Modifier.verticalScroll(rememberScrollState())), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(TOOL_NAMES.getValue(tool)), stringResource(R.string.back)) { model.back() }
        OutlinedButton(onClick = choose) { Text(stringResource(if (tool == Tool.Merge) R.string.add_pdfs else R.string.choose_pdf)) }
        if (pdf == null) return@Column
        if (tool != Tool.Merge && tool != Tool.Read) Text("${pdf.name} · ${stringResource(R.string.pages, pdf.pages)}")
        fun run(suffix: String, work: () -> ByteArray) =
            model.run(R.string.pdf_failed, { listOf(Output("${safeName(pdf.name)} $suffix.pdf", "application/pdf", work())) }, done)
        when (tool) {
            Tool.Read -> PdfReader(model, pdf)
            Tool.Merge -> {
                files.forEachIndexed { i, f ->
                    Text("${i + 1}. ${f.name} · ${stringResource(R.string.pages, f.pages)}")
                    FlowRow {
                        if (i > 0) TextButton(onClick = { files = files.toMutableList().apply { add(i - 1, removeAt(i)) }; outputs = emptyList() }) { Text(stringResource(R.string.earlier)) }
                        TextButton(onClick = { files = files.filterIndexed { k, _ -> k != i }; outputs = emptyList() }) { Text(stringResource(R.string.remove)) }
                    }
                }
                Button(enabled = files.size > 1, onClick = { run("merged") { PdfTools.merge(context, files) } }) { Text(stringResource(R.string.tool_merge)) }
            }
            Tool.Split -> SplitTool(model, pdf, done)
            Tool.Compress -> {
                Text(stringResource(R.string.compress_help, (pdf.file.length() / 1024).toInt()))
                for ((label, dpi, quality) in listOf(Triple(R.string.c_high, 200, 80), Triple(R.string.c_medium, 150, 65), Triple(R.string.c_small, 100, 50))) {
                    Button(onClick = { run("compressed") { PdfTools.compress(context, pdf, dpi, quality) } }) { Text(stringResource(label)) }
                }
                outputs.firstOrNull()?.let { Text(stringResource(R.string.new_size, it.bytes.size / 1024)) }
            }
            Tool.Password -> {
                OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.new_password)) }, singleLine = true, visualTransformation = PasswordVisualTransformation())
                Check(stringResource(R.string.restrict), restrict) { restrict = it }
                Button(enabled = password.isNotEmpty(), onClick = { run("locked") { PdfTools.protect(pdf, password, restrict) } }) { Text(stringResource(R.string.add_password)) }
                if (pdf.password.isNotEmpty()) OutlinedButton(onClick = { run("unlocked") { PdfTools.unlock(pdf) } }) { Text(stringResource(R.string.remove_password)) }
            }
            Tool.Watermark -> WatermarkTool(model, pdf, done)
            Tool.Images -> {
                fun pictures() = PdfTools.Pictures(context, pdf).use { p ->
                    List(minOf(pdf.pages, 100)) { i -> p.draw(i, 200)!!.let { b -> b.jpeg().also { b.recycle() } } }
                }
                Button(onClick = {
                    model.run(R.string.pdf_failed, { pictures().mapIndexed { i, bytes -> Output("${safeName(pdf.name)} ${i + 1}.jpg", "image/jpeg", bytes) } }, done)
                }) { Text(stringResource(R.string.tool_images)) }
                OutlinedButton(onClick = {
                    model.run(R.string.pdf_failed, { pictures().map { bytes -> model.images.add(bytes).let { Page(it, it, filter = Filter.Original) } } }) { pages ->
                        val doc = model.newDoc(pages).copy(name = pdf.name)
                        model.addDoc(doc)
                        model.go(Screen.Document(doc.id))
                    }
                }) { Text(stringResource(R.string.to_library)) }
            }
            Tool.Sign -> SignTool(model, pdf, done)
        }
        Outputs(model, outputs)
    }
}
