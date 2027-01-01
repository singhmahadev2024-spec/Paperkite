package app.paperkite.nativeapp.ui

import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import app.paperkite.nativeapp.core.TEMPLATES
import androidx.compose.foundation.layout.Row
import app.paperkite.nativeapp.core.renamedTag
import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.MainActivity
import app.paperkite.nativeapp.Prefs
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.Screen
import app.paperkite.nativeapp.core.OCR_LANGUAGES
import app.paperkite.nativeapp.core.fold
import app.paperkite.nativeapp.core.toggleLanguage
import java.io.File

private val APP_LANGUAGES = listOf("en" to "English", "hi" to "हिन्दी", "es" to "Español", "fr" to "Français", "de" to "Deutsch", "pt-BR" to "Português (Brasil)", "it" to "Italiano", "nl" to "Nederlands", "id" to "Bahasa Indonesia", "pl" to "Polski", "ru" to "Русский", "uk" to "Українська", "tr" to "Türkçe", "vi" to "Tiếng Việt", "th" to "ไทย", "ja" to "日本語", "ko" to "한국어", "zh-CN" to "简体中文",
    "bn" to "বাংলা", "gu" to "ગુજરાતી", "kn" to "ಕನ್ನಡ", "ml" to "മലയാളം", "mr" to "मराठी", "ta" to "தமிழ்", "te" to "తెలుగు")

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LanguageChoice() {
    val context = LocalContext.current
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((code, name) in listOf("system" to stringResource(R.string.follow_system)) + APP_LANGUAGES) {
            FilterChip(Prefs.language(context) == code, {
                Prefs.set(context, "language", code)
                (context as? MainActivity)?.recreate()
            }, { Text(name) })
        }
    }
}

private fun size(folder: File): Long = folder.walkBottomUp().filter { it.isFile }.sumOf { it.length() }

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(model: AppModel, theme: String, onTheme: (String) -> Unit) {
    val context = LocalContext.current
    val settings = model.store.library.settings
    var erasing by remember { mutableStateOf(false) }
    var measured by remember { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.settings), stringResource(R.string.back)) { model.back() }
        Heading(R.string.theme)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((value, label) in listOf("system" to R.string.follow_system, "light" to R.string.light, "dark" to R.string.dark, "black" to R.string.black)) {
                FilterChip(theme == value, { onTheme(value) }, { Text(stringResource(label)) })
            }
        }
        Heading(R.string.app_language)
        LanguageChoice()
        Heading(R.string.scanning)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(settings.autoCapture, { model.store.change { it.copy(settings = it.settings.copy(autoCapture = !it.settings.autoCapture)) } }, { Text(stringResource(R.string.auto)) })
            FilterChip(settings.grid, { model.store.change { it.copy(settings = it.settings.copy(grid = !it.settings.grid)) } }, { Text(stringResource(R.string.grid)) })
        }
        Heading(R.string.languages)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((code, name) in OCR_LANGUAGES) FilterChip(code in settings.ocr, { model.store.change { it.copy(settings = it.settings.copy(ocr = toggleLanguage(it.settings.ocr, code))) } }, { Text(name) })
        }
        Heading(R.string.naming)
        Templates(model)
        Heading(R.string.tags)
        TagList(model)
        Heading(R.string.storage)
        val photos = remember(measured) { size(model.store.images) }
        val temporary = remember(measured) { size(context.cacheDir) }
        Text(stringResource(R.string.storage_use, (photos / 1_048_576).toInt(), (temporary / 1_048_576).toInt()))
        OutlinedButton(onClick = { context.cacheDir.listFiles()?.forEach { it.deleteRecursively() }; measured++ }) { Text(stringResource(R.string.clear_cache)) }
        OutlinedButton(onClick = { erasing = true }) { Text(stringResource(R.string.erase)) }
        Heading(R.string.about)
        Text(stringResource(R.string.version, context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: ""))
        Text(stringResource(R.string.about_text))
        Text(stringResource(R.string.licences), style = MaterialTheme.typography.bodySmall)
    }
    if (erasing) Confirm(stringResource(R.string.erase_q), stringResource(R.string.delete), {
        model.store.erase()
        context.cacheDir.listFiles()?.forEach { it.deleteRecursively() }
        measured++
    }) { erasing = false }
}

