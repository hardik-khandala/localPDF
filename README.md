# LocalPDF

A minimal, fast, and **100% client-side** PDF and image utility suite built with Angular and Tailwind CSS. Every operation runs directly inside your browser—your files never leave your device.

**Live Demo:** [https://hardik-khandala.github.io/localPDF/](https://hardik-khandala.github.io/localPDF/)

## Features

- **Merge PDF** — Combine multiple PDFs into one with custom file ordering.
- **Split PDF** — Extract specific page ranges or split every page into individual PDFs (ZIP download).
- **Compress PDF** — Reduce PDF file size locally with Light, Medium, and Strong presets.
- **Image to PDF** — Convert JPG, PNG, and WebP images into a single PDF with size, orientation, and margin options.
- **PDF to Image** — Export PDF pages as JPG or PNG individually or as a ZIP archive.
- **Compress Image** — Resize and compress JPG, PNG, and WebP images using HTML5 Canvas with live size comparison.

## Privacy First

- No backend server
- No API calls or file uploads
- Works offline once loaded (including a local PDF.js worker)

## Tech Stack

- **Framework:** Angular (Standalone Components, Signals, Lazy-Loaded Routes)
- **Styling:** Tailwind CSS
- **PDF & File Processing:** `pdf-lib`, `pdfjs-dist`, `jszip`, HTML5 Canvas API
- **Icons:** `@lucide/angular`
- **Deployment:** GitHub Pages via GitHub Actions

## Local Development

```bash
# Clone the repository
git clone [https://github.com/hardik-khandala/localPDF.git](https://github.com/hardik-khandala/localPDF.git)
cd localPDF

# Install dependencies
npm install

# Run the dev server
ng serve