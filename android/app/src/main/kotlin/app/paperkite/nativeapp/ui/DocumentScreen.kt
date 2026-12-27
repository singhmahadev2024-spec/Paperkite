package app.paperkite.nativeapp.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.Screen
import app.paperkite.nativeapp.core.moved

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DocumentScreen(model: AppModel, id: String) {
    val doc = model.store.doc(id) ?: return
    var renaming by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    val pick = pickImages { uris -> model.import(uris) { pages -> model.store.update(id) { it.copy(pages = it.pages + pages) } } }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Header(doc.name, stringResource(R.string.back)) { model.back() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { exporting = true }, enabled = doc.pages.isNotEmpty()) { Text(stringResource(R.string.export_pdf)) }
            OutlinedButton(onClick = { model.startScan(id) }) { Text(stringResource(R.string.scan_pages)) }
            OutlinedButton(onClick = pick) { Text(stringResource(R.string.add_pages)) }
            OutlinedButton(onClick = { renaming = true }) { Text(stringResource(R.string.rename)) }
            OutlinedButton(onClick = { deleting = true }) { Text(stringResource(R.string.delete)) }
        }
        LazyVerticalGrid(GridCells.Adaptive(150.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            itemsIndexed(doc.pages, key = { _, p -> p.id }) { i, page ->
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    val label = stringResource(R.string.page_n, i + 1)
                    PageImage(model.images, page, 400, label, Modifier.fillMaxWidth().aspectRatio(0.75f).clickable { model.go(Screen.Editor(id, page.id)) })
                    Text(if (page.needsReview) "${i + 1} · ${stringResource(R.string.check_crop)}" else "${i + 1}")
                    Row {
                        val earlier = stringResource(R.string.earlier)
                        val later = stringResource(R.string.later)
                        TextButton(onClick = { model.store.update(id) { it.copy(pages = it.pages.moved(i, i - 1)) } }, enabled = i > 0, modifier = Modifier.semantics { contentDescription = earlier }) { Text("←") }
                        TextButton(onClick = { model.store.update(id) { it.copy(pages = it.pages.moved(i, i + 1)) } }, enabled = i < doc.pages.size - 1, modifier = Modifier.semantics { contentDescription = later }) { Text("→") }
                    }
                }
            }
        }
    }
    if (renaming) {
        var name by remember { mutableStateOf(doc.name) }
        AlertDialog(
            onDismissRequest = { renaming = false },
            text = { OutlinedTextField(name, { name = it }, label = { Text(stringResource(R.string.name)) }, singleLine = true) },
            confirmButton = {
                TextButton(enabled = name.isNotBlank(), onClick = { model.store.update(id) { it.copy(name = name.trim()) }; renaming = false }) { Text(stringResource(R.string.save)) }
            },
            dismissButton = { TextButton(onClick = { renaming = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (deleting) Confirm(stringResource(R.string.delete_doc, doc.name), stringResource(R.string.delete), {
        model.back()
        model.store.change { l -> l.copy(docs = l.docs.filter { it.id != id }) }
    }) { deleting = false }
    if (exporting) ExportDialog(model, doc) { exporting = false }
}
