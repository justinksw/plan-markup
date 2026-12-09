/**
 * PC desktop smoke for the plan-markup preview.
 * Run from the repo root while the site is served over HTTP:
 *   PUPPETEER_PATH=/tmp/pm-proof/node_modules/puppeteer-core \
 *   BASE=http://127.0.0.1:8765 \
 *   node proof/smoke.mjs
 */
import { createRequire } from "module";
import { execFileSync } from "child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, statSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_PATH || "puppeteer-core");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotDir = join(root, "proof");
const downloadDir = join(root, "proof", "downloads");
const base = process.env.BASE || "http://127.0.0.1:8765";
const chrome = process.env.CHROME || "/usr/local/bin/google-chrome";

const expected = [
  ["fire", "Fire", "rgb(198, 40, 40)", "#C62828"],
  ["elec", "Elec", "rgb(249, 168, 37)", "#F9A825"],
  ["mvac", "MVAC", "rgb(21, 101, 192)", "#1565C0"],
  ["plumb", "Plumb", "rgb(46, 125, 50)", "#2E7D32"],
  ["drain", "Drain", "rgb(109, 76, 65)", "#6D4C41"],
  ["hot", "Hot", "rgb(0, 137, 123)", "#00897B"],
  ["elv", "ELV", "rgb(106, 27, 154)", "#6A1B9A"],
  ["med", "Med gas", "rgb(173, 20, 87)", "#AD1457"],
  ["gen", "Gen", "rgb(55, 71, 79)", "#37474F"],
  ["clash", "Clash", "rgb(230, 81, 0)", "#E65100"]
];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function waitDownload(ext) {
  const start = Date.now();
  let last = -1;
  let stable = 0;
  let path = "";
  while (Date.now() - start < 20000) {
    const files = readdirSync(downloadDir).filter((f) => f.endsWith(ext) && !f.endsWith(".crdownload") && !f.endsWith(".tmp"));
    if (files.length) {
      path = join(downloadDir, files[0]);
      const size = statSync(path).size;
      if (size > 8 && size === last) stable += 1;
      else stable = 0;
      last = size;
      if (stable >= 3) {
        const head = readFileSync(path).subarray(0, 5).toString();
        if (ext === ".pdf" && head !== "%PDF-") throw new Error("download is not a pdf: " + head);
        return path;
      }
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("timed out waiting for " + ext + " in " + downloadDir + ": " + readdirSync(downloadDir).join(","));
}

async function shot(page, name) {
  const file = join(shotDir, name);
  await page.screenshot({ path: file });
  console.log("shot", name);
  return file;
}

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
});

mkdirSync(downloadDir, { recursive: true });
for (const f of readdirSync(downloadDir)) rmSync(join(downloadDir, f));

const page = await browser.newPage();
const logs = [];
page.on("console", (msg) => logs.push(msg.type() + ": " + msg.text()));
page.on("pageerror", (err) => logs.push("PAGEERROR: " + err.message));
page.on("dialog", async (dialog) => {
  console.log("dialog", dialog.message());
  await dialog.accept();
});

const cdp = await page.createCDPSession();
await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloadDir });

