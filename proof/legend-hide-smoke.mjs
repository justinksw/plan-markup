/**
 * Hide the on-screen legend; keep it in the PDF. Drop the status-bar sentence.
 *   PUPPETEER_PATH=/tmp/pm-proof/node_modules/puppeteer-core \
 *   BASE=http://127.0.0.1:8765 node proof/legend-hide-smoke.mjs
 */
import { createRequire } from "module";
import { execFileSync } from "child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_PATH || "puppeteer-core");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = process.env.BASE || "http://127.0.0.1:8765";
const downloadDir = join(root, "proof", "downloads");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function shot(page, name) {
  await page.screenshot({ path: join(root, "proof", name) });
  console.log("shot", name);
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
});
mkdirSync(downloadDir, { recursive: true });
const page = await browser.newPage();
page.on("pageerror", (err) => console.log("PAGEERROR", err.message));
const cdp = await page.createCDPSession();
await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloadDir });
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.goto(base + "/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);

const shown = await page.evaluate(() => {
  const bar = document.querySelector(".bottom").innerText;
  const hide = document.getElementById("btnHideLegend");
  const legend = document.getElementById("legend");
  const show = document.getElementById("btnShowLegend");
  const head = legend.querySelector(".legend-head");
  return {
    bar,
    badge: document.getElementById("badge").textContent.trim(),
    legendHidden: legend.hidden,
    showHidden: show.hidden,
    hideText: hide.textContent.trim(),
    hideInHead: head.contains(hide),
    foot: document.querySelector(".legend .foot").textContent.trim()
  };
});
assert(shown.badge === "Preview", "badge");
assert(!shown.bar.includes("PC desktop") && !shown.bar.includes("markup aid, not CAD"), shown.bar);
assert(shown.bar.includes("Zoom") && shown.bar.includes("Space+drag pan") && shown.bar.includes("Ctrl+Z"), shown.bar);
assert(shown.legendHidden === false && shown.showHidden === true, "legend should start visible");
assert(shown.hideInHead && shown.hideText === "Hide", "hide control");
assert(shown.foot === "Exports with PDF.", shown.foot);
await shot(page, "legend-shown.png");

await page.click("#btnHideLegend");
const hidden = await page.evaluate(() => {
  const show = document.getElementById("btnShowLegend");
  const r = show.getBoundingClientRect();
  return {
    legendHidden: document.getElementById("legend").hidden,
    showHidden: show.hidden,
    label: show.textContent.trim(),
    right: Math.round(r.right),
    bottom: Math.round(r.bottom),
    viewH: window.innerHeight,
    viewW: window.innerWidth
  };
});
assert(hidden.legendHidden === true && hidden.showHidden === false && hidden.label === "Legend", JSON.stringify(hidden));
assert(hidden.viewW - hidden.right < 40 && hidden.viewH - hidden.bottom < 80, "button corner " + JSON.stringify(hidden));
await shot(page, "legend-hidden.png");

const saved = await page.evaluate(() => new Promise((resolve) => {
  const start = Date.now();
  (function poll() {
    const req = indexedDB.open("plan-markup");
    req.onsuccess = () => {
      const db = req.result;
      const get = db.transaction("kv", "readonly").objectStore("kv").get("project");
      get.onsuccess = () => {
        const rec = get.result;
        db.close();
        const ok = !!(rec && rec.legendHidden === true);
        if (ok || Date.now() - start > 8000) resolve(ok);
        else setTimeout(poll, 200);
      };
    };
  })();
}));
assert(saved, "IndexedDB did not store a hidden legend");
await page.reload({ waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);
const after = await page.evaluate(() => ({
  state: window.__planMarkup.getState().legendHidden,
  legendHidden: document.getElementById("legend").hidden,
  showHidden: document.getElementById("btnShowLegend").hidden
}));
assert(after.state === true && after.legendHidden === true && after.showHidden === false, JSON.stringify(after));
await shot(page, "legend-hidden-after-reload.png");

await page.click("#btnShowLegend");
const back = await page.evaluate(() => ({
  legendHidden: document.getElementById("legend").hidden,
  showHidden: document.getElementById("btnShowLegend").hidden
}));
assert(back.legendHidden === false && back.showHidden === true, JSON.stringify(back));
await shot(page, "legend-shown-again.png");

await page.click("#btnHideLegend");
await page.waitForFunction(() => document.getElementById("legend").hidden === true);
rmSync(join(downloadDir, "plan-markup-a4.pdf"), { force: true });
await page.click("#btnExport");
await page.waitForSelector("#exportMenu.open");
await page.click("#exportA4");
const pdfPath = join(downloadDir, "plan-markup-a4.pdf");
for (let i = 0; i < 40; i++) {
  try {
    const bytes = readFileSync(pdfPath);
    if (bytes.slice(0, 5).toString() === "%PDF-" && bytes.length > 500) break;
  } catch (err) { /* wait */ }
  if (i === 39) throw new Error("pdf missing");
  await new Promise((r) => setTimeout(r, 150));
}
const text = execFileSync("python3", ["-c", `
from pypdf import PdfReader
print(PdfReader(${JSON.stringify(pdfPath)}).pages[0].extract_text() or "")
`], { encoding: "utf8" });
assert(text.includes("LEGEND"), "pdf legend heading missing\n" + text);
assert(text.includes("Exports with PDF"), "pdf exports line missing\n" + text);
assert(text.includes("Markup aid, not CAD, not a compliance checker"), "pdf footer changed\n" + text);
const png = await page.evaluate(async () => {
  const res = await fetch("proof/legend-hidden-export.pdf");
  if (!res.ok) return "";
  const data = new Uint8Array(await res.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data }).promise;
  const pdfPage = await doc.getPage(1);
  const vp = pdfPage.getViewport({ scale: 1.05 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  await pdfPage.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
  return canvas.toDataURL("image/png");
});
writeFileSync(join(root, "proof", "legend-hidden-export.pdf"), readFileSync(pdfPath));
if (!png) {
  const png2 = await page.evaluate(async (b64) => {
    const bin = atob(b64);
    const data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    const doc = await pdfjsLib.getDocument({ data }).promise;
    const pdfPage = await doc.getPage(1);
    const vp = pdfPage.getViewport({ scale: 1.05 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    await pdfPage.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
    return canvas.toDataURL("image/png");
  }, readFileSync(pdfPath).toString("base64"));
  writeFileSync(join(root, "proof", "legend-hidden-export.png"), Buffer.from(png2.split(",")[1], "base64"));
} else {
  writeFileSync(join(root, "proof", "legend-hidden-export.png"), Buffer.from(png.split(",")[1], "base64"));
}
console.log("LEGEND HIDE SMOKE OK");
await browser.close();
