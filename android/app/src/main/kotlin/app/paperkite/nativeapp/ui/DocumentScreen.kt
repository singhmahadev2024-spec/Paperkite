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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import app.paperkite.nativeapp.core.fold
import app.paperkite.nativeapp.core.withTag
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.Screen
import app.paperkite.nativeapp.core.moved
import app.paperkite.nativeapp.core.plainText
import app.paperkite.nativeapp.core.suggestedName
import app.paperkite.nativeapp.core.uniqueName

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DocumentScreen(model: AppModel, id: String) {
    val doc = model.store.doc(id) ?: return
    var renaming by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    var moving by remember { mutableStateOf(false) }
    var naming by remember { mutableStateOf(false) }
    var tagging by remember { mutableStateOf(false) }
    var splitting by remember { mutableStateOf(false) }
    var suggesting by remember { mutableStateOf(false) }
    val pick = pickImages { uris -> model.import(uris) { pages -> model.store.update(id) { it.copy(pages = it.pages + pages) } } }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Header(doc.name, stringResource(R.string.back)) { model.back() }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { exporting = true }, enabled = doc.pages.isNotEmpty()) { Text(stringResource(R.string.export_pdf)) }
            OutlinedButton(onClick = { model.go(Screen.Preview(id)) }, enabled = doc.pages.isNotEmpty()) { Text(stringResource(R.string.preview)) }
            OutlinedButton(onClick = { model.startScan(id) }) { Text(stringResource(R.string.scan_pages)) }
            OutlinedButton(onClick = pick) { Text(stringResource(R.string.add_pages)) }
            OutlinedButton(onClick = { model.readText(id) { model.go(Screen.Text(id)) } }, enabled = doc.pages.isNotEmpty()) { Text(stringResource(R.string.read_text)) }
            OutlinedButton(onClick = { renaming = true }) { Text(stringResource(R.string.rename)) }
            OutlinedButton(onClick = { moving = true }) { Text(stringResource(R.string.move)) }
            OutlinedButton(onClick = { tagging = true }) { Text(stringResource(R.string.tags)) }
            if (doc.pages.size > 1) OutlinedButton(onClick = { splitting = true }) { Text(stringResource(R.string.tool_split)) }
            OutlinedButton(onClick = { model.readText(id) { suggesting = true } }, enabled = doc.pages.isNotEmpty()) { Text(stringResource(R.string.suggest_name)) }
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
    if (renaming) NameDialog(doc.name, { renaming = false }) { name -> model.store.update(id) { it.copy(name = name.trim()) } }
    if (suggesting) {
        val found = suggestedName(doc.plainText().lineSequence())
        if (found == null) AlertDialog(
            onDismissRequest = { suggesting = false },
            text = { Text(stringResource(R.string.no_heading)) },
            confirmButton = { TextButton(onClick = { suggesting = false }) { Text(stringResource(R.string.close)) } },
        )
        else NameDialog(found, { suggesting = false }) { name ->
            val others = model.store.library.docs.filter { it.id != id }.map { it.name }
            model.store.update(id) { it.copy(name = uniqueName(name.trim(), others)) }
        }
    }
    if (splitting) {
        var cuts by remember { mutableStateOf(setOf<Int>()) }
        var keep by remember { mutableStateOf(true) }
        AlertDialog(
            onDismissRequest = { splitting = false },
            title = { Text(stringResource(R.string.tool_split)) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    for (i in 0 until doc.pages.size - 1) FilterChip(i in cuts, { cuts = if (i in cuts) cuts - i else cuts + i }, { Text(stringResource(R.string.cut_between, i + 1, i + 2)) })
                    FilterChip(keep, { keep = !keep }, { Text(stringResource(R.string.keep_original)) })
                }
            },
            confirmButton = { TextButton(enabled = cuts.isNotEmpty(), onClick = { splitting = false; model.split(id, cuts, keep) }) { Text(stringResource(R.string.split_into, cuts.size + 1)) } },
            dismissButton = { TextButton(onClick = { splitting = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (deleting) Confirm(stringResource(R.string.to_trash_q, doc.name), stringResource(R.string.delete), {
        model.back()
        model.store.update(id) { it.copy(deletedAt = System.currentTimeMillis()) }
    }) { deleting = false }
    if (moving) AlertDialog(
        onDismissRequest = { moving = false },
        title = { Text(stringResource(R.string.move)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                val move = { folder: String? -> model.store.update(id) { it.copy(folderId = folder) }; moving = false }
                TextButton(onClick = { move(null) }) { Text(stringResource(R.string.no_folder)) }
                for (folder in model.store.library.folders) TextButton(onClick = { move(folder.id) }) { Text(folder.name) }
                TextButton(onClick = { moving = false; naming = true }) { Text(stringResource(R.string.new_folder)) }
            }
        },
        confirmButton = { TextButton(onClick = { moving = false }) { Text(stringResource(R.string.cancel)) } },
    )
    if (naming) NameDialog("", { naming = false }) { name ->
        val folder = model.newFolder(name)
        model.store.update(id) { it.copy(folderId = folder.id) }
    }
    if (tagging) {
        var typed by remember { mutableStateOf("") }
        val add = { model.store.update(id) { it.copy(tags = withTag(it.tags, typed)) }; typed = "" }
        val known = model.store.library.docs.flatMap { it.tags }.distinctBy { fold(it) }.filter { t -> doc.tags.none { fold(it) == fold(t) } }
        AlertDialog(
            onDismissRequest = { tagging = false },
            title = { Text(stringResource(R.string.tags)) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        // tap a tag on the document to take it off, or a known one to add it
                        for (t in doc.tags) FilterChip(true, { model.store.update(id) { it.copy(tags = it.tags - t) } }, { Text("$t ×") })
                        for (t in known) FilterChip(false, { model.store.update(id) { it.copy(tags = withTag(it.tags, t)) } }, { Text(t) })
                    }
                    OutlinedTextField(typed, { typed = it }, label = { Text(stringResource(R.string.new_tag)) }, singleLine = true)
                    TextButton(onClick = add, enabled = typed.isNotBlank()) { Text(stringResource(R.string.add_tag)) }
                }
            },
            confirmButton = { TextButton(onClick = { tagging = false }) { Text(stringResource(R.string.done)) } },
        )
    }
    if (exporting) ExportDialog(model, doc) { exporting = false }
}