await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.goto(base + "/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);

const first = await page.evaluate(() => window.__planMarkup.getState());
assert(first.tool === "highlighter", "default tool " + first.tool);
assert(first.service === "gen", "default service " + first.service);
assert(first.weight === "hi", "default weight " + first.weight);
assert(first.markCount === 0, "fresh marks");

const chromeInfo = await page.evaluate(() => {
  const text = (id) => document.getElementById(id).textContent.trim();
  const menuDisplay = getComputedStyle(document.getElementById("moreMenu")).display;
  const clearInMenu = document.getElementById("moreMenu").contains(document.getElementById("btnClear"));
  const removeInMenu = document.getElementById("moreMenu").contains(document.getElementById("btnRemoveBg"));
  const tools = [...document.querySelectorAll(".tool")].map((el) => el.getAttribute("data-tool"));
  const services = [...document.querySelectorAll(".svc")].map((el) => ({
    id: el.getAttribute("data-c"),
    label: el.querySelector(".lab").textContent.trim(),
    bg: getComputedStyle(el.querySelector(".sw")).backgroundColor,
    active: el.classList.contains("active")
  }));
  const legend = document.getElementById("legend").innerText;
  const hiOpacity = window.__planMarkup.services.map((s) => [s.id, s.hex, s.hi]);
  const back = document.getElementById("btnCentre").getBoundingClientRect();
  const rail = document.querySelector(".rail").getBoundingClientRect();
  const canvas = document.getElementById("surface");
  return {
    badge: text("badge"),
    title: document.querySelector(".name").textContent.trim(),
    status: text("saveStatus"),
    zoom: text("zoomLabel"),
    hint: text("hintLabel"),
    foot: document.querySelector(".bottom").innerText,
    menuDisplay,
    clearInMenu,
    removeInMenu,
    tools,
    services,
    legend,
    hiOpacity,
    backBottom: Math.round(back.bottom),
    railBottom: Math.round(rail.bottom),
    canvasW: canvas.width,
    canvasH: canvas.height,
    bodyText: document.body.innerText
  };
});

assert(chromeInfo.badge === "Preview", "badge " + chromeInfo.badge);
assert(!chromeInfo.bodyText.includes("MOCKUP"), "MOCKUP leaked into the product");
assert(chromeInfo.title === "plan-markup", "title");
assert(chromeInfo.status === "Saved · IndexedDB", "status " + chromeInfo.status);
assert(chromeInfo.zoom.startsWith("Zoom "), "zoom");
assert(chromeInfo.hint.includes("Space+drag pan"), "hint");
assert(chromeInfo.hint.includes("Ctrl+Z"), "hint undo");
assert(!chromeInfo.foot.includes("PC desktop"), "footer " + chromeInfo.foot);
assert(chromeInfo.foot.includes("Zoom") && chromeInfo.foot.includes("Ctrl+Z"), "footer hints");
assert(chromeInfo.menuDisplay === "none", "more menu closed");
assert(chromeInfo.clearInMenu && chromeInfo.removeInMenu, "destructive actions in menu");
assert(JSON.stringify(chromeInfo.tools) === JSON.stringify(["select", "pan", "highlighter", "line", "polyline", "polygon", "rect", "text"]), "tools");
assert(chromeInfo.services.length === 10, "ten services");
chromeInfo.services.forEach((row, i) => {
  assert(row.id === expected[i][0], "order " + row.id);
  assert(row.label === expected[i][1], "label " + row.label);
  assert(row.bg === expected[i][2], row.id + " colour " + row.bg);
});
assert(chromeInfo.services[8].active, "Gen active");
assert(!chromeInfo.services.some((row) => row.label.toUpperCase() === "HVAC"), "HVAC label");
assert(chromeInfo.legend.includes("Fire services"), "legend fire");
assert(chromeInfo.legend.includes("MVAC"), "legend mvac");
assert(chromeInfo.legend.includes("not statutory HK code"), "legend honesty");
assert(chromeInfo.legend.includes("Markup aid, not CAD"), "legend cad");
assert(chromeInfo.legend.includes("Exports with PDF"), "legend export note");
chromeInfo.hiOpacity.forEach((row) => {
  const want = expected.find((e) => e[0] === row[0]);
  assert(row[1] === want[3], "hex " + row[0]);
});
const hi = Object.fromEntries(chromeInfo.hiOpacity.map((r) => [r[0], r[2]]));
assert(hi.gen === 0.25 && hi.clash === 0.4 && hi.mvac === 0.35, "highlighter opacity " + JSON.stringify(hi));
assert(chromeInfo.canvasW > 100 && chromeInfo.canvasH > 100, "canvas sized");
assert(Math.abs(chromeInfo.backBottom - chromeInfo.railBottom) < 24, "Back to centre pinned low " + chromeInfo.backBottom + " vs " + chromeInfo.railBottom);
assert(chromeInfo.bodyText.includes("Back to centre"), "back label");
assert(!/QEH|Block T|hospital OT/i.test(chromeInfo.bodyText), "real-site names");

await shot(page, "pc-1280-first-load.png");

await page.setViewport({ width: 1440, height: 800, deviceScaleFactor: 1 });
await page.waitForFunction(() => document.getElementById("surface").width > 0);
await new Promise((r) => setTimeout(r, 200));
await shot(page, "pc-1440-first-load.png");
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await new Promise((r) => setTimeout(r, 200));

await page.click("#btnMore");
await page.waitForSelector("#moreMenu.open");
await shot(page, "secondary-menu.png");
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.getElementById("moreMenu").classList.contains("open"));

