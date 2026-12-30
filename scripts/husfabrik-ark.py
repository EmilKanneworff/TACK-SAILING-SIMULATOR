#!/usr/bin/env python3
"""Husfabrik: one reading sheet a house: its four oblique views, cut to the
house, and a plan of its boxes. The photographs stay outside the repository.

  python3 -I scripts/husfabrik-ark.py <kasser.json> <photo folder>

kasser.json is written by husfabrik-laes.cjs. Needs numpy and pillow.
"""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw

jobs, folder = json.load(open(sys.argv[1])), sys.argv[2]
CW, CH, PLAN = 620, 450, 300
for job in jobs:
    hid = job['id']
    meta = json.load(open(f'{folder}/{hid}_kamera.json'))
    ground, top = meta['jord'], job['top']
    box = np.array([[x, y, z] for x, y in job['ring'] for z in (ground, ground + top + 1)])
    sheet = Image.new('RGB', (CW * 2 + PLAN, CH * 2), 'white')
    draw = ImageDraw.Draw(sheet)
    for i, (way, side) in enumerate([('north', 'S'), ('south', 'N'), ('east', 'W'), ('west', 'E')]):
        f = meta['fotos'].get(way)
        if not f:
            continue
        rot, eye = np.array(f['R']).reshape(3, 3), np.array(f['C'])

        def pix(p):
            v = (p - eye) @ rot.T
            return -f['f'] * v[:, :2] / v[:, 2:]
        p = pix(box) - pix(np.array([meta['mid']]))
        im = Image.open(f'{folder}/{hid}_{way}.jpg')
        k = im.width / f['w']
        x, y = im.width / 2 + p[:, 0] * k, im.height / 2 - p[:, 1] * k
        cut = im.crop((int(x.min()) - 12, int(y.min()) - 8, int(x.max()) + 12, int(y.max()) + 8))
        z = min(CW / cut.width, (CH - 14) / cut.height)
        cut = cut.resize((int(cut.width * z), int(cut.height * z)), Image.BICUBIC)
        px, py = i % 2 * CW, i // 2 * CH
        sheet.paste(cut, (px, py + 14))
        draw.text((px + 3, py + 2), f'facade {side}', fill='black')
    # The plan: each box, its number and which way its walls face.
    corners = []
    for x, y, w, d in job['boxes']:
        c, s = math.cos(job['angle']), math.sin(job['angle'])
        corners.append([(x + u * c - v * s, y + u * s + v * c) for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))])
    pts = np.array([p for quad in corners for p in quad])
    mid, span = (pts.max(0) + pts.min(0)) / 2, max(np.ptp(pts, axis=0).max(), 1)
    at = lambda p: (CW * 2 + PLAN / 2 + (p[0] - mid[0]) * (PLAN - 70) / span, 220 - (p[1] - mid[1]) * (PLAN - 70) / span)
    for n, quad in enumerate(corners):
        draw.polygon([at(p) for p in quad], outline='black')
        centre = np.mean(quad, axis=0)
        draw.text(at(centre), str(n), fill='red')
        for a, b in zip(quad, quad[1:] + quad[:1]):
            m = (np.array(a) + np.array(b)) / 2
            out = m - centre
            letter = 'NESW'[round(math.degrees(math.atan2(out[0], out[1])) % 360 / 90) % 4]
            q = at(m + out / np.linalg.norm(out) * span * .06)
            draw.text((q[0] - 3, q[1] - 5), letter, fill='blue')
        # Length of the box's two sides, in metres.
    draw.text((CW * 2 + 8, 8), f"{hid}  plan, north up", fill='black')
    for n, (x, y, w, d) in enumerate(job['boxes']):
        draw.text((CW * 2 + 8, 420 + 16 * n), f'wing {n}: {w:.0f} x {d:.0f} m', fill='black')
    draw.text((CW * 2 + 8, 420 + 16 * len(job['boxes'])), f"eaves {job['eaves']:.1f} m", fill='black')
    sheet.save(f'{folder}/{hid}_ark.jpg', quality=88)
print(len(jobs), 'sheets')
