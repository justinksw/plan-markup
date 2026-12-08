# plan-markup — Design brief v1

**Designer:** Celine · **Coordinator:** Sua · **BSE colour / markup:** Beatrice (`BSE-REQUIREMENTS-v1.md`) · **Tech defaults:** Jessie (proposal, now Justin-locked via Sua) · **Builder (later):** Jessie  
**Status:** Justin own words via Sua — 「この方針で進めて」. Direction-v1 + recommended defaults **locked**. **Not** LIVE ok. **Not** a repo yet.  
**Product / planned repo:** **plan-markup** · `justinksw/plan-markup` (Justin named 2026-12-08; repo **not** created yet)  
**Date:** 2026-12-08 (HKT)  
**Skills:** design-build-handoff (brief + acceptance). Not study-notes / HTML→PDF notes.  
**Related:** `briefs/direction-v1.md` · `BSE-REQUIREMENTS-v1.md` · mock `mocks-v1/`

---

## 1. Goal

A **lightweight browser tool** for marking building-services routes on a floor-plan background (image or single PDF page). Feel **Excalidraw-adjacent** for canvas fluency (pan, zoom, freehand, lines), but purpose-built for **floor-plan service routing** — not a general whiteboard, and **not** Excalidraw branding, logo, or copycat chrome.

**v1 product surface:** **PC desktop first** (mouse + keyboard). Tablet / mobile later; do **not** block PC shipping on phone layouts. Phone widths 320–430 are **out of v1 product acceptance** (optional “must not totally break if narrow” only).

**Lightweight preference:** single HTML page or a minimal static file set. Auto-save in the browser (IndexedDB); JSON download / reopen; export a **flattened** annotated PDF with legend.

---

## 2. Audience and honesty

**Who.** Building-services / site people marking routes on a scanned or PDF floor plan (Fire, Electrical, MVAC, Plumbing, Drainage, Hot/flush, ELV, Medical gas, General comments, Clash).

**Honesty (must stay visible in product thinking):**
- Tool is a **markup aid**, not CAD, not clash-detection engine, not FS submission drawings, **not** a compliance checker.
- Colours are **common HK BSE coordination practice** (Beatrice), **not** a statutory “HK code colour schedule”. Do **not** claim FSD / EMSD / WSD / BD drawing colours; do not invent HK code equivalents.
- Uploaded scans often have **unknown scale** — no true-measure implication without later calibration.
- Engineering nouns stay English: **MVAC** (not HVAC), FCU, AHU, DB, hose reel, etc.
- Designer mocks carry a **MOCKUP** badge. Product PREVIEW (when Jessie builds) uses the usual PREVIEW badge — Celine does **not** start PREVIEW/LIVE.

---

## 3. Locked decisions (Justin via Sua, 2026-12-08)

| # | Lock |
|---|---|
| 1 | Multi-page PDF → **page picker**; **one page** on the canvas |
| 2 | **Text** + **select / move / delete** + **undo / redo** in v1 |
| 3 | **Back to centre** on the **left rail** |
| 4 | Export **flattened PDF + legend**; **fit page**; **A4/A3 option if cheap** |
| 5 | Default tool **Highlighter**; default colour **General** |
| 6 | Service names / colours = Beatrice `BSE-REQUIREMENTS-v1.md` (**MVAC** not HVAC) |
| 7 | **Clear canvas / Remove background** in a **secondary menu** (⋯ / File), **not** cluttering the top bar |
| 8 | Jessie tech: **IndexedDB** + JSON; single-page background; **vector** marks; **flattened** PDF export |
| 9 | App / repo name: **plan-markup** (`justinksw/plan-markup`) — name locked; **repo not created** |

Also locked by direction-v1 + Justin yes: infinite canvas, pan/zoom, Upload image+PDF, Download/Open JSON, live legend that exports with PDF, thickness presets, show/hide per service.

---

## 4. Information architecture (PC chrome)

One screen. No multi-page app shell.

### 4.1 Top bar (file + history)

- **Product title:** **plan-markup** (no “working title” suffix)
- **Upload** (primary)
- **Page ▾** — visible when uploaded PDF has >1 page; chooses which single page sits on the canvas
- **Open JSON** · **Download JSON** · **Export PDF**
- **Undo** · **Redo** (icons + tooltips; also Ctrl+Z / Ctrl+Shift+Z)
- Quiet status: **Saved · IndexedDB**
- **⋯ secondary menu** (top-bar end or next to title): **Clear canvas**, **Remove background** — destructive actions stay out of the main strip