/** Which name new documents get. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Templates(model: AppModel) {
    val settings = model.store.library.settings
    var adding by remember { mutableStateOf(false) }
    val standard = stringResource(R.string.scan_name) + " {datetime}"
    fun choose(template: String) = model.store.change { it.copy(settings = it.settings.copy(template = template)) }
    Text(stringResource(R.string.naming_help), style = MaterialTheme.typography.bodySmall)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(settings.template.isEmpty(), { choose("") }, { Text(standard) })
        for (t in TEMPLATES + settings.templates) FilterChip(settings.template == t, { choose(t) }, { Text(t) })
    }
    Row {
        TextButton(onClick = { adding = true }) { Text(stringResource(R.string.new_template)) }
        if (settings.template in settings.templates) TextButton(onClick = {
            model.store.change { it.copy(settings = it.settings.copy(template = "", templates = it.settings.templates - it.settings.template)) }
        }) { Text(stringResource(R.string.delete)) }
    }
    if (adding) NameDialog("", { adding = false }) { typed ->
        val t = typed.trim().take(60)
        model.store.change { it.copy(settings = it.settings.copy(template = t, templates = if (t in TEMPLATES) it.settings.templates else (it.settings.templates - t) + t)) }
    }
}

/** Every tag in use, each of which can be renamed or taken off all documents. */
@Composable
private fun TagList(model: AppModel) {
    var renaming by remember { mutableStateOf<String?>(null) }
    var removing by remember { mutableStateOf<String?>(null) }
    val docs = model.store.library.docs
    val tags = docs.flatMap { it.tags }.distinctBy { fold(it) }.sortedBy { fold(it) }
    fun replace(from: String, to: String) = model.store.change { l -> l.copy(docs = l.docs.map { it.copy(tags = renamedTag(it.tags, from, to)) }) }
    if (tags.isEmpty()) Text(stringResource(R.string.no_tags))
    for (tag in tags) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text("#$tag (${docs.count { d -> d.deletedAt == null && d.tags.any { fold(it) == fold(tag) } }})", Modifier.weight(1f))
        TextButton(onClick = { renaming = tag }) { Text(stringResource(R.string.rename)) }
        TextButton(onClick = { removing = tag }) { Text(stringResource(R.string.delete)) }
    }
    renaming?.let { tag -> NameDialog(tag, { renaming = null }) { replace(tag, it) } }
    removing?.let { tag -> Confirm(stringResource(R.string.delete_tag_q, tag), stringResource(R.string.delete), { replace(tag, "") }) { removing = null } }
}

@Composable
private fun Heading(text: Int) = Text(stringResource(text), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)

@Composable
fun HelpScreen(model: AppModel) {
    var query by remember { mutableStateOf("") }
    var opened by remember { mutableIntStateOf(-1) }
    val titles = stringArrayResource(R.array.help_titles)
    val bodies = stringArrayResource(R.array.help_bodies)
    Column(Modifier.fillMaxSize().padding(16.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        Header(stringResource(R.string.help), stringResource(R.string.back)) { model.back() }
        OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.search_help)) }, singleLine = true)
        titles.forEachIndexed { i, title ->
            if (fold(query) !in fold(title + " " + bodies[i])) return@forEachIndexed
            Text(title, Modifier.fillMaxWidth().clickable { opened = if (opened == i) -1 else i }.padding(vertical = 10.dp), style = MaterialTheme.typography.titleMedium)
            if (opened == i || query.isNotBlank()) Text(bodies[i])
            HorizontalDivider()
        }
    }
}

/** The first run: what the app does, the language, and the camera. */
@Composable
fun Welcome(model: AppModel, onDone: () -> Unit) {
    var step by remember { mutableIntStateOf(0) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { onDone() }
    Column(Modifier.fillMaxSize().padding(32.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
        Kit(96)
        Title(stringResource(listOf(R.string.welcome_title, R.string.welcome_language, R.string.welcome_camera)[step]))
        Text(stringResource(listOf(R.string.welcome_text, R.string.welcome_language_text, R.string.camera_needed)[step]))
        if (step == 1) LanguageChoice()
        if (step < 2) Button(onClick = { step++ }) { Text(stringResource(R.string.next)) }
        else Button(onClick = { ask.launch(Manifest.permission.CAMERA) }) { Text(stringResource(R.string.allow_camera)) }
        TextButton(onClick = onDone) { Text(stringResource(R.string.skip)) }
    }
}

/** Where should pictures sent by another app go? */
@Composable
fun SharedImages(model: AppModel) {
    val uris = model.shared
    fun into(docId: String?) {
        model.shared = emptyList()
        model.import(uris) { pages ->
            val id = if (docId == null) model.newDoc(pages).also(model::addDoc).id
            else docId.also { model.store.update(it) { d -> d.copy(pages = d.pages + pages) } }
            model.go(Screen.Document(id))
        }
    }
    AlertDialog(
        onDismissRequest = { model.shared = emptyList() },
        title = { Text(stringResource(R.string.shared_where, uris.size)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                TextButton(onClick = { into(null) }) { Text(stringResource(R.string.new_document)) }
                TextButton(onClick = { model.shared = emptyList(); model.imageToText(uris) }) { Text(stringResource(R.string.image_to_text)) }
                for (doc in model.store.library.docs.filter { it.deletedAt == null }.sortedByDescending { it.updated }.take(30)) {
                    TextButton(onClick = { into(doc.id) }) { Text(doc.name) }
                }
            }
        },
        confirmButton = { TextButton(onClick = { model.shared = emptyList() }) { Text(stringResource(R.string.cancel)) } },
    )
}
