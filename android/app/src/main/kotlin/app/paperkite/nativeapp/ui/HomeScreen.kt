package app.paperkite.nativeapp.ui

import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.SuggestionChip
import app.paperkite.nativeapp.core.suggestions
import androidx.compose.material3.Checkbox
import androidx.activity.compose.BackHandler
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import app.paperkite.nativeapp.core.Sort
import app.paperkite.nativeapp.core.fold
import app.paperkite.nativeapp.core.matches
import app.paperkite.nativeapp.core.snippet
import app.paperkite.nativeapp.core.sorted
import app.paperkite.nativeapp.core.uniqueName
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.Prefs
import app.paperkite.nativeapp.R
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import app.paperkite.nativeapp.TOOL_NAMES
import androidx.compose.material3.TextButton
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringArrayResource
import app.paperkite.nativeapp.Screen

@Composable
fun pickImages(onPicked: (List<android.net.Uri>) -> Unit): () -> Unit {
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(50)) { onPicked(it) }
    return { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
}

/** The library, or one folder of it. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(model: AppModel, folderId: String?) {
    val library = model.store.library
    val folder = folderId?.let { id -> library.folders.firstOrNull { it.id == id } }
    if (folderId != null && folder == null) return
    var query by rememberSaveable { mutableStateOf("") }
    var sort by rememberSaveable { mutableStateOf(Sort.Updated) }
    var tag by rememberSaveable { mutableStateOf<String?>(null) }
    var naming by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var selecting by rememberSaveable { mutableStateOf(false) }
    var chosen by rememberSaveable { mutableStateOf(listOf<String>()) }
    var trashing by remember { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    val stop = { selecting = false; chosen = emptyList() }
    BackHandler(enabled = selecting) { stop() }
    fun toggle(id: String) { chosen = if (id in chosen) chosen - id else chosen + id }

    val live = library.docs.filter { it.deletedAt == null }
    val here = if (folder == null) live else live.filter { it.folderId == folder.id }
    val tags = here.flatMap { it.tags }.distinctBy { fold(it) }.sortedBy { fold(it) }
    // a search looks through the whole library; otherwise folders hold their own documents
    val pool = if (folder == null && query.isBlank() && tag == null) live.filter { it.folderId == null } else here
    val docs = sorted(pool.filter { d -> matches(d, query) && (tag == null || d.tags.any { fold(it) == fold(tag!!) }) }, sort)
    val pick = pickImages { uris ->
        model.import(uris) { pages -> model.newDoc(pages, folder?.id).also(model::addDoc).let { model.go(Screen.Document(it.id)) } }
    }

    val toText = pickImages { model.imageToText(it) }
    val context = LocalContext.current
    val day = System.currentTimeMillis() / 86_400_000
    var tipHidden by remember { mutableStateOf(Prefs.tipHidden(context)) }
    val tips = stringArrayResource(R.array.tips)
    val favourites = remember { Prefs.favourites(context) }

    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        item {
            if (folder == null) Title(stringResource(R.string.your_desk))
            else Header(folder.name, stringResource(R.string.back)) { model.back() }
            Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                Button(onClick = { model.startScan(null, folder?.id) }) { Text(stringResource(R.string.scan)) }
                OutlinedButton(onClick = pick) { Text(stringResource(R.string.import_images)) }
                if (folder != null) {
                    OutlinedButton(onClick = { exporting = true }, enabled = here.isNotEmpty()) { Text(stringResource(R.string.export_folder)) }
                    OutlinedButton(onClick = { naming = true }) { Text(stringResource(R.string.rename)) }
                    OutlinedButton(onClick = { deleting = true }) { Text(stringResource(R.string.delete_folder)) }
                }
            }
            // everything else, in one row that scrolls so the documents stay in view
            if (folder == null) Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(4.dp)) {
                TextButton(onClick = { model.go(Screen.Tools) }) { Text(stringResource(R.string.tools)) }
                TextButton(onClick = { model.go(Screen.Qr) }) { Text(stringResource(R.string.qr)) }
                TextButton(onClick = toText) { Text(stringResource(R.string.image_to_text)) }
                TextButton(onClick = { naming = true }) { Text(stringResource(R.string.new_folder)) }
                TextButton(onClick = { model.go(Screen.Trash) }) { Text(stringResource(R.string.trash)) }
                TextButton(onClick = { model.go(Screen.Settings) }) { Text(stringResource(R.string.settings)) }
                TextButton(onClick = { model.go(Screen.Help) }) { Text(stringResource(R.string.help)) }
            }
            if (folder == null) {
                if (favourites.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (tool in favourites) FilterChip(false, { model.openTool(tool) }, { Text(stringResource(TOOL_NAMES.getValue(tool))) })
                }
                if (tipHidden != day) Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(tips[(day % tips.size).toInt()], Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                    TextButton(onClick = { Prefs.hideTip(context, day); tipHidden = day }) { Text(stringResource(R.string.close)) }
                }
            }
            if (live.isNotEmpty()) {
                OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.search)) }, singleLine = true)
                val words = remember(query, library.docs) { suggestions(live, query) }
                if (words.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                    for (w in words) SuggestionChip({ query = w }, { Text(w) })
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for ((value, label) in listOf(Sort.Updated to R.string.sort_updated, Sort.Name to R.string.sort_name, Sort.Pages to R.string.sort_pages)) {
                        FilterChip(sort == value, { sort = value }, { Text(stringResource(label)) })
                    }
                    for (t in tags) FilterChip(tag == t, { tag = if (tag == t) null else t }, { Text("#$t") })
                }
            }
        }
        if (folder == null) items(library.folders.filter { query.isBlank() || fold(query) in fold(it.name) }, key = { "f" + it.id }) { f ->
            Row(Modifier.fillMaxWidth().clickable { model.go(Screen.FolderView(f.id)) }.padding(vertical = 12.dp), Arrangement.spacedBy(8.dp)) {
                Text("📁", Modifier.clearAndSetSemantics {})
                Text("${f.name} (${live.count { it.folderId == f.id }})", style = MaterialTheme.typography.titleMedium)
            }
            HorizontalDivider()
        }
        if (docs.isNotEmpty()) item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!selecting) TextButton(onClick = { selecting = true }) { Text(stringResource(R.string.select)) }
                else {
                    val count = docs.count { it.id in chosen }
                    Button(onClick = { model.merge(chosen, folder?.id); stop() }, enabled = count > 1) { Text(stringResource(R.string.merge_n, count)) }
                    OutlinedButton(onClick = { trashing = true }, enabled = count > 0) { Text(stringResource(R.string.delete_n, count)) }
                    TextButton(onClick = stop) { Text(stringResource(R.string.cancel)) }
                }
            }
        }
        items(docs, key = { it.id }) { doc ->
            Row(Modifier.fillMaxWidth().clickable { if (selecting) toggle(doc.id) else model.go(Screen.Document(doc.id)) }.padding(vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                if (selecting) Checkbox(doc.id in chosen, { toggle(doc.id) })
                doc.pages.firstOrNull()?.let { PageImage(model.images, it, 240, doc.name, Modifier.size(48.dp, 64.dp)) }
                Column {
                    Text(doc.name, style = MaterialTheme.typography.titleMedium)
                    if (query.isNotBlank()) snippet(doc, query)?.let { Text(it, style = MaterialTheme.typography.bodyMedium, maxLines = 2) }
                    Text((listOf(stringResource(R.string.pages, doc.pages.size)) + doc.tags.map { "#$it" }).joinToString("  "), style = MaterialTheme.typography.bodySmall)
                }
            }
            HorizontalDivider()
        }
        if (docs.isEmpty() && (folder != null || query.isNotBlank() || tag != null || library.folders.isEmpty())) item {
            Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (live.isEmpty()) Kit(72)
                Spacer(Modifier.height(16.dp))
                val message = if (live.isEmpty()) R.string.empty else if (query.isNotBlank() || tag != null) R.string.no_results else R.string.nothing_here
                Text(stringResource(message), textAlign = TextAlign.Center)
            }
        }
    }
    if (trashing) Confirm(stringResource(R.string.delete_n_q, docs.count { it.id in chosen }), stringResource(R.string.delete), {
        val gone = docs.filter { it.id in chosen }.map { it.id }.toSet()
        val now = System.currentTimeMillis()
        model.store.change { l -> l.copy(docs = l.docs.map { if (it.id in gone) it.copy(deletedAt = now) else it }) }
        stop()
    }) { trashing = false }
    if (exporting && folder != null) FolderExportDialog(model, folder.name, sorted(here, sort)) { exporting = false }
    if (naming) NameDialog(folder?.name ?: "", { naming = false }) { name ->
        if (folder == null) model.newFolder(name)
        else model.store.change { l ->
            val others = l.folders.filter { it.id != folder.id }.map { it.name }
            l.copy(folders = l.folders.map { if (it.id == folder.id) it.copy(name = uniqueName(name.trim(), others)) else it })
        }
    }
    if (deleting && folder != null) Confirm(stringResource(R.string.delete_folder_q, folder.name), stringResource(R.string.delete), {
        // the documents stay, outside any folder
        model.back()
        model.store.change { l ->
            l.copy(folders = l.folders.filter { it.id != folder.id }, docs = l.docs.map { if (it.folderId == folder.id) it.copy(folderId = null) else it })
        }
    }) { deleting = false }
}