const upload = await page.$("#fileInput");
await upload.uploadFile(join(root, "samples", "synthetic-floorplan.png"));
await page.waitForFunction(() => window.__planMarkup.getState().bgKind === "image");
await new Promise((r) => setTimeout(r, 150));

const box = await page.$eval("#surface", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});

await page.mouse.move(box.x + 180, box.y + 170);
await page.mouse.down();
await page.mouse.move(box.x + 520, box.y + 210, { steps: 12 });
await page.mouse.up();
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 1);

await page.click('.svc-pick[data-service="mvac"]');
await page.click('.tool[data-tool="line"]');
await page.mouse.click(box.x + 260, box.y + 250);
await page.mouse.click(box.x + 260, box.y + 470);
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 2);

await page.click('.svc-pick[data-service="gen"]');
await page.click('.tool[data-tool="text"]');
await page.mouse.click(box.x + 340, box.y + 300);
await page.waitForSelector("#textInput:not([hidden])");
await page.focus("#textInput");
await page.keyboard.type("verify on site");
await page.keyboard.press("Enter");
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 3);
const drawn = await page.evaluate(() => window.__planMarkup.getState());
assert(JSON.stringify(drawn.types) === JSON.stringify(["highlighter", "line", "text"]), "types " + drawn.types);
assert(JSON.stringify(drawn.markServices) === JSON.stringify(["gen", "mvac", "gen"]), "services " + drawn.markServices);
await page.waitForFunction(() => document.getElementById("saveStatus").textContent === "Saved · IndexedDB");
await shot(page, "after-draw.png");

await page.keyboard.down("Control");
await page.keyboard.press("KeyZ");
await page.keyboard.up("Control");
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 2);
const undone = await page.evaluate(() => window.__planMarkup.getState());
assert(JSON.stringify(undone.types) === JSON.stringify(["highlighter", "line"]), "after undo " + undone.types);
await page.waitForFunction(() => document.getElementById("saveStatus").textContent === "Saved · IndexedDB");
await shot(page, "after-undo.png");

await page.keyboard.down("Control");
await page.keyboard.down("Shift");
await page.keyboard.press("KeyZ");
await page.keyboard.up("Shift");
await page.keyboard.up("Control");
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 3);
await page.keyboard.down("Control");
await page.keyboard.press("KeyZ");
await page.keyboard.up("Control");
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 2);

await page.click('.eye[data-eye="fire"]');
const eyed = await page.evaluate(() => {
  const eye = document.querySelector('.eye[data-eye="fire"]');
  return {
    state: window.__planMarkup.getState().visibility.fire,
    off: eye.classList.contains("off"),
    legendDim: document.querySelector('.legend .row[data-legend="fire"]').classList.contains("dim")
  };
});
assert(eyed.state === false && eyed.off && eyed.legendDim, "fire eye " + JSON.stringify(eyed));
await shot(page, "eye-hidden.png");

