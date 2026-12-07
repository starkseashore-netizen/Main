#!/usr/bin/env python3
"""Fetch every catalog item created by the Roblox account (user id 1).

Usage: python3 fetch_catalog.py OUT_DIR [FIRST_ASSET_TYPE]
Writes OUT_DIR/raw.json: a dict keyed "Asset:<id>" / "Bundle:<id>".
The search API stops paging at about 1,000 results per query, so the catalog
is walked per asset type and bundle type. A slice that hits the cap is walked
again under every sort order and then split into narrower price bands.
"""
import json, os, re, sys, time, urllib.parse, urllib.request, urllib.error

BASE = "https://catalog.roblox.com/v2/search/items/details?"
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
RAW = os.path.join(OUT, "raw.json")
items = json.load(open(RAW)) if os.path.exists(RAW) else {}


def get(url):
    delay = 2
    for _ in range(9):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 400:
                print("  400", e.read()[:160])
                return None
            time.sleep(delay)
            delay = min(delay * 2, 60)
        except Exception:
            time.sleep(delay)
            delay = min(delay * 2, 60)
    return None


def walk(label, **params):
    q = dict(CreatorTargetId=1, CreatorType=1, Limit=120, IncludeNotForSale="true")
    q.update(params)
    cursor, pages, new, seen = None, 0, 0, 0
    while True:
        if cursor:
            q["Cursor"] = cursor
        d = get(BASE + urllib.parse.urlencode(q))
        if not d or not d.get("data"):
            break
        for it in d["data"]:
            if it.get("creatorTargetId") != 1:
                continue
            k = f'{it["itemType"]}:{it["id"]}'
            seen += 1
            if k not in items:
                new += 1
            items[k] = it
        pages += 1
        cursor = d.get("nextPageCursor")
        if not cursor:
            break
        time.sleep(0.35)
    print(f"{label}: pages={pages} seen={seen} new={new} total={len(items)}", flush=True)
    json.dump(items, open(RAW, "w"))
    return pages >= 9  # True when the query hit the API's depth cap


# SortType: 0 relevance, 1 favorited, 2 sales, 3 updated, 4 price asc, 5 price desc
SORTS = [1, 2, 4, 5, 0]
# Avatar item types sold on their own. Body parts (27-31, 79), shoe halves (70-71), animation clips
# (48-56, 78) and other pieces that only exist inside a bundle are left out.
ASSET_TYPES = [2, 8, 11, 12, 17, 18, 19, 24, 41, 42, 43, 44, 45, 46, 47, 61,
               64, 65, 66, 67, 68, 69, 72, 76, 77, 88, 89, 90, 91, 92, 93, 94, 95]
BUNDLE_TYPES = [1, 2, 3, 4, 5, 6, 7]
BANDS = [(0, 0), (1, 25), (26, 50), (51, 75), (76, 100), (101, 150), (151, 250),
         (251, 500), (501, 1000), (1001, 5000), (5001, 10 ** 9)]


CAPPED = []  # single-price slices that are still over the cap


def cover(label, base, lo=None, hi=None):
    q = dict(base)
    if lo is not None:
        q.update(MinPrice=lo, MaxPrice=hi)
        label = f"{label.split(' R$')[0]} R${lo}-{hi}"
    if not walk(f"{label} sort 3", SortType=3, **q):
        return
    for s in SORTS:
        walk(f"{label} sort {s}", SortType=s, **q)
    if lo is None:
        for a, b in BANDS:
            cover(label, base, a, b)
    elif lo < hi:
        mid = (lo + hi) // 2
        cover(label, base, lo, mid)
        cover(label, base, mid + 1, hi)
    else:
        CAPPED.append((label, q))


def keywords(asset_type):
    """Every word in the known item names of this type, most common first."""
    count = {}
    for it in items.values():
        if it.get("assetType") == asset_type:
            for w in set(re.findall(r"[a-z0-9']{3,}", it["name"].lower())):
                count[w] = count.get(w, 0) + 1
    return sorted(count, key=lambda w: -count[w])


if __name__ == "__main__":
    first = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    for t in ASSET_TYPES:
        if t < first:
            continue
        cover(f"asset type {t}", dict(AssetTypeIds=t))
    for t in BUNDLE_TYPES:
        cover(f"bundle type {t}", dict(BundleTypeIds=t))
    # A slice that cannot be split by price any further (off-sale hats, mostly) is
    # swept by name keyword. Slow: thousands of one-page queries.
    for label, q in CAPPED:
        for w in keywords(q.get("AssetTypeIds")):
            walk(f"{label} keyword {w}", SortType=0, Keyword=w, **q)
    print("done", len(items))
