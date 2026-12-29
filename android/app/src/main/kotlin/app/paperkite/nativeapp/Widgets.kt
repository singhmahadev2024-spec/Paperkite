package app.paperkite.nativeapp

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews

private fun open(context: Context, route: String): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).putExtra(MainActivity.ROUTE, route).setAction("app.paperkite.nativeapp.OPEN.$route")
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE)
}

private val SLOTS = intArrayOf(R.id.slot1, R.id.slot2, R.id.slot3, R.id.slot4)

/** A home screen widget of up to four buttons, each opening one screen. */
abstract class SlotWidget(private val layout: Int) : AppWidgetProvider() {
    /** Route and label of each button. */
    abstract fun items(context: Context): List<Pair<String, String>>

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val items = items(Prefs.localized(context))
        for (id in ids) {
            val views = RemoteViews(context.packageName, layout)
            SLOTS.take(if (layout == R.layout.widget) 1 else 4).forEachIndexed { i, slot ->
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
}

abstract class RouteWidget(private val route: String, private val label: Int) : SlotWidget(R.layout.widget) {
    override fun items(context: Context) = listOf(route to context.getString(label))
}

class ScanWidget : RouteWidget("scan", R.string.scan)
class IdWidget : RouteWidget("scanid", R.string.mode_id)
class ImportWidget : RouteWidget("import", R.string.import_images)
class QrWidget : RouteWidget("qr", R.string.qr)
class ToTextWidget : RouteWidget("totext", R.string.image_to_text)
class ToolsWidget : RouteWidget("tools", R.string.tools)

class ActionBarWidget : SlotWidget(R.layout.widget_row) {
    override fun items(context: Context) = listOf(
        "scan" to context.getString(R.string.scan), "import" to context.getString(R.string.import_short),
        "qr" to context.getString(R.string.qr), "tools" to context.getString(R.string.tools),
    )
}

class FavouritesWidget : SlotWidget(R.layout.widget_row) {
    override fun items(context: Context) = Prefs.favourites(context).map { "tool:${it.name}" to context.getString(TOOL_NAMES.getValue(it)) }
        .ifEmpty { listOf("tools" to context.getString(R.string.tools)) }
}

class RecentWidget : SlotWidget(R.layout.widget_column) {
    override fun items(context: Context): List<Pair<String, String>> {
        val store = Store(context, readOnly = true)
        return store.library.docs.filter { it.deletedAt == null }.sortedByDescending { it.updated }.take(4).map { "doc:${it.id}" to it.name }
            .ifEmpty { listOf("" to context.getString(R.string.empty)) }
    }
}

/** Redraw the widgets whose content comes from the app. */
fun refreshWidgets(context: Context) {
    val manager = AppWidgetManager.getInstance(context) ?: return
    for (widget in listOf(FavouritesWidget(), RecentWidget())) {
        val ids = manager.getAppWidgetIds(ComponentName(context, widget.javaClass))
        if (ids.isNotEmpty()) widget.onUpdate(context, manager, ids)
    }
}
