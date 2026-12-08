# Unicode Hindi → DevLys 010 & Times New Roman (Local-First Web App)

A local-first, offline-capable web application for converting Unicode Devanagari Hindi and English text into **DevLys 010 / Kruti Dev 010** + **Times New Roman** formatted documents ready for Microsoft Word, `.doc` export, or PDF printing.

## Features
- **100% Local-First & Offline**: All dependencies (`mammoth`, `pdfjs-dist`, and its PDF worker) are bundled locally—no external CDNs required.
- **Unicode ↔ DevLys / Kruti Dev**: Converts Devanagari runs (matras, half-consonants, conjuncts, reph, nukta, custom word overrides) while keeping English in Times New Roman / Calibri / Arial / Cambria.
- **DevLys PDF Auto-Detection**: Detects legacy DevLys text when importing PDFs or pasting.
- **Typing Modes**: Auto, Direct DevLys (`Ctrl+D`), Phonetic Hindi (`Ctrl+G`), and English.
- **Official Letterpad & Templates**: Built-in templates (Office Order, Official Letter, Circular, Meeting Notice, Memo), customizable Letterpad (logo, header, footer, क्रमांक/दिनांक), and local draft history stored in `localStorage`.
- **MS Word Export**: `Copy for MS Word (Keep Formatting)` with `mso-*` font families, `.doc` download, and Print/PDF.

## Project Structure
- [index.html](index.html) — Application HTML shell & PWA manifest link
- [src/main.js](src/main.js) — UI wiring, editor, clipboard/export, and Service Worker registration
- [src/core/devlys-converter.js](src/core/devlys-converter.js) — Unicode Devanagari → DevLys 010 engine & DevLys detector
- [src/core/parser.js](src/core/parser.js) — Markdown/HTML parsers, Word HTML renderer, and PDF line reflow
- [src/core/phonetic.js](src/core/phonetic.js) — Roman-to-Devanagari phonetic typing engine
- [src/core/importers.js](src/core/importers.js) — Offline `.docx` (`mammoth`) and `.pdf` (`pdfjs-dist`) importers
- [src/core/storage.js](src/core/storage.js) — `localStorage` persistence for Letterpad profiles and drafts
- [src/core/templates.js](src/core/templates.js) — Built-in official letter templates, snippets, and dummy sample
- [src/styles/main.css](src/styles/main.css) — Application & print styles
- [public/sw.js](public/sw.js) & [public/manifest.webmanifest](public/manifest.webmanifest) — Offline PWA support

## Running Locally
```bash
npm install
npm run dev
```

## Production Build & Local Preview
```bash
npm run build
npm run preview
```
