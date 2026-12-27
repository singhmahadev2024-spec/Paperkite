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
   - `android/`: fully native Kotlin and Compose, same order as above. Not started. The A column below tracks this one.

## Android shell (android-shell/)
- [x] All web features, offline, with no Internet permission; Android 10 or newer
- [x] Camera permission, file picking, save to Downloads, share to other apps, open/receive images and PDFs
- [x] Six widgets, four launcher shortcuts
- [x] Emulator test: the app loads, reads text from a picture and saves a PDF
- [ ] Not yet tried on a real phone: camera, sharing, widgets, shortcuts
- [ ] Signed release build (each test build has a new debug key, so uninstall the old one first)

## Checklist (W = web, A = Android; x = done, ~ = partly done)
### Home and library
- [x] W [ ] A  Search bar, Scan / Import / Folder actions, recent folders and documents, loading placeholders
- [x] W [ ] A  Favourite tools that adapt to use; daily tip
- [x] W [ ] A  Folder shelf and grid, six sorts, rename / move / delete menu, multi-select to merge
- [x] W [ ] A  Folders (create, rename, delete, add documents, export as one PDF or ZIP)
- [x] W [ ] A  Tags (manage, filter any / all / untagged)
- [x] W [ ] A  Naming templates and Suggest name
- [x] W [ ] A  Recently deleted (restore, expiry)
- [x] W [ ] A  Phone and tablet layouts, resizable sidebar *(sidebar width is set in Settings)*
### Capture
- [x] W [ ] A  Camera permission flow, manual capture, torch, grid, tap to focus *(torch and tap to focus depend on the browser; not yet tried on a real phone)*
- [x] W [ ] A  Corner overlay, stability, auto-capture countdown, quality warnings *(edge detection is basic; needs tuning on real photos)*
- [x] W [ ] A  Document, ID card (front/back, orientation, sizes, glare) and Book modes
- [x] W [ ] A  Multi-page sessions, retake
- [ ] W [ ] A  Document gate, model choice, automatic selection, benchmark *(nothing yet: needs a new detection model and permissive training data)*
- [x] W [ ] A  Import up to 50 images
### Documents and pages
- [x] W [ ] A  Page grid, reorder, delete, add, split into documents, needs-review flag
- [x] W [ ] A  Full-screen preview with zoom and page actions
- [x] W [ ] A  Crop with four handles, detect, rotate, reset; non-destructive edits
- [x] W [ ] A  Ten filters, intensity and adjustments, compare, apply to all *(first versions; quality needs tuning on real photos)*
### Export and PDF tools
- [x] W [ ] A  Searchable, password, page numbers, size, margins, ID and book layouts, image ZIP, share *(Indic text is stored as ActualText: readers that ignore it, including PDF.js, will not find those words)*
- [x] W [ ] A  Reader, Merge, Split, Compress, Password (AES-256), Watermark, PDF to images, Sign
- [x] W [ ] A  Signatures and initials (draw, import), date / text / checkbox marks
### Text, search, QR
- [~] W [ ] A  On-device OCR, text and on-page views, edit, copy, image to text *(web: English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu, Spanish, French, German; checked on clean printed samples only; more languages and the Indra option to add)*
- [~] W [ ] A  Full-text search: phrases, exclusions, typo tolerance, suggestions, highlights, filters, recent searches, transliteration *(transliteration covers the nine Indic scripts above, with a simple letter-by-letter spelling)*
- [x] W [ ] A  QR/barcode scan, typed results, create, history *(live camera scanning not yet tried on a real device)*
### App
- [~] W [ ] A  Theme and pure black, helper settings, language, storage, clear data *(web: English and Hindi; Hindi wording not yet reviewed by a native speaker; 25 languages in the reference, so more to add)*
- [x] W [ ] A  Help, feedback, about, licenses, legal pages *(legal text is a draft to review; feedback has no destination address yet)*
- [~] W [ ] A  Onboarding, rating prompt, update checks *(onboarding done; rating prompt and update checks belong to the Android build)*
- [~] W [ ] A  Accessibility, tests *(web: axe-core scan passes on the screens in e2e/a11y.mjs, light, dark and black; file buttons reachable by keyboard; unit and browser tests. Not yet tried with a real screen reader)*
### Android only
- [ ] A  Six widgets, launcher shortcuts, open/share PDFs and images from other apps, GitHub and Play builds
### Also in the Scanly repo (confirm if wanted)
- [ ] Marketing website (separate checkout, not part of the app repo)
