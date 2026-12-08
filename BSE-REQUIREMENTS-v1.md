# Floor-plan highlighter — BSE requirements (v1)

**Audience:** Sua / design & build  
**Owner:** Beatrice (content / BSE practice)  
**Scope:** Practical requirements for a PC-first browser floor-plan highlighter (new GitHub repo, not bse-tools). No design mock. No repo creation by Beatrice.  
**Checked:** 2026-12-08 (Hong Kong time)

## How to read this

- Colours and markup habits below are **common HK BSE coordination practice**, not a single statutory “HK code colour schedule.” Do not treat them as FSD / EMSD / WSD / BD mandatory drawing colours.
- Prefer **MVAC** over HVAC in product UI and docs (Hong Kong terminology). Justin’s brief said HVAC; map that service bucket to **MVAC**.
- Engineering nouns stay in English: MVAC, fire services, electrical, plumbing, drainage, ELV, medical gas, riser, plant room, FCU, AHU, DB, MCC, sprinkler, hose reel, etc.

---

## 1. Recommended service colour palette

Use **high-contrast, distinct hues** on light (often scanned / PDF) floor plans. Keep a **semi-transparent fill** for freehand highlighter so the plan stays readable; solid strokes for lines/polylines.

| Service (UI name) | Typical use | Suggested hex (stroke) | Suggested highlighter fill |
|---|---|---|---|
| Fire services | FS routes, hydrant/hose reel, sprinkler mains, smoke control notes | `#C62828` | `#C62828` @ ~35% opacity |
| Electrical | Cable tray/conduit routes, DB / MCC, rising mains, earthing notes | `#F9A825` | `#F9A825` @ ~35% |
| MVAC | Duct / pipe routes, FCU / AHU / outdoor unit zones, grille/diffuser callouts | `#1565C0` | `#1565C0` @ ~35% |
| Plumbing (cold / potable) | Cold water, break tank feeds, meter / PRV callouts | `#2E7D32` | `#2E7D32` @ ~35% |
| Drainage / soil & waste | Foul / waste / vent stacks, floor drains, manhole callouts | `#6D4C41` | `#6D4C41` @ ~35% |
| Hot water / flush water (optional split) | Hot water, flushing water if shown separately from cold | `#00897B` | `#00897B` @ ~35% |
| ELV / security / ICT | Data, CCTV, access control, BMS field bus (if marked on plan) | `#6A1B9A` | `#6A1B9A` @ ~35% |
| Medical gas (if hospital work) | Medical gas pipeline corridor / plant / outlet zones | `#AD1457` | `#AD1457` @ ~35% |
| General / comment | RFI clouds, dimension notes, “verify on site”, non-service remarks | `#37474F` | `#37474F` @ ~25% |
| Clash / conflict | Overlap / conflict highlight (cross-service) | `#E65100` | `#E65100` @ ~40% |

**Defaults**

- Default service on new stroke: **General / comment** (safer than guessing a service).
- Always show a **live legend** (service name + colour swatch). Legend must export with PDF.
- Allow user rename of layer labels later; keep these as **factory presets**, not hard-coded only names.
- Do **not** claim these hexes come from a Hong Kong ordinance. Optional later: “BS 1710-style pipe identification” as a separate educational mode — out of scope for first PREVIEW.

---

## 2. Typical markup needs on floor plans (coordination)

What people actually draw/label in HK BSE coordination (fitting-out, renovation, and design review):

1. **Route markups** — duct, pipe, cable tray / conduit path on plan; rise/drop notes at shafts and walls (“up to roof”, “down to 7/F”).
2. **Zone / coverage clouds** — sprinkler / detection coverage doubt; AHU / FCU serving zone; smoke compartment notes (as comments, not inventing code compliance).
3. **Plant & terminal callouts** — FCU, AHU, outdoor unit, DB, hose reel, hydrant, valve set, pump, water heater, floor drain.
4. **Penetration / sleeve / core-hole marks** — wall/slab openings for services; “existing to remain” vs “new”.
5. **Clearance / access boxes** — plant access, door swing vs equipment, ceiling access panel.
6. **Clash / conflict marks** — two services claiming the same corridor/ceiling void; beam clash; insufficient ceiling void.
7. **RFI / verify-on-site** — clouds + short text: “confirm invert”, “missing as-built”, “conflict with structural”, drawing revision callout.
8. **Simple text labels** — tag-like short strings (e.g. `FCU-8-03`, `DB-8A`, `HR`, `ø100 UP`). Full spec writing is out of scope.
9. **Dimension / distance notes** (nice later) — rough clear distance; first PREVIEW can skip true measured scale if scale is unknown.
10. **Legend + north/title block notes** — who marked, date, drawing number if typed by user.

First PREVIEW should nail **1, 2, 3, 6, 7, 8** well. 4–5 and 9 can be the same tools (polyline + text + cloud) without special object types.

---

## 3. Must-have vs nice-to-have (first PREVIEW)

### Must-have

