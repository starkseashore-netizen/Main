#!/usr/bin/env python3
"""Download a 150x150 thumbnail for every item in OUT_DIR/raw.json.

Usage: python3 fetch_thumbs.py OUT_DIR
Saves OUT_DIR/thumbs/A<assetId>.webp and B<bundleId>.webp. Safe to re-run:
files already on disk are skipped.
"""
import json, os, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

OUT = sys.argv[1]
TH = os.path.join(OUT, "thumbs")
os.makedirs(TH, exist_ok=True)
HDR = {"User-Agent": "Mozilla/5.0", "Accept": "*/*"}
# Pieces that only exist inside a bundle; the page does not list them.
PARTS = {27, 28, 29, 30, 31, 48, 49, 50, 51, 52, 53, 54, 55, 56, 70, 71, 78, 79}


def fetch(url, binary=False):
    delay = 2
    for _ in range(7):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=40) as r:
                return r.read() if binary else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):
                return None
            time.sleep(delay)
            delay = min(delay * 2, 40)
        except Exception:
            time.sleep(delay)
            delay = min(delay * 2, 40)
    return None


def save(job):
    path, url = job
    data = fetch(url, binary=True)
    if data:
        with open(path, "wb") as f:
            f.write(data)
        return 1
    return 0


def run(kind, ids):
    prefix = "A" if kind == "Asset" else "B"
    todo = [i for i in ids if not os.path.exists(os.path.join(TH, f"{prefix}{i}.webp"))]
    print(kind, "missing", len(todo), flush=True)
    got = 0
    with ThreadPoolExecutor(12) as pool:
        for n in range(0, len(todo), 100):
            chunk = ",".join(map(str, todo[n:n + 100]))
            if kind == "Asset":
                url = f"https://thumbnails.roblox.com/v1/assets?assetIds={chunk}&size=150x150&format=Webp&isCircular=false"
            else:
                url = f"https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds={chunk}&size=150x150&format=Webp&isCircular=false"
            d = fetch(url) or {}
            jobs = [(os.path.join(TH, f'{prefix}{t["targetId"]}.webp'), t["imageUrl"])
                    for t in d.get("data", []) if t.get("state") == "Completed" and t.get("imageUrl")]
            got += sum(pool.map(save, jobs))
            if n % 1000 == 0:
                print(" ", kind, n, "saved", got, flush=True)
            time.sleep(0.25)
    print(kind, "saved", got, flush=True)


if __name__ == "__main__":
    items = json.load(open(os.path.join(OUT, "raw.json")))
    items = {k: v for k, v in items.items() if v.get("assetType") not in PARTS}
    run("Asset", [v["id"] for v in items.values() if v["itemType"] == "Asset"])
    run("Bundle", [v["id"] for v in items.values() if v["itemType"] == "Bundle"])
