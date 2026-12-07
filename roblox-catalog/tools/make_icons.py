#!/usr/bin/env python3
"""Draw the home-screen icon: a red four-stud brick on the banner blue.

Usage: python3 make_icons.py APP_DIR
Writes icon-512.png, icon-192.png and icon-180.png. The brick stays inside the
centre 60% so Android can crop the icon to any shape.
"""
import os, sys
from PIL import Image, ImageDraw

S = 1024
TOP, BOTTOM = (91, 147, 214), (42, 92, 168)


def draw():
    im = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(im)
    for y in range(S):
        t = y / (S - 1)
        d.line((0, y, S, y), fill=tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM)))
    a, b = int(S * 0.22), int(S * 0.78)
    d.rounded_rectangle((a + 10, a + 22, b + 10, b + 22), 70, fill=(22, 51, 95))      # shadow
    d.rounded_rectangle((a, a, b, b), 70, fill=(125, 12, 15))                        # outline
    d.rounded_rectangle((a + 12, a + 12, b - 12, b - 12), 60, fill=(214, 38, 36))
    d.rounded_rectangle((a + 12, a + 12, b - 12, a + 60), 60, fill=(244, 92, 84))    # top highlight
    d.rectangle((a + 12, a + 44, b - 12, a + 64), fill=(214, 38, 36))
    r, cells = int(S * 0.088), (0.385, 0.615)
    for cy in cells:
        for cx in cells:
            x, y = int(S * cx), int(S * cy)
            d.ellipse((x - r - 8, y - r - 8, x + r + 8, y + r + 8), fill=(143, 17, 20))
            d.ellipse((x - r, y - r, x + r, y + r), fill=(232, 58, 52))
            d.ellipse((x - r + 26, y - r + 20, x + 4, y - 6), fill=(255, 138, 130))
    return im


if __name__ == "__main__":
    out = sys.argv[1]
    icon = draw()
    for size in (512, 192, 180):
        icon.resize((size, size), Image.LANCZOS).save(os.path.join(out, f"icon-{size}.png"), optimize=True)
