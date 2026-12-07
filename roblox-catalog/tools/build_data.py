#!/usr/bin/env python3
"""Turn OUT_DIR/raw.json and OUT_DIR/thumbs into the files the page loads.

Usage: python3 build_data.py OUT_DIR APP_DIR
Writes APP_DIR/items.json (one record per line, most favorited first; the first
line is the snapshot date) and APP_DIR/t/NNN.webp sprite sheets. Item number i
sits in sheet i // 100 at cell i % 100, so the page needs no thumbnail index.
"""
import datetime, json, os, shutil, sys
from PIL import Image, ImageDraw

OUT, APP = sys.argv[1], sys.argv[2]
CELL, COLS = 128, 10
# Pieces that only exist inside a bundle; the page does not list them.
PARTS = {27, 28, 29, 30, 31, 48, 49, 50, 51, 52, 53, 54, 55, 56, 70, 71, 78, 79}
PER = COLS * COLS


def status(x):
    r = x.get("itemRestrictions") or []
    limited = "Limited" in r or "LimitedUnique" in r
    loc = x.get("saleLocationType")
    if loc == "NotApplicable":
        return "u"                       # never had a sale listing
    if loc == "ExperiencesDevApiOnly":
        return "x"                       # sold only inside experiences
    if limited:
        return "r" if x.get("hasResellers") and x.get("lowestResalePrice") else "o"
    if x.get("priceStatus") == "Off Sale" or x.get("isOffSale"):
        return "o"
    if x.get("priceStatus") == "Free" or x.get("price") == 0:
        return "f"
    return "s" if x.get("price") is not None else "o"


def record(x):
    r = x.get("itemRestrictions") or []
    tax = (x.get("taxonomy") or [{}])[0].get("taxonomyName") or "Other"
    incl = [b["name"] for b in x.get("bundledItems") or [] if b.get("name")]
    return [
        ("A" if x["itemType"] == "Asset" else "B") + str(x["id"]),
        x["name"].strip(),
        tax,
        status(x),
        2 if "LimitedUnique" in r else 1 if "Limited" in r else 0,
        x.get("price"),
        x.get("lowestResalePrice") or None,
        x.get("favoriteCount") or 0,
        (x.get("itemCreatedUtc") or "1970-01-01")[:10],
        x.get("totalQuantity") or 0,
        (x.get("description") or "").strip(),
        incl,
    ]


def blank():
    im = Image.new("RGB", (CELL, CELL), (240, 242, 246))
    d = ImageDraw.Draw(im)
    d.line((34, 34, 94, 94), fill=(196, 202, 212), width=6)
    d.line((94, 34, 34, 94), fill=(196, 202, 212), width=6)
    return im


def main():
    raw = json.load(open(os.path.join(OUT, "raw.json")))
    rows = sorted((record(x) for x in raw.values() if x.get("assetType") not in PARTS),
                  key=lambda r: (-r[7], r[0]))
    os.makedirs(APP, exist_ok=True)
    with open(os.path.join(APP, "items.json"), "w", encoding="utf-8") as f:
        f.write("[\n" + json.dumps([datetime.date.today().isoformat()]))
        for r in rows:
            f.write(",\n" + json.dumps(r, ensure_ascii=False, separators=(",", ":")))
        f.write("\n]\n")

    tdir = os.path.join(APP, "t")
    shutil.rmtree(tdir, ignore_errors=True)
    os.makedirs(tdir)
    missing, empty = 0, blank()
    for s in range(0, len(rows), PER):
        sheet = Image.new("RGB", (COLS * CELL, COLS * CELL), (255, 255, 255))
        for n, r in enumerate(rows[s:s + PER]):
            path = os.path.join(OUT, "thumbs", r[0] + ".webp")
            try:
                im = Image.open(path).convert("RGBA").resize((CELL, CELL), Image.LANCZOS)
                cell = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255))
                cell.alpha_composite(im)
                cell = cell.convert("RGB")
            except Exception:
                cell, missing = empty, missing + 1
            sheet.paste(cell, ((n % COLS) * CELL, (n // COLS) * CELL))
        sheet.save(os.path.join(tdir, f"{s // PER:03d}.webp"), "WEBP", quality=72, method=6)
    size = sum(os.path.getsize(os.path.join(tdir, f)) for f in os.listdir(tdir))
    print(f"{len(rows)} items, {len(os.listdir(tdir))} sheets, {size / 1e6:.1f} MB, {missing} without a thumbnail")


if __name__ == "__main__":
    main()
