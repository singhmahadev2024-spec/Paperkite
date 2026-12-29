package app.paperkite.nativeapp.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import app.paperkite.nativeapp.AppModel
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.Doc
import app.paperkite.nativeapp.core.daysLeft

@Composable
fun TrashScreen(model: AppModel) {
    val gone = model.store.library.docs.filter { it.deletedAt != null }.sortedByDescending { it.deletedAt }
    var removing by remember { mutableStateOf<Doc?>(null) }
    var emptying by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Header(stringResource(R.string.trash), stringResource(R.string.back)) { model.back() }
        if (gone.isEmpty()) Text(stringResource(R.string.nothing_here))
        else OutlinedButton(onClick = { emptying = true }) { Text(stringResource(R.string.empty_trash)) }
        LazyColumn {
            items(gone, key = { it.id }) { doc ->
                Column(Modifier.padding(vertical = 8.dp)) {
                    Text(doc.name, style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(R.string.days_left, daysLeft(doc.deletedAt!!, System.currentTimeMillis())), style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = { model.store.update(doc.id) { it.copy(deletedAt = null) } }) { Text(stringResource(R.string.restore)) }
                        TextButton(onClick = { removing = doc }) { Text(stringResource(R.string.delete_forever)) }
                    }
                }
                HorizontalDivider()
            }
        }
    }
    removing?.let { doc ->
        Confirm(stringResource(R.string.delete_doc, doc.name), stringResource(R.string.delete), {
            model.store.change { l -> l.copy(docs = l.docs.filter { it.id != doc.id }) }
        }) { removing = null }
    }
    if (emptying) Confirm(stringResource(R.string.empty_trash_q, gone.size), stringResource(R.string.delete), {
        model.store.change { l -> l.copy(docs = l.docs.filter { it.deletedAt == null }) }
    }) { emptying = false }
}
