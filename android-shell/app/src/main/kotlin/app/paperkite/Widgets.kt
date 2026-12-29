package app.paperkite

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

private fun open(context: Context, route: String): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).putExtra(MainActivity.ROUTE, route)
        .setAction("app.paperkite.OPEN.$route")
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE)
}

/** A one-button home screen widget that opens one screen of the app. */
abstract class RouteWidget(private val route: String, private val label: Int) : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) {
            val views = RemoteViews(context.packageName, R.layout.widget)
            views.setTextViewText(R.id.widget_label, context.getString(label))
            views.setOnClickPendingIntent(R.id.widget_label, open(context, route))
            manager.updateAppWidget(id, views)
        }
    }
}

class ScanWidget : RouteWidget("scan", R.string.w_scan)
class ImportWidget : RouteWidget("import", R.string.w_import)
class QrWidget : RouteWidget("qr", R.string.w_qr)
class ToTextWidget : RouteWidget("totext", R.string.w_totext)
class ToolsWidget : RouteWidget("tools", R.string.w_tools)
class SignWidget : RouteWidget("signatures", R.string.w_sign)
class IdWidget : RouteWidget("scan///id", R.string.w_id)

private val SLOTS = intArrayOf(R.id.slot1, R.id.slot2, R.id.slot3, R.id.slot4)

/** Up to four buttons, in a row or a column. */
abstract class SlotWidget(private val layout: Int) : AppWidgetProvider() {
    /** Route and label of each button. */
    abstract fun items(context: Context): List<Pair<String, String>>

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val items = items(context)
        for (id in ids) {
            val views = RemoteViews(context.packageName, layout)
            SLOTS.forEachIndexed { i, slot ->
                val item = items.getOrNull(i)
                views.setViewVisibility(slot, if (item == null) View.GONE else View.VISIBLE)
                if (item != null) {
                    views.setTextViewText(slot, item.second)
                    views.setOnClickPendingIntent(slot, open(context, item.first))
                }
            }
            manager.updateAppWidget(id, views)
        }
    }

    /** A list the app last sent, or nothing before its first run. */
    protected fun sent(context: Context, key: String): List<Pair<String, String>> {
        val json = context.getSharedPreferences("paperkite", Context.MODE_PRIVATE).getString(MainActivity.WIDGETS, null) ?: return emptyList()
        val list = JSONObject(json).optJSONArray(key) ?: return emptyList()
        return (0 until list.length()).map { list.getJSONObject(it).getString("route") to list.getJSONObject(it).getString("label") }
    }
}

class ActionBarWidget : SlotWidget(R.layout.widget_row) {
    override fun items(context: Context) = listOf(
        "scan" to context.getString(R.string.w_scan), "import" to context.getString(R.string.w_import),
        "qr" to context.getString(R.string.w_qr), "tools" to context.getString(R.string.w_tools),
    )
}

class FavouritesWidget : SlotWidget(R.layout.widget_row) {
    override fun items(context: Context) = sent(context, "tools").ifEmpty { listOf("tools" to context.getString(R.string.w_tools)) }
}

class RecentWidget : SlotWidget(R.layout.widget_column) {
    override fun items(context: Context) = sent(context, "recent").ifEmpty { listOf("" to context.getString(R.string.w_recent_empty)) }
}

/** Redraw the widgets whose content comes from the app. */
fun refreshWidgets(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    for (widget in listOf(FavouritesWidget(), RecentWidget())) {
        val ids = manager.getAppWidgetIds(ComponentName(context, widget.javaClass))
        if (ids.isNotEmpty()) widget.onUpdate(context, manager, ids)
    }
}
