package app.paperkite

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** A one-button home screen widget that opens one screen of the app. */
abstract class RouteWidget(private val route: String, private val label: Int) : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) {
            val open = Intent(context, MainActivity::class.java).putExtra(MainActivity.ROUTE, route)
                .setAction("app.paperkite.OPEN.$route")
            val views = RemoteViews(context.packageName, R.layout.widget)
            views.setTextViewText(R.id.widget_label, context.getString(label))
            views.setOnClickPendingIntent(R.id.widget_label, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
            manager.updateAppWidget(id, views)
        }
    }
}

class ScanWidget : RouteWidget("scan", R.string.w_scan)
class ImportWidget : RouteWidget("", R.string.w_import)
class QrWidget : RouteWidget("qr", R.string.w_qr)
class ToTextWidget : RouteWidget("totext", R.string.w_totext)
class ToolsWidget : RouteWidget("tools", R.string.w_tools)
class SignWidget : RouteWidget("signatures", R.string.w_sign)
