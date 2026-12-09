# plan-markup preview — PC proof

Chromium (Google Chrome headless) at 1280×800 and 1440×800. Script: `proof/smoke.mjs`. Result: **SMOKE OK**. No page errors. This is a **PREVIEW**, not LIVE. Phone widths were not treated as a pass gate.

## First load (1280×800)

`pc-1280-first-load.png`

- Title **plan-markup**, badge text **Preview** (not MOCKUP)
- Tool **Highlighter** selected, thickness **HL**, service **Gen** selected
- Top bar: Upload, Page 1 ▾, Open JSON, Download JSON, Export PDF, Undo, Redo, **Saved · IndexedDB**, ⋯
- ⋯ is closed on load. Open shot: `secondary-menu.png` — **Clear canvas…** and **Remove background…** only there
- Left rail order: Select, Pan, Highlighter, Line, Polyline, Rect / Cloud, Text
- Services: Fire → Elec → MVAC → Plumb → Drain → Hot → ELV → Med gas → Gen → Clash, each with swatch, short label, and eye
- Swatch computed colours match the Beatrice hexes (`#C62828`, `#F9A825`, `#1565C0`, `#2E7D32`, `#6D4C41`, `#00897B`, `#6A1B9A`, `#AD1457`, `#37474F`, `#E65100`)
- Highlighter alphas used when drawing: General 0.25, Clash 0.40, the other eight 0.35
- **Back to centre** sits at the bottom of the left rail
- Legend names every service and says it exports with the PDF; coordination practice, not statutory HK code colours; markup aid, not CAD
- Status strip: zoom, Space+drag pan, scroll zoom, Esc, Ctrl+Z, and **PC desktop · markup aid, not CAD**
- Service label is **MVAC**. The rail note repeats the mock line “MVAC not HVAC.”

`pc-1440-first-load.png` is the same chrome at 1440×800.

## Drawing, undo, eye, JSON, IndexedDB

Sample background: `samples/synthetic-floorplan.png` (fictional sheet, not a real site).

1. Highlighter wash in **General**, straight **Line** in **MVAC**, text label `verify on site` in **General**. `after-draw.png`
2. Ctrl+Z removes the text. Ctrl+Shift+Z brings it back; Ctrl+Z removes it again. `after-undo.png` (highlighter + line remain)
3. Fire eye hides that service (slashed eye, dim legend row). Marks in other services stay. `eye-hidden.png`
4. Download JSON: `format: plan-markup`, version 1, two marks in world coordinates, `visibility.fire: false`, embedded page image. Summary: `roundtrip.json`
5. Clear canvas (confirm) removes marks and keeps the plan. Open JSON restores the two marks and the hidden Fire eye. `reopened-json.png`
6. Reload restores the same project from IndexedDB (2 marks, Fire hidden, image background).

## PDF export

- **A4 landscape**, fit to page, legend included. `export-a4.pdf`, render `export-a4-render.png`
- Extracted text includes LEGEND, Fire services, MVAC, “not statutory HK code”, “Markup aid”
- Fire is listed as hidden on that export, matching the eye toggle. The General wash and MVAC line are on the sheet
- **A3 landscape** uses the same export. `export-a3.pdf` page box is 1190.55 × 841.89 pt and the text says “A3 landscape” plus the legend

## PDF page picker

`samples/two-page-sample.pdf` (or any other 2-page PDF: Upload, then Page).

- Page menu: “2 pages — one page on the canvas”, Page 1 and Page 2. `page-picker.png` shows sheet 1 (blue band, PLANT / CORRIDOR / OFFICE)
- Page 2 replaces the canvas with one page. `pdf-page-2.png` shows the green band, SAMPLE SHEET 2, RISER / CORRIDOR B / STORE
- Raster target is 150 DPI, capped with a warning on very large pages

Also exercised on that page: polyline (Enter to finish), rect/cloud drag, select, move, Delete. `after-extra-tools.png` (rect removed, polyline kept).

## How to re-run

```bash
python3 -m http.server 8765
PUPPETEER_PATH=/path/to/puppeteer-core BASE=http://127.0.0.1:8765 node proof/smoke.mjs
```

Needs system Chrome and `puppeteer-core`. PDF.js needs HTTP, not `file://`.

## Follow-up — editable legend and sizes (2026-12-09)

Colours are no longer locked to a service. The same ten rows are the starting legend. The active row’s name and colour can be changed; stroke width and text size can be typed. Presets stay as shortcuts. `proof/legend-smoke.mjs` passed in Chromium at 1280×800.

1. `custom-first-load.png` — Highlighter, General, Preview badge, the ten default names and hexes. Stroke 32, text 15, colour `#37474F`.
2. `custom-edited.png` — Fire renamed to **Hose reel**. Colour set with the picker, then with typed hex `#112233` (an invalid hex was rejected and the previous colour kept). Rail label and on-canvas legend both show the new name and colour. Other rows stay on the defaults.
3. `custom-sizes.png` — Stroke **18** and text size **32** draw a thicker line and a larger “BIG” label in that colour. Fine preset still sets stroke to 2.
4. `custom-reloaded.png` — after reload, IndexedDB kept the name, `#112233`, stroke 18, text 32, and the marks. Download/Open JSON kept them too. A JSON file from before this change (no `legend` field) opens back on the ten defaults.
5. `custom-legend-pdf.png` (file `custom-legend-a4.pdf`) — flattened A4 legend says **Hose reel** in the new colour, with the thick line and BIG label. Honesty line is still there.

## Follow-up — macaron colours, unnamed legend, polygon (2026-12-09)

`proof/macaron-smoke.mjs` passed in Chromium at 1280×800.

1. `macaron-first-load.png` — heading **COLOURS**, ten macaron swatches, no factory service names on the rail or in the legend, Name empty, ninth swatch selected. The two removed sentences are gone. Legend footer is **Exports with PDF.** Bottom bar still says **PC desktop · markup aid, not CAD**. Preview badge is on.
2. `macaron-polygon.png` — irregular polygon closed by clicking the first vertex, outline in the current colour, light fill about 30%. `macaron-polygon-pdf.png` is the same shape in the flattened A4 export.
3. `macaron-migrated.png` — a saved session that still had factory names and Beatrice hexes. Factory names are cleared and those colours are the macaron swatches for the same slots. A user name (**Hose reel**) and a user colour (`#112233`) are kept.

## Follow-up — hide the legend (2026-12-09)

`proof/legend-hide-smoke.mjs` passed in Chromium at 1280×800.

1. `legend-shown.png` — bottom bar has zoom and shortcut hints only. The right-side “PC desktop · markup aid, not CAD” line is gone. The legend panel is visible, with **Hide** beside the heading, and **Exports with PDF.** under the swatches. Preview badge is on.
2. `legend-hidden.png` — the panel is gone and a small **Legend** button sits in the same bottom-right corner.
3. `legend-hidden-after-reload.png` — after reload, IndexedDB still has the panel hidden. `legend-shown-again.png` — **Legend** brings the panel back.
4. `legend-hidden-export.png` — PDF exported while the on-screen panel was hidden. The sheet still has the legend and the footer “Markup aid, not CAD, not a compliance checker. Visual marks, not true-scale.”
