#!/usr/bin/env python3
"""Turn OUT_DIR/raw.json and OUT_DIR/thumbs into the files the page loads.

Usage: python3 build_data.py OUT_DIR APP_DIR [--files]
Writes, most favorited item first and one record per line:
  APP_DIR/items.json    what the list needs; line one is [snapshot date, thumbnail mode]
  APP_DIR/details.json  [description, bundle contents] per item, loaded after the list
Thumbnails come in one of two layouts:
  sheets (default)  APP_DIR/t/NNN.webp, 100 items a sheet: item i sits in sheet
                    i // 100 at cell i % 100. For hosts that cap the file count.
  --files           APP_DIR/i/<key>.webp, one small image per item. Loads far
                    less per page; use it wherever thousands of files are fine.
"""
import datetime, json, os, shutil, sys
from PIL import Image, ImageDraw

OUT, APP = sys.argv[1], sys.argv[2]
FILES = "--files" in sys.argv[3:]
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
    ], [(x.get("description") or "").strip()] + ([incl] if incl else [])


def blank():
    im = Image.new("RGB", (CELL, CELL), (240, 242, 246))
    d = ImageDraw.Draw(im)
    d.line((34, 34, 94, 94), fill=(196, 202, 212), width=6)
    d.line((94, 34, 34, 94), fill=(196, 202, 212), width=6)
    return im


def cell(key):
    """The item's thumbnail on white, or None when Roblox had no image for it."""
    try:
        im = Image.open(os.path.join(OUT, "thumbs", key + ".webp")).convert("RGBA").resize((CELL, CELL), Image.LANCZOS)
    except Exception:
        return None
    flat = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255))
    flat.alpha_composite(im)
    return flat.convert("RGB")


def write_lines(path, records):
    with open(path, "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in records) + "\n]\n")


def main():
    raw = json.load(open(os.path.join(OUT, "raw.json")))
    pairs = sorted((record(x) for x in raw.values() if x.get("assetType") not in PARTS),
                   key=lambda p: (-p[0][7], p[0][0]))
    rows = [p[0] for p in pairs]
    os.makedirs(APP, exist_ok=True)
    head = [datetime.date.today().isoformat(), "files" if FILES else "sheets"]
    write_lines(os.path.join(APP, "items.json"), [head] + rows)
    write_lines(os.path.join(APP, "details.json"), [p[1] for p in pairs])

    for d in ("t", "i"):
        shutil.rmtree(os.path.join(APP, d), ignore_errors=True)
    tdir = os.path.join(APP, "i" if FILES else "t")
    os.makedirs(tdir)
    missing = 0
    if FILES:
        for r in rows:
            im = cell(r[0])
            if im is None:
                missing += 1
            else:
                im.save(os.path.join(tdir, r[0] + ".webp"), "WEBP", quality=76, method=6)
    else:
        empty = blank()
        for s in range(0, len(rows), PER):
            sheet = Image.new("RGB", (COLS * CELL, COLS * CELL), (255, 255, 255))
            for n, r in enumerate(rows[s:s + PER]):
                im = cell(r[0])
                if im is None:
                    im, missing = empty, missing + 1
                sheet.paste(im, ((n % COLS) * CELL, (n // COLS) * CELL))
            sheet.save(os.path.join(tdir, f"{s // PER:03d}.webp"), "WEBP", quality=72, method=6)
    size = sum(os.path.getsize(os.path.join(tdir, f)) for f in os.listdir(tdir))
    print(f"{len(rows)} items, {len(os.listdir(tdir))} thumbnail files, {size / 1e6:.1f} MB, {missing} without a thumbnail")


if __name__ == "__main__":
    main()