for (const f of readdirSync(downloadDir)) rmSync(join(downloadDir, f));
await page.click("#btnDownload");
const jsonPath = await waitDownload(".json");
const json = JSON.parse(readFileSync(jsonPath, "utf8"));
assert(json.format === "plan-markup" && json.version === 1, "json format");
assert(json.marks.length === 2, "json marks " + json.marks.length);
assert(json.marks[0].type === "highlighter" && json.marks[1].type === "line", "json types");
assert(json.visibility.fire === false, "json visibility");
assert(json.background && json.background.kind === "image", "json bg");
assert(json.background.dataUrl.startsWith("data:image/"), "json image");
assert(json.marks[0].points[0].x != null, "world coords");
writeFileSync(join(shotDir, "roundtrip.json"), JSON.stringify({
  format: json.format,
  version: json.version,
  markTypes: json.marks.map((m) => m.type),
  markServices: json.marks.map((m) => m.service),
  visibilityFire: json.visibility.fire,
  background: { name: json.background.name, kind: json.background.kind, width: json.background.width, height: json.background.height }
}, null, 2));

await page.click("#btnMore");
await page.waitForSelector("#moreMenu.open");
await page.click("#btnClear");
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 0);
assert((await page.evaluate(() => window.__planMarkup.getState().bgKind)) === "image", "clear keeps background");

const jsonInput = await page.$("#jsonInput");
await jsonInput.uploadFile(jsonPath);
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 2);
const reopened = await page.evaluate(() => window.__planMarkup.getState());
assert(reopened.visibility.fire === false, "reopen eye");
assert(reopened.bgKind === "image", "reopen bg");
await shot(page, "reopened-json.png");

await page.reload({ waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);
const restored = await page.evaluate(() => window.__planMarkup.getState());
assert(restored.markCount === 2, "idb marks " + restored.markCount);
assert(restored.visibility.fire === false, "idb eye");
assert(restored.bgKind === "image", "idb bg");
console.log("indexeddb restore", restored);

for (const f of readdirSync(downloadDir)) rmSync(join(downloadDir, f));
await page.click("#btnExport");
await page.waitForSelector("#exportMenu.open");
await page.click("#exportA4");
const pdfPath = await waitDownload(".pdf");
const pdfBytes = readFileSync(pdfPath);
assert(pdfBytes.subarray(0, 5).toString().startsWith("%PDF"), "pdf header " + pdfBytes.subarray(0, 8).toString());
writeFileSync(join(shotDir, "export-a4.pdf"), pdfBytes);
console.log("pdf bytes", pdfBytes.length);

const pdfText = await page.evaluate(async () => {
  const res = await fetch("proof/export-a4.pdf");
  const data = new Uint8Array(await res.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data }).promise;
  const pdfPage = await doc.getPage(1);
  const content = await pdfPage.getTextContent();
  const text = content.items.map((item) => item.str).join("\n");
  const vp = pdfPage.getViewport({ scale: 1.15 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  await pdfPage.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
  return { text, png: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
});
assert(pdfText.text.includes("LEGEND"), "pdf legend heading");
assert(pdfText.text.includes("Fire services"), "pdf fire");
assert(pdfText.text.includes("MVAC"), "pdf mvac");
assert(pdfText.text.includes("not statutory HK code"), "pdf honesty");
assert(pdfText.text.includes("Markup aid"), "pdf markup aid");
assert(!pdfText.text.includes("HVAC"), "pdf hvac");
writeFileSync(join(shotDir, "export-a4-render.png"), Buffer.from(pdfText.png.split(",")[1], "base64"));
console.log("pdf text ok", pdfText.width, pdfText.height);

for (const f of readdirSync(downloadDir)) rmSync(join(downloadDir, f));
await page.click("#btnExport");
await page.waitForSelector("#exportMenu.open");
await page.click("#exportA3");
const a3Path = await waitDownload(".pdf");
const a3Bytes = readFileSync(a3Path);
assert(a3Bytes.subarray(0, 5).toString().startsWith("%PDF"), "a3 header");
execFileSync("python3", ["-c", `
from pypdf import PdfReader
r = PdfReader(${JSON.stringify(a3Path)})
box = [float(v) for v in r.pages[0].mediabox]
text = r.pages[0].extract_text() or ""
assert abs(box[2] - 1190.55) < 0.2 and abs(box[3] - 841.89) < 0.2, box
assert "A3 landscape" in text and "LEGEND" in text and "MVAC" in text
`], { stdio: "inherit" });
writeFileSync(join(shotDir, "export-a3.pdf"), a3Bytes);
console.log("a3 bytes", a3Bytes.length);

const pdfUpload = await page.$("#fileInput");
await pdfUpload.uploadFile(join(root, "samples", "two-page-sample.pdf"));
await page.waitForFunction(() => {
  const s = window.__planMarkup.getState();
  return s.bgKind === "pdf" && s.pageCount === 2 && s.page === 1;
});
await page.click("#btnPage");
await page.waitForSelector("#pageMenu.open");
await shot(page, "page-picker.png");
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("#pageMenu button")].find((b) => b.textContent.trim() === "Page 2");
  if (!btn) throw new Error("Page 2 missing");
  btn.click();
});
await page.waitForFunction(() => window.__planMarkup.getState().page === 2, { timeout: 15000 });
await page.waitForFunction(() => document.getElementById("saveStatus").textContent === "Saved · IndexedDB");
await shot(page, "pdf-page-2.png");
const page2 = await page.evaluate(() => window.__planMarkup.getState());
assert(page2.page === 2 && page2.pageCount === 2, "page 2 " + JSON.stringify(page2));

