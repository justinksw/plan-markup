#!/usr/bin/env node
/**
 * Two-page synthetic PDF so the page picker can be exercised.
 * Not a real site. Run from the repo root: node scripts/make-sample-pdf.mjs
 */
import { createRequire } from "module";
import { writeFileSync } from "fs";

const require = createRequire(import.meta.url);
const { PDFDocument, StandardFonts, rgb } = require("../vendor/pdf-lib.min.js");

const out = "samples/two-page-sample.pdf";

const doc = await PDFDocument.create();
doc.setTitle("plan-markup sample — synthetic");
doc.setCreator("plan-markup preview");
const font = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);

function sheet(pageNo, band) {
  const page = doc.addPage([841.89, 595.28]);
  page.drawRectangle({
    x: 36,
    y: 36,
    width: 770,
    height: 523,
    borderColor: rgb(0.45, 0.43, 0.4),
    borderWidth: 2,
  });
  page.drawRectangle({
    x: 36,
    y: 500,
    width: 770,
    height: 59,
    color: band,
  });
  page.drawText(`SAMPLE SHEET ${pageNo} OF 2`, {
    x: 56,
    y: 528,
    size: 22,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText("SYNTHETIC DEMO - NOT A REAL SITE - SCALE UNKNOWN", {
    x: 56,
    y: 450,
    size: 14,
    font,
    color: rgb(0.35, 0.33, 0.3),
  });
  page.drawText("plan-markup preview page-picker sample", {
    x: 56,
    y: 420,
    size: 12,
    font,
    color: rgb(0.35, 0.33, 0.3),
  });
  // Simple room boxes so the page is obviously a plan, and obviously different.
  const rooms =
    pageNo === 1
      ? [
          [80, 160, 280, 200, "PLANT"],
          [400, 160, 340, 200, "CORRIDOR"],
          [80, 80, 280, 60, "OFFICE"],
        ]
      : [
          [80, 200, 200, 160, "RISER"],
          [320, 200, 420, 160, "CORRIDOR B"],
          [320, 80, 200, 90, "STORE"],
        ];
  for (const [x, y, w, h, name] of rooms) {
    page.drawRectangle({
      x,
      y,
      width: w,
      height: h,
      borderColor: rgb(0.45, 0.43, 0.4),
      borderWidth: 1.5,
    });
    page.drawText(name, { x: x + 12, y: y + h / 2, size: 12, font, color: rgb(0.4, 0.38, 0.35) });
  }
  page.drawText(`Page ${pageNo}`, {
    x: 720,
    y: 52,
    size: 11,
    font,
    color: rgb(0.35, 0.33, 0.3),
  });
}

sheet(1, rgb(0.08, 0.4, 0.75));
sheet(2, rgb(0.1, 0.45, 0.38));

const bytes = await doc.save();
writeFileSync(out, bytes);
console.log(out, bytes.length);
