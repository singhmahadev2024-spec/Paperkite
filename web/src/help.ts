export type Topic = { id: string; group: string; title: string; body: string[] }
const t = (group: string, id: string, title: string, ...body: string[]): Topic => ({ group, id, title, body })

export const TOPICS: Topic[] = [
  t('Getting started', 'first-scan', 'Make your first scan', 'Tap Scan and allow the camera.', 'Put the page on a darker surface. Hold still when the outline appears and Paperkite captures it.', 'Add more pages if you like, then tap Done.'),
  t('Getting started', 'import', 'Import photos', 'Tap Import images on Home. You can pick up to 50 at once.', 'JPEG and PNG work everywhere. Other formats depend on your browser.'),
  t('Scanning', 'auto', 'Auto capture', 'With Auto on, holding the page still for about a second and a half takes the picture.', 'To capture the next page, lift or turn the page. Turn Auto off to capture only with the button.'),
  t('Scanning', 'id', 'ID cards', 'Choose ID card, pick the card size, then capture the front and the back.', 'When you export, both sides can go on one A4 sheet at real size.'),
  t('Scanning', 'book', 'Books', 'Choose Book and fit both facing pages in the frame. One capture becomes two pages, cut down the middle.', 'Fix either side with Crop if the gutter is off centre.'),
  t('Scanning', 'quality', 'Get sharper scans', 'Use even light and avoid your own shadow.', 'Hold the device parallel to the page. Tilt glossy cards slightly to move glare away.'),
  t('Scanning', 'camera', 'Camera does not open', 'Allow camera access for this site in your browser settings.', 'The camera works only on a secure (https) address or on localhost.'),
  t('Pages', 'crop', 'Crop and rotate', 'Open a page and tap Crop. Drag the four corners, or tap Detect edges.', 'The original photo is kept, so you can crop again at any time.'),
  t('Pages', 'filters', 'Filters and adjustments', 'Pick a look under the page. Open Adjust for intensity, brightness, contrast, saturation and sharpness.', 'Hold to compare shows the page without adjustments.'),
  t('Pages', 'arrange', 'Reorder, split and add pages', 'Drag pages in a document, or use the arrows.', 'Split makes several documents from one. Add pages or Scan pages extends it.'),
  t('Organising', 'folders', 'Folders and tags', 'Make folders from Home and move a document with its Folder menu.', 'Add tags from a document, then filter Home by them.'),
  t('Organising', 'names', 'Names and templates', 'Set the default name in Settings using placeholders such as {date} or {n}.', 'Rename can suggest a name from the heading on the page.'),
  t('Organising', 'trash', 'Recover deleted documents', 'Open Settings, then Recently deleted. Documents stay there for 30 days.'),
  t('Search and text', 'search', 'Search', 'Search looks at names, tags and the words on your pages.', 'Use "quotes" for an exact phrase and -word to leave a word out.'),
  t('Search and text', 'text', 'Copy text from a page', 'Open a page and tap Text. You can copy, share or correct it.', 'Choose your page languages in Settings. English, nine Indian languages, Spanish, French and German are available.'),
  t('PDF', 'export', 'Export a PDF', 'Open a document and tap Export PDF. Choose size, orientation, margins and page numbers.', 'Searchable text lets PDF readers find and copy words. Recognition can be wrong, so check important figures.'),
  t('PDF', 'tools', 'PDF tools', 'Tools can read, merge, split, compress, watermark, convert to images and sign PDFs.', 'Results are new copies. Your original is not changed.'),
  t('PDF', 'password', 'Password protection', 'Add a password in Tools, Password, or when exporting. Paperkite uses AES-256.', 'A forgotten password cannot be recovered.'),
  t('PDF', 'compress', 'Compression', 'Compress saves pages as pictures to reduce size. Text in that copy cannot be selected.'),
  t('PDF', 'sign', 'Sign documents', 'Draw or import a signature under My signatures, then use Sign on a PDF or a scanned page.', 'This places an image of your signature. It is not a certificate-based digital signature.'),
  t('QR codes', 'qr-scan', 'Scan codes', 'Tools, QR & barcode reads codes from the camera or a photo.', 'Check the address or payee before opening a link or paying.'),
  t('QR codes', 'qr-make', 'Create codes', 'Make codes for links, text, Wi-Fi, UPI and contacts, then save or share the image.'),
  t('Privacy and storage', 'offline', 'Where your files are', 'Everything stays in this browser on this device. Nothing is uploaded.', 'Clearing site data removes your documents, so export the ones you need to keep.'),
  t('Privacy and storage', 'space', 'Storage is full', 'Delete documents, then remove them from Recently deleted. Settings shows how much space is used.'),
]

export const PRIVACY = [
  'Paperkite processes your photos, documents, text and codes on your device. It has no accounts, adverts or analytics, and it does not send your files anywhere.',
  'Data is kept in this browser until you delete it or clear site data. The camera is used only while a scanning screen is open.',
  'Sharing a file or opening a link hands it to the app or site you choose, under their terms. The server that hosts this page may log ordinary web requests.',
]
export const TERMS = [
  'Paperkite is free software under the Apache License 2.0 and is provided as is, without warranty.',
  'Keep your own copies of important documents. Check recognised text, detected edges and exported files before relying on them.',
  'You are responsible for having the right to scan and share what you scan.',
]
export const LICENSES = [
  ['React', 'MIT'], ['@cantoo/pdf-lib', 'MIT'], ['PDF.js', 'Apache-2.0'], ['fflate', 'MIT'], ['fontkit', 'MIT'],
  ['Tesseract.js and Tesseract language data', 'Apache-2.0'], ['zxing-wasm (includes ZXing-C++)', 'MIT and Apache-2.0'], ['Noto Sans fonts for nine Indian scripts', 'SIL Open Font License 1.1'],
] as const
