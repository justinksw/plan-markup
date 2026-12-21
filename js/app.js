/* plan-markup preview
   Marks live in world pixels. The origin is the top-left of the floor-plan
   background. The camera maps world → screen with pan and zoom so a reopened
   JSON lands on the same corners of the plan. */

(function () {
  "use strict";

  var MACARON = ["#F4B3C2", "#F6B8A8", "#F8CFA0", "#F3E3A1", "#C5E0A5", "#A8DCC8", "#A5D5DC", "#A9CBE8", "#B9BEEA", "#D4B8E4"];
  var FACTORY_HEX = {
    "#C62828": 1, "#F9A825": 1, "#1565C0": 1, "#2E7D32": 1, "#6D4C41": 1,
    "#00897B": 1, "#6A1B9A": 1, "#AD1457": 1, "#37474F": 1, "#E65100": 1
  };
  var FACTORY_NAMES = {
    "Fire": 1, "Elec": 1, "MVAC": 1, "Plumb": 1, "Drain": 1, "Hot": 1, "ELV": 1,
    "Med gas": 1, "Gen": 1, "Clash": 1,
    "Fire services": 1, "Electrical": 1, "Plumbing": 1, "Drainage": 1,
    "Hot / flush": 1, "ELV / ICT": 1, "Medical gas": 1,
    "General / comment": 1, "Clash / conflict": 1,
    "Plumbing (cold / potable)": 1, "Drainage / soil & waste": 1,
    "Hot water / flush water": 1, "ELV / security / ICT": 1
  };
  var DEFAULT_ENTRIES = [
    { id: "fire", hex: MACARON[0] },
    { id: "elec", hex: MACARON[1] },
    { id: "mvac", hex: MACARON[2] },
    { id: "plumb", hex: MACARON[3] },
    { id: "drain", hex: MACARON[4] },
    { id: "hot", hex: MACARON[5] },
    { id: "elv", hex: MACARON[6] },
    { id: "med", hex: MACARON[7] },
    { id: "gen", hex: MACARON[8] },
    { id: "clash", hex: MACARON[9] }
  ];

  var THICK = { fine: 2, def: 4, med: 8, hi: 32 };
  var TOOLS = ["select", "pan", "highlighter", "line", "polyline", "polygon", "rect", "text"];
  var WEIGHTS = ["fine", "def", "med", "hi"];
  var JSON_PDF_LIMIT = 6000000;

  var $ = function (id) { return document.getElementById(id); };
  var stage = $("stage");
  var surface = $("surface");
  var ctx = surface.getContext("2d");
  var measureCtx = document.createElement("canvas").getContext("2d");
  var textInput = $("textInput");
  var saveStatus = $("saveStatus");
  var zoomLabel = $("zoomLabel");
  var hintLabel = $("hintLabel");
  var emptyHint = $("emptyHint");
  var emptyBlock = $("emptyBlock");
  var appEl = $("app");
  var toolStrip = $("toolStrip");
  var styleRail = $("styleRail");
  var moreSaveStatus = $("moreSaveStatus");
  var moreSaveStatusMedium = $("moreSaveStatusMedium");
  var compactMq = window.matchMedia("(max-width: 599px)");
  var toastEl = $("toast");
  var pageMenu = $("pageMenu");
  var exportMenu = $("exportMenu");
  var moreMenu = $("moreMenu");

  var state = {
    tool: "highlighter",
    service: "gen",
    weight: "hi",
    strokeWidth: 32,
    textSize: 15,
    opacity: 1,
    legendHidden: typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 599px)").matches,
    entries: cloneEntries(),
    visibility: defaultVisibility(),
    marks: [],
    selectedId: null,
    bg: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    viewW: 0,
    viewH: 0,
    dpr: 1
  };

  var bgImage = null;
  var pdfStore = new Map();
  var pdfSeq = 1;
  var livePdf = null;
  var pageToken = 0;
  var past = [];
  var future = [];
  var histChain = Promise.resolve();
  var db = null;
  var saveTimer = null;
  var saveChain = Promise.resolve();
  var toastTimer = null;
  var pointer = null;
  var draft = null;
  var textAt = null;
  var spaceDown = false;
  var idSeq = 1;

  function cloneEntries() {
    return DEFAULT_ENTRIES.map(function (s) {
      return { id: s.id, short: "", name: "", hex: s.hex, hi: 0.75 };
    });
  }

  function entryIndex(id) {
    for (var i = 0; i < DEFAULT_ENTRIES.length; i++) if (DEFAULT_ENTRIES[i].id === id) return i;
    return -1;
  }

  function keptLabel(raw) {
    if (typeof raw !== "string") return "";
    var text = raw.trim().slice(0, 48);
    if (!text || FACTORY_NAMES[text]) return "";
    return text;
  }

  function defaultVisibility() {
    var vis = {};
    DEFAULT_ENTRIES.forEach(function (s) { vis[s.id] = true; });
    return vis;
  }

  function serviceById(id) {
    var list = state.entries || DEFAULT_ENTRIES;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function usedLegendEntries() {
    var used = {};
    for (var i = 0; i < state.marks.length; i++) {
      if (state.marks[i] && state.marks[i].service) used[state.marks[i].service] = true;
    }
    return state.entries.filter(function (entry) { return used[entry.id]; });
  }

  function parseHex(raw) {
    if (typeof raw !== "string") return null;
    var s = raw.trim();
    if (s.charAt(0) === "#") s = s.slice(1);
    if (!/^[0-9a-fA-F]{3}$/.test(s) && !/^[0-9a-fA-F]{6}$/.test(s)) return null;
    if (s.length === 3) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    return "#" + s.toUpperCase();
  }

  function presetForWidth(n) {
    if (n === 2) return "fine";
    if (n === 4) return "def";
    if (n === 8) return "med";
    if (n === 32) return "hi";
    return "";
  }

  function applyStrokeWidth(n) {
    n = Math.round(Number(n));
    if (!Number.isFinite(n)) return false;
    state.strokeWidth = Math.min(80, Math.max(1, n));
    state.weight = presetForWidth(state.strokeWidth);
    return true;
  }

  function applyOpacity(n) {
    if (typeof n === "string" && !n.trim()) return false;
    n = Number(n);
    if (!Number.isFinite(n)) return false;
    state.opacity = Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;
    return true;
  }

  function applyOpacityInput(raw) {
    if (typeof raw === "string") {
      var s = raw.trim();
      if (!s) return false;
      if (s.charAt(s.length - 1) === "%") {
        var pct = Number(s.slice(0, -1));
        if (!Number.isFinite(pct)) return false;
        return applyOpacity(pct / 100);
      }
    }
    return applyOpacity(raw);
  }

  function opacityPercentText() {
    return Math.round(state.opacity * 100) + "%";
  }

  function colourDisplayLabel(entry, index) {
    var name = entry && entry.name ? String(entry.name).trim() : "";
    if (name) return { text: name, named: true };
    return { text: String(index + 1), named: false };
  }

  function isCompact() {
    return compactMq.matches;
  }

  function setStyleOpen(open) {
    if (!appEl) return;
    appEl.classList.toggle("style-open", !!open);
    var btn = $("btnStyle");
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) return;
    var scroll = styleRail && styleRail.querySelector(".rail-scroll");
    if (scroll) scroll.scrollTop = 0;
  }

  function closeStyleSheet() {
    setStyleOpen(false);
  }

  function scrollActiveToolIntoView() {
    if (!toolStrip || !isCompact()) return;
    var active = toolStrip.querySelector('.tool.active');
    if (active && active.scrollIntoView) {
      active.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
    }
  }

  function updateRailScrollCue() {
    var scroll = styleRail && styleRail.querySelector(".rail-scroll");
    if (!scroll) return;
    var more = scroll.scrollHeight > scroll.clientHeight + 2 && scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 2;
    scroll.classList.toggle("has-more", more);
  }

  function renderMorePageSlot() {
    var slot = $("morePageSlot");
    if (!slot) return;
    slot.replaceChildren();
    if (!isCompact()) return;
    var hint = document.createElement("div");
    hint.className = "hint";
    var pdf = state.bg && state.bg.kind === "pdf" ? state.bg : null;
    hint.textContent = pdf
      ? (pdf.pageCount + " pages — one page on the canvas")
      : "Upload a multi-page PDF to pick a page";
    slot.appendChild(hint);
    if (!pdf || pdf.pageCount < 2 || !pdf.pdfKey || !pdfStore.get(pdf.pdfKey)) {
      var only = document.createElement("button");
      only.type = "button";
      only.disabled = true;
      only.textContent = pdf && pdf.pageCount < 2 ? "This PDF has one page" : (pdf ? "Page bytes not in this session" : "Single page");
      slot.appendChild(only);
      return;
    }
    for (var i = 1; i <= pdf.pageCount; i++) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "menuitem");
      b.textContent = "Page " + i;
      if (i === pdf.page) b.setAttribute("aria-current", "true");
      (function (n) {
        b.addEventListener("click", function () { selectPage(n); });
      })(i);
      slot.appendChild(b);
    }
  }

  function markOpacity(m) {
    var a = m ? m.alpha : null;
    return typeof a === "number" && Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1;
  }

  function applyTextSize(n) {
    n = Math.round(Number(n));
    if (!Number.isFinite(n)) return false;
    state.textSize = Math.min(72, Math.max(8, n));
    return true;
  }

  function applyLegend(list) {
    state.entries = cloneEntries();
    if (!Array.isArray(list)) return;
    list.forEach(function (row) {
      if (!row || typeof row.id !== "string") return;
      var entry = serviceById(row.id);
      var idx = entryIndex(row.id);
      if (!entry || idx < 0) return;
      var hex = parseHex(typeof row.hex === "string" ? row.hex : "");
      if (hex && !FACTORY_HEX[hex]) entry.hex = hex;
      var name = keptLabel(row.name);
      var short = keptLabel(row.short);
      if (name) entry.name = name;
      if (short) entry.short = short;
      else if (name) entry.short = name;
    });
  }

  function uid() {
    idSeq += 1;
    return "m" + Date.now().toString(36) + idSeq.toString(36);
  }

  function snap() {
    return { marks: structuredClone(state.marks), bg: state.bg };
  }

  function pushHistory() {
    past.push(snap());
    if (past.length > 60) past.shift();
    future = [];
  }

  function undo() {
    if (pointer) return;
    histChain = histChain.then(async function () {
      if (!past.length) return;
      var current = snap();
      var prev = past.pop();
      future.push(current);
      await applySnap(prev);
    }).catch(function (err) { console.error(err); });
  }

  function redo() {
    if (pointer) return;
    histChain = histChain.then(async function () {
      if (!future.length) return;
      var current = snap();
      var next = future.pop();
      past.push(current);
      await applySnap(next);
    }).catch(function (err) { console.error(err); });
  }

  async function applySnap(s) {
    var prevUrl = state.bg && state.bg.dataUrl;
    state.marks = s.marks;
    state.bg = s.bg;
    state.selectedId = null;
    draft = null;
    cancelText();
    var nextUrl = state.bg && state.bg.dataUrl;
    if (prevUrl !== nextUrl) {
      try { await syncBgImage(); }
      catch (err) { bgImage = null; toast("Could not restore the floor plan image."); }
    }
    changed();
  }

  function toast(msg) {
    toastEl.hidden = false;
    toastEl.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 7000);
  }

  function setStatus(text) {
    saveStatus.textContent = text;
    if (moreSaveStatus) moreSaveStatus.textContent = text;
    if (moreSaveStatusMedium) moreSaveStatusMedium.textContent = text;
  }

  function scheduleSave(opts) {
    opts = opts || {};
    if (!opts.quiet) setStatus("Saving…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveChain = saveChain.then(function () { return persist(); }).catch(function (err) {
        console.error(err);
        setStatus("Save failed");
      });
    }, opts.quiet ? 700 : 280);
  }

  function changed() {
    updateChrome();
    render();
    scheduleSave();
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = stage.clientWidth;
    var h = stage.clientHeight;
    state.viewW = w;
    state.viewH = h;
    state.dpr = dpr;
    surface.width = Math.max(1, Math.round(w * dpr));
    surface.height = Math.max(1, Math.round(h * dpr));
  }

  function worldFromEvent(e) {
    var rect = surface.getBoundingClientRect();
    var sx = e.clientX - rect.left;
    var sy = e.clientY - rect.top;
    return {
      x: (sx - state.panX) / state.zoom,
      y: (sy - state.panY) / state.zoom,
      sx: sx,
      sy: sy
    };
  }

  function worldToScreen(x, y) {
    return { x: x * state.zoom + state.panX, y: y * state.zoom + state.panY };
  }

  function constrainPoint(from, to) {
    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var len = Math.hypot(dx, dy) || 0;
    var angle = Math.atan2(dy, dx);
    var snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    return { x: from.x + Math.cos(snapped) * len, y: from.y + Math.sin(snapped) * len };
  }

  function normalizeRect(x, y, w, h) {
    return {
      x: w < 0 ? x + w : x,
      y: h < 0 ? y + h : y,
      w: Math.abs(w),
      h: Math.abs(h)
    };
  }

  function textBox(m) {
    measureCtx.font = "600 " + m.fontSize + "px system-ui, sans-serif";
    var w = measureCtx.measureText(m.text || "").width + 12;
    var h = (m.fontSize || 15) + 10;
    return { x: m.x, y: m.y, w: Math.max(12, w), h: h };
  }

  function markBounds(m) {
    if (m.type === "text") return textBox(m);
    if (m.type === "rect") {
      var n = normalizeRect(m.x, m.y, m.w, m.h);
      var pad = (m.width || 3) / 2;
      return { x: n.x - pad, y: n.y - pad, w: n.w + pad * 2, h: n.h + pad * 2 };
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var pts = m.points || [];
    for (var i = 0; i < pts.length; i++) {
      minX = Math.min(minX, pts[i].x);
      minY = Math.min(minY, pts[i].y);
      maxX = Math.max(maxX, pts[i].x);
      maxY = Math.max(maxY, pts[i].y);
    }
    if (!isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
    var p = (m.width || 4) / 2 + 2;
    return { x: minX - p, y: minY - p, w: maxX - minX + p * 2, h: maxY - minY + p * 2 };
  }

  function distToSeg(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    var x = ax + t * dx, y = ay + t * dy;
    return Math.hypot(px - x, py - y);
  }

  function hitMark(m, world) {
    var slop = (m.width || 2) / 2 + 6 / state.zoom;
    if (m.type === "text") {
      var b = textBox(m);
      return world.x >= b.x - slop && world.x <= b.x + b.w + slop && world.y >= b.y - slop && world.y <= b.y + b.h + slop;
    }
    if (m.type === "rect") {
      var n = normalizeRect(m.x, m.y, m.w, m.h);
      return world.x >= n.x - slop && world.x <= n.x + n.w + slop && world.y >= n.y - slop && world.y <= n.y + n.h + slop;
    }
    var pts = m.points || [];
    var reach = (m.type === "highlighter" ? (m.width || 32) / 2 : (m.width || 4) / 2) + 6 / state.zoom;
    if (m.type === "polygon" && pts.length >= 3 && pointInPoly(world.x, world.y, pts)) return true;
    var last = m.type === "polygon" ? pts.length : pts.length - 1;
    for (var i = 0; i < last; i++) {
      var a = pts[i];
      var b = pts[m.type === "polygon" ? (i + 1) % pts.length : i + 1];
      if (!a || !b) continue;
      if (distToSeg(world.x, world.y, a.x, a.y, b.x, b.y) <= reach) return true;
    }
    return false;
  }

  function pointInPoly(x, y, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i].x, yi = pts[i].y;
      var xj = pts[j].x, yj = pts[j].y;
      var intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function layerOf(m) {
    if (m.type === "text") return 3;
    if (m.service === "clash") return 2;
    if (m.type === "highlighter") return 0;
    return 1;
  }

  function marksInDrawOrder() {
    var list = [];
    for (var i = 0; i < state.marks.length; i++) {
      var m = state.marks[i];
      if (state.visibility[m.service] === false) continue;
      list.push({ m: m, i: i });
    }
    list.sort(function (a, b) { return layerOf(a.m) - layerOf(b.m) || a.i - b.i; });
    return list;
  }

  function hitTest(world) {
    var list = marksInDrawOrder();
    for (var i = list.length - 1; i >= 0; i--) {
      if (hitMark(list[i].m, world)) return list[i].m;
    }
    return null;
  }

  function translateMark(m, dx, dy) {
    var c = structuredClone(m);
    if (c.points) {
      c.points = c.points.map(function (p) { return { x: p.x + dx, y: p.y + dy }; });
    }
    if (typeof c.x === "number") c.x += dx;
    if (typeof c.y === "number") c.y += dy;
    return c;
  }

  function strokeSmooth(context, points) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    if (points.length === 2) {
      context.lineTo(points[1].x, points[1].y);
    } else {
      for (var i = 1; i < points.length - 1; i++) {
        var mx = (points[i].x + points[i + 1].x) / 2;
        var my = (points[i].y + points[i + 1].y) / 2;
        context.quadraticCurveTo(points[i].x, points[i].y, mx, my);
      }
      var last = points[points.length - 1];
      context.lineTo(last.x, last.y);
    }
    context.stroke();
  }

  function traceRoundRect(context, x, y, w, h, r) {
    var rr = Math.max(0, Math.min(r, w / 2, h / 2));
    context.beginPath();
    context.moveTo(x + rr, y);
    context.arcTo(x + w, y, x + w, y + h, rr);
    context.arcTo(x + w, y + h, x, y + h, rr);
    context.arcTo(x, y + h, x, y, rr);
    context.arcTo(x, y, x + w, y, rr);
    context.closePath();
  }

  function drawMark(context, m) {
    var svc = serviceById(m.service);
    if (!svc) return;
    context.save();
    var op = m.type === "text" ? 1 : markOpacity(m);
    if (m.type === "highlighter") {
      var pts = m.points || [];
      if (!pts.length) { context.restore(); return; }
      context.globalAlpha = svc.hi * op;
      context.strokeStyle = svc.hex;
      context.fillStyle = svc.hex;
      context.lineWidth = m.width;
      context.lineCap = "round";
      context.lineJoin = "round";
      if (pts.length === 1) {
        context.beginPath();
        context.arc(pts[0].x, pts[0].y, m.width / 2, 0, Math.PI * 2);
        context.fill();
      } else strokeSmooth(context, pts);
    } else if (m.type === "polygon") {
      var poly = m.points || [];
      if (poly.length < 2) { context.restore(); return; }
      context.beginPath();
      context.moveTo(poly[0].x, poly[0].y);
      for (var p = 1; p < poly.length; p++) context.lineTo(poly[p].x, poly[p].y);
      if (poly.length >= 3) {
        context.closePath();
        context.fillStyle = svc.hex;
        context.globalAlpha = 0.3 * op;
        context.fill();
      }
      context.globalAlpha = op;
      context.strokeStyle = svc.hex;
      context.lineWidth = m.width;
      context.lineJoin = "round";
      context.lineCap = "round";
      context.stroke();
    } else if (m.type === "line" || m.type === "polyline") {
      var linePts = m.points || [];
      if (linePts.length < 2) { context.restore(); return; }
      context.globalAlpha = op;
      context.strokeStyle = svc.hex;
      context.lineWidth = m.width;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.beginPath();
      context.moveTo(linePts[0].x, linePts[0].y);
      for (var i = 1; i < linePts.length; i++) context.lineTo(linePts[i].x, linePts[i].y);
      context.stroke();
    } else if (m.type === "rect") {
      var n = normalizeRect(m.x, m.y, m.w, m.h);
      if (n.w < 1 || n.h < 1) { context.restore(); return; }
      traceRoundRect(context, n.x, n.y, n.w, n.h, Math.min(18, n.w / 4, n.h / 4));
      context.fillStyle = svc.hex;
      context.globalAlpha = Math.min(0.12, svc.hi * 0.3) * op;
      context.fill();
      context.globalAlpha = op;
      context.strokeStyle = svc.hex;
      context.lineWidth = m.width;
      context.setLineDash([Math.max(6, m.width * 2), Math.max(4, m.width * 1.4)]);
      context.stroke();
    } else if (m.type === "text" && m.text) {
      var box = textBox(m);
      traceRoundRect(context, box.x, box.y, box.w, box.h, 3);
      context.fillStyle = "rgba(255,255,255,0.92)";
      context.fill();
      context.strokeStyle = "rgba(0,0,0,0.12)";
      context.lineWidth = 1;
      context.stroke();
      context.fillStyle = svc.hex;
      context.font = "600 " + m.fontSize + "px system-ui, sans-serif";
      context.textBaseline = "middle";
      context.textAlign = "left";
      context.fillText(m.text, box.x + 6, box.y + box.h / 2);
    }
    context.restore();
  }

  function draftAsMark() {
    if (!draft) return null;
    var width = state.strokeWidth || 4;
    if (draft.type === "highlighter") {
      return { type: "highlighter", service: state.service, width: width, alpha: state.opacity, points: draft.points };
    }
    if (draft.type === "line") {
      var end = draft.cursor || draft.points[0];
      return { type: "line", service: state.service, width: width, alpha: state.opacity, points: [draft.points[0], end] };
    }
    if (draft.type === "polyline" || draft.type === "polygon") {
      var pts = draft.points.slice();
      if (draft.cursor) pts.push(draft.cursor);
      if (pts.length < 2) return null;
      return { type: draft.type, service: state.service, width: width, alpha: state.opacity, points: pts };
    }
    if (draft.type === "rect") {
      return { type: "rect", service: state.service, width: width, alpha: state.opacity, x: draft.x, y: draft.y, w: draft.w, h: draft.h };
    }
    return null;
  }

  function drawWorld(context) {
    if (bgImage && state.bg) {
      context.fillStyle = "rgba(0,0,0,0.05)";
      context.fillRect(3, 4, state.bg.width, state.bg.height);
      context.drawImage(bgImage, 0, 0, state.bg.width, state.bg.height);
      context.strokeStyle = "#B8B4A8";
      context.lineWidth = 1;
      context.strokeRect(0.5, 0.5, state.bg.width - 1, state.bg.height - 1);
    }
    var ordered = marksInDrawOrder();
    for (var i = 0; i < ordered.length; i++) drawMark(context, ordered[i].m);
    var ghost = draftAsMark();
    if (ghost) drawMark(context, ghost);
  }

  function drawSelection(context) {
    if (!state.selectedId) return;
    var m = null;
    for (var i = 0; i < state.marks.length; i++) if (state.marks[i].id === state.selectedId) m = state.marks[i];
    if (!m || state.visibility[m.service] === false) return;
    var b = markBounds(m);
    var p = worldToScreen(b.x, b.y);
    var p2 = worldToScreen(b.x + b.w, b.y + b.h);
    context.save();
    context.strokeStyle = "#2A3F36";
    context.lineWidth = 1;
    context.setLineDash([4, 3]);
    context.strokeRect(p.x + 0.5, p.y + 0.5, p2.x - p.x, p2.y - p.y);
    context.restore();
  }

  function render() {
    var dpr = state.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, state.viewW, state.viewH);
    ctx.save();
    ctx.translate(state.panX, state.panY);
    ctx.scale(state.zoom, state.zoom);
    drawWorld(ctx);
    ctx.restore();
    drawSelection(ctx);
    positionTextInput();
  }

  function contentBounds() {
    var minX = 0, minY = 0, maxX = 100, maxY = 100, any = false;
    function add(x, y, w, h) {
      if (!any) { minX = x; minY = y; maxX = x + w; maxY = y + h; any = true; return; }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    }
    if (state.bg && state.bg.width && state.bg.height) add(0, 0, state.bg.width, state.bg.height);
    var ordered = marksInDrawOrder();
    for (var i = 0; i < ordered.length; i++) {
      var b = markBounds(ordered[i].m);
      add(b.x, b.y, b.w, b.h);
    }
    if (!any) return { x: 0, y: 0, w: 800, h: 600 };
    var pad = 12;
    return { x: minX - pad, y: minY - pad, w: (maxX - minX) + pad * 2, h: (maxY - minY) + pad * 2 };
  }

  function centre() {
    var w = state.viewW, h = state.viewH;
    if (state.bg && state.bg.width && state.bg.height) {
      var pad = 48;
      var z = Math.min((w - pad * 2) / state.bg.width, (h - pad * 2) / state.bg.height);
      state.zoom = Math.min(Math.max(z, 0.05), 2);
      state.panX = (w - state.bg.width * state.zoom) / 2;
      state.panY = (h - state.bg.height * state.zoom) / 2;
    } else if (state.marks.length) {
      var b = contentBounds();
      var pad2 = 64;
      var z2 = Math.min((w - pad2) / b.w, (h - pad2) / b.h);
      state.zoom = Math.min(Math.max(z2, 0.05), 2);
      state.panX = (w - b.w * state.zoom) / 2 - b.x * state.zoom;
      state.panY = (h - b.h * state.zoom) / 2 - b.y * state.zoom;
    } else {
      state.zoom = 1;
      state.panX = w / 2;
      state.panY = h / 2;
    }
    updateZoom();
    render();
  }

  function updateZoom() {
    zoomLabel.textContent = "Zoom " + Math.round(state.zoom * 100) + "%";
  }

  function hintFor() {
    if (!textInput.hidden) return "Enter commits the label · Esc cancels";
    if (draft && draft.type === "polyline") return "Click vertices · Enter or double-click finishes · Esc cancels";
    if (draft && draft.type === "polygon") return "Click vertices · click the first point, double-click, or Enter to close · Esc cancels";
    if (state.tool === "polygon") return "Polygon · click vertices · close on the first point, double-click, or Enter";
    if (draft && draft.type === "line") return "Click the end point · Shift constrains · Esc cancels";
    if (state.tool === "text") return "Click to place a label · Enter commits · Esc cancels";
    return "Space+drag pan · Scroll zoom · Esc cancel · Ctrl+Z undo";
  }

  function updateChrome() {
    var tools = document.querySelectorAll(".tool");
    for (var i = 0; i < tools.length; i++) {
      var on = tools[i].getAttribute("data-tool") === state.tool;
      tools[i].classList.toggle("active", on);
      tools[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
    var svcs = document.querySelectorAll(".svc");
    for (var s = 0; s < svcs.length; s++) {
      var id = svcs[s].getAttribute("data-c");
      svcs[s].classList.toggle("active", id === state.service);
    }
    var picks = document.querySelectorAll(".svc-pick");
    for (var p = 0; p < picks.length; p++) {
      picks[p].setAttribute("aria-pressed", picks[p].getAttribute("data-service") === state.service ? "true" : "false");
    }
    state.entries.forEach(function (entry, idx) {
      var disp = colourDisplayLabel(entry, idx);
      var row = document.querySelector('.svc[data-c="' + entry.id + '"]');
      if (row) {
        var sw = row.querySelector(".sw");
        var lab = row.querySelector(".lab");
        var pickBtn = row.querySelector(".svc-pick");
        if (sw) {
          sw.style.background = entry.hex;
          sw.title = entry.hex;
        }
        if (lab) {
          lab.textContent = disp.text;
          lab.classList.toggle("is-pos", !disp.named);
        }
        if (pickBtn) {
          var pickName = disp.named ? disp.text : ("Colour " + disp.text);
          pickBtn.setAttribute("aria-label", pickName);
          pickBtn.title = pickName;
        }
      }
      var eye = document.querySelector('.eye[data-eye="' + entry.id + '"]');
      if (eye) {
        var vis = state.visibility[entry.id] !== false;
        eye.classList.toggle("off", !vis);
        eye.setAttribute("aria-pressed", vis ? "true" : "false");
        var eyeLabel = (vis ? "Hide " : "Show ") + (disp.named ? disp.text : ("colour " + disp.text));
        eye.title = eyeLabel;
        eye.setAttribute("aria-label", eyeLabel);
      }
      var legendRow = document.querySelector('.legend .row[data-legend="' + entry.id + '"]');
      if (legendRow) {
        var chip = legendRow.querySelector("i");
        var nameEl = legendRow.querySelector("span");
        if (chip) chip.style.background = entry.hex;
        if (nameEl) {
          nameEl.textContent = disp.text;
          nameEl.classList.toggle("is-pos", !disp.named);
        }
      }
    });
    syncAppearanceFields();
    var weights = document.querySelectorAll(".w");
    for (var w = 0; w < weights.length; w++) {
      var activeW = state.weight && weights[w].getAttribute("data-weight") === state.weight;
      weights[w].classList.toggle("active", activeW);
      weights[w].setAttribute("aria-pressed", activeW ? "true" : "false");
    }
    TOOLS.forEach(function (t) { stage.classList.remove("tool-" + t); });
    stage.classList.add("tool-" + state.tool);
    var pageN = state.bg && state.bg.page ? state.bg.page : 1;
    $("btnPage").textContent = "Page " + pageN + " ▾";
    var hasContent = !!(state.bg || state.marks.length);
    if (emptyBlock) emptyBlock.hidden = hasContent;
    else emptyHint.hidden = hasContent;
    var styleSw = $("styleSwatch");
    var activeEntry = serviceById(state.service);
    if (styleSw && activeEntry) styleSw.style.background = activeEntry.hex;
    scrollActiveToolIntoView();
    updateRailScrollCue();
    var usedIds = {};
    usedLegendEntries().forEach(function (entry) { usedIds[entry.id] = true; });
    var rows = document.querySelectorAll(".legend .row");
    for (var r = 0; r < rows.length; r++) {
      var lid = rows[r].getAttribute("data-legend");
      rows[r].hidden = !usedIds[lid];
      rows[r].classList.toggle("dim", state.visibility[lid] === false);
    }
    hintLabel.textContent = hintFor();
    updateZoom();
    var legend = $("legend");
    var showLegend = $("btnShowLegend");
    if (legend) legend.hidden = !!state.legendHidden;
    if (showLegend) showLegend.hidden = !state.legendHidden;
  }

  function syncAppearanceFields() {
    var entry = serviceById(state.service);
    if (!entry) return;
    var pick = $("colourPick");
    var hex = $("colourHex");
    var name = $("entryName");
    var stroke = $("strokeSize");
    var textSize = $("textSize");
    if (pick) pick.value = entry.hex.toLowerCase();
    if (hex && document.activeElement !== hex) hex.value = entry.hex;
    if (name && document.activeElement !== name) name.value = entry.name;
    if (stroke && document.activeElement !== stroke) stroke.value = String(state.strokeWidth);
    if (textSize && document.activeElement !== textSize) textSize.value = String(state.textSize);
    var opacity = $("opacityValue");
    var opacitySlider = $("opacitySlider");
    if (opacity && document.activeElement !== opacity) opacity.value = opacityPercentText();
    if (opacitySlider && document.activeElement !== opacitySlider) opacitySlider.value = String(state.opacity);
  }

  function anyMenuOpen() {
    return pageMenu.classList.contains("open") || exportMenu.classList.contains("open") || moreMenu.classList.contains("open");
  }

  function closeMenus() {
    pageMenu.classList.remove("open");
    exportMenu.classList.remove("open");
    moreMenu.classList.remove("open");
    $("btnPage").setAttribute("aria-expanded", "false");
    $("btnExport").setAttribute("aria-expanded", "false");
    $("btnMore").setAttribute("aria-expanded", "false");
  }

  function toggleMenu(which) {
    var menu = which === "page" ? pageMenu : which === "export" ? exportMenu : moreMenu;
    var btn = which === "page" ? $("btnPage") : which === "export" ? $("btnExport") : $("btnMore");
    var willOpen = !menu.classList.contains("open");
    closeMenus();
    if (!willOpen) return;
    if (which === "page") renderPageMenu();
    if (which === "more") {
      renderMorePageSlot();
      if (moreSaveStatus) moreSaveStatus.textContent = saveStatus.textContent;
      if (moreSaveStatusMedium) moreSaveStatusMedium.textContent = saveStatus.textContent;
    }
    menu.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
  }

  function renderPageMenu() {
    pageMenu.replaceChildren();
    var hint = document.createElement("div");
    hint.className = "hint";
    var pdf = state.bg && state.bg.kind === "pdf" ? state.bg : null;
    hint.textContent = pdf
      ? (pdf.pageCount + " pages — one page on the canvas")
      : "Upload a multi-page PDF to pick a page";
    pageMenu.appendChild(hint);
    if (!pdf || pdf.pageCount < 2 || !pdf.pdfKey || !pdfStore.get(pdf.pdfKey)) {
      var only = document.createElement("button");
      only.type = "button";
      only.disabled = true;
      only.textContent = pdf && pdf.pageCount < 2 ? "This PDF has one page" : (pdf ? "Page bytes not in this session" : "Single page");
      pageMenu.appendChild(only);
      return;
    }
    for (var i = 1; i <= pdf.pageCount; i++) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "menuitem");
      b.textContent = "Page " + i;
      if (i === pdf.page) b.setAttribute("aria-current", "true");
      (function (n) {
        b.addEventListener("click", function () { selectPage(n); });
      })(i);
      pageMenu.appendChild(b);
    }
  }

  function setTool(tool) {
    if (TOOLS.indexOf(tool) < 0) return;
    if (!textInput.hidden) commitText();
    draft = null;
    var from = state.tool;
    state.tool = tool;
    if (tool === "highlighter") applyStrokeWidth(32);
    else if (from === "highlighter" && state.strokeWidth === 32 && (tool === "line" || tool === "polyline" || tool === "polygon" || tool === "rect")) applyStrokeWidth(4);
    updateChrome();
    render();
  }

  function setService(id) {
    if (!serviceById(id)) return;
    state.service = id;
    if (state.visibility[id] === false) state.visibility[id] = true;
    updateChrome();
    render();
    scheduleSave({ quiet: true });
  }

  function setWeight(w) {
    if (!THICK[w]) return;
    applyStrokeWidth(THICK[w]);
    updateChrome();
    render();
    scheduleSave({ quiet: true });
  }

  function toggleEye(id) {
    if (!serviceById(id)) return;
    state.visibility[id] = state.visibility[id] === false;
    if (state.visibility[id] === false && state.selectedId) {
      var selected = state.marks.find(function (m) { return m.id === state.selectedId; });
      if (selected && selected.service === id) state.selectedId = null;
    }
    updateChrome();
    render();
    scheduleSave();
  }

  function deleteSelected() {
    if (!state.selectedId) return;
    pushHistory();
    state.marks = state.marks.filter(function (m) { return m.id !== state.selectedId; });
    state.selectedId = null;
    changed();
  }

  function cancelText() {
    textAt = null;
    textInput.hidden = true;
    textInput.value = "";
  }

  function positionTextInput() {
    if (textInput.hidden || !textAt) return;
    var s = worldToScreen(textAt.x, textAt.y);
    textInput.style.left = Math.round(s.x) + "px";
    textInput.style.top = Math.round(s.y) + "px";
    textInput.style.fontSize = Math.max(11, Math.round(state.textSize * state.zoom)) + "px";
  }

  function placeText(world) {
    textAt = { x: world.x, y: world.y };
    textInput.hidden = false;
    textInput.value = "";
    textInput.style.color = serviceById(state.service).hex;
    positionTextInput();
    textInput.focus();
    updateChrome();
  }

  function commitText() {
    if (textInput.hidden) return;
    var value = textInput.value.trim();
    var at = textAt;
    textInput.hidden = true;
    textInput.value = "";
    textAt = null;
    if (!value || !at) { updateChrome(); return; }
    pushHistory();
    state.marks.push({
      id: uid(),
      type: "text",
      service: state.service,
      x: at.x,
      y: at.y,
      text: value.slice(0, 80),
      fontSize: state.textSize,
      width: 2
    });
    changed();
  }

  function finishHighlighter() {
    var pts = draft && draft.points ? draft.points : [];
    draft = null;
    if (pts.length < 2) { render(); return; }
    pushHistory();
    state.marks.push({
      id: uid(),
      type: "highlighter",
      service: state.service,
      width: state.strokeWidth || 32,
      alpha: state.opacity,
      points: pts
    });
    changed();
  }

  function finishRect() {
    if (!draft || draft.type !== "rect") { draft = null; return; }
    var n = normalizeRect(draft.x, draft.y, draft.w, draft.h);
    var width = state.strokeWidth || 4;
    draft = null;
    if (n.w < 4 && n.h < 4) { render(); return; }
    pushHistory();
    state.marks.push({
      id: uid(),
      type: "rect",
      service: state.service,
      width: width,
      alpha: state.opacity,
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h
    });
    changed();
  }

  function finishMove(info) {
    if (info && info.moved) {
      past.push(info.before);
      if (past.length > 60) past.shift();
      future = [];
      scheduleSave();
    }
  }

  function onPointerDown(e) {
    if (pointer) return;
    if (appEl && appEl.classList.contains("style-open")) {
      closeStyleSheet();
      return;
    }
    var pan = e.button === 1 || (e.button === 0 && (state.tool === "pan" || spaceDown));
    if (e.button === 0 || e.button === 1) e.preventDefault();
    if (pan) {
      pointer = {
        mode: "pan",
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        panX: state.panX,
        panY: state.panY
      };
      try { surface.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      stage.classList.add("panning");
      return;
    }
    if (e.button !== 0) return;
    var world = worldFromEvent(e);
    if (state.tool === "select") {
      var hit = hitTest(world);
      if (!hit) {
        state.selectedId = null;
        render();
        return;
      }
      state.selectedId = hit.id;
      pointer = {
        mode: "move",
        id: e.pointerId,
        start: world,
        origin: structuredClone(hit),
        before: snap(),
        moved: false
      };
      try { surface.setPointerCapture(e.pointerId); } catch (err2) { /* ignore */ }
      render();
      return;
    }
    if (state.tool === "highlighter") {
      draft = { type: "highlighter", points: [{ x: world.x, y: world.y }] };
      pointer = { mode: "highlighter", id: e.pointerId };
      try { surface.setPointerCapture(e.pointerId); } catch (err3) { /* ignore */ }
      render();
      return;
    }
    if (state.tool === "rect") {
      draft = { type: "rect", x: world.x, y: world.y, w: 0, h: 0 };
      pointer = { mode: "rect", id: e.pointerId };
      try { surface.setPointerCapture(e.pointerId); } catch (err4) { /* ignore */ }
      render();
      return;
    }
    if (state.tool === "line") {
      lineClick(world, e.shiftKey);
      return;
    }
    if (state.tool === "polyline") {
      polyClick(world, e.shiftKey);
      return;
    }
    if (state.tool === "polygon") {
      polygonClick(world, e.shiftKey);
      return;
    }
    if (state.tool === "text") {
      if (!textInput.hidden) commitText();
      pointer = { mode: "text", id: e.pointerId, world: { x: world.x, y: world.y } };
      try { surface.setPointerCapture(e.pointerId); } catch (err5) { /* ignore */ }
    }
  }

  function onPointerMove(e) {
    if (!pointer || e.pointerId !== pointer.id) {
      if (!pointer && draft && (draft.type === "line" || draft.type === "polyline" || draft.type === "polygon")) {
        var w = worldFromEvent(e);
        var anchor = draft.points[draft.points.length - 1];
        draft.cursor = e.shiftKey ? constrainPoint(anchor, w) : w;
        render();
      }
      return;
    }
    if (pointer.mode === "pan") {
      state.panX = pointer.panX + (e.clientX - pointer.x);
      state.panY = pointer.panY + (e.clientY - pointer.y);
      render();
      return;
    }
    var world = worldFromEvent(e);
    if (pointer.mode === "highlighter" && draft) {
      var pts = draft.points;
      var last = pts[pts.length - 1];
      if (!last || Math.hypot(world.x - last.x, world.y - last.y) >= 1.5) {
        if (pts.length < 4000) pts.push({ x: world.x, y: world.y });
      }
      render();
      return;
    }
    if (pointer.mode === "rect" && draft) {
      var dw = world.x - draft.x;
      var dh = world.y - draft.y;
      if (e.shiftKey) {
        var s = Math.max(Math.abs(dw), Math.abs(dh));
        dw = (dw < 0 ? -1 : 1) * s;
        dh = (dh < 0 ? -1 : 1) * s;
      }
      draft.w = dw;
      draft.h = dh;
      render();
      return;
    }
    if (pointer.mode === "move") {
      var dx = world.x - pointer.start.x;
      var dy = world.y - pointer.start.y;
      if (Math.hypot(dx, dy) > 2 / state.zoom) pointer.moved = true;
      var idx = -1;
      for (var i = 0; i < state.marks.length; i++) if (state.marks[i].id === pointer.origin.id) idx = i;
      if (idx >= 0) state.marks[idx] = translateMark(pointer.origin, dx, dy);
      render();
    }
  }

  function endPointer(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    var info = pointer;
    pointer = null;
    stage.classList.remove("panning");
    if (info.mode === "pan") scheduleSave({ quiet: true });
    else if (info.mode === "highlighter") finishHighlighter();
    else if (info.mode === "rect") finishRect();
    else if (info.mode === "move") finishMove(info);
    else if (info.mode === "text") placeText(info.world);
  }

  function lineClick(world, shift) {
    if (!draft || draft.type !== "line") {
      draft = { type: "line", points: [{ x: world.x, y: world.y }], cursor: { x: world.x, y: world.y } };
      updateChrome();
      render();
      return;
    }
    var start = draft.points[0];
    var end = shift ? constrainPoint(start, world) : { x: world.x, y: world.y };
    draft = null;
    if (Math.hypot(end.x - start.x, end.y - start.y) < 3) { updateChrome(); render(); return; }
    pushHistory();
    state.marks.push({
      id: uid(),
      type: "line",
      service: state.service,
      width: state.strokeWidth || 4,
      alpha: state.opacity,
      points: [start, end]
    });
    changed();
  }

  function polyClick(world, shift) {
    var now = performance.now();
    if (!draft || draft.type !== "polyline") {
      draft = { type: "polyline", points: [{ x: world.x, y: world.y }], cursor: null, lastTime: now };
      updateChrome();
      render();
      return;
    }
    var anchor = draft.points[draft.points.length - 1];
    var pt = shift ? constrainPoint(anchor, world) : { x: world.x, y: world.y };
    var isDouble = (now - draft.lastTime) < 320 && Math.hypot(pt.x - anchor.x, pt.y - anchor.y) < 8 / state.zoom;
    if (isDouble) {
      if (draft.points.length >= 2) finishPolyline();
      return;
    }
    draft.points.push(pt);
    draft.lastTime = now;
    draft.cursor = pt;
    render();
  }

  function finishPolyline() {
    if (!draft || draft.type !== "polyline" || draft.points.length < 2) {
      draft = null;
      updateChrome();
      render();
      return;
    }
    var pts = draft.points.map(function (p) { return { x: p.x, y: p.y }; });
    draft = null;
    pushHistory();
    state.marks.push({
      id: uid(),
      type: "polyline",
      service: state.service,
      width: state.strokeWidth || 4,
      alpha: state.opacity,
      points: pts
    });
    changed();
  }

  function polygonClick(world, shift) {
    var now = performance.now();
    if (!draft || draft.type !== "polygon") {
      draft = { type: "polygon", points: [{ x: world.x, y: world.y }], cursor: null, lastTime: now };
      updateChrome();
      render();
      return;
    }
    var anchor = draft.points[draft.points.length - 1];
    var pt = shift ? constrainPoint(anchor, world) : { x: world.x, y: world.y };
    var first = draft.points[0];
    if (draft.points.length >= 3 && Math.hypot(pt.x - first.x, pt.y - first.y) < 12 / state.zoom) {
      finishPolygon();
      return;
    }
    var isDouble = (now - draft.lastTime) < 320 && Math.hypot(pt.x - anchor.x, pt.y - anchor.y) < 8 / state.zoom;
    if (isDouble) {
      if (draft.points.length >= 3) finishPolygon();
      return;
    }
    draft.points.push(pt);
    draft.lastTime = now;
    draft.cursor = pt;
    render();
  }

  function finishPolygon() {
    if (!draft || draft.type !== "polygon" || draft.points.length < 3) {
      updateChrome();
      render();
      return;
    }
    var pts = draft.points.map(function (p) { return { x: p.x, y: p.y }; });
    draft = null;
    pushHistory();
    state.marks.push({
      id: uid(),
      type: "polygon",
      service: state.service,
      width: state.strokeWidth || 4,
      alpha: state.opacity,
      points: pts
    });
    changed();
  }

  function onWheel(e) {
    e.preventDefault();
    var rect = surface.getBoundingClientRect();
    var sx = e.clientX - rect.left;
    var sy = e.clientY - rect.top;
    var wx = (sx - state.panX) / state.zoom;
    var wy = (sy - state.panY) / state.zoom;
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    if (e.deltaMode === 2) dy *= 120;
    var factor = Math.exp(-dy * 0.0011);
    var next = Math.min(8, Math.max(0.08, state.zoom * factor));
    state.zoom = next;
    state.panX = sx - wx * next;
    state.panY = sy - wy * next;
    updateZoom();
    render();
    scheduleSave({ quiet: true });
  }

  function onKeyDown(e) {
    var typing = e.target === textInput || (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA"));
    if (e.code === "Space" && !typing) {
      e.preventDefault();
      spaceDown = true;
      stage.classList.add("space-pan");
    }
    if ((e.ctrlKey || e.metaKey) && !typing && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !typing && (e.key === "y" || e.key === "Y")) {
      e.preventDefault();
      redo();
      return;
    }
    if (e.key === "Escape") {
      if (typing) return;
      e.preventDefault();
      if (anyMenuOpen()) { closeMenus(); return; }
      if (appEl && appEl.classList.contains("style-open")) { closeStyleSheet(); return; }
      if (draft) { draft = null; updateChrome(); render(); return; }
      if (state.selectedId) { state.selectedId = null; render(); return; }
    }
    if ((e.key === "Delete" || e.key === "Backspace") && !typing) {
      if (state.selectedId) { e.preventDefault(); deleteSelected(); }
    }
    if (e.key === "Enter" && !typing && draft && draft.type === "polyline") {
      e.preventDefault();
      finishPolyline();
    }
    if (e.key === "Enter" && !typing && draft && draft.type === "polygon") {
      e.preventDefault();
      finishPolygon();
    }
  }

  function onKeyUp(e) {
    if (e.code === "Space") {
      spaceDown = false;
      stage.classList.remove("space-pan");
    }
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Could not read the image.")); };
      img.src = src;
    });
  }

  async function syncBgImage() {
    if (!state.bg || !state.bg.dataUrl) { bgImage = null; return; }
    bgImage = await loadImage(state.bg.dataUrl);
  }

  function readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(file);
    });
  }

  function readAsArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsArrayBuffer(file);
    });
  }

  function storePdf(bytes) {
    var key = "pdf" + (pdfSeq++);
    pdfStore.set(key, bytes);
    return key;
  }

  function openPdf(bytes) {
    if (!window.pdfjsLib) return Promise.reject(new Error("PDF engine failed to load."));
    var data = bytes.slice(0);
    return pdfjsLib.getDocument({ data: data, isEvalSupported: false }).promise;
  }

  async function pdfDocFor(key) {
    if (livePdf && livePdf.key === key && livePdf.doc) return livePdf.doc;
    if (livePdf && livePdf.doc) {
      try { await livePdf.doc.destroy(); } catch (err) { /* ignore */ }
    }
    var bytes = pdfStore.get(key);
    var doc = await openPdf(bytes);
    livePdf = { key: key, doc: doc };
    return doc;
  }

  async function rasterizePage(doc, pageNum) {
    var page = await doc.getPage(pageNum);
    var dpi = 150;
    var scale = dpi / 72;
    var vp = page.getViewport({ scale: scale });
    var MAX = 4500;
    var capped = false;
    if (vp.width > MAX || vp.height > MAX) {
      var f = Math.min(MAX / vp.width, MAX / vp.height);
      scale *= f;
      dpi = Math.max(36, Math.round(scale * 72));
      vp = page.getViewport({ scale: scale });
      capped = true;
    }
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(vp.width));
    canvas.height = Math.max(1, Math.ceil(vp.height));
    var rctx = canvas.getContext("2d", { alpha: false });
    rctx.fillStyle = "#ffffff";
    rctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: rctx, viewport: vp }).promise;
    page.cleanup();
    return {
      dataUrl: canvas.toDataURL("image/png"),
      width: canvas.width,
      height: canvas.height,
      dpi: dpi,
      capped: capped
    };
  }

  async function fingerprint(dataUrl) {
    try {
      if (!dataUrl || dataUrl.length > 2500000 || !window.crypto || !crypto.subtle) return null;
      var bytes = dataUrlToBytes(dataUrl);
      var digest = await crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    } catch (err) {
      return null;
    }
  }

  function warnSize(file) {
    if (file.size > 25 * 1024 * 1024) {
      var ok = window.confirm("This file is over 25 MB and may be slow. Continue?");
      if (!ok) return false;
      toast("Large upload. One page is rendered. Marks are visual, not true-scale.");
    } else if (file.size > 20 * 1024 * 1024) {
      toast("Large upload (over 20 MB). One page at a time. Marks are visual, not true-scale.");
    }
    return true;
  }

  async function useBackground(bg, image) {
    pushHistory();
    state.bg = bg;
    bgImage = image;
    draft = null;
    cancelText();
    centre();
    changed();
    if (bg && bg.dataUrl) {
      fingerprint(bg.dataUrl).then(function (hash) {
        if (hash && state.bg && state.bg.dataUrl === bg.dataUrl) state.bg.sha256 = hash;
      });
    }
  }

  async function ingestFile(file) {
    if (!file) return;
    var name = file.name || "upload";
    var lower = name.toLowerCase();
    if (lower.endsWith(".json") || file.type === "application/json") {
      await openJsonFile(file);
      return;
    }
    if (!warnSize(file)) return;
    var isPdf = file.type === "application/pdf" || lower.endsWith(".pdf");
    try {
      if (isPdf) {
        setStatus("Rendering page…");
        var bytes = new Uint8Array(await readAsArrayBuffer(file));
        var key = storePdf(bytes);
        var doc = await pdfDocFor(key);
        var raster = await rasterizePage(doc, 1);
        var image = await loadImage(raster.dataUrl);
        await useBackground({
          name: name,
          kind: "pdf",
          page: 1,
          pageCount: doc.numPages,
          pdfKey: key,
          width: raster.width,
          height: raster.height,
          mime: "image/png",
          dataUrl: raster.dataUrl,
          dpi: raster.dpi
        }, image);
        if (raster.capped) toast("Large page — raster kept near " + raster.dpi + " DPI (target 150) so the tab stays usable.");
        else if (doc.numPages > 1) toast("Multi-page PDF. Pick one page — only that page sits on the canvas.");
      } else if ((file.type || "").indexOf("image/") === 0 || /\.(png|jpe?g|webp)$/i.test(lower)) {
        var dataUrl = await readAsDataURL(file);
        var img = await loadImage(dataUrl);
        await useBackground({
          name: name,
          kind: "image",
          page: 1,
          pageCount: 1,
          pdfKey: null,
          width: img.naturalWidth,
          height: img.naturalHeight,
          mime: file.type || "image/png",
          dataUrl: dataUrl,
          dpi: null
        }, img);
      } else {
        toast("Upload a PNG, JPEG, WebP, or PDF.");
      }
    } catch (err) {
      console.error(err);
      var msg = (err && err.name === "PasswordException")
        ? "This PDF needs a password. That is not supported in this preview."
        : "Could not open that file.";
      toast(msg);
      setStatus(db ? "Saved · IndexedDB" : "IndexedDB unavailable");
    }
  }

  async function selectPage(n) {
    closeMenus();
    if (!state.bg || state.bg.kind !== "pdf" || !state.bg.pdfKey) return;
    if (n === state.bg.page) return;
    if (!pdfStore.get(state.bg.pdfKey)) {
      toast("That PDF is no longer stored in this browser session.");
      return;
    }
    var token = ++pageToken;
    setStatus("Rendering page…");
    try {
      var doc = await pdfDocFor(state.bg.pdfKey);
      if (token !== pageToken) return;
      var raster = await rasterizePage(doc, n);
      if (token !== pageToken) return;
      var image = await loadImage(raster.dataUrl);
      if (token !== pageToken) return;
      pushHistory();
      state.bg = {
        name: state.bg.name,
        kind: "pdf",
        page: n,
        pageCount: state.bg.pageCount,
        pdfKey: state.bg.pdfKey,
        width: raster.width,
        height: raster.height,
        mime: "image/png",
        dataUrl: raster.dataUrl,
        dpi: raster.dpi,
        sha256: null
      };
      bgImage = image;
      if (raster.capped) toast("Large page — raster kept near " + raster.dpi + " DPI (target 150) so the tab stays usable.");
      centre();
      changed();
    } catch (err) {
      console.error(err);
      toast("Could not render that page.");
      setStatus(db ? "Saved · IndexedDB" : "IndexedDB unavailable");
    }
  }

  function clearCanvas() {
    closeMenus();
    if (!state.marks.length && !draft) return;
    if (!window.confirm("Clear all marks on this canvas? The floor plan stays.")) return;
    pushHistory();
    state.marks = [];
    state.selectedId = null;
    draft = null;
    cancelText();
    changed();
  }

  function removeBackground() {
    closeMenus();
    if (!state.bg) return;
    if (!window.confirm("Remove the floor plan background? Marks stay.")) return;
    pushHistory();
    state.bg = null;
    bgImage = null;
    centre();
    changed();
  }

  function bytesToBase64(bytes) {
    var chunk = 8192;
    var bin = "";
    for (var i = 0; i < bytes.length; i += chunk) {
      var slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
      bin += String.fromCharCode.apply(null, slice);
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function dataUrlToBytes(dataUrl) {
    var comma = dataUrl.indexOf(",");
    return base64ToBytes(dataUrl.slice(comma + 1));
  }

  function buildJson() {
    var bg = null;
    if (state.bg) {
      bg = {
        name: state.bg.name,
        kind: state.bg.kind,
        page: state.bg.page,
        pageCount: state.bg.pageCount,
        width: state.bg.width,
        height: state.bg.height,
        mime: state.bg.mime,
        dpi: state.bg.dpi || null,
        sha256: state.bg.sha256 || null,
        dataUrl: state.bg.dataUrl
      };
      if (state.bg.pdfKey) {
        var bytes = pdfStore.get(state.bg.pdfKey);
        if (bytes && bytes.length <= JSON_PDF_LIMIT) bg.sourcePdfBase64 = bytesToBase64(bytes);
      }
    }
    return {
      format: "plan-markup",
      version: 1,
      background: bg,
      marks: state.marks,
      visibility: state.visibility,
      legend: state.entries.map(function (entry) {
        return { id: entry.id, name: entry.name, short: entry.short, hex: entry.hex };
      }),
      strokeWidth: state.strokeWidth,
      textSize: state.textSize,
      opacity: state.opacity
    };
  }

  function downloadBlob(blob, name) {
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function downloadJson() {
    var doc = buildJson();
    if (state.bg && state.bg.kind === "pdf" && state.bg.pdfKey) {
      var bytes = pdfStore.get(state.bg.pdfKey);
      if (bytes && bytes.length > JSON_PDF_LIMIT) {
        toast("JSON has the current page image. The original PDF was left out because it is large.");
      }
    }
    downloadBlob(new Blob([JSON.stringify(doc)], { type: "application/json" }), "plan-markup.json");
  }

  function sanitizeMark(m) {
    var types = { highlighter: 1, line: 1, polyline: 1, polygon: 1, rect: 1, text: 1 };
    if (!m || !types[m.type] || !serviceById(m.service)) return null;
    var width = Number(m.width);
    var base = {
      id: typeof m.id === "string" && m.id ? m.id : uid(),
      type: m.type,
      service: m.service,
      width: Number.isFinite(width) && width > 0 ? width : 4
    };
    if (m.type !== "text" && typeof m.alpha === "number" && Number.isFinite(m.alpha)) {
      base.alpha = Math.min(1, Math.max(0, m.alpha));
    }
    if (m.type === "text") {
      if (typeof m.text !== "string" || !m.text.trim()) return null;
      if (!Number.isFinite(Number(m.x)) || !Number.isFinite(Number(m.y))) return null;
      base.text = m.text.slice(0, 80);
      base.x = Number(m.x);
      base.y = Number(m.y);
      base.fontSize = Number.isFinite(Number(m.fontSize)) ? Number(m.fontSize) : 15;
      return base;
    }
    if (m.type === "rect") {
      var vals = [m.x, m.y, m.w, m.h].map(Number);
      if (!vals.every(Number.isFinite)) return null;
      var n = normalizeRect(vals[0], vals[1], vals[2], vals[3]);
      if (n.w < 1 || n.h < 1) return null;
      base.x = n.x; base.y = n.y; base.w = n.w; base.h = n.h;
      return base;
    }
    if (!Array.isArray(m.points) || m.points.length < 2) return null;
    if (m.type === "polygon" && m.points.length < 3) return null;
    var points = [];
    for (var i = 0; i < m.points.length; i++) {
      var p = m.points[i];
      if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) return null;
      points.push({ x: Number(p.x), y: Number(p.y) });
    }
    base.points = points;
    return base;
  }

  async function applyDocument(doc) {
    if (!doc || doc.format !== "plan-markup" || doc.version !== 1) {
      toast("That JSON is not a plan-markup file.");
      return;
    }
    var marks = [];
    if (Array.isArray(doc.marks)) {
      doc.marks.forEach(function (m) {
        var clean = sanitizeMark(m);
        if (clean) marks.push(clean);
      });
    }
    var visibility = defaultVisibility();
    if (doc.visibility && typeof doc.visibility === "object") {
      DEFAULT_ENTRIES.forEach(function (s) {
        if (typeof doc.visibility[s.id] === "boolean") visibility[s.id] = doc.visibility[s.id];
      });
    }
    var bg = null;
    var image = null;
    if (doc.background && doc.background.dataUrl && /^data:image\/(png|jpeg|webp);/i.test(doc.background.dataUrl)) {
      image = await loadImage(doc.background.dataUrl);
      var pdfKey = null;
      if (doc.background.kind === "pdf" && typeof doc.background.sourcePdfBase64 === "string" && doc.background.sourcePdfBase64.length) {
        try { pdfKey = storePdf(base64ToBytes(doc.background.sourcePdfBase64)); }
        catch (err) { pdfKey = null; toast("Opened the page image. The embedded PDF could not be read."); }
      }
      bg = {
        name: String(doc.background.name || "background"),
        kind: doc.background.kind === "pdf" ? "pdf" : "image",
        page: Number(doc.background.page) || 1,
        pageCount: Number(doc.background.pageCount) || 1,
        pdfKey: pdfKey,
        width: image.naturalWidth,
        height: image.naturalHeight,
        mime: doc.background.mime || "image/png",
        dataUrl: doc.background.dataUrl,
        dpi: doc.background.dpi || null,
        sha256: doc.background.sha256 || null
      };
    }
    applyLegend(doc.legend);
    if (doc.strokeWidth != null) applyStrokeWidth(doc.strokeWidth);
    if (doc.textSize != null) applyTextSize(doc.textSize);
    if (!applyOpacity(doc.opacity)) state.opacity = 1;
    pushHistory();
    state.marks = marks;
    state.visibility = visibility;
    state.bg = bg;
    bgImage = image;
    state.selectedId = null;
    draft = null;
    cancelText();
    centre();
    changed();
  }

  async function openJsonFile(file) {
    try {
      var text = await file.text();
      var doc = JSON.parse(text);
      await applyDocument(doc);
    } catch (err) {
      console.error(err);
      toast("Could not open that JSON.");
    }
  }

  function ascii(s) {
    return String(s || "").replace(/[^\x20-\x7E]/g, "");
  }

  function fitPdfLabel(font, text, size, maxW) {
    var s = ascii(text) || " ";
    if (font.widthOfTextAtSize(s, size) <= maxW) return s;
    while (s.length > 1 && font.widthOfTextAtSize(s + "...", size) > maxW) s = s.slice(0, -1);
    return s + "...";
  }

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }

  function exportWorldSize() {
    if (state.bg && state.bg.width && state.bg.height) {
      return { x: 0, y: 0, w: state.bg.width, h: state.bg.height };
    }
    var b = contentBounds();
    return { x: b.x, y: b.y, w: Math.max(1, b.w), h: Math.max(1, b.h) };
  }

  function paintExportLegend(context, area) {
    var entries = usedLegendEntries();
    if (!entries.length) entries = state.entries.slice();
    var shortSide = Math.min(area.w, area.h);
    var fontSize = Math.max(10, Math.round(shortSide * 0.022));
    var pad = Math.round(fontSize * 0.7);
    var rowH = Math.round(fontSize * 1.45);
    var sw = Math.round(fontSize * 1.15);
    context.save();
    context.font = "600 " + fontSize + "px system-ui, sans-serif";
    var title = "Legend";
    var maxText = context.measureText(title).width;
    entries.forEach(function (entry) {
      maxText = Math.max(maxText, context.measureText(entry.name || "").width);
    });
    var boxW = Math.min(area.w - pad * 2, pad * 2 + sw + fontSize * 0.55 + maxText);
    var boxH = pad * 2 + rowH * (entries.length + 1);
    if (boxH > area.h - pad * 2) {
      var fit = (area.h - pad * 2) / boxH;
      fontSize = Math.max(8, fontSize * fit);
      pad = Math.round(fontSize * 0.7);
      rowH = Math.round(fontSize * 1.45);
      sw = Math.round(fontSize * 1.15);
      boxW = Math.min(area.w - pad * 2, boxW);
      boxH = pad * 2 + rowH * (entries.length + 1);
    }
    var x = area.x + area.w - pad - boxW;
    var y = area.y + pad;
    context.fillStyle = "rgba(255, 252, 248, 0.92)";
    context.strokeStyle = "rgba(42, 63, 54, 0.35)";
    context.lineWidth = Math.max(1, fontSize * 0.06);
    context.fillRect(x, y, boxW, boxH);
    context.strokeRect(x + 0.5, y + 0.5, boxW - 1, boxH - 1);
    context.fillStyle = "#5C584F";
    context.font = "700 " + fontSize + "px system-ui, sans-serif";
    context.textBaseline = "middle";
    context.fillText(title, x + pad, y + pad + rowH * 0.5);
    context.font = "500 " + fontSize + "px system-ui, sans-serif";
    entries.forEach(function (entry, i) {
      var ry = y + pad + rowH * (i + 1.5);
      var off = state.visibility[entry.id] === false;
      context.globalAlpha = off ? 0.4 : 1;
      context.fillStyle = entry.hex;
      context.fillRect(x + pad, ry - sw / 2, sw, sw * 0.72);
      context.fillStyle = "#1C1B18";
      context.fillText(entry.name || "", x + pad + sw + fontSize * 0.45, ry);
      context.globalAlpha = 1;
    });
    context.restore();
  }

  function rasterExportOverlay(area, includeLegend, includeBackground) {
    var maxEdge = 3200;
    var scale = Math.min(maxEdge / area.w, maxEdge / area.h, 2);
    if (!isFinite(scale) || scale <= 0) scale = 1;
    var raster = document.createElement("canvas");
    raster.width = Math.max(1, Math.round(area.w * scale));
    raster.height = Math.max(1, Math.round(area.h * scale));
    var rctx = raster.getContext("2d");
    rctx.setTransform(scale, 0, 0, scale, -area.x * scale, -area.y * scale);
    if (includeBackground && bgImage && state.bg) {
      rctx.drawImage(bgImage, 0, 0, state.bg.width, state.bg.height);
    }
    var ordered = marksInDrawOrder();
    for (var i = 0; i < ordered.length; i++) drawMark(rctx, ordered[i].m);
    if (includeLegend) paintExportLegend(rctx, area);
    return dataUrlToBytes(raster.toDataURL("image/png"));
  }

  function clampPageSize(w, h) {
    var limit = 14400;
    var f = Math.min(1, limit / w, limit / h);
    return { w: Math.max(1, w * f), h: Math.max(1, h * f) };
  }

  async function copiedOriginalPdfPage() {
    if (!state.bg || state.bg.kind !== "pdf" || !state.bg.pdfKey) return null;
    var bytes = pdfStore.get(state.bg.pdfKey);
    if (!bytes || !bytes.length) return null;
    var src = await PDFLib.PDFDocument.load(bytes.slice(0), { ignoreEncryption: true });
    var index = Math.max(0, (Number(state.bg.page) || 1) - 1);
    if (index >= src.getPageCount()) return null;
    var srcPage = src.getPage(index);
    var rot = srcPage.getRotation() ? srcPage.getRotation().angle : 0;
    rot = ((rot % 360) + 360) % 360;
    if (rot !== 0) return null;
    var doc = await PDFLib.PDFDocument.create();
    var copied = await doc.copyPages(src, [index]);
    doc.addPage(copied[0]);
    return { doc: doc, page: copied[0] };
  }

  async function exportPdf(includeLegend) {
    closeMenus();
    if (!window.PDFLib) { toast("PDF export library failed to load."); return; }
    setStatus("Exporting…");
    try {
      var area = exportWorldSize();
      var copied = null;
      try { copied = await copiedOriginalPdfPage(); }
      catch (err) { copied = null; }

      var doc;
      var page;
      var box;
      if (copied) {
        doc = copied.doc;
        page = copied.page;
        var crop = page.getCropBox();
        box = { x: crop.x, y: crop.y, w: crop.width, h: crop.height };
        var overlay = rasterExportOverlay(area, includeLegend, false);
        var png = await doc.embedPng(overlay);
        page.drawImage(png, { x: box.x, y: box.y, width: box.w, height: box.h });
      } else {
        var pageW;
        var pageH;
        if (state.bg && state.bg.kind === "pdf" && state.bg.dpi) {
          pageW = state.bg.width * 72 / state.bg.dpi;
          pageH = state.bg.height * 72 / state.bg.dpi;
        } else if (state.bg) {
          pageW = state.bg.width;
          pageH = state.bg.height;
        } else {
          pageW = area.w;
          pageH = area.h;
        }
        var size = clampPageSize(pageW, pageH);
        doc = await PDFLib.PDFDocument.create();
        page = doc.addPage([size.w, size.h]);
        var flat = rasterExportOverlay(area, includeLegend, true);
        var img = await doc.embedPng(flat);
        page.drawImage(img, { x: 0, y: 0, width: size.w, height: size.h });
      }
      doc.setTitle("plan-markup");
      doc.setCreator("plan-markup");
      var out = await doc.save();
      downloadBlob(new Blob([out], { type: "application/pdf" }), includeLegend ? "plan-markup-legend.pdf" : "plan-markup.pdf");
      setStatus("Saved · IndexedDB");
    } catch (err) {
      console.error(err);
      toast("Could not export the PDF.");
      setStatus(db ? "Saved · IndexedDB" : "IndexedDB unavailable");
    }
  }

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open("plan-markup", 1);
      req.onupgradeneeded = function () {
        var database = req.result;
        if (!database.objectStoreNames.contains("kv")) database.createObjectStore("kv");
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbGet(key) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction("kv", "readonly");
      var req = tx.objectStore("kv").get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbSet(key, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(value, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function buildPersistPayload() {
    var pdfKey = state.bg && state.bg.pdfKey;
    var bytes = pdfKey ? pdfStore.get(pdfKey) : null;
    var storeBytes = bytes && bytes.length <= 30 * 1024 * 1024 ? bytes : null;
    return {
      format: "plan-markup",
      version: 1,
      marks: structuredClone(state.marks),
      visibility: Object.assign({}, state.visibility),
      bg: state.bg ? Object.assign({}, state.bg) : null,
      pdfBytes: storeBytes,
      camera: { zoom: state.zoom, panX: state.panX, panY: state.panY },
      tool: state.tool,
      service: state.service,
      weight: state.weight,
      strokeWidth: state.strokeWidth,
      textSize: state.textSize,
      opacity: state.opacity,
      legendHidden: !!state.legendHidden,
      legend: state.entries.map(function (entry) {
        return { id: entry.id, name: entry.name, short: entry.short, hex: entry.hex };
      })
    };
  }

  async function persist() {
    if (!db) return;
    await idbSet("project", buildPersistPayload());
    setStatus("Saved · IndexedDB");
  }

  async function loadProject() {
    var rec = await idbGet("project");
    if (!rec || rec.format !== "plan-markup") return false;
    state.marks = [];
    if (Array.isArray(rec.marks)) {
      rec.marks.forEach(function (m) {
        var clean = sanitizeMark(m);
        if (clean) state.marks.push(clean);
      });
    }
    state.visibility = defaultVisibility();
    if (rec.visibility) {
      DEFAULT_ENTRIES.forEach(function (s) {
        if (typeof rec.visibility[s.id] === "boolean") state.visibility[s.id] = rec.visibility[s.id];
      });
    }
    if (rec.legend) applyLegend(rec.legend);
    if (rec.strokeWidth != null) applyStrokeWidth(rec.strokeWidth);
    else if (THICK[rec.weight]) applyStrokeWidth(THICK[rec.weight]);
    if (rec.textSize != null) applyTextSize(rec.textSize);
    if (!applyOpacity(rec.opacity)) state.opacity = 1;
    state.legendHidden = rec.legendHidden === true;
    state.bg = rec.bg || null;
    if (state.bg && state.bg.pdfKey && rec.pdfBytes) {
      var bytes = rec.pdfBytes instanceof Uint8Array ? rec.pdfBytes : new Uint8Array(rec.pdfBytes);
      pdfStore.set(state.bg.pdfKey, bytes);
    }
    if (TOOLS.indexOf(rec.tool) >= 0) state.tool = rec.tool;
    if (serviceById(rec.service)) state.service = rec.service;
    if (state.bg && state.bg.dataUrl) {
      try { await syncBgImage(); }
      catch (err) { state.bg = null; bgImage = null; toast("Saved floor plan could not be restored."); }
    }
    var cam = rec.camera;
    if (cam && [cam.zoom, cam.panX, cam.panY].every(Number.isFinite) && cam.zoom > 0) {
      state.zoom = cam.zoom;
      state.panX = cam.panX;
      state.panY = cam.panY;
      return true;
    }
    return false;
  }

  function bindAppearance() {
    $("colourPick").addEventListener("input", function () {
      var entry = serviceById(state.service);
      var hex = parseHex($("colourPick").value);
      if (!entry || !hex) return;
      entry.hex = hex;
      if (document.activeElement !== $("colourHex")) $("colourHex").value = hex;
      updateChrome();
      render();
      scheduleSave({ quiet: true });
    });
    function commitHex() {
      var entry = serviceById(state.service);
      if (!entry) return;
      var hex = parseHex($("colourHex").value);
      if (!hex) {
        $("colourHex").value = entry.hex;
        return;
      }
      entry.hex = hex;
      updateChrome();
      render();
      scheduleSave({ quiet: true });
    }
    $("colourHex").addEventListener("change", commitHex);
    $("colourHex").addEventListener("blur", commitHex);
    $("colourHex").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); $("colourHex").blur(); }
    });
    $("entryName").addEventListener("input", function () {
      var entry = serviceById(state.service);
      if (!entry) return;
      var trimmed = $("entryName").value.trim().slice(0, 48);
      if (trimmed === entry.name) return;
      entry.name = trimmed;
      entry.short = trimmed;
      updateChrome();
      render();
      scheduleSave({ quiet: true });
    });
    function liveNumber(input, apply) {
      input.addEventListener("input", function () {
        if (input.value === "" || input.value === "-") return;
        if (!apply(input.value)) return;
        updateChrome();
        render();
        scheduleSave({ quiet: true });
      });
      input.addEventListener("blur", function () {
        if (!apply(input.value)) input.value = input === $("strokeSize") ? String(state.strokeWidth) : String(state.textSize);
        updateChrome();
        render();
        scheduleSave({ quiet: true });
      });
    }
    liveNumber($("strokeSize"), applyStrokeWidth);
    liveNumber($("textSize"), applyTextSize);
    var opacityInput = $("opacityValue");
    var opacitySliderEl = $("opacitySlider");
    if (opacitySliderEl) {
      opacitySliderEl.addEventListener("input", function () {
        if (!applyOpacity(opacitySliderEl.value)) return;
        if (opacityInput) opacityInput.value = opacityPercentText();
        updateChrome();
        render();
        scheduleSave({ quiet: true });
      });
    }
    if (opacityInput) {
      opacityInput.addEventListener("change", function () {
        if (!applyOpacityInput(opacityInput.value)) opacityInput.value = opacityPercentText();
        if (opacitySliderEl) opacitySliderEl.value = String(state.opacity);
        updateChrome();
        render();
        scheduleSave({ quiet: true });
      });
      opacityInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          opacityInput.blur();
        }
      });
      opacityInput.addEventListener("blur", function () {
        if (!applyOpacityInput(opacityInput.value)) opacityInput.value = opacityPercentText();
        else opacityInput.value = opacityPercentText();
        if (opacitySliderEl) opacitySliderEl.value = String(state.opacity);
        updateChrome();
        render();
        scheduleSave({ quiet: true });
      });
    }
  }

  function bind() {
    $("btnUpload").addEventListener("click", function () { $("fileInput").click(); });
    $("fileInput").addEventListener("change", function () {
      var file = $("fileInput").files && $("fileInput").files[0];
      $("fileInput").value = "";
      ingestFile(file);
    });
    $("btnOpen").addEventListener("click", function () { $("jsonInput").click(); });
    $("jsonInput").addEventListener("change", function () {
      var file = $("jsonInput").files && $("jsonInput").files[0];
      $("jsonInput").value = "";
      if (file) openJsonFile(file);
    });
    $("btnDownload").addEventListener("click", downloadJson);
    $("btnUndo").addEventListener("click", undo);
    $("btnRedo").addEventListener("click", redo);
    $("btnPage").addEventListener("click", function () { toggleMenu("page"); });
    $("btnExport").addEventListener("click", function () { toggleMenu("export"); });
    $("btnMore").addEventListener("click", function () { toggleMenu("more"); });
    $("exportOriginal").addEventListener("click", function () { exportPdf(false); });
    $("exportOriginalLegend").addEventListener("click", function () { exportPdf(true); });
    $("btnClear").addEventListener("click", clearCanvas);
    $("btnRemoveBg").addEventListener("click", removeBackground);
    function goCentre() { centre(); scheduleSave({ quiet: true }); }
    $("btnCentre").addEventListener("click", goCentre);
    if ($("btnFloatCentre")) $("btnFloatCentre").addEventListener("click", goCentre);
    if ($("btnEmptyUpload")) $("btnEmptyUpload").addEventListener("click", function () { $("fileInput").click(); });
    if ($("moreOpen")) $("moreOpen").addEventListener("click", function () { closeMenus(); $("jsonInput").click(); });
    if ($("moreDownload")) $("moreDownload").addEventListener("click", function () { closeMenus(); downloadJson(); });
    if ($("moreExportOriginal")) $("moreExportOriginal").addEventListener("click", function () { closeMenus(); exportPdf(false); });
    if ($("moreExportOriginalLegend")) $("moreExportOriginalLegend").addEventListener("click", function () { closeMenus(); exportPdf(true); });
    if ($("btnStyle")) $("btnStyle").addEventListener("click", function () {
      closeMenus();
      setStyleOpen(!(appEl && appEl.classList.contains("style-open")));
    });
    if ($("btnStyleDone")) $("btnStyleDone").addEventListener("click", closeStyleSheet);
    if (styleRail) {
      var railScroll = styleRail.querySelector(".rail-scroll");
      if (railScroll) railScroll.addEventListener("scroll", updateRailScrollCue, { passive: true });
    }
    $("btnHideLegend").addEventListener("click", function () {
      state.legendHidden = true;
      updateChrome();
      scheduleSave({ quiet: true });
    });
    $("btnShowLegend").addEventListener("click", function () {
      state.legendHidden = false;
      updateChrome();
      scheduleSave({ quiet: true });
    });

    document.querySelectorAll(".tool").forEach(function (btn) {
      btn.addEventListener("click", function () { setTool(btn.getAttribute("data-tool")); });
    });
    document.querySelectorAll(".svc-pick").forEach(function (btn) {
      btn.addEventListener("click", function () { setService(btn.getAttribute("data-service")); });
    });
    document.querySelectorAll(".eye").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleEye(btn.getAttribute("data-eye"));
      });
    });
    document.querySelectorAll(".w").forEach(function (btn) {
      btn.addEventListener("click", function () { setWeight(btn.getAttribute("data-weight")); });
    });
    bindAppearance();

    surface.addEventListener("pointerdown", onPointerDown);
    surface.addEventListener("pointermove", onPointerMove);
    surface.addEventListener("pointerup", endPointer);
    surface.addEventListener("pointercancel", endPointer);
    surface.addEventListener("wheel", onWheel, { passive: false });
    surface.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    stage.addEventListener("dragover", function (e) { e.preventDefault(); });
    stage.addEventListener("drop", function (e) {
      e.preventDefault();
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) ingestFile(file);
    });

    textInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); commitText(); }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancelText();
        updateChrome();
        render();
      }
    });
    textInput.addEventListener("blur", function () {
      setTimeout(function () {
        if (textInput.hidden || document.activeElement === textInput) return;
        commitText();
      }, 0);
    });

    document.addEventListener("pointerdown", function (e) {
      if (!e.target.closest || !e.target.closest(".menu-wrap")) closeMenus();
      if (appEl && appEl.classList.contains("style-open")) {
        var t = e.target;
        if (t && t.closest && !t.closest("#styleRail") && !t.closest("#btnStyle") && !t.closest("#btnStyleDone") && !t.closest("#surface") && !t.closest(".bottom-tools") && !t.closest(".top")) {
          closeStyleSheet();
        }
      }
    });
    if (typeof compactMq.addEventListener === "function") {
      compactMq.addEventListener("change", function () {
        if (!compactMq.matches) closeStyleSheet();
        updateChrome();
        resize();
        render();
      });
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", function () {
      spaceDown = false;
      stage.classList.remove("space-pan");
    });

    var prevW = 0, prevH = 0;
    var observer = new ResizeObserver(function () {
      var cx = prevW ? (prevW / 2 - state.panX) / state.zoom : 0;
      var cy = prevH ? (prevH / 2 - state.panY) / state.zoom : 0;
      resize();
      if (prevW && prevH && (prevW !== state.viewW || prevH !== state.viewH)) {
        state.panX = state.viewW / 2 - cx * state.zoom;
        state.panY = state.viewH / 2 - cy * state.zoom;
      }
      prevW = state.viewW;
      prevH = state.viewH;
      render();
    });
    observer.observe(stage);
  }

  window.__planMarkup = {
    ready: false,
    get services() { return state.entries; },
    getState: function () {
      return {
        tool: state.tool,
        service: state.service,
        weight: state.weight,
        strokeWidth: state.strokeWidth,
        textSize: state.textSize,
        opacity: state.opacity,
        legendHidden: !!state.legendHidden,
        entries: state.entries.map(function (entry) {
          return { id: entry.id, short: entry.short, name: entry.name, hex: entry.hex };
        }),
        markCount: state.marks.length,
        types: state.marks.map(function (m) { return m.type; }),
        markWidths: state.marks.map(function (m) { return m.width; }),
        markFontSizes: state.marks.map(function (m) { return m.fontSize || null; }),
        markServices: state.marks.map(function (m) { return m.service; }),
        visibility: Object.assign({}, state.visibility),
        page: state.bg ? state.bg.page : null,
        pageCount: state.bg ? state.bg.pageCount : null,
        bgName: state.bg ? state.bg.name : null,
        bgKind: state.bg ? state.bg.kind : null,
        zoom: state.zoom,
        past: past.length,
        future: future.length
      };
    }
  };

  async function init() {
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("vendor/pdf.worker.min.js", document.baseURI).href;
    }
    bind();
    resize();
    var restored = false;
    try {
      db = await idbOpen();
      restored = await loadProject();
      if (!restored && !state.bg && !state.marks.length) await persist();
    } catch (err) {
      console.error(err);
      setStatus("IndexedDB unavailable");
    }
    resize();
    if (!restored) centre();
    updateChrome();
    render();
    if (db) setStatus("Saved · IndexedDB");
    window.__planMarkup.ready = true;
  }

  init();
})();