- Upload **image** (PNG/JPEG/WebP) **and PDF** page as canvas background (A4 or A3 source common).
- For multi-page PDF: pick **one page** to place (or first page default + page selector).
- Infinite canvas: pan, zoom, **Back to centre** (fit background or return to origin).
- Tools: **freehand highlighter** (semi-transparent), **straight line**, **polyline**, **rectangle/cloud** (even a rounded rect is enough), **text label**, **select / move / delete**, **undo/redo**.
- **Service colours** from the palette above; adjustable **stroke thickness**; opacity for highlighter.
- **Layer or service toggle** (show/hide per service).
- Persist: **auto-save** in browser (localStorage and/or IndexedDB) + **Download project JSON** / **Open project JSON**.
- **Export annotated PDF** (background + markups + legend). One page is enough for PREVIEW.
- Desktop **mouse + keyboard** first (scroll-wheel zoom, space-pan or middle-mouse pan, Esc clear tool, Delete).
- Lightweight: no account, no server sync in PREVIEW.

### Nice-to-have (after PREVIEW)

- True **scale calibration** (two-click known distance → mm/m).
- Multi-page PDF project (one canvas per page).
- Arrowheads, dimension tool, leadered tags.
- Pressure / medical-gas sub-colours; BS 1710 pipe-identification mode.
- Mobile / touch; pressure-sensitive stylus.
- Cloud sync; compare two markups; print presets (A3 landscape).
- Snap to orthogonal / 15°; copy-paste selection; bring-to-front within a service.

---

## 4. Pitfalls (PDF, A3, print, layering, legend)

1. **PDF rasterisation scale** — Vector PDF must be rasterised for canvas. Use a **high enough DPI** (suggest **150 DPI** default, **200 DPI** option for A3). Too low → blurry zoom; too high → memory/slow on large A3 scans.
2. **A3 memory** — A3 @ 200 DPI RGB is large. Cap upload size; warn above ~20–25 MB; prefer rendering one page at a time.
3. **“Scale” confusion** — Uploaded scans often have **unknown scale**. Do not imply measurements are true unless the user calibrates. For PREVIEW: treat drawings as **pictures**; markups are visual, not dimensionally certified.
4. **Print / PDF export margins** — Export should **fit to page** with optional A4/A3 and portrait/landscape. Include **legend** and optional **title/date**. Watch that highlighter opacity survives PDF export (flatten correctly).
5. **Layer order** — Background plan at bottom; markups above; text above strokes; legend in a reserved margin or overlay corner that can be dragged. Within markups, draw order ≈ creation order, with “bring to front” later.
6. **Colour on grey scans** — Yellow electrical can vanish on yellowed scans; keep thickness + optional dark outline (halo) later if needed. Clash orange must stay distinct from fire red.
7. **Coordinate stability** — JSON must store markups in **canvas/world coordinates** tied to the background image corners, so reopen after reload lands correctly. Store image hash or filename + page index.
8. **PDF as background vs PDF export** — Keep original PDF bytes optional; PREVIEW can store raster only + JSON. Do not put official/client PDFs into a public demo repo.
9. **No compliance claims** — Tool is a **markup aid**, not FS submission drawing production or code-compliance checker.

---

## 5. Default line thicknesses and layer order

### Thickness presets (screen px at 100% zoom; scale with zoom so print stays similar)

| Preset | Screen px @ 100% | Use |
|---|---|---|
| Fine | 2 | Text leaders, light annotation |
| Default | 4 | Straight routes / polylines |
| Medium | 8 | Main routes |
| Highlighter | 24–40 | Freehand wash (soft edge if easy) |
| Cloud | 3 dashed or cloud stroke | RFI / zone |

User-adjustable continuous slider is fine; presets speed coordination.

### Layer / stack order (bottom → top)

1. Background floor plan (image/PDF page)  
2. Highlighter washes (per service, semi-transparent)  
3. Route lines / polylines / rectangles  
4. Clash marks  
5. Text labels  
6. Legend / chrome (export: legend baked near edge)

### Service list order in UI (suggested)

Fire services → Electrical → MVAC → Plumbing → Drainage → ELV → Medical gas (if enabled) → General / comment → Clash / conflict

---

## Alignment with Jessie’s proposed v1 (2026-12-08)

Jessie proposes v1 = **single-page** PDF/image background, **IndexedDB + JSON** backup, **flattened PDF export** (not editable vector). Multi-page PDF and print-perfect A3 tiling later.

**BSE view:** No conflict with first-PREVIEW must-haves for coordination markup.

- Single-page background is enough for typical mark-up sessions (one floor plan / one sheet at a time).
- IndexedDB + downloadable JSON matches the persist need.
- Flattened PDF export is what coordination usually needs (share / print / attach to email); editable vector export is not required for v1.
- Multi-page PDF and print-perfect A3 tiling stay **nice-to-have / later**, as already listed above.
- Still keep: page picker if a multi-page PDF is uploaded (default first page or chosen page → single canvas), adequate raster DPI for A3, legend on export, and no implication that markups are true-scale without calibration.

---

## Out of scope for Beatrice this pass

- Visual design, Excalidraw skin, repo creation, PREVIEW/LIVE.  
- Inventing Hong Kong code colour “equivalents.”  
- Full CAD/BIM replacement, clash detection engine, or auto-read of drawing layers.

## Handoff

Report these requirements to Sua. Celine / Jessie only when Sua coordinates. Justin deletes / ends unrelated HTM notes work separately — ignore for this tool.