### 4.2 Left rail (tools + appearance)

**Tools** (top → bottom):  
Select · Pan · **Highlighter** (default selected on load) · Line · Polyline · Rect / Cloud · Text

**Services** (UI order, short label on rail + full name in legend):

| Order | UI name | Short | Stroke hex | Highlighter opacity |
|---|---|---|---|---|
| 1 | Fire services | Fire | `#C62828` | ~35% |
| 2 | Electrical | Elec | `#F9A825` | ~35% |
| 3 | MVAC | MVAC | `#1565C0` | ~35% |
| 4 | Plumbing (cold / potable) | Plumb | `#2E7D32` | ~35% |
| 5 | Drainage / soil & waste | Drain | `#6D4C41` | ~35% |
| 6 | Hot water / flush water | Hot | `#00897B` | ~35% |
| 7 | ELV / security / ICT | ELV | `#6A1B9A` | ~35% |
| 8 | Medical gas | Med gas | `#AD1457` | ~35% |
| 9 | General / comment | Gen | `#37474F` | ~25% |
| 10 | Clash / conflict | Clash | `#E65100` | ~40% |

- Each row: **swatch + short label + eye toggle** (show/hide that service). Colour is **not** the only cue — label always present.
- **Default active colour for new strokes: General** (Gen selected).
- Factory presets; rename later is out of v1 chrome polish but data model may allow later.

**Thickness presets** (screen px @ 100% zoom; scale with zoom):

| Preset | px | Use |
|---|---|---|
| Fine | 2 | Light annotation / leaders |
| Default | 4 | Straight routes / polylines |
| Medium | 8 | Main routes |
| Highlighter | 24–40 | Freehand wash (default when Highlighter tool active) |
| Cloud | ~3 dashed / cloud stroke | Handled by Rect / Cloud tool |

**Back to centre** — pinned button at **bottom of left rail** (always findable).

### 4.3 Canvas

- Infinite; plan centred on upload; Back to centre returns to that frame (fit background / origin).
- Fake / real plan readable under translucent washes.
- **Live legend** box (canvas corner): full service names + swatches; **must export with PDF**.
- Stack (bottom → top): plan → highlighter washes → routes / polylines / rects → clash → text → legend / chrome.

### 4.4 Status strip (bottom)

Zoom % · Space+drag pan · Scroll zoom · Esc cancel · Ctrl+Z undo · PC desktop note.

### 4.5 Tool behaviour (for Jessie later)

| Tool | PC primary |
|---|---|
| Select | Click mark; drag moves; Delete / Backspace removes |
| Pan | Tool + Space+drag / middle-mouse always |
| Highlighter | Freehand translucent wash in active service colour |
| Line | Click–click; Shift constrains if easy |
| Polyline | Click vertices; double-click / Enter finish; Esc cancels |
| Rect / Cloud | Drag rect or cloud (~3 px) for zones / RFI |
| Text | Click place short tag (e.g. `FCU-8-03`); Enter commits |
| Undo / Redo | Top bar + keyboard |

---

## 5. Visual direction

- **Feel:** calm technical tool; dense enough for desktop work; not a consumer doodle app.
- **Excalidraw-adjacent verbs**; **do not** copy Excalidraw name, logo, palette ornaments, or brand chrome.
- **Chrome greys:** panel `#F4F3F0` / `#FAF9F6`, ink `#1C1B18`, muted `#5C5852`, line `#D4D1C9`, active-tool accent `#2A3F36` / fill `#E4EBE7`.
- **Type:** system UI sans; English chrome labels.
- **Plan readability:** highlighter washes translucent (~25–40%); yellow Electrical may fade on yellowed scans — optional dark halo later (out of v1 must).
- **MOCKUP badge** on designer mocks only (orange corner chip).

---

## 6. Persist / export (Jessie defaults — locked)

| Item | v1 |
|---|---|
| Auto-save | **IndexedDB** (not localStorage for big plans); quiet “Saved · IndexedDB” |
| Portable | Download / Open **JSON** (vector marks + background ref / page index) |
| Background | **Single page** image or chosen PDF page |
| Marks | **Vector** annotation layer (editable) |
| Export | **Flattened** visual PDF (plan + marks + legend); fit page; A4/A3 option if cheap |
| Stretch later | Editable/vector PDF; tiling / multi-res A3; ultra-high single-bitmap zoom **not** promised |

Rasterisation guidance from Beatrice (for Jessie): ~150 DPI default, ~200 DPI option for A3; warn on huge uploads — design does not invent new numbers beyond pointing Jessie at Beatrice §4.

