package app.paperkite.nativeapp

import android.content.Context
import android.content.res.Configuration
import java.util.Locale

/** Choices about the app itself, needed before the library is loaded. */
object Prefs {
    private fun of(context: Context) = context.getSharedPreferences("ui", Context.MODE_PRIVATE)

    fun theme(context: Context) = of(context).getString("theme", "system")!!
    fun language(context: Context) = of(context).getString("language", "system")!!
    fun welcomed(context: Context) = of(context).getBoolean("welcomed", false)
    fun tipHidden(context: Context) = of(context).getLong("tipHidden", -1)

    fun set(context: Context, key: String, value: String) = of(context).edit().putString(key, value).apply()
    fun setWelcomed(context: Context) = of(context).edit().putBoolean("welcomed", true).apply()
    fun hideTip(context: Context, day: Long) = of(context).edit().putLong("tipHidden", day).apply()

    fun toolUsed(context: Context, tool: Tool) = of(context).let { it.edit().putInt("tool." + tool.name, it.getInt("tool." + tool.name, 0) + 1).apply() }

    /** The tools used most, most used first. */
    fun favourites(context: Context): List<Tool> = of(context).let { p ->
        Tool.entries.filter { p.getInt("tool." + it.name, 0) > 0 }.sortedByDescending { p.getInt("tool." + it.name, 0) }.take(4)
    }

    /** The same context, speaking the chosen language. */
    fun localized(context: Context): Context {
        val language = language(context)
        if (language == "system") return context
        val config = Configuration(context.resources.configuration).apply { setLocale(Locale.forLanguageTag(language)) }
        return context.createConfigurationContext(config)
    }
}
