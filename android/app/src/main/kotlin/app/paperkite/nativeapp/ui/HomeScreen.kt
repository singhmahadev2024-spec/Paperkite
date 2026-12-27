package app.paperkite.nativeapp.ui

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
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.Screen

@Composable
fun pickImages(onPicked: (List<android.net.Uri>) -> Unit): () -> Unit {
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(50)) { onPicked(it) }
    return { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
}

@Composable
fun HomeScreen(model: AppModel) {
    val docs = model.store.library.docs
    val pick = pickImages { uris -> model.import(uris) { pages -> model.newDoc(pages).also(model::addDoc).let { model.go(Screen.Document(it.id)) } } }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Title(stringResource(R.string.your_desk))
        Row(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(8.dp)) {
            Button(onClick = { model.startScan(null) }) { Text(stringResource(R.string.scan)) }
            OutlinedButton(onClick = pick) { Text(stringResource(R.string.import_images)) }
        }
        if (docs.isEmpty()) Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Kit(72)
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.empty), textAlign = TextAlign.Center)
        }
        LazyColumn {
            items(docs, key = { it.id }) { doc ->
                Row(Modifier.fillMaxWidth().clickable { model.go(Screen.Document(doc.id)) }.padding(vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                    doc.pages.firstOrNull()?.let { PageImage(model.images, it, 240, doc.name, Modifier.size(48.dp, 64.dp)) }
                    Column {
                        Text(doc.name, style = MaterialTheme.typography.titleMedium)
                        Text(stringResource(R.string.pages, doc.pages.size), style = MaterialTheme.typography.bodySmall)
                    }
                }
                HorizontalDivider()
            }
        }
    }
}
