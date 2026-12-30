#!/usr/bin/env python3
"""Husfabrik: what a model is shown of each house: its four oblique views, cut
to the house with a margin, at no more than --px pixels a metre. The cuts and
the photographs stay outside the repository.

  python3 -E scripts/husfabrik-udsnit.py <kasser.json> <photo folder> <px a metre>

kasser.json is written by husfabrik-laes.cjs. Needs pillow.
"""
import json, math, sys
from PIL import Image

MARGIN = 1.5      # metres of surroundings round the house
SMALLEST = 252    # nine patches: a tiny shed is not sent as a postage stamp
jobs, folder, target = json.load(open(sys.argv[1])), sys.argv[2], float(sys.argv[3])
sizes = {}
for job in jobs:
    hid = job['id']
    meta = json.load(open(f'{folder}/{hid}_kamera.json'))
    ground, top, mid = meta['jord'], job['top'], meta['mid']
    ring = job['ring']
    box = [(x, y, z) for x, y in ring for z in (ground, ground + top + 1)]
    box += [(x + dx, y + dy, ground) for x, y in ring for dx in (-MARGIN, MARGIN) for dy in (-MARGIN, MARGIN)]
    sizes[hid] = {}
    for way, side in (('north', 'S'), ('south', 'N'), ('east', 'W'), ('west', 'E')):
        f = meta['fotos'].get(way)
        if not f:
            continue
        flat = [n for row in f['R'] for n in (row if isinstance(row, list) else [row])]
        rot, eye = [flat[0:3], flat[3:6], flat[6:9]], f['C']

        def pix(p):
            v = [sum(r[k] * (p[k] - eye[k]) for k in range(3)) for r in rot]
            return -f['f'] * v[0] / v[2], -f['f'] * v[1] / v[2]
        centre = pix(mid)
        image = Image.open(f'{folder}/{hid}_{way}.jpg')
        k = image.width / f['w']
        points = [pix(p) for p in box]
        xs = [image.width / 2 + (x - centre[0]) * k for x, _ in points]
        ys = [image.height / 2 - (y - centre[1]) * k for _, y in points]
        cut = image.crop((max(0, int(min(xs))), max(0, int(min(ys))), min(image.width, int(max(xs)) + 1), min(image.height, int(max(ys)) + 1)))
        # Pixels of this file for each metre at the house, and the size to send.
        here = k * f['f'] / math.dist(mid, eye)
        long = max(cut.size)
        scale = max(min(target / here, 1.6), SMALLEST / long)
        size = (max(1, round(cut.width * scale)), max(1, round(cut.height * scale)))
        cut.resize(size, Image.LANCZOS).save(f'{folder}/{hid}_{side}_udsnit.jpg', quality=88)
        sizes[hid][side] = size
json.dump(sizes, open(f'{folder}/udsnit.json', 'w'))
