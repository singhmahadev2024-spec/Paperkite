# Paperkite: build plan and parity checklist

Working name: **Paperkite** (`app.paperkite`). Name not trademark-checked.
License for new code: **Apache-2.0**.

## Rules that keep the new license valid
- Write from behaviour descriptions. Do not copy or translate Scanly source, tests, strings, help text, artwork, icons, screenshots, translations or model files (all AGPL-3.0-only or restricted).
- This is not a strict clean-room rewrite: the Scanly repository has been opened. Get legal advice before commercial release.

## Replacements needed (feature stays, part changes)
| Scanly part | Problem | Paperkite |
|---|---|---|
| YOLO11n corner model | Ultralytics AGPL | OpenCV edge detection first, own trained model later |
| Document-gate model | Non-commercial data | New model on permissive data; off until then |
| Pip mascot and art | Scanly's artwork | New helper, "Kit" |
| Indra OCR weights | OpenRAIL-M use limits | Optional download, terms shown; ML Kit / Tesseract default |
| Help (27 topics), 25 languages | Scanly's text | Rewritten, then translated; needs native review |

## Order of work
1. Web app: library, folders, tags, import, crop, filters, PDF export
2. Web app: PDF tools, signing, OCR, search, QR
3. Web app: camera scanning, settings, help, onboarding, languages
4. Android, both ways (built by GitHub Actions, because the Android SDK cannot be downloaded in this workspace):
   - `android-shell/`: the web app inside an Android app. Done, see below.
   - `android/`: fully native Kotlin and Compose, same order as above. See "Native app" at the end; the A column below tracks this one.

## Android shell (android-shell/)
- [x] All web features, offline, with no Internet permission; Android 10 or newer
- [x] Camera permission, file picking, save to Downloads, share to other apps, open/receive images and PDFs
- [x] Six widgets, four launcher shortcuts
- [x] Emulator test: the app loads, reads text from a picture and saves a PDF
- [ ] Not yet tried on a real phone: camera, sharing, widgets, shortcuts
- [ ] Signed release build (each test build has a new debug key, so uninstall the old one first)

## Checklist (W = web, A = Android; x = done, ~ = partly done)
### Home and library
- [~] W [~] A  Search bar, Scan / Import / Folder actions, recent folders and documents, loading placeholders
- [~] W [~] A  Favourite tools that adapt to use; daily tip
- [~] W [~] A  Folder shelf and grid, six sorts, rename / move / delete menu, multi-select to merge
- [~] W [~] A  Folders (create, rename, delete, add documents, export as one PDF or ZIP)
- [~] W [~] A  Tags (manage, filter any / all / untagged)
- [x] W [ ] A  Naming templates and Suggest name
- [~] W [~] A  Recently deleted (restore, expiry)
- [~] W [ ] A  Phone and tablet layouts, resizable sidebar *(sidebar width is set in Settings)*
### Capture
- [~] W [~] A  Camera permission flow, manual capture, torch, grid, tap to focus *(torch and tap to focus depend on the browser; not yet tried on a real phone)*
- [~] W [~] A  Corner overlay, stability, auto-capture countdown, quality warnings *(edge detection is basic; needs tuning on real photos)*
- [~] W [~] A  Document, ID card (front/back, orientation, sizes, glare) and Book modes
- [~] W [x] A  Multi-page sessions, retake
- [ ] W [ ] A  Document gate, model choice, automatic selection, benchmark *(nothing yet: needs a new detection model and permissive training data)*
- [x] W [x] A  Import up to 50 images
### Documents and pages
- [~] W [~] A  Page grid, reorder, delete, add, split into documents, needs-review flag
- [~] W [~] A  Full-screen preview with zoom and page actions
- [x] W [x] A  Crop with four handles, detect, rotate, reset; non-destructive edits
- [x] W [~] A  Ten filters, intensity and adjustments, compare, apply to all *(first versions; quality needs tuning on real photos)*
### Export and PDF tools
- [~] W [~] A  Searchable, password, page numbers, size, margins, ID and book layouts, image ZIP, share *(Indic text is stored as ActualText: readers that ignore it, including PDF.js, will not find those words)*
- [~] W [x] A  Reader, Merge, Split, Compress, Password (AES-256), Watermark, PDF to images, Sign
- [x] W [x] A  Signatures and initials (draw, import), date / text / checkbox marks
### Text, search, QR
- [~] W [~] A  On-device OCR, text and on-page views, edit, copy, image to text *(web: English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu, Spanish, French, German; checked on clean printed samples only; more languages and the Indra option to add)*
- [~] W [~] A  Full-text search: phrases, exclusions, typo tolerance, suggestions, highlights, filters, recent searches, transliteration *(transliteration covers the nine Indic scripts above, with a simple letter-by-letter spelling)*
- [~] W [x] A  QR/barcode scan, typed results, create, history *(live camera scanning not yet tried on a real device)*
### App
- [~] W [~] A  Theme and pure black, helper settings, language, storage, clear data *(web: all 25 languages, none reviewed by a native speaker; help topics, privacy and terms too. Native app: all 25 languages, none reviewed by a native speaker)*
- [~] W [~] A  Help, feedback, about, licenses, legal pages *(legal text is a draft to review; feedback has no destination address yet)*
- [~] W [~] A  Onboarding, rating prompt, update checks *(onboarding done; rating prompt and update checks belong to the Android build)*
- [~] W [ ] A  Accessibility, tests *(web: axe-core scan passes on the screens in e2e/a11y.mjs, light, dark and black; file buttons reachable by keyboard; unit and browser tests. Not yet tried with a real screen reader)*
### Android only
- [~] A  Six widgets, launcher shortcuts, open/share PDFs and images from other apps, GitHub and Play builds
### Also in the Scanly repo (confirm if wanted)
- [ ] Marketing website (separate checkout, not part of the app repo)

