#!/usr/bin/env python3
"""Synthetic floor plan for the plan-markup preview. Not a real site."""

from PIL import Image, ImageDraw, ImageFont

OUT = "samples/synthetic-floorplan.png"
W, H = 1280, 860
PAPER = "#EDEBE4"
GRID = "#d5d1c6"
WALL = "#8a867c"
INK = "#6f6b62"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONTB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def main() -> None:
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    small = ImageFont.truetype(FONT, 15)
    room = ImageFont.truetype(FONT, 18)
    bold = ImageFont.truetype(FONTB, 15)

    for x in range(0, W, 40):
        d.line([(x, 0), (x, H)], fill=GRID, width=1)
    for y in range(0, H, 40):
        d.line([(0, y), (W, y)], fill=GRID, width=1)

    d.text(
        (40, 18),
        "SAMPLE SHEET   ·   SYNTHETIC DEMO   ·   NOT A REAL SITE   ·   SCALE UNKNOWN",
        fill=INK,
        font=small,
    )

    # Outer wall.
    x0, y0, x1, y1 = 70, 56, 1210, 800
    d.rectangle([x0, y0, x1, y1], outline=WALL, width=7)

    # Internal walls with door gaps.
    # Vertical split between plant/office and corridor/store.
    d.line([(520, y0), (520, 300)], fill=WALL, width=6)
    d.line([(520, 380), (520, 560)], fill=WALL, width=6)
    d.line([(520, 640), (520, y1)], fill=WALL, width=6)
    # Horizontal split.
    d.line([(x0, 430), (250, 430)], fill=WALL, width=6)
    d.line([(340, 430), (520, 430)], fill=WALL, width=6)
    d.line([(520, 430), (760, 430)], fill=WALL, width=6)
    d.line([(860, 430), (x1, 430)], fill=WALL, width=6)
    # Store split.
    d.line([(860, 430), (860, 620)], fill=WALL, width=6)
    d.line([(860, 700), (860, y1)], fill=WALL, width=6)

    def label(text, cx, cy):
        box = d.textbbox((0, 0), text, font=room)
        tw, th = box[2] - box[0], box[3] - box[1]
        d.text((cx - tw / 2, cy - th / 2), text, fill="#8d897f", font=room)

    label("PLANT", 295, 230)
    label("CORRIDOR", 865, 230)
    label("OFFICE", 295, 610)
    label("STORE", 1035, 610)

    # Column marks.
    for cx, cy in ((180, 160), (400, 160), (700, 160), (1060, 160), (180, 700), (400, 680)):
        d.rectangle([cx - 7, cy - 7, cx + 7, cy + 7], outline=WALL, width=2)

    # Title block.
    d.rectangle([860, 736, 1196, 788], outline=WALL, width=2)
    d.text((876, 748), "SAMPLE COORDINATION SHEET", fill=INK, font=bold)
    d.text((876, 768), "Fictional geometry for preview only", fill=INK, font=small)

    img.save(OUT, "PNG", optimize=True)
    print(OUT, img.size)


if __name__ == "__main__":
    main()
