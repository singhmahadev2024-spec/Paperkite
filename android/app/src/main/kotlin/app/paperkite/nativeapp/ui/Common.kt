package app.paperkite.nativeapp.ui

import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import app.paperkite.nativeapp.Images
import app.paperkite.nativeapp.R
import app.paperkite.nativeapp.core.Page
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

val Coral = Color(0xFFFF6B4A)
private val Indigo = Color(0xFF3730A3)
private val Ink = Color(0xFF1C1B3A)

@Composable
fun PaperkiteTheme(theme: String = "system", content: @Composable () -> Unit) {
    val dark = theme == "dark" || theme == "black" || (theme == "system" && isSystemInDarkTheme())
    var colors = if (dark) darkColorScheme(
        primary = Color(0xFFB7B2FF), onPrimary = Ink, secondary = Coral, onSecondary = Ink,
        background = Color(0xFF111024), surface = Color(0xFF111024), onBackground = Color(0xFFF5F2EA), onSurface = Color(0xFFF5F2EA),
        secondaryContainer = Coral, onSecondaryContainer = Ink,
    ) else lightColorScheme(
        primary = Indigo, onPrimary = Color.White, secondary = Coral, onSecondary = Ink,
        background = Color(0xFFFBF8F2), surface = Color(0xFFFBF8F2), onBackground = Ink, onSurface = Ink,
        secondaryContainer = Coral, onSecondaryContainer = Ink,
    )
    if (theme == "black") colors = colors.copy(background = Color.Black, surface = Color.Black)
    // the status bar icons have to stay readable on the chosen background
    val view = LocalView.current
    SideEffect {
        (view.context as? android.app.Activity)?.window?.let { window ->
            WindowCompat.getInsetsController(window, view).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
        }
    }
    MaterialTheme(colorScheme = colors, content = content)
}

@Composable
fun Title(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium, fontFamily = FontFamily.Serif)

/** Kit, the little kite. */
@Composable
fun Kit(size: Int = 48) = Canvas(Modifier.size(size.dp)) {
    val w = this.size.width
    val h = this.size.height
    drawPath(Path().apply { moveTo(w / 2, 0f); lineTo(w * 0.85f, h * 0.4f); lineTo(w / 2, h * 0.85f); lineTo(w * 0.15f, h * 0.4f); close() }, Coral)
    drawCircle(Ink, w * 0.05f, androidx.compose.ui.geometry.Offset(w * 0.4f, h * 0.36f))
    drawCircle(Ink, w * 0.05f, androidx.compose.ui.geometry.Offset(w * 0.6f, h * 0.36f))
    drawLine(Coral, androidx.compose.ui.geometry.Offset(w / 2, h * 0.85f), androidx.compose.ui.geometry.Offset(w * 0.6f, h), w * 0.03f)
}

/** A page drawn as it will look, rendered in the background. */
@Composable
fun PageImage(images: Images, page: Page, maxSide: Int, description: String, modifier: Modifier = Modifier) {
    val bitmap by produceState<ImageBitmap?>(null, page, maxSide) {
        // wait out quick changes, such as a slider being dragged
        delay(60)
        value = withContext(Dispatchers.Default) { runCatching { images.render(page, maxSide).asImageBitmap() }.getOrNull() }
    }
    Box(modifier, contentAlignment = Alignment.Center) {
        val shown = bitmap
        if (shown == null) CircularProgressIndicator(Modifier.size(24.dp))
        else Image(shown, description, contentScale = ContentScale.Fit)
    }
}

@Composable
fun Confirm(question: String, yes: String, onYes: () -> Unit, onNo: () -> Unit) = AlertDialog(
    onDismissRequest = onNo,
    text = { Text(question) },
    confirmButton = { TextButton(onClick = { onNo(); onYes() }) { Text(yes) } },
    dismissButton = { TextButton(onClick = onNo) { Text(stringResource(R.string.cancel)) } },
)

@Composable
fun Header(title: String, action: String, onAction: () -> Unit) =
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Title(title, Modifier.weight(1f))
        TextButton(onClick = onAction) { Text(action) }
    }

/** Ask for a name. */
@Composable
fun NameDialog(initial: String, onClose: () -> Unit, onSave: (String) -> Unit) {
    var name by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onClose,
        text = { OutlinedTextField(name, { name = it }, label = { Text(stringResource(R.string.name)) }, singleLine = true) },
        confirmButton = { TextButton(enabled = name.isNotBlank(), onClick = { onSave(name); onClose() }) { Text(stringResource(R.string.save)) } },
        dismissButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.cancel)) } },
    )
}