---

## 7. Out of scope (v1)

- Creating the GitHub repo · contacting Jessie to build · PREVIEW / LIVE from Celine  
- Tablet / mobile layouts · stylus pressure · iPhone WebKit as **product** acceptance gate  
- CAD/BIM import · true scale calibration · arrows / dimensions · multi-page project (one canvas per page) · A3 tiling / multi-res · cloud sync  
- BS 1710 pipe-identification mode  
- Compliance claims or invented statutory HK code colours  
- Impersonating any vendor brand (including Excalidraw)

---

## 8. Mock pack (this version)

| Path | What |
|---|---|
| `mocks-v1/index.html` | Colour-locked PC shell + fake plan + Beatrice-coloured marks + live legend |
| `mocks-v1/styles.css` | Shared chrome / palette |
| `mocks-v1/shots/` | `pc-1280.png`, `legend-detail.png`, `secondary-menu.png` |
| `/tmp/fph-v1-send/` | Compressed JPEGs for Sua send |

Static high-fidelity mock — **drawing engine not required**. Shows Highlighter selected, General as default colour, Undo/Redo, Upload, Open/Download JSON, Export PDF, Page picker, left rail + eye toggles, thickness, Back to centre, ⋯ menu with Clear canvas / Remove background.

---

## 9. Acceptance list (measurable, non-contradictory)

**Product acceptance for v1 is PC-first — not phone-first.**

### Chrome & IA
- [ ] Top bar shows **plan-markup**, Upload, Page picker, Open JSON, Download JSON, Export PDF, Undo, Redo, Saved · IndexedDB, and ⋯ secondary menu
- [ ] ⋯ menu contains **Clear canvas** and **Remove background** (not as always-visible top-bar buttons)
- [ ] Left rail: Select, Pan, Highlighter, Line, Polyline, Rect/Cloud, Text
- [ ] Highlighter is the **default selected tool** in the mock / on first load
- [ ] Service list in order Fire → Elec → MVAC → Plumb → Drain → Hot → ELV → Med gas → Gen → Clash
- [ ] Each service row has **swatch + short label + eye**; Gen is the **default active colour**
- [ ] Thickness presets Fine / Default / Medium / Highlighter visible; Highlighter thickness indicated when Highlighter tool active
- [ ] **Back to centre** visible at bottom of left rail
- [ ] Live legend shows full service names + colours and is noted as **exports with PDF**
- [ ] MOCKUP badge present on designer mock only

### Colour & honesty
- [ ] All ten Beatrice hexes match `BSE-REQUIREMENTS-v1.md` exactly
- [ ] Highlighter washes read as ~25–40% opacity (General ~25%, Clash ~40%, others ~35%)
- [ ] UI name **MVAC** (never HVAC in chrome)
- [ ] Footer or legend note: coordination practice / markup aid — not statutory HK code colours / not CAD

### PC layout
- [ ] Layout designed for **≈1280×800** (also check **1440** width if shot)
- [ ] Mouse + keyboard affordances shown in status strip
- [ ] Swatches remain distinguishable on a light plan background; labels present (not colour-only)
- [ ] Contrast: ink on panel readable; active tool clearly marked
- [ ] Narrow / phone layouts **not** required for v1 pass; mock may simply avoid total horizontal break if resized

### Process
- [ ] **Jessie HOLD** until Justin visual OK of this mock via Sua
- [ ] No repo created by Celine; no PREVIEW/LIVE from Celine
- [ ] direction-v1 and direction-v1-pre-beatrice left intact

### Self-check for contradictions
- Phone 320–430 / iPhone WebKit are **not** v1 product gates (direction said PC-first; Justin locked PC defaults) — listed only as later / optional.
- Default tool Highlighter **and** default colour General — both locked; mock must show both.
- Clear/Remove stay in secondary menu — not duplicated as primary top-bar actions.

---

## 10. Handoff

1. Celine delivers brief-v1 + `mocks-v1/` + shots + `NOTES-for-team-v1.md` to **Sua**.  
2. Sua presents mock to Justin for **visual OK**.  
3. **Jessie HOLD** — build only after Justin visual OK via Sua.  
4. After visual OK: Jessie may create repo / PREVIEW per pages-preview-live when that phase starts — out of this pack.

**Celine does not create the repo, does not contact Jessie to build, does not start PREVIEW/LIVE.**

---

## 11. Still open

1. Minor polish after Justin visual punch list (if any).  
2. Repo creation / Jessie build — only after Justin visual OK via Sua (**HOLD**).
