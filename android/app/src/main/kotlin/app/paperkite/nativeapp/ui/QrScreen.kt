package app.paperkite.nativeapp.ui

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.provider.ContactsContract
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.QrData
import app.paperkite.nativeapp.core.QrKind
import app.paperkite.nativeapp.core.QrMake
import app.paperkite.nativeapp.core.buildQr
import app.paperkite.nativeapp.core.parseQr
import app.paperkite.nativeapp.decodeCode
import app.paperkite.nativeapp.makeCode
import app.paperkite.nativeapp.saveToDownloads
import app.paperkite.nativeapp.shareFile
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/** Live camera that reports the first code it reads. */
@Composable
private fun CodeCamera(onCode: (String) -> Unit) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val view = remember { PreviewView(context).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }
    DisposableEffect(owner) {
        val main = ContextCompat.getMainExecutor(context)
        val worker = Executors.newSingleThreadExecutor()
        val future = ProcessCameraProvider.getInstance(context)
        val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        var alive = true
        analysis.setAnalyzer(worker) { proxy ->
            val small = proxy.toBitmap()
            proxy.close()
            val code = decodeCode(small)
            if (code != null) main.execute { if (alive) { alive = false; onCode(code) } }
        }
        future.addListener({
            if (alive) runCatching {
                val provider = future.get()
                val preview = Preview.Builder().build().also { it.setSurfaceProvider(view.surfaceProvider) }
                val selector = if (provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
                provider.unbindAll()
                provider.bindToLifecycle(owner, selector, preview, analysis)
            }
        }, main)
        onDispose {
            alive = false
            analysis.clearAnalyzer()
            if (future.isDone) runCatching { future.get().unbindAll() }
            worker.shutdown()
        }
    }
    AndroidView({ view }, Modifier.fillMaxWidth().height(320.dp))
}

private fun copy(context: Context, text: String) =
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("code", text))

