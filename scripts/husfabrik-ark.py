#!/usr/bin/env python3
"""Husfabrik: contact sheets for the quick reading, six houses a sheet, the four
oblique views of each cut close round it.

  python3 -I scripts/husfabrik-ark.py <houses.json> <photo folder> <sheet folder>

The photographs come from husfabrik-fotos.py; photos and sheets stay outside the
repository. Needs pillow. Columns: looking north, east, south, west.
"""
import json, math, os, sys
from PIL import Image, ImageDraw

TILE, ROWS = 300, 6
houses = json.load(open(sys.argv[1]))['huse']
folder, out = sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)


def cut(h, meta, way):
    f = meta['fotos'].get(way)
    if not f:
        return Image.new('RGB', (TILE, TILE), 'grey')
    flat = [n for row in f['R'] for n in (row if isinstance(row, list) else [row])]
    rot, eye, mid = [flat[0:3], flat[3:6], flat[6:9]], f['C'], meta['mid']

    def pix(p):
        v = [sum(r[k] * (p[k] - eye[k]) for k in range(3)) for r in rot]
        return -f['f'] * v[0] / v[2], -f['f'] * v[1] / v[2]
    image = Image.open(f"{folder}/{h['id']}_{way}.jpg")
    k, centre = image.width / f['w'], pix(mid)
    ground, top = meta['jord'], (h['hoejdeTagkant']['v'] or 3) + 4
    points = [pix((x, y, z)) for x, y, *_ in h['omrids']['v'] for z in (ground, ground + top)]
    xs = [image.width / 2 + (x - centre[0]) * k for x, _ in points]
    ys = [image.height / 2 - (y - centre[1]) * k for _, y in points]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    half = max(max(xs) - min(xs), max(ys) - min(ys), 60) * .62
    return image.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half))).resize((TILE, TILE), Image.LANCZOS)


for n in range(0, len(houses), ROWS):
    sheet = Image.new('RGB', (4 * TILE, ROWS * (TILE + 4)), 'black')
    for r, h in enumerate(houses[n:n + ROWS]):
        meta = json.load(open(f"{folder}/{h['id']}_kamera.json"))
        for c, way in enumerate(('north', 'east', 'south', 'west')):
            sheet.paste(cut(h, meta, way), (c * TILE, r * (TILE + 4)))
        d = ImageDraw.Draw(sheet)
        d.rectangle((0, r * (TILE + 4), 130, r * (TILE + 4) + 14), fill='black')
        d.text((3, r * (TILE + 4) + 2), f"#{n + r} {h['id']}", fill='yellow')
    sheet.save(f'{out}/ark-{n // ROWS:02d}.jpg', quality=82)
    print(f'ark-{n // ROWS:02d}', end=' ')
