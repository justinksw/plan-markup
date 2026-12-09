/**
 * Follow-up proof: editable legend names/colours and numeric sizes.
 *   PUPPETEER_PATH=/tmp/pm-proof/node_modules/puppeteer-core \
 *   BASE=http://127.0.0.1:8765 node proof/legend-smoke.mjs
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
  const file = join(root, "proof", name);
  await page.screenshot({ path: file });
  console.log("shot", name);
}

async function setInput(page, selector, value, eventName) {
  await page.$eval(selector, (el, v, ev) => {
    el.focus();
    el.value = v;
    el.dispatchEvent(new Event(ev, { bubbles: true }));
  }, value, eventName);
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
});
mkdirSync(downloadDir, { recursive: true });
const page = await browser.newPage();
page.on("pageerror", (err) => console.log("PAGEERROR", err.message));
page.on("dialog", (d) => d.accept());
const cdp = await page.createCDPSession();
await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloadDir });
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.goto(base + "/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);

const first = await page.evaluate(() => {
  const entries = window.__planMarkup.getState().entries;
  const labels = [...document.querySelectorAll(".svc .lab")].map((el) => el.textContent.trim());
  const legend = [...document.querySelectorAll(".legend .row span")].map((el) => el.textContent.trim());
  const swatch = getComputedStyle(document.querySelector('.svc[data-c="fire"] .sw')).backgroundColor;
  return {
    tool: window.__planMarkup.getState().tool,
    service: window.__planMarkup.getState().service,
    badge: document.getElementById("badge").textContent.trim(),
    entries,
    labels,
    legend,
    swatch,
    stroke: document.getElementById("strokeSize").value,
    text: document.getElementById("textSize").value,
    hex: document.getElementById("colourHex").value
  };
});
assert(first.badge === "Preview", "badge");
assert(first.tool === "highlighter" && first.service === "gen", "defaults " + first.tool + first.service);
assert(first.labels.join(",") === "Fire,Elec,MVAC,Plumb,Drain,Hot,ELV,Med gas,Gen,Clash", first.labels.join(","));
assert(first.legend[0] === "Fire services" && first.legend[8] === "General / comment", first.legend.join("|"));
assert(first.entries[0].hex === "#C62828" && first.entries[8].hex === "#37474F", "hex defaults");
assert(first.swatch === "rgb(198, 40, 40)", first.swatch);
assert(first.stroke === "32" && first.text === "15" && first.hex === "#37474F", "size fields");
await shot(page, "custom-first-load.png");

await page.click('.svc-pick[data-service="fire"]');
await setInput(page, "#colourPick", "#00aa00", "input");
const picked = await page.evaluate(() => getComputedStyle(document.querySelector('.svc[data-c="fire"] .sw')).backgroundColor);
assert(picked === "rgb(0, 170, 0)", "picker " + picked);

await setInput(page, "#colourHex", "#112233", "change");
await page.$eval("#colourHex", (el) => el.blur());
const hexed = await page.evaluate(() => ({
  swatch: getComputedStyle(document.querySelector('.svc[data-c="fire"] .sw')).backgroundColor,
  legend: document.querySelector('.legend .row[data-legend="fire"] i').style.background,
  hex: window.__planMarkup.getState().entries.find((e) => e.id === "fire").hex
}));
assert(hexed.hex === "#112233", "typed hex " + hexed.hex);
assert(hexed.swatch === "rgb(17, 34, 51)", "swatch after hex " + hexed.swatch);

await setInput(page, "#colourHex", "zz", "change");
await page.$eval("#colourHex", (el) => el.blur());
const kept = await page.evaluate(() => window.__planMarkup.getState().entries.find((e) => e.id === "fire").hex);
assert(kept === "#112233", "invalid hex wiped colour " + kept);

await page.click("#entryName", { clickCount: 3 });
await page.keyboard.type("Hose reel");
await page.$eval("#entryName", (el) => el.blur());
const named = await page.evaluate(() => {
  const fire = window.__planMarkup.getState().entries.find((e) => e.id === "fire");
  return {
    short: document.querySelector('.svc[data-c="fire"] .lab').textContent.trim(),
    legend: document.querySelector('.legend .row[data-legend="fire"] span').textContent.trim(),
    name: fire.name,
    gen: document.querySelector('.svc[data-c="gen"] .lab').textContent.trim()
  };
});
assert(named.short === "Hose reel" && named.legend === "Hose reel" && named.name === "Hose reel", JSON.stringify(named));
assert(named.gen === "Gen", "other rows stay");
await shot(page, "custom-edited.png");

await setInput(page, "#strokeSize", "18", "input");
await setInput(page, "#textSize", "32", "input");
const sized = await page.evaluate(() => window.__planMarkup.getState());
assert(sized.strokeWidth === 18 && sized.textSize === 32, "sizes " + sized.strokeWidth + " " + sized.textSize);

const upload = await page.$("#fileInput");
await upload.uploadFile(join(root, "samples", "synthetic-floorplan.png"));
await page.waitForFunction(() => window.__planMarkup.getState().bgKind === "image");
const box = await page.$eval("#surface", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y };
});
await page.click('.tool[data-tool="line"]');
await page.mouse.click(box.x + 220, box.y + 220);
await page.mouse.click(box.x + 520, box.y + 240);
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 1);
let drawn = await page.evaluate(() => window.__planMarkup.getState());
assert(drawn.markWidths[0] === 18 && drawn.markServices[0] === "fire", "line " + JSON.stringify(drawn.markWidths));

await page.click('.tool[data-tool="text"]');
await page.mouse.click(box.x + 300, box.y + 300);
await page.waitForSelector("#textInput:not([hidden])");
await page.keyboard.type("BIG");
await page.keyboard.press("Enter");
await page.waitForFunction(() => window.__planMarkup.getState().markCount === 2);
drawn = await page.evaluate(() => window.__planMarkup.getState());
assert(drawn.markFontSizes[1] === 32, "text size " + drawn.markFontSizes);

await page.click('.w[data-weight="fine"]');
const preset = await page.evaluate(() => ({
  width: window.__planMarkup.getState().strokeWidth,
  field: document.getElementById("strokeSize").value,
  active: document.querySelector('.w[data-weight="fine"]').classList.contains("active")
}));
assert(preset.width === 2 && preset.field === "2" && preset.active, "preset " + JSON.stringify(preset));
await setInput(page, "#strokeSize", "18", "input");
await shot(page, "custom-sizes.png");

const saved = await page.evaluate(() => new Promise((resolve) => {
  const start = Date.now();
  (function poll() {
    const req = indexedDB.open("plan-markup");
    req.onerror = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      const get = db.transaction("kv", "readonly").objectStore("kv").get("project");
      get.onsuccess = () => {
        const rec = get.result;
        const fire = rec && rec.legend && rec.legend.find((e) => e.id === "fire");
        db.close();
        const ok = !!(fire && fire.name === "Hose reel" && fire.hex === "#112233" && rec.strokeWidth === 18 && rec.textSize === 32);
        if (ok || Date.now() - start > 8000) resolve(ok);
        else setTimeout(poll, 200);
      };
    };
  })();
}));
assert(saved, "IndexedDB did not store the custom legend");
await page.reload({ waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);
const restored = await page.evaluate(() => window.__planMarkup.getState());
const fire = restored.entries.find((e) => e.id === "fire");
assert(fire.name === "Hose reel" && fire.hex === "#112233", "reload legend " + JSON.stringify(fire));
assert(restored.strokeWidth === 18 && restored.textSize === 32, "reload sizes");
assert(restored.markCount === 2 && restored.markWidths[0] === 18 && restored.markFontSizes[1] === 32, "reload marks");
await shot(page, "custom-reloaded.png");

rmSync(join(downloadDir, "plan-markup.json"), { force: true });
await page.click("#btnDownload");
const jsonPath = join(downloadDir, "plan-markup.json");
await page.waitForFunction(() => true);
for (let i = 0; i < 40; i++) {
  try {
    const json = JSON.parse(readFileSync(jsonPath, "utf8"));
    const row = json.legend.find((e) => e.id === "fire");
    assert(row.name === "Hose reel" && row.hex === "#112233", "json legend");
    assert(json.strokeWidth === 18 && json.textSize === 32, "json sizes");
    assert(json.marks[1].fontSize === 32 && json.marks[0].width === 18, "json marks");
    break;
  } catch (err) {
    if (i === 39) throw err;
    await new Promise((r) => setTimeout(r, 150));
  }
}

const oldPath = join(downloadDir, "legacy.json");
writeFileSync(oldPath, JSON.stringify({ format: "plan-markup", version: 1, marks: [], visibility: {} }));
const legacyInput = await page.$("#jsonInput");
await legacyInput.uploadFile(oldPath);
await page.waitForFunction(() => window.__planMarkup.getState().entries.find((e) => e.id === "fire").name === "Fire services");
const legacy = await page.evaluate(() => window.__planMarkup.getState().entries[0]);
assert(legacy.hex === "#C62828" && legacy.short === "Fire", "legacy fallback " + JSON.stringify(legacy));

const again = await page.$("#jsonInput");
await again.uploadFile(jsonPath);
await page.waitForFunction(() => window.__planMarkup.getState().entries.find((e) => e.id === "fire").name === "Hose reel");
const round = await page.evaluate(() => window.__planMarkup.getState());
assert(round.entries.find((e) => e.id === "fire").hex === "#112233", "round trip hex");
assert(round.strokeWidth === 18 && round.textSize === 32 && round.markCount === 2, "round trip sizes");

rmSync(join(downloadDir, "plan-markup-a4.pdf"), { force: true });
await page.click("#btnExport");
await page.waitForSelector("#exportMenu.open");
await page.click("#exportA4");
const pdfPath = join(downloadDir, "plan-markup-a4.pdf");
for (let i = 0; i < 40; i++) {
  try {
    const bytes = readFileSync(pdfPath);
    if (bytes.slice(0, 5).toString() === "%PDF-" && bytes.length > 1000) break;
  } catch (err) { /* wait */ }
  if (i === 39) throw new Error("pdf missing");
  await new Promise((r) => setTimeout(r, 150));
}
writeFileSync(join(root, "proof", "custom-legend-a4.pdf"), readFileSync(pdfPath));
const text = execFileSync("python3", ["-c", `
from pypdf import PdfReader
print(PdfReader(${JSON.stringify(pdfPath)}).pages[0].extract_text() or "")
`], { encoding: "utf8" });
assert(text.includes("Hose reel"), "pdf name missing\n" + text);
assert(!text.includes("Fire services"), "old fire name still in pdf");
assert(text.includes("not statutory HK code"), "honesty");
const png = await page.evaluate(async () => {
  const res = await fetch("proof/custom-legend-a4.pdf");
  const data = new Uint8Array(await res.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data }).promise;
  const pdfPage = await doc.getPage(1);
  const vp = pdfPage.getViewport({ scale: 1.1 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  await pdfPage.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
  return canvas.toDataURL("image/png");
});
writeFileSync(join(root, "proof", "custom-legend-pdf.png"), Buffer.from(png.split(",")[1], "base64"));
console.log("LEGEND SMOKE OK");
await browser.close();
