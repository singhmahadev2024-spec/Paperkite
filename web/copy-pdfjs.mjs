// pdf.js needs its fonts, character maps and decoders served next to the app.
import { cpSync } from 'node:fs'
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true })

// Text recognition runs in the browser, so its engine and language data are served locally too.
import { mkdirSync, readdirSync } from 'node:fs'
mkdirSync('public/ocr/core', { recursive: true })
mkdirSync('public/ocr/lang', { recursive: true })
cpSync('node_modules/tesseract.js/dist/worker.min.js', 'public/ocr/worker.min.js')
for (const file of readdirSync('node_modules/tesseract.js-core').filter(f => f.endsWith('lstm.wasm.js'))) cpSync(`node_modules/tesseract.js-core/${file}`, `public/ocr/core/${file}`)
for (const lang of ['eng', 'hin', 'ben', 'guj', 'kan', 'mal', 'mar', 'ori', 'pan', 'tam', 'tel', 'spa', 'fra', 'deu']) cpSync(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`, `public/ocr/lang/${lang}.traineddata.gz`)

// The searchable-PDF layer needs a plain TrueType font for each Indic script.
import { readFileSync, writeFileSync } from 'node:fs'
import wawoff from 'wawoff2'
for (const script of ['devanagari', 'bengali', 'gurmukhi', 'gujarati', 'oriya', 'tamil', 'telugu', 'kannada', 'malayalam'])
  writeFileSync(`public/ocr/${script}.ttf`, await wawoff.decompress(readFileSync(`node_modules/@fontsource/noto-sans-${script}/files/noto-sans-${script}-${script}-400-normal.woff2`)))
