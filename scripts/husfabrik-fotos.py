#!/usr/bin/env python3
"""Husfabrik: de fire skraafotos (og lodfotoet) af hvert hus, klippet til huset.

  python3 -I scripts/husfabrik-fotos.py <data/husfabrik/omraade.json> --ids id,id --ud mappe

Gemmer <id>_<retning>.jpg og <id>_kamera.json (kameraets plads og vinkel, saa
spillet kan fotograferes ens). Mappen skal ligge UDEN FOR repoet: billederne er
kun til aflaesning og sammenligning. Kraever numpy, pillow og rasterio. Noeglen
laeses fra --noglefil og skrives aldrig ud.
Indeholder data fra GeoDanmark og Skraafoto, Klimadatastyrelsen, CC BY 4.0.
"""
import argparse, json, os, sys, time, urllib.request
import numpy as np, rasterio
from rasterio.windows import Window
from PIL import Image

API = 'https://api.dataforsyningen.dk/rest/skraafoto_api/v2'
CRS = 'http://www.opengis.net/def/crs/EPSG/0/25832'


class Foto:
    def __init__(self, it):
        p = it['properties']
        io = p['pers:interior_orientation']
        px, py = io['pixel_spacing']
        self.cols, self.rows = io['sensor_array_dimensions']
        self.f = io['focal_length'] / px
        self.x0 = self.cols / 2 + io['principal_point_offset'][0] / px
        self.y0 = self.rows / 2 + io['principal_point_offset'][1] / py
        self.R = np.array(p['pers:rotation_matrix']).reshape(3, 3)
        self.C = np.array(p['pers:perspective_center'])
        self.retning = p['direction']
        self.href = it['assets']['data']['href']
        self.dato = p.get('datetime', '')[:10]

    def pix(self, P):
        d = (np.atleast_2d(P) - self.C) @ self.R.T
        x = self.x0 - self.f * d[:, 0] / d[:, 2]
        y = self.y0 - self.f * d[:, 1] / d[:, 2]
        return np.c_[x, self.rows - y]


def hent_items(token, bbox):
    for aar in (2025, 2023, 2021):
        url = f'{API}/collections/skraafotos{aar}/items?bbox={",".join(map(str, bbox))}&bbox-crs={CRS}&limit=200'
        r = urllib.request.urlopen(urllib.request.Request(url, headers={'token': token}), timeout=90)
        f = json.load(r)['features']
        if f:
            return f
    sys.exit('Ingen skraafotos')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('data')
    ap.add_argument('--ids', required=True)
    ap.add_argument('--ud', required=True)
    ap.add_argument('--retninger', default='north,south,east,west,nadir')
    ap.add_argument('--noglefil', default='~/Documents/TACK-referencer/byer/dataforsyningen-token.txt')
    ap.add_argument('--min-hoejde', type=float, default=0, help='for taarne: huskortet kender ikke altid hoejden')
    a = ap.parse_args()
    token = open(os.path.expanduser(a.noglefil)).read().strip()
    huse = {h['id']: h for h in json.load(open(a.data))['huse']}
    os.makedirs(a.ud, exist_ok=True)
    with rasterio.Env(GDAL_HTTP_HEADERS='token: ' + token, GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', VSI_CACHE=True):
        for hid in a.ids.split(','):
            start = time.time()
            h = huse[hid]
            ring = np.array(h['omrids']['v'], float)
            ground = h['jordhoejde']['v'] or 2
            top = (h['hoejdeKip']['v'] or (h['hoejdeTagkant']['v'] or 3) + 3)
            c = ring[:, :2].mean(0)
            top = max(top, a.min_hoejde)
            mid = np.array([c[0], c[1], ground + top / 2])
            box = np.array([[x, y, z] for x, y in ring[:, :2] for z in (ground, ground + top)])
            fotos = [Foto(i) for i in hent_items(token, [c[0] - 5, c[1] - 5, c[0] + 5, c[1] + 5])]
            meta = {'id': hid, 'mid': mid.tolist(), 'jord': ground, 'fotos': {}}
            for retning in a.retninger.split(','):
                best = None
                for f in fotos:
                    if f.retning != retning:
                        continue
                    p = f.pix(box)
                    if p.min() < 40 or p[:, 0].max() > f.cols - 40 or p[:, 1].max() > f.rows - 40:
                        continue
                    off = np.hypot(*(f.pix(mid)[0] - [f.cols / 2, f.rows / 2]))
                    if best is None or off < best[0]:
                        best = (off, f)
                if not best:
                    continue
                f = best[1]
                p = f.pix(box)
                m = f.pix(mid)[0]
                # Centred on the house's middle, so that the game's camera can look straight at it.
                hw = max(abs(p[:, 0] - m[0]).max() * 1.12 + 25, 120)
                hh = max(abs(p[:, 1] - m[1]).max() * 1.12 + 25, 90)
                hw = max(hw, hh * 1.25)
                hh = max(hh, hw / 1.7)
                w, hgt = int(2 * hw), int(2 * hh)
                x, y = int(round(m[0] - w / 2)), int(round(m[1] - hgt / 2))
                if f.href.startswith('/'):
                    f.href = 'https://api.dataforsyningen.dk' + f.href
                with rasterio.open(f.href) as ds:
                    img = np.moveaxis(ds.read([1, 2, 3], window=Window(x, y, w, hgt), boundless=True), 0, 2)
                im = Image.fromarray(img)
                if w > 1100:
                    im = im.resize((1100, int(hgt * 1100 / w)), Image.LANCZOS)
                elif w < 600:
                    im = im.resize((600, int(hgt * 600 / w)), Image.LANCZOS)
                im.save(os.path.join(a.ud, f'{hid}_{retning}.jpg'), quality=88)
                meta['fotos'][retning] = {'C': f.C.tolist(), 'R': f.R.tolist(), 'f': f.f, 'w': w, 'h': hgt,
                                          'billede': list(im.size), 'dato': f.dato}
            meta['sekunder'] = round(time.time() - start, 1)
            json.dump(meta, open(os.path.join(a.ud, f'{hid}_kamera.json'), 'w'))
            print(hid, sorted(meta['fotos']), meta['sekunder'], 's', flush=True)


if __name__ == '__main__':
    main()
