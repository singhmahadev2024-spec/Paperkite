package app.paperkite.nativeapp

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.VerticalDivider
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.Composable
import app.paperkite.nativeapp.ui.Kit
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import app.paperkite.nativeapp.ui.DocumentScreen
import app.paperkite.nativeapp.ui.EditorScreen
import app.paperkite.nativeapp.ui.HelpScreen
import app.paperkite.nativeapp.ui.SettingsScreen
import app.paperkite.nativeapp.ui.SharedImages
import app.paperkite.nativeapp.ui.Welcome
import app.paperkite.nativeapp.ui.pickImages
import app.paperkite.nativeapp.ui.HomeScreen
import app.paperkite.nativeapp.ui.PaperkiteTheme
import app.paperkite.nativeapp.ui.PdfToolScreen
import app.paperkite.nativeapp.ui.QrScreen
import app.paperkite.nativeapp.ui.ToolsScreen
import app.paperkite.nativeapp.ui.SignScreen
import app.paperkite.nativeapp.ui.ScanScreen
import app.paperkite.nativeapp.ui.TextScreen
import app.paperkite.nativeapp.ui.PreviewScreen
import app.paperkite.nativeapp.ui.TrashScreen

class MainActivity : ComponentActivity() {
    companion object { const val ROUTE = "route" }

    private val model: AppModel by viewModels()

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Prefs.localized(base))

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        model.handle(intent)
    }

    override fun onStop() {
        super.onStop()
        refreshWidgets(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // turning the phone must not act on the same request again
        if (savedInstanceState == null) model.handle(intent)
        setContent {
            var theme by remember { mutableStateOf(Prefs.theme(this)) }
            var welcomed by remember { mutableStateOf(Prefs.welcomed(this)) }
            PaperkiteTheme(theme) {
                Surface(Modifier.fillMaxSize()) {
                    BackHandler(enabled = model.stack.size > 1) { model.back() }
                    val pickTitle = pickImages { uris ->
                        if (model.pick == "totext") model.imageToText(uris)
                        else model.import(uris) { pages -> model.newDoc(pages).also(model::addDoc).let { model.go(Screen.Document(it.id)) } }
                        model.pick = null
                    }
                    LaunchedEffect(model.pick, welcomed) { if (model.pick != null && welcomed) pickTitle() }
                    Box(Modifier.safeDrawingPadding()) {
                        if (!welcomed) Welcome(model) { Prefs.setWelcomed(this@MainActivity); welcomed = true }
                        else Adaptive(model) { screen -> when (screen) {
                            Screen.Home -> HomeScreen(model, null)
                            is Screen.FolderView -> HomeScreen(model, screen.id)
                            Screen.Trash -> TrashScreen(model)
                            Screen.Scan -> ScanScreen(model)
                            is Screen.Document -> DocumentScreen(model, screen.id)
                            is Screen.Editor -> EditorScreen(model, screen.doc, screen.page)
                            is Screen.Text -> TextScreen(model, screen.doc)
                            is Screen.Preview -> PreviewScreen(model, screen.doc, screen.start)
                            is Screen.Sign -> SignScreen(model, screen.doc, screen.page)
                            Screen.Qr -> QrScreen(model)
                            Screen.Tools -> ToolsScreen(model)
                            is Screen.PdfTool -> PdfToolScreen(model, screen.tool, screen.start)
                            Screen.Settings -> SettingsScreen(model, theme) { Prefs.set(this@MainActivity, "theme", it); theme = it }
                            Screen.Help -> HelpScreen(model)
                        } }
                    }
                    if (welcomed && model.shared.isNotEmpty()) SharedImages(model)
                    if (model.busy) {
                        val label = stringResource(R.string.working)
                        // swallows taps so nothing changes underneath
                        Box(
                            Modifier.fillMaxSize().background(Color(0x99000000)).clickable(enabled = true, onClick = {}).semantics { contentDescription = label; liveRegion = LiveRegionMode.Polite },
                            contentAlignment = Alignment.Center,
                        ) { CircularProgressIndicator() }
                    }
                }
            }
        }
    }

    /**
     * A wide window keeps the library beside the open document. Other screens stay a comfortable
     * width, except the ones that are mostly a picture.
     */
    @Composable
    private fun Adaptive(model: AppModel, content: @Composable (Screen) -> Unit) = BoxWithConstraints(Modifier.fillMaxSize()) {
        val screen = model.stack.last()
        val library = screen == Screen.Home || screen is Screen.FolderView || screen is Screen.Document
        if (maxWidth >= 840.dp && library) Row {
            val folder = model.stack.filterIsInstance<Screen.FolderView>().lastOrNull()?.id
            Box(Modifier.width(360.dp).fillMaxHeight()) { HomeScreen(model, folder) }
            VerticalDivider()
            Box(Modifier.weight(1f).fillMaxHeight(), Alignment.Center) {
                if (screen is Screen.Document) content(screen) else Kit(96)
            }
        }
        else {
            val picture = screen == Screen.Scan || screen is Screen.Editor || screen is Screen.Preview || screen is Screen.Sign
            Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
                Box(if (picture) Modifier.fillMaxSize() else Modifier.widthIn(max = 720.dp).fillMaxSize()) { content(screen) }
            }
        }
    }
}
