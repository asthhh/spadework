"""Reads the tree crowns off the photo and writes them into yard.json, one mark for each square metre of the ground.

   python3 lyon/crowns.py out/yard.jpg      (needs Pillow and numpy; run it after build.mjs)

A square counts as crown when most of its pixels are greener than they are red and blue. The photo is from summer. So
"crowns" is a picture of the greenery in rows of . and #, the first row along the south edge. An agent that looks for a
place for a new tree can then keep away from the old ones. Nobody measured a trunk or a root.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image

path = pathlib.Path(__file__).with_name("yard.json")
text = path.read_text(encoding="utf8")
yard = json.loads(text)
photo = yard["photo"]
pixels = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(float)
scale = pixels.shape[1] / photo["w"]
red, green, blue = pixels[..., 0], pixels[..., 1], pixels[..., 2]
leaf = (2 * green - red - blue) / (red + green + blue + 1) > 0.06


def is_crown(x, y):
    left, top = (x - photo["x"]) * scale, (photo["y"] + photo["d"] - y - 1) * scale
    return leaf[int(top):int(top + scale), int(left):int(left + scale)].mean() > 0.4


rows = ["".join("#" if is_crown(x, y) else "." for x in range(int(yard["w"]) + 1)) for y in range(int(yard["d"]) + 1)]
lines = json.dumps(rows, indent=1).replace("\n", "\n ")
start = text.find(',\n "crowns"')
body = text[:start] if start > 0 else text.rstrip()[:-1].rstrip()
path.write_text(f'{body},\n "crowns": {lines}\n}}\n', encoding="utf8")
print(sum(row.count("#") for row in rows), "of", len(rows) * len(rows[0]), "square metres are green")
