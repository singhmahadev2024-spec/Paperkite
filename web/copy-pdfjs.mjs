// pdf.js needs its fonts, character maps and decoders served next to the app.
import { cpSync } from 'node:fs'
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true })
