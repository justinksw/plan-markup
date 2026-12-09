/**
 * Macaron colours, unnamed legend, and polygon.
 *   PUPPETEER_PATH=/tmp/pm-proof/node_modules/puppeteer-core \
 *   BASE=http://127.0.0.1:8765 node proof/macaron-smoke.mjs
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
const MACARON = ["#F4B3C2", "#F6B8A8", "#F8CFA0", "#F3E3A1", "#C5E0A5", "#A8DCC8", "#A5D5DC", "#A9CBE8", "#B9BEEA", "#D4B8E4"];
const FACTORY = ["Fire", "Elec", "MVAC", "Plumb", "Drain", "Hot", "ELV", "Med gas", "Gen", "Clash", "Fire services", "Electrical", "Plumbing", "Drainage", "Hot / flush", "ELV / ICT", "Medical gas", "General / comment", "Clash / conflict"];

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
page.on("dialog", (d) => d.accept());
const cdp = await page.createCDPSession();
await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloadDir });
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.goto(base + "/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);

const first = await page.evaluate((factory) => {
  const state = window.__planMarkup.getState();
  const body = document.body.innerText;
  return {
    heading: document.querySelectorAll(".rail h2")[1].textContent.trim(),
    badge: document.getElementById("badge").textContent.trim(),
    tool: state.tool,
    service: state.service,
    names: state.entries.map((e) => e.name),
    shorts: state.entries.map((e) => e.short),
    hexes: state.entries.map((e) => e.hex),
    hi: window.__planMarkup.services.map((e) => e.hi),
    labs: [...document.querySelectorAll(".svc .lab")].map((el) => el.textContent.trim()),
    legend: [...document.querySelectorAll(".legend .row span")].map((el) => el.textContent.trim()),
    foot: document.querySelector(".legend .foot").textContent.trim(),
    status: document.querySelector(".bottom").innerText,
    nameField: document.getElementById("entryName").value,
    tools: [...document.querySelectorAll(".tool")].map((el) => el.textContent.trim()),
    bodyHasFactory: factory.some((name) => body.includes(name)),
    removedRail: body.includes("Default new stroke"),
    removedLegend: body.includes("Coordination practice") || body.includes("not statutory")
  };
}, FACTORY);
assert(first.badge === "Preview", "badge");
assert(first.heading === "Colours", "heading " + first.heading);
assert(first.tool === "highlighter" && first.service === "gen", "selection");
assert(first.hexes.join(",") === MACARON.join(","), "hexes " + first.hexes.join(","));
assert(first.names.every((n) => n === "") && first.shorts.every((n) => n === ""), "names not empty");
assert(first.labs.every((n) => n === "") && first.legend.every((n) => n === ""), "visible names");
assert(first.nameField === "", "name field");
assert(first.foot === "Exports with PDF.", "legend foot " + first.foot);
assert(!first.status.includes("PC desktop") && !first.status.includes("markup aid, not CAD"), first.status);
assert(first.status.includes("Zoom") && first.status.includes("Ctrl+Z"), first.status);
assert(!first.removedRail && !first.removedLegend && !first.bodyHasFactory, "factory copy still visible");
assert(first.tools.includes("Polygon"), first.tools.join(","));
assert(first.hi.every((n) => n >= 0.7), "highlighter density " + first.hi.join(","));
await shot(page, "macaron-first-load.png");

const upload = await page.$("#fileInput");
await upload.uploadFile(join(root, "samples", "synthetic-floorplan.png"));
await page.waitForFunction(() => window.__planMarkup.getState().bgKind === "image");
await page.click('.tool[data-tool="polygon"]');
await page.$eval("#strokeSize", (el) => {
  el.focus();
  el.value = "8";
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
const box = await page.$eval("#surface", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y };
});
const pts = [
  [200, 170],
  [430, 150],
  [480, 310],
  [250, 360]
];
for (const [dx, dy] of pts) await page.mouse.click(box.x + dx, box.y + dy);
await page.mouse.click(box.x + pts[0][0], box.y + pts[0][1]);
await page.waitForFunction(() => window.__planMarkup.getState().types.includes("polygon"));
const poly = await page.evaluate(() => {
  const s = window.__planMarkup.getState();
  return { n: s.markCount, type: s.types[0], width: s.markWidths[0], service: s.markServices[0] };
});
assert(poly.type === "polygon" && poly.n === 1 && poly.width === 8 && poly.service === "gen", JSON.stringify(poly));
await shot(page, "macaron-polygon.png");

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
writeFileSync(join(root, "proof", "macaron-polygon-a4.pdf"), readFileSync(pdfPath));
const png = await page.evaluate(async () => {
  const res = await fetch("proof/macaron-polygon-a4.pdf");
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
writeFileSync(join(root, "proof", "macaron-polygon-pdf.png"), Buffer.from(png.split(",")[1], "base64"));

await page.evaluate(() => new Promise((resolve, reject) => {
  const legend = [
    { id: "fire", name: "Fire services", short: "Fire", hex: "#C62828" },
    { id: "elec", name: "Hose reel", short: "Hose reel", hex: "#F9A825" },
    { id: "mvac", name: "MVAC", short: "MVAC", hex: "#112233" },
    { id: "plumb", name: "Plumbing", short: "Plumb", hex: "#2E7D32" },
    { id: "drain", name: "Drainage", short: "Drain", hex: "#6D4C41" },
    { id: "hot", name: "Hot / flush", short: "Hot", hex: "#00897B" },
    { id: "elv", name: "ELV / ICT", short: "ELV", hex: "#6A1B9A" },
    { id: "med", name: "Medical gas", short: "Med gas", hex: "#AD1457" },
    { id: "gen", name: "General / comment", short: "Gen", hex: "#37474F" },
    { id: "clash", name: "Clash / conflict", short: "Clash", hex: "#E65100" }
  ];
  const req = indexedDB.open("plan-markup");
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const db = req.result;
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put({
      format: "plan-markup",
      version: 1,
      marks: [],
      visibility: {},
      legend,
      strokeWidth: 32,
      textSize: 15,
      tool: "highlighter",
      service: "gen",
      bg: null
    }, "project");
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => reject(tx.error);
  };
}));
await page.reload({ waitUntil: "networkidle0" });
await page.waitForFunction(() => window.__planMarkup && window.__planMarkup.ready);
const migrated = await page.evaluate(() => window.__planMarkup.getState().entries);
assert(migrated[0].name === "" && migrated[0].hex === "#F4B3C2", "fire " + JSON.stringify(migrated[0]));
assert(migrated[1].name === "Hose reel" && migrated[1].hex === "#F6B8A8", "kept name " + JSON.stringify(migrated[1]));
assert(migrated[2].name === "" && migrated[2].hex === "#112233", "kept colour " + JSON.stringify(migrated[2]));
assert(migrated[8].name === "" && migrated[8].hex === "#B9BEEA", "ninth " + JSON.stringify(migrated[8]));
const rail = await page.evaluate(() => ({
  elec: document.querySelector('.svc[data-c="elec"] .lab').textContent.trim(),
  fire: document.querySelector('.svc[data-c="fire"] .lab').textContent.trim(),
  legendElec: document.querySelector('.legend .row[data-legend="elec"] span').textContent.trim(),
  legendMvac: document.querySelector('.legend .row[data-legend="mvac"] span').textContent.trim()
}));
assert(rail.elec === "Hose reel" && rail.fire === "" && rail.legendElec === "Hose reel" && rail.legendMvac === "", JSON.stringify(rail));
await shot(page, "macaron-migrated.png");
console.log("MACARON SMOKE OK");
await browser.close();