const box2 = await page.$eval("#surface", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y };
});
await page.click('.tool[data-tool="polyline"]');
await page.mouse.click(box2.x + 140, box2.y + 180);
await page.mouse.click(box2.x + 280, box2.y + 200);
await page.mouse.click(box2.x + 300, box2.y + 320);
await page.keyboard.press("Enter");
await page.waitForFunction(() => window.__planMarkup.getState().types.includes("polyline"));

await page.click('.tool[data-tool="rect"]');
await page.mouse.move(box2.x + 420, box2.y + 160);
await page.mouse.down();
await page.mouse.move(box2.x + 620, box2.y + 280, { steps: 6 });
await page.mouse.up();
await page.waitForFunction(() => window.__planMarkup.getState().types.includes("rect"));

const beforeSelect = await page.evaluate(() => window.__planMarkup.getState().markCount);
await page.click('.tool[data-tool="select"]');
await page.mouse.move(box2.x + 500, box2.y + 210);
await page.mouse.down();
await page.mouse.move(box2.x + 540, box2.y + 250, { steps: 4 });
await page.mouse.up();
await page.keyboard.press("Delete");
await page.waitForFunction((n) => window.__planMarkup.getState().markCount === n - 1, {}, beforeSelect);
const afterDelete = await page.evaluate(() => window.__planMarkup.getState());
assert(!afterDelete.types.includes("rect"), "rect deleted " + afterDelete.types);
assert(afterDelete.types.includes("polyline"), "polyline kept");
await page.waitForFunction(() => document.getElementById("saveStatus").textContent === "Saved · IndexedDB");
await shot(page, "after-extra-tools.png");

await page.click("#btnCentre");
const centred = await page.evaluate(() => window.__planMarkup.getState().zoom);
assert(centred > 0.05 && centred < 3, "centre zoom " + centred);

writeFileSync(join(shotDir, "smoke-log.txt"), logs.join("\n"));
console.log("SMOKE OK");
if (logs.some((l) => l.startsWith("PAGEERROR"))) {
  console.log(logs.filter((l) => l.startsWith("PAGEERROR")).join("\n"));
  throw new Error("page errors");
}
await browser.close();
