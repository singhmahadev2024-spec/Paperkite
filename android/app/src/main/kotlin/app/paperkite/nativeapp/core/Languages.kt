package app.paperkite.nativeapp.core

/** Text reading languages bundled with the app: Tesseract code to the language's own name. */
val OCR_LANGUAGES = listOf(
    "eng" to "English", "hin" to "हिन्दी", "ben" to "বাংলা", "guj" to "ગુજરાતી", "kan" to "ಕನ್ನಡ", "mal" to "മലയാളം", "mar" to "मराठी",
    "ori" to "ଓଡ଼ିଆ", "pan" to "ਪੰਜਾਬੀ", "tam" to "தமிழ்", "tel" to "తెలుగు", "spa" to "Español", "fra" to "Français", "deu" to "Deutsch",
)

private val byLocale = mapOf(
    "hi" to "hin", "bn" to "ben", "gu" to "guj", "kn" to "kan", "ml" to "mal", "mr" to "mar",
    "or" to "ori", "pa" to "pan", "ta" to "tam", "te" to "tel", "es" to "spa", "fr" to "fra", "de" to "deu",
)

/** English, plus the phone's language when it can be read. */
fun defaultLanguages(locale: String) = listOfNotNull(byLocale[locale], "eng")

/** Turn a language on or off; at least one stays on. */
fun toggleLanguage(chosen: List<String>, code: String) =
    if (code !in chosen) chosen + code else if (chosen.size > 1) chosen - code else chosen
