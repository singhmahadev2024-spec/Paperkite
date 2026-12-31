package app.paperkite.nativeapp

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
                        else when (val screen = model.stack.last()) {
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
                        }
                    }
                    if (welcomed && model.shared.isNotEmpty()) SharedImages(model)
                    if (model.busy) {
                        val label = stringResource(R.string.working)
                        // swallows taps so nothing changes underneath
                        Box(
                            Modifier.fillMaxSize().background(Color(0x99000000)).clickable(enabled = true, onClick = {}).semantics { contentDescription = label },
                            contentAlignment = Alignment.Center,
                        ) { CircularProgressIndicator() }
                    }
                }
            }
        }
    }
}
