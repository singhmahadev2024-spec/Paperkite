package app.paperkite.nativeapp.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.Orientation
import app.paperkite.nativeapp.core.PageSize
import app.paperkite.nativeapp.core.PdfOptions
import app.paperkite.nativeapp.pdfOf
import app.paperkite.nativeapp.folderPdf
import app.paperkite.nativeapp.folderZip
import app.paperkite.nativeapp.safeName
import app.paperkite.nativeapp.saveToDownloads
import app.paperkite.nativeapp.shareFile
import app.paperkite.nativeapp.zipOf
import kotlin.math.roundToInt

@Composable
private fun Check(label: String, value: Boolean, onChange: (Boolean) -> Unit) =
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(value, role = Role.Checkbox, onValueChange = onChange), verticalAlignment = Alignment.CenterVertically) {
        Checkbox(value, null)
        Text(label)
    }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Choice(label: String, all: List<Pair<T, String>>, chosen: T, onChoose: (T) -> Unit) = Column {
    Text(label)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((value, name) in all) FilterChip(value == chosen, { onChoose(value) }, { Text(name) })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ExportDialog(model: AppModel, doc: Doc, onClose: () -> Unit) {
    var options by remember { mutableStateOf(PdfOptions(book = doc.book)) }
    var realSize by remember { mutableStateOf(doc.idSize != null) }
    var searchable by remember { mutableStateOf(false) }
    val context = LocalContext.current.applicationContext
    val name = safeName(doc.name)

    fun export(extension: String, mime: String, make: () -> ByteArray, share: Boolean) {
        onClose()
        model.run(R.string.export_failed, {
            val bytes = make()
            if (share) shareFile(context, "$name.$extension", mime, bytes) else saveToDownloads(context, "$name.$extension", mime, bytes)
        }) { if (!share) model.toast(R.string.saved_downloads) }
    }
    // the document is looked up again so that text read just before is included
    val pdf = { pdfOf(model.images, model.store.doc(doc.id) ?: doc, options, realSize, searchable) }
    fun exportPdf(share: Boolean) {
        val go = { export("pdf", "application/pdf", pdf, share) }
        if (searchable) { onClose(); model.readText(doc.id) { go() } } else go()
    }

    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(stringResource(R.string.export_pdf)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                if (doc.idSize != null) Check(stringResource(R.string.real_size), realSize) { realSize = it }
                if (!(realSize && doc.idSize != null)) {
                    Check(stringResource(R.string.book_layout), options.book) { options = options.copy(book = it) }
                    Choice(
                        stringResource(R.string.page_size),
                        listOf(PageSize.A4 to "A4", PageSize.Letter to stringResource(R.string.letter), PageSize.Legal to stringResource(R.string.legal), PageSize.Fit to stringResource(R.string.fit)),
                        options.size,
                    ) { options = options.copy(size = it) }
                    if (!options.book) {
                        Choice(
                            stringResource(R.string.orientation),
                            listOf(Orientation.Auto to stringResource(R.string.o_auto), Orientation.Portrait to stringResource(R.string.o_portrait), Orientation.Landscape to stringResource(R.string.o_landscape)),
                            options.orientation,
                        ) { options = options.copy(orientation = it) }
                        Check(stringResource(R.string.two_per_sheet), options.perSheet == 2) { options = options.copy(perSheet = if (it) 2 else 1) }
                    }
                    Text(stringResource(R.string.margin, options.margin))
                    Slider(options.margin.toFloat(), { options = options.copy(margin = it.roundToInt()) }, valueRange = 0f..72f)
                    Check(stringResource(R.string.numbers), options.numbers) { options = options.copy(numbers = it) }
                }
                Check(stringResource(R.string.searchable), searchable) { searchable = it }
                Button(onClick = { exportPdf(false) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.save_pdf)) }
                OutlinedButton(onClick = { exportPdf(true) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.share_pdf)) }
                OutlinedButton(onClick = { export("zip", "application/zip", { zipOf(model.images, doc) }, false) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.save_zip)) }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.cancel)) } },
    )
}

/** Everything in a folder, as one PDF or as one PDF for each document. */
@Composable
fun FolderExportDialog(model: AppModel, folder: String, docs: List<Doc>, onClose: () -> Unit) {
    val context = LocalContext.current.applicationContext
    var searchable by remember { mutableStateOf(false) }
    fun export(zip: Boolean, share: Boolean) {
        onClose()
        val extension = if (zip) "zip" else "pdf"
        val mime = if (zip) "application/zip" else "application/pdf"
        val file = "${safeName(folder)}.$extension"
        val make = {
            model.run(R.string.export_failed, {
                // looked up again so that text read just before is included
                val current = docs.map { model.store.doc(it.id) ?: it }
                val bytes = if (zip) folderZip(model.images, current, searchable) else folderPdf(model.images, current, searchable)
                if (share) shareFile(context, file, mime, bytes) else saveToDownloads(context, file, mime, bytes)
            }) { if (!share) model.toast(R.string.saved_downloads) }
        }
        fun readFrom(i: Int) {
            if (i >= docs.size) make() else model.readText(docs[i].id) { readFrom(i + 1) }
        }
        if (searchable) readFrom(0) else make()
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(stringResource(R.string.export_folder)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                Check(stringResource(R.string.searchable), searchable) { searchable = it }
                Button(onClick = { export(false, false) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.one_pdf)) }
                OutlinedButton(onClick = { export(false, true) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.share_pdf)) }
                OutlinedButton(onClick = { export(true, false) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.zip_pdfs)) }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.cancel)) } },
    )
}