## Gaps found by the audit of 2026-12-28
The web rows marked ~ above work, but miss parts of the reference behaviour.

Fixed since: folder scans stay in the folder; unfinished scans are no longer mixed; tag filters show during search; screen stays on while scanning; Tools can start document / ID / book scans; folders appear in search; new folder while moving; delete folder with documents; restore all, empty and days left in Recently deleted; remove empty items; numbered split names and preview; more paper sizes, number position, password confirmation; share one page; copy all text; close the daily tip.
Then: camera retake of a saved page; sheet preview; search date and folder filters and sorting; two-pane
document and page views on wide screens; a better edge detector; in the Android shell, a choosable save folder,
shared images added to a document, more widgets and shortcuts, and files up to 200 MB.
In the native app: folders, tags, search, sorting and Recently deleted.

### Web, still open
Done 2027-01-02: ID card guide and automatic card orientation, sideways-phone camera layout, export progress with cancel.

Done 2026-12-30: OR and word suggestions in search, browse by type; undo after delete and multi-select in Recently
deleted; follow system language, language and camera steps in onboarding, version, storage breakdown, template editing;
name a scan before starting, framing and covered-lens warnings; reader pinch zoom and tap to hide controls; picture
preview per filter; marks on every page; share page images; Back returns to where a tool was opened.

- Capture: one book page per capture with the facing page trimmed; edge detection still has no screen or non-document rejection and no trained model
- Home and library: tool tiles with art, view all, hold for help; richer "Add documents" rows; Recently deleted for folders
- Export: ID layouts on any paper and for any two-page document; PDF options, search text and share for folder export; PDF tools on a scan keep its text
- Tools and QR: hold a tool for help and open a tool from help; join Wi-Fi (a web page cannot)
- Settings and help: native-speaker review of all translations; feedback address and images; helper coaching; more OCR languages
- Tablet: two-pane tools and text view, draggable sidebar

### Native app
Done since (2026-12-29), and checked on the CI emulator: text reading (14 languages, offline), search inside pages,
searchable PDF, QR scan/make/history, signing and marks, PDF read/merge/split/compress/password/watermark/to images/sign,
files shared or opened from other apps, four launcher shortcuts, nine widgets, settings, themes, English and Hindi,
help, first-run screens.

Done 2026-12-31: selecting several documents to merge or delete, splitting a document, renaming and deleting tags,
Suggest name from the page text.

Done 2026-12-31: folder export, naming templates, full-screen preview, search with transliteration, typo tolerance,
phrases, OR and suggestions, text editing, two-pane tablet layout, automated accessibility checks, release signing
support (needs your own key, see docs/SIGNING.md).

Done 2027-01-01: all 25 languages in the app, help included. No native speaker has reviewed them, and the layouts have
not been checked by eye in each language.

Still open: book-mode PDF tools keeping page text; a pass with TalkBack. Widgets, shortcuts, sharing and the camera
have not been tried on a real phone (checklist in docs/PHONE-TEST.md).

## Gaps found by the 2027-01-02 check against Scanly
Static reading only. (w) web, (n) native. Untouched areas: help/legal wording, OCR and image quality, database, and finer
interactions on the document, editor, filter, crop, camera and wide screens.

- [ ] (n) read page text automatically in the background
- [ ] (w n) a deleted page goes to Recently deleted and can be restored
- [ ] (n) export with an open password
- [ ] (n) PDF tools on library documents
- [ ] (w n) bring a PDF into the library as a scan: choose pages, name it, optionally enhance
- [ ] (n) retake or replace a saved page
- [ ] (n) share one page, or all pages as images
- [ ] (n) a new scan elsewhere asks before joining an unfinished one
- [ ] (n) PDF to images: page choice, format, resolution; no silent 100-page limit
- [ ] (n) PDF reader: position, jump, continuous view, share, send to tools
- [ ] (n) import signatures and initials, and a signatures screen
- [ ] (w n) cut a signature from a scanned page; ink sensitivity, pen width, stroke undo
- [ ] (w n) sign an image file; (n) several marks per saved copy in the Sign tool
- [ ] (n) watermark colours, preset words, date, preview
- [ ] (n) covered-lens and framing warnings, ID outline, auto card orientation, keep screen awake
- [ ] (n) recents on Home, grid view, item menu
- [ ] (w n) date headings in the library
- [ ] (n) search filters, sort, recent searches
- [ ] (w n) date filter: this year and custom range
- [ ] (n) undo after delete; restore all and multi-select
- [ ] (n) add existing documents to a folder; delete a folder with its documents
- [ ] (n) privacy, terms and feedback screens
- [ ] (n) choose the export folder; remove empty items
- [ ] (n) search and filter QR history; caption and colour for created codes
- [ ] (w n) delete one QR history entry; search plain text on the web
- [ ] (w n) page thumbnails in the recent-documents widget
- [ ] (w n) a widgets screen that can add a widget
- [ ] (n) helper settings
- [ ] (n, shell) keep the library on phone-to-phone transfer
