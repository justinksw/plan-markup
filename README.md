# plan-markup

**PREVIEW — not LIVE.**

Browser floor-plan highlighter for building-services coordination markup. Upload an image or one PDF page, mark routes, name the legend yourself, and export a flattened PDF with that legend.

This branch is a preview. It is not the live site.

Markup aid — not CAD, not a compliance checker. Service colours are common coordination practice, not statutory HK code colours. Uploaded plans are pictures: marks are visual, and scale is unknown.

## Run locally

PDF rendering uses a worker, so open the site over HTTP (not `file://`).

```bash
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080/`.

GitHub Pages can publish this branch from `/` (`.nojekyll` is included). Publishing it does not make the product LIVE.

## What you can do

- **Upload** a PNG, JPEG, WebP, or PDF. A multi-page PDF opens the **Page** picker; one page sits on the canvas.
- Tools: Select, Pan, Highlighter (default), Line, Polyline, Rect / Cloud, Text.
- Ten starting macaron colour swatches, with no preset names. Name a row yourself, or change its colour with the picker or a hex code. Eyes still show or hide a row. The ninth swatch is selected at the start.
- Tools include an irregular **Polygon** (click vertices; close on the first point, double-click, or Enter).
- Thickness presets, plus a number for stroke width and a number for text size.
- Pan (Space+drag, middle mouse, or the Pan tool), scroll to zoom, **Back to centre**.
- Undo / redo (Ctrl+Z, Ctrl+Shift+Z, or Ctrl+Y).
- Auto-save in **IndexedDB**. **Download JSON** / **Open JSON** for a portable copy (vector marks in world coordinates tied to the background’s top-left, plus the current page image).
- **Export PDF** — A4 or A3 landscape, fit to page, legend included.
- **⋯** holds **Clear canvas** and **Remove background**.

## Samples

- `samples/synthetic-floorplan.png` — fictional sheet, not a real site.
- `samples/two-page-sample.pdf` — two pages for the page picker. Upload it and choose Page 2. The sheets are labelled SAMPLE SHEET 1 and SAMPLE SHEET 2.

Regenerate with `python3 scripts/make-sample-plan.py` and `node scripts/make-sample-pdf.mjs`.

## Docs

- `briefs/brief-v1.md` — design brief
- `BSE-REQUIREMENTS-v1.md` — service colours and markup requirements

## Third-party code

- PDF.js 3.11.174 (Apache-2.0) in `vendor/pdf.min.js` and `vendor/pdf.worker.min.js`
- pdf-lib 1.17.1 (MIT) in `vendor/pdf-lib.min.js`
