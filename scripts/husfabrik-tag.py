#!/usr/bin/env python3
"""Tagfarve for alle husfabrikkens huse, maalt ens: medianen af hele taget i lodfotoet.

husstil.py tager den lyseste (solbeskinnede) flade, og saa bliver tagene for lyse.
Her taeller solside og skyggeside lige meget.

  python3 scripts/husfabrik-tag.py --husstil scripts/husstil.py --gpkg x.gpkg \\
      --huse data/husfabrik/<omraade>.json --ud tag-<omraade>.json

husstil.py (grenen update/husstil) leverer fotos og projektion. gpkg skal vaere i EPSG:25832.
Noeglen laeses fra --noglefil og skrives aldrig ud.
Kilder: GeoDanmark og Skraafoto, Klimadatastyrelsen (CC BY 4.0).
"""
import argparse, importlib.util, json, os, sqlite3

import numpy as np
import rasterio


def main():
    ap = argparse.ArgumentParser()
    for n in ('husstil', 'gpkg', 'huse', 'ud'):
        ap.add_argument('--' + n, required=True)
    ap.add_argument('--noglefil', default='~/Documents/TACK-referencer/byer/dataforsyningen-token.txt')
    a = ap.parse_args()
    spec = importlib.util.spec_from_file_location('husstil', a.husstil)
    s = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(s)
    token = open(os.path.expanduser(a.noglefil)).read().strip()
    data = json.load(open(a.huse))
    ids = {h['id'] for h in data['huse'] if h['spilId'] and not h['beskyttet']}
    db = sqlite3.connect('file:' + os.path.abspath(a.gpkg) + '?mode=ro', uri=True)
    huse = [b for b in s.lag(db, 'bygning') if str(b['id_lokalid']) in ids]
    ud = {}
    with rasterio.Env(GDAL_HTTP_HEADERS='token: ' + token, GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', VSI_CACHE=True):
        fotos = [s.Foto(i) for i in s.hent_items(token, data['bbox'])[1]]
        for b in huse:
            ring = max(s.geom(b['geometri']), key=len)
            valg = s.vaelg_fotos(fotos, ring)
            valg = [f for f in valg if f.retning == 'nadir'] or valg
            px = []
            for f in valg:
                x = s.Udsnit(f, ring)
                x.juster(ring)
                m = s.maske((x.a.shape[1], x.a.shape[0]), [x.pix(ring)], .7)
                p = x.a[m].astype(float)
                groen = (p[:, 1] > p[:, 0] * 1.04) & (p[:, 1] > p[:, 2] * 1.02)    # traeer hen over taget
                px.append(p[~groen])
            px = np.concatenate(px) if px else np.zeros((0, 3))
            if len(px) < 30:
                continue
            ud[str(b['id_lokalid'])] = {'tagfarve': {'v': s.hexf(np.median(px, 0)), 'sikkerhed': .8, 'kilde': 'aflæst fra foto'}}
    json.dump({'huse': ud}, open(a.ud, 'w'), ensure_ascii=False, indent=0)
    print(len(ud), 'tage af', len(ids))


if __name__ == '__main__':
    main()