/** What the code holds, with the things that can be done with it. Nothing is opened without a tap. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Result(model: AppModel, raw: String) {
    val context = LocalContext.current
    val data: QrData = parseQr(raw)
    fun open(intent: Intent) = runCatching { context.startActivity(intent) }.onFailure { model.toast(R.string.no_app) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(
                when (data.kind) {
                    QrKind.Link -> R.string.qr_link
                    QrKind.Upi -> R.string.qr_upi
                    QrKind.Wifi -> R.string.qr_wifi
                    QrKind.Contact -> R.string.qr_contact
                    QrKind.Email -> R.string.qr_email
                    QrKind.Phone -> R.string.qr_phone
                    QrKind.Text -> R.string.qr_text
                }
            ),
            style = MaterialTheme.typography.titleMedium,
        )
        SelectionContainer {
            Text(
                when (data.kind) {
                    QrKind.Link -> data["domain"] + "\n" + data["url"]
                    QrKind.Upi -> listOf(data["payee"], data["id"], data["amount"]).filter { it.isNotEmpty() }.joinToString("\n")
                    QrKind.Wifi -> data["network"] + "\n" + data["password"]
                    QrKind.Contact -> listOf(data["name"], data["phone"], data["email"]).filter { it.isNotEmpty() }.joinToString("\n")
                    QrKind.Email -> data["address"]
                    QrKind.Phone -> data["number"]
                    QrKind.Text -> data["text"]
                }
            )
        }
        if (data["insecure"].isNotEmpty()) Text(stringResource(R.string.insecure), color = MaterialTheme.colorScheme.error)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            when (data.kind) {
                QrKind.Link, QrKind.Upi, QrKind.Email -> Button(onClick = { open(Intent(Intent.ACTION_VIEW, Uri.parse(data["url"]))) }) { Text(stringResource(R.string.open)) }
                QrKind.Phone -> Button(onClick = { open(Intent(Intent.ACTION_DIAL, Uri.parse(data["url"]))) }) { Text(stringResource(R.string.open)) }
                QrKind.Contact -> Button(onClick = {
                    open(
                        Intent(Intent.ACTION_INSERT, ContactsContract.Contacts.CONTENT_URI)
                            .putExtra(ContactsContract.Intents.Insert.NAME, data["name"])
                            .putExtra(ContactsContract.Intents.Insert.PHONE, data["phone"])
                            .putExtra(ContactsContract.Intents.Insert.EMAIL, data["email"])
                    )
                }) { Text(stringResource(R.string.save_contact)) }
                QrKind.Wifi -> Button(onClick = {
                    copy(context, data["password"])
                    open(Intent(Settings.ACTION_WIFI_SETTINGS))
                }) { Text(stringResource(R.string.wifi_settings)) }
                QrKind.Text -> {}
            }
            OutlinedButton(onClick = { copy(context, raw); model.toast(R.string.copied) }) { Text(stringResource(R.string.copy)) }
        }
    }
}

private fun png(bitmap: Bitmap) = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Make(model: AppModel) {
    val context = LocalContext.current.applicationContext
    var kind by rememberSaveable { mutableStateOf(QrMake.Link) }
    val fields = remember { mutableStateMapOf<String, String>() }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((value, label) in listOf(QrMake.Link to R.string.qr_link, QrMake.Text to R.string.qr_text, QrMake.Wifi to R.string.qr_wifi, QrMake.Upi to R.string.qr_upi, QrMake.Contact to R.string.qr_contact)) {
            FilterChip(kind == value, { kind = value; fields.clear() }, { Text(stringResource(label)) })
        }
    }
    val wanted = when (kind) {
        QrMake.Link -> listOf("url" to R.string.qr_link)
        QrMake.Text -> listOf("text" to R.string.qr_text)
        QrMake.Wifi -> listOf("network" to R.string.network, "password" to R.string.password)
        QrMake.Upi -> listOf("id" to R.string.upi_id, "payee" to R.string.payee, "amount" to R.string.amount)
        QrMake.Contact -> listOf("name" to R.string.name, "phone" to R.string.qr_phone, "email" to R.string.qr_email)
    }
    for ((key, label) in wanted) OutlinedTextField(fields[key].orEmpty(), { fields[key] = it.take(500) }, Modifier.fillMaxWidth(), label = { Text(stringResource(label)) })
    val content = buildQr(kind, fields) ?: return
    val picture = remember(content) { runCatching { makeCode(content) }.getOrNull() } ?: return
    Image(picture.asImageBitmap(), stringResource(R.string.your_code), Modifier.fillMaxWidth().height(280.dp))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(onClick = { model.run(R.string.export_failed, { saveToDownloads(context, "paperkite-code.png", "image/png", png(picture)) }) { model.toast(R.string.saved_downloads) } }) { Text(stringResource(R.string.save)) }
        OutlinedButton(onClick = { shareFile(context, "paperkite-code.png", "image/png", png(picture)) }) { Text(stringResource(R.string.share)) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun QrScreen(model: AppModel) {
    val context = LocalContext.current
    var making by rememberSaveable { mutableStateOf(false) }
    var result by rememberSaveable { mutableStateOf<String?>(null) }
    var granted by remember { mutableStateOf(context.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it }
    fun found(code: String) {
        result = code
        model.store.change { it.copy(codes = (listOf(code) + it.codes.filter { c -> c != code }).take(50)) }
    }
    val pick = pickImages { uris ->
        val uri = uris.firstOrNull() ?: return@pickImages
        model.run(R.string.no_code, { decodeCode(model.images.bitmap(uri)) }) { code -> if (code != null) found(code) else model.toast(R.string.no_code) }
    }
    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.qr), stringResource(R.string.back)) { model.back() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(!making, { making = false }, { Text(stringResource(R.string.scan_code)) })
            FilterChip(making, { making = true }, { Text(stringResource(R.string.make_code)) })
        }
        if (making) {
            Make(model)
            return@Column
        }
        val shown = result
        if (shown != null) {
            Result(model, shown)
            TextButton(onClick = { result = null }) { Text(stringResource(R.string.scan_another)) }
        } else if (granted) CodeCamera(::found)
        else {
            Text(stringResource(R.string.camera_needed))
            Button(onClick = { ask.launch(Manifest.permission.CAMERA) }) { Text(stringResource(R.string.allow_camera)) }
        }
        OutlinedButton(onClick = pick) { Text(stringResource(R.string.from_picture)) }
        val codes = model.store.library.codes
        if (codes.isNotEmpty()) {
            Text(stringResource(R.string.history), style = MaterialTheme.typography.titleMedium)
            for (code in codes) {
                Text(code, Modifier.fillMaxWidth().clickable { result = code }.padding(vertical = 8.dp), maxLines = 2)
                HorizontalDivider()
            }
            TextButton(onClick = { model.store.change { it.copy(codes = emptyList()) } }) { Text(stringResource(R.string.clear_history)) }
        }
    }
}
