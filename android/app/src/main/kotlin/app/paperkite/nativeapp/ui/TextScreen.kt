package app.paperkite.nativeapp.ui

import androidx.compose.material3.AlertDialog
import androidx.compose.foundation.layout.heightIn
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.OCR_LANGUAGES
import app.paperkite.nativeapp.core.Page
import app.paperkite.nativeapp.core.found
import app.paperkite.nativeapp.core.freshText
import app.paperkite.nativeapp.core.plainText
import app.paperkite.nativeapp.core.toggleLanguage
import app.paperkite.nativeapp.safeName
import app.paperkite.nativeapp.saveToDownloads
import app.paperkite.nativeapp.shareText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** A page with the words found by a search marked on it. */
@Composable
private fun Marked(model: AppModel, page: Page, query: String, label: String) {
    val bitmap by produceState<ImageBitmap?>(null, page.image, page.quad, page.turns) {
        value = withContext(Dispatchers.Default) { model.images.render(page, 1200).asImageBitmap() }
    }
    val shown = bitmap ?: return
    val marks = found(page.freshText()?.words.orEmpty(), query)
    Box(Modifier.fillMaxWidth().aspectRatio(shown.width.toFloat() / shown.height)) {
        Image(shown, label, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds)
        Canvas(Modifier.fillMaxSize()) {
            for (w in marks) drawRect(
                Coral.copy(alpha = 0.4f),
                Offset((w.x * size.width).toFloat(), (w.y * size.height).toFloat()),
                Size((w.w * size.width).toFloat(), (w.h * size.height).toFloat()),
            )
        }
    }
}

/** The text read from a document, to search, copy, share or save. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TextScreen(model: AppModel, id: String) {
    val doc = model.store.doc(id) ?: return
    val context = LocalContext.current.applicationContext
    var query by rememberSaveable { mutableStateOf("") }
    var choosing by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<String?>(null) }
    val all = doc.plainText()
    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.text), stringResource(R.string.back)) { model.back() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = {
                context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(doc.name, all))
                model.toast(R.string.copied)
            }, enabled = all.isNotEmpty()) { Text(stringResource(R.string.copy)) }
            OutlinedButton(onClick = { shareText(context, all) }, enabled = all.isNotEmpty()) { Text(stringResource(R.string.share)) }
            OutlinedButton(onClick = {
                model.run(R.string.export_failed, { saveToDownloads(context, safeName(doc.name) + ".txt", "text/plain", all.toByteArray()) }) { model.toast(R.string.saved_downloads) }
            }, enabled = all.isNotEmpty()) { Text(stringResource(R.string.save_txt)) }
            OutlinedButton(onClick = { model.readText(id, again = true) }) { Text(stringResource(R.string.read_again)) }
            TextButton(onClick = { choosing = !choosing }) { Text(stringResource(R.string.languages)) }
        }
        if (choosing) {
            Text(stringResource(R.string.languages_help), style = MaterialTheme.typography.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val chosen = model.store.library.settings.ocr
                for ((code, name) in OCR_LANGUAGES) FilterChip(
                    code in chosen,
                    { model.store.change { it.copy(settings = it.settings.copy(ocr = toggleLanguage(it.settings.ocr, code))) } },
                    { Text(name) },
                )
            }
        }
        OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.find)) }, singleLine = true)
        doc.pages.forEachIndexed { i, page ->
            val label = stringResource(R.string.page_n, i + 1)
            Text(label, style = MaterialTheme.typography.titleMedium)
            val words = page.freshText()?.words
            // the picture is shown only where the search found something
            if (words != null && query.isNotBlank() && found(words, query).isNotEmpty()) Marked(model, page, query, label)
            if (words == null || (words.isEmpty() && page.freshText()?.edited == null)) Text(stringResource(if (words == null) R.string.not_read else R.string.no_text))
            else SelectionContainer { Text(page.freshText()!!.plain) }
            if (words != null) TextButton(onClick = { editing = page.id }) { Text(stringResource(R.string.edit_text)) }
        }
    }
    editing?.let { pageId ->
        val text = doc.pages.firstOrNull { it.id == pageId }?.freshText() ?: return@let
        var typed by remember(pageId) { mutableStateOf(text.plain) }
        AlertDialog(
            onDismissRequest = { editing = null },
            title = { Text(stringResource(R.string.edit_text)) },
            text = { OutlinedTextField(typed, { typed = it }, Modifier.fillMaxWidth().heightIn(max = 320.dp)) },
            confirmButton = {
                TextButton(onClick = {
                    model.store.update(id) { d -> d.copy(pages = d.pages.map { p -> if (p.id == pageId) p.copy(text = text.copy(edited = typed.takeIf { it != plainText(text.words) })) else p }) }
                    editing = null
                }) { Text(stringResource(R.string.save)) }
            },
            dismissButton = { TextButton(onClick = { editing = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}
