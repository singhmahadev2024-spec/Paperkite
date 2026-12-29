package app.paperkite.nativeapp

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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import app.paperkite.nativeapp.ui.DocumentScreen
import app.paperkite.nativeapp.ui.EditorScreen
import app.paperkite.nativeapp.ui.HomeScreen
import app.paperkite.nativeapp.ui.PaperkiteTheme
import app.paperkite.nativeapp.ui.PdfToolScreen
import app.paperkite.nativeapp.ui.QrScreen
import app.paperkite.nativeapp.ui.ToolsScreen
import app.paperkite.nativeapp.ui.SignScreen
import app.paperkite.nativeapp.ui.ScanScreen
import app.paperkite.nativeapp.ui.TextScreen
import app.paperkite.nativeapp.ui.TrashScreen

class MainActivity : ComponentActivity() {
    private val model: AppModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            PaperkiteTheme {
                Surface(Modifier.fillMaxSize()) {
                    BackHandler(enabled = model.stack.size > 1) { model.back() }
                    Box(Modifier.safeDrawingPadding()) {
                        when (val screen = model.stack.last()) {
                            Screen.Home -> HomeScreen(model, null)
                            is Screen.FolderView -> HomeScreen(model, screen.id)
                            Screen.Trash -> TrashScreen(model)
                            Screen.Scan -> ScanScreen(model)
                            is Screen.Document -> DocumentScreen(model, screen.id)
                            is Screen.Editor -> EditorScreen(model, screen.doc, screen.page)
                            is Screen.Text -> TextScreen(model, screen.doc)
                            is Screen.Sign -> SignScreen(model, screen.doc, screen.page)
                            Screen.Qr -> QrScreen(model)
                            Screen.Tools -> ToolsScreen(model)
                            is Screen.PdfTool -> PdfToolScreen(model, screen.tool, screen.start)
                        }
                    }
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
