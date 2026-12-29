package app.paperkite

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread

/** Shows the Paperkite web app, which is bundled inside the APK and runs without a network. */
class MainActivity : ComponentActivity() {
    lateinit var web: WebView
        private set
    private var reply: JavaScriptReplyProxy? = null
    private var incoming: List<Uri> = emptyList()
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraRequest: PermissionRequest? = null
    /** Files offered to the page at /incoming/<id>. */
    private val offered = ConcurrentHashMap<String, Uri>()
    private val prefs by lazy { getSharedPreferences("paperkite", MODE_PRIVATE) }

    private val pickFolder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { tree ->
        if (tree != null) {
            contentResolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            forgetFolder()
            prefs.edit().putString(FOLDER, tree.toString()).apply()
        }
        tellFolder()
    }

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val data = result.data
        val clip = data?.clipData
        val uris = when {
            result.resultCode != RESULT_OK || data == null -> null
            clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
            else -> data.data?.let { arrayOf(it) }
        }
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    private val askCamera = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        cameraRequest?.let { if (granted) it.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else it.deny() }
        cameraRequest = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        web = WebView(this)
        val frame = FrameLayout(this)
        frame.addView(web)
        ViewCompat.setOnApplyWindowInsetsListener(frame) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(frame)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
        }
        val loader = WebViewAssetLoader.Builder().addPathHandler("/", BundledSite()).build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == HOST) return false
                if (url.scheme in OUTSIDE_SCHEMES) start(Intent(Intent.ACTION_VIEW, url))
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                if (request.origin.host != HOST || PermissionRequest.RESOURCE_VIDEO_CAPTURE !in request.resources) return request.deny()
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                } else {
                    cameraRequest = request
                    askCamera.launch(Manifest.permission.CAMERA)
                }
            }

            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val intent = params.createIntent()
                if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                try {
                    pickFiles.launch(intent)
                } catch (e: ActivityNotFoundException) {
                    fileCallback = null
                    return false
                }
                return true
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "PaperkiteAndroid", setOf("https://$HOST")) { _, message, _, isMainFrame, proxy ->
                if (isMainFrame) message.data?.let { fromPage(JSONObject(it), proxy) }
            }
        }
        onBackPressedDispatcher.addCallback(this) {
            if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
        }

        // a recreated activity must not import the same shared files again
        if (savedInstanceState == null) incoming = sharedFiles(intent)
        val route = routeOf(intent).orEmpty()
        web.loadUrl("https://$HOST/index.html#$route")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        routeOf(intent)?.let { web.evaluateJavascript("location.hash = '$it'", null) }
        sharedFiles(intent).takeIf { it.isNotEmpty() }?.let { incoming = it; deliver() }
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    private fun routeOf(intent: Intent) = intent.getStringExtra(ROUTE)?.takeIf { ROUTES.matches(it) }

    private fun start(intent: Intent) {
        try { startActivity(intent) } catch (e: ActivityNotFoundException) { toast("No app can open this") }
    }

    private fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()

    @Suppress("DEPRECATION")
    private fun sharedFiles(intent: Intent): List<Uri> = when (intent.action) {
        Intent.ACTION_SEND -> listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        Intent.ACTION_SEND_MULTIPLE -> intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
        Intent.ACTION_VIEW -> listOfNotNull(intent.data)
        else -> emptyList()
    }.filter { it.scheme == "content" && it.authority?.startsWith(packageName) != true }.take(50)

    /** Send files another app gave us to the page, once it is listening. */
    private fun deliver() {
        val target = reply ?: return
        val uris = incoming.ifEmpty { return }
        incoming = emptyList()
        thread {
            val files = JSONArray()
            var failed = false
            offered.clear()
            for (uri in uris) {
                try {
                    var name = "shared"
                    var size = 0L
                    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use {
                        if (it.moveToFirst()) { name = it.getString(0) ?: name; size = it.getLong(1) }
                    }
                    require(size <= MAX_BYTES)
                    contentResolver.openInputStream(uri)!!.close()
                    val id = UUID.randomUUID().toString()
                    offered[id] = uri
                    files.put(JSONObject().put("name", name).put("mime", contentResolver.getType(uri) ?: "").put("url", "/incoming/$id"))
                } catch (e: Exception) {
                    failed = true
                }
            }
            runOnUiThread {
                if (failed) toast("Some files could not be opened")
                @SuppressLint("RequiresFeature")
                if (files.length() > 0) target.postMessage(JSONObject().put("type", "files").put("files", files).toString())
            }
        }
    }

    private fun fromPage(message: JSONObject, proxy: JavaScriptReplyProxy) {
        when (message.getString("type")) {
            "ready" -> { reply = proxy; tellFolder(); deliver() }
            "chooseFolder" -> pickFolder.launch(null)
            "clearFolder" -> { forgetFolder(); tellFolder() }
            "widgets" -> {
                prefs.edit().putString(WIDGETS, message.toString()).apply()
                refreshWidgets(this)
            }
            "save" -> thread { save(message.getJSONArray("files")) }
            "share" -> thread { share(message.getJSONArray("files"), message.optString("text")) }
        }
    }

    private fun safeName(name: String) = name.replace(Regex("[\\\\/:*?\"<>|]"), " ").trim().trimStart('.').takeLast(120).ifEmpty { "file" }

    private fun folder(): Uri? = prefs.getString(FOLDER, null)?.let(Uri::parse)

    private fun forgetFolder() {
        val old = folder() ?: return
        prefs.edit().remove(FOLDER).apply()
        try {
            contentResolver.releasePersistableUriPermission(old, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        } catch (e: SecurityException) {
            // already taken back in system settings
        }
    }

    /** The last part of the chosen folder's id, such as "Scans" for "primary:Documents/Scans". */
    @SuppressLint("RequiresFeature")
    private fun tellFolder() {
        val name = folder()?.let { DocumentsContract.getTreeDocumentId(it).substringAfterLast(':').ifEmpty { "/" } } ?: ""
        reply?.postMessage(JSONObject().put("type", "folder").put("name", name).toString())
    }

    /** A new, empty file: in the chosen folder, or else images in Pictures and the rest in Downloads. */
    private fun newFile(name: String, mime: String): Uri {
        folder()?.let { tree ->
            try {
                val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
                DocumentsContract.createDocument(contentResolver, parent, mime, name)?.let { return it }
            } catch (e: Exception) {
                // the folder was removed or access was taken back: fall through to the usual place
            }
        }
        val image = mime.startsWith("image/")
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, (if (image) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS) + "/Paperkite")
        }
        val collection = if (image) MediaStore.Images.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI
        return contentResolver.insert(collection, values)!!
    }

    private fun save(files: JSONArray) {
        try {
            var images = 0
            for (i in 0 until files.length()) {
                val file = files.getJSONObject(i)
                val mime = file.getString("mime")
                if (mime.startsWith("image/")) images++
                contentResolver.openOutputStream(newFile(safeName(file.getString("name")), mime))!!
                    .use { it.write(Base64.decode(file.getString("data"), Base64.DEFAULT)) }
            }
            val place = if (folder() != null) "your folder" else if (images == files.length()) "Pictures/Paperkite" else "Downloads/Paperkite"
            runOnUiThread { toast("Saved to $place") }
        } catch (e: Exception) {
            runOnUiThread { toast("Could not save") }
        }
    }

    private fun share(files: JSONArray, text: String) {
        try {
            val folder = File(cacheDir, "share").apply { deleteRecursively(); mkdirs() }
            val uris = ArrayList<Uri>()
            var mime = "text/plain"
            for (i in 0 until files.length()) {
                val file = files.getJSONObject(i)
                val target = File(folder, safeName(file.getString("name")))
                target.writeBytes(Base64.decode(file.getString("data"), Base64.DEFAULT))
                uris.add(FileProvider.getUriForFile(this, "$packageName.files", target))
                val type = file.getString("mime")
                mime = if (i == 0 || mime == type) type else "*/*"
            }
            val send = Intent(if (uris.size > 1) Intent.ACTION_SEND_MULTIPLE else Intent.ACTION_SEND).setType(mime)
            if (text.isNotEmpty()) send.putExtra(Intent.EXTRA_TEXT, text)
            if (uris.size == 1) send.putExtra(Intent.EXTRA_STREAM, uris[0])
            if (uris.size > 1) send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            runOnUiThread { start(Intent.createChooser(send, null)) }
        } catch (e: Exception) {
            runOnUiThread { toast("Could not share") }
        }
    }

    /** The files under assets/web, served as a website. */
    private inner class BundledSite : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse {
            if (path.startsWith("incoming/")) {
                val uri = offered[path.removePrefix("incoming/")]
                val stream = uri?.let { try { contentResolver.openInputStream(it) } catch (e: Exception) { null } }
                return if (stream != null) WebResourceResponse("application/octet-stream", null, stream)
                else WebResourceResponse("text/plain", null, 404, "Not found", emptyMap(), "".byteInputStream())
            }
            val file = path.ifEmpty { "index.html" }
            val type = TYPES[file.substringAfterLast('.')] ?: "application/octet-stream"
            return try {
                // .gz files are stored with an extra .bin, see copy-web.sh
                WebResourceResponse(type, null, assets.open(if (file.endsWith(".gz")) "web/$file.bin" else "web/$file"))
            } catch (e: java.io.IOException) {
                WebResourceResponse("text/plain", null, 404, "Not found", emptyMap(), "".byteInputStream())
            }
        }
    }

    companion object {
        const val ROUTE = "route"
        const val HOST = "appassets.androidplatform.net"
        private const val MAX_BYTES = 200L * 1024 * 1024
        private const val FOLDER = "folder"
        const val WIDGETS = "widgets"
        // checked before a route is put into a script or an address
        private val ROUTES = Regex("|scan|scan///id|qr|totext|tools|signatures|import|doc/[A-Za-z0-9-]{1,64}|tool/[a-z]{1,20}")
        private val OUTSIDE_SCHEMES = setOf("http", "https", "mailto", "tel", "upi")
        private val TYPES = mapOf(
            "html" to "text/html", "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css",
            "json" to "application/json", "wasm" to "application/wasm", "svg" to "image/svg+xml", "ttf" to "font/ttf",
        )
    }
}
