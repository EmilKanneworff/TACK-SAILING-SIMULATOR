#!/usr/bin/env python3
"""Udled stil (tagform, farver, vinduesraekker m.m.) for GeoDanmark-bygninger ud fra skraafotos.

  python3 scripts/husstil.py --gpkg geodanmark.gpkg --bbox V,S,O,N --ud stil.json [--kontrol mappe]

bbox er EPSG:25832. --kontrol gemmer udsnit LOKALT til kontrol med oejet; mappen maa
aldrig ligge i repoet. JSON-filen indeholder kun maalte vaerdier, aldrig billeder.
Kraever numpy, pillow og rasterio. Noeglen laeses fra --noglefil og skrives aldrig ud.
Kilder: GeoDanmark og Skraafoto, Klimadatastyrelsen (CC BY 4.0).
"""
import argparse, colorsys, json, math, os, sqlite3, struct, sys, time, urllib.request
import numpy as np

np.seterr(all='ignore')          # Accelerate paa macOS giver falske advarsler i matmul
from PIL import Image, ImageDraw
import rasterio
from rasterio.windows import Window

API = 'https://api.dataforsyningen.dk/rest/skraafoto_api/v2'
CRS = 'http://www.opengis.net/def/crs/EPSG/0/25832'
STATS = {'bytes_px': 0, 'udsnit': 0}


# ---------- GeoDanmark ----------
def wkb(buf, o):
    e = '<' if buf[o] else '>'
    t = struct.unpack_from(e + 'I', buf, o + 1)[0]
    o += 5
    z = bool(t & 0x80000000) or (t % 10000) // 1000 in (1, 3)
    m = bool(t & 0x40000000) or (t % 10000) // 1000 in (2, 3)
    t = (t & 0xffff) % 1000
    d = 2 + z + m

    def pts(o):
        n = struct.unpack_from(e + 'I', buf, o)[0]
        a = np.frombuffer(buf, e + 'f8', n * d, o + 4).reshape(n, d)
        return (a[:, :3] if z else np.c_[a[:, :2], np.zeros(n)]), o + 4 + n * d * 8
    if t == 1:
        a = np.frombuffer(buf, e + 'f8', d, o)
        return [np.array([[a[0], a[1], a[2] if z else 0]])], o + d * 8
    if t == 2:
        a, o = pts(o)
        return [a], o
    n = struct.unpack_from(e + 'I', buf, o)[0]
    o += 4
    out = []
    for i in range(n):
        if t == 3:
            a, o = pts(o)
            if i == 0:
                out.append(a)          # kun yderringen
        else:
            a, o = wkb(buf, o)
            out += a
    return out, o


def geom(blob):
    env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
    return wkb(blob, 8 + env)[0]


def lag(db, navn):
    try:
        cur = db.execute(f'select * from "{navn}"')
    except sqlite3.OperationalError:
        return []
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur]


def terraen(db):
    """Terraenpunkter fra veje og broende; DHM kraever anden adgang."""
    p = []
    for navn in ('vejkant', 'vejmidte', 'nedloebsrist', 'broenddaeksel', 'parkering', 'kyst'):
        for r in lag(db, navn):
            for a in geom(r['geometri']):
                p += [v for v in a if -1 < v[2] < 200]
    return np.array(p) if p else np.zeros((1, 3))


def rektangel(xy):
    """Mindste omskrevne rektangel: centrum, langakse, halv laengde, halv bredde, fyldningsgrad."""
    best = None
    for a, b in zip(xy[:-1], xy[1:]):
        d = b - a
        if np.hypot(*d) < .05:
            continue
        u = d / np.hypot(*d)
        v = np.array([-u[1], u[0]])
        s, t = xy @ u, xy @ v
        areal = np.ptp(s) * np.ptp(t)
        if best is None or areal < best[0]:
            c = u * (s.max() + s.min()) / 2 + v * (t.max() + t.min()) / 2
            best = (areal, c, u, np.ptp(s) / 2, np.ptp(t) / 2)
    _, c, u, L, W = best
    if W > L:
        u, L, W = np.array([-u[1], u[0]]), W, L
    poly = abs(np.sum(xy[:-1, 0] * xy[1:, 1] - xy[1:, 0] * xy[:-1, 1])) / 2
    return c, u, L, W, poly / (4 * L * W), poly


# ---------- Skraafoto ----------
def hent_items(token, bbox):
    for aar in (2025, 2023, 2021):
        url = f'{API}/collections/skraafotos{aar}/items?bbox={",".join(map(str, bbox))}&bbox-crs={CRS}&limit=500'
        r = urllib.request.urlopen(urllib.request.Request(url, headers={'token': token}), timeout=90)
        f = json.load(r)['features']
        if f:
            return aar, f
    sys.exit('Ingen skraafotos i omraadet')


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
        self.id = it['id']
        self.ds = None

    def pix(self, P):
        d = np.einsum('ij,kj->ik', np.atleast_2d(P) - self.C, self.R)
        x = self.x0 - self.f * d[:, 0] / d[:, 2]
        y = self.y0 - self.f * d[:, 1] / d[:, 2]
        return np.c_[x, self.rows - y]

    def laes(self, x0, y0, w, h):
        if self.ds is None:
            self.ds = rasterio.open(self.href)
        a = self.ds.read([1, 2, 3], window=Window(x0, y0, w, h))
        STATS['bytes_px'] += a.size
        STATS['udsnit'] += 1
        return np.moveaxis(a, 0, 2)


def vaelg_fotos(fotos, P):
    """Bedste foto pr. retning: huset helt inde og saa taet paa billedmidten som muligt."""
    best = {}
    for f in fotos:
        p = f.pix(P)
        if p.min() < 60 or p[:, 0].max() > f.cols - 60 or p[:, 1].max() > f.rows - 60:
            continue
        s = np.hypot(*(p.mean(0) - [f.cols / 2, f.rows / 2]))
        if f.retning not in best or s < best[f.retning][0]:
            best[f.retning] = (s, f)
    return [v[1] for v in best.values()]


# ---------- Maaling ----------
def graa(a):
    return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11


def kant(gx, gy, p, q):
    """Middel-gradient vinkelret paa linjestykket p-q (loftet, saa en enkelt skarp kant ikke vinder)."""
    d = q - p
    n = np.hypot(*d)
    if n < 6:
        return None
    t = np.linspace(.08, .92, int(n))
    pts = p + d * t[:, None]
    nx, ny = -d[1] / n, d[0] / n
    val = []
    for o in (-1, 0, 1):
        x = np.clip((pts[:, 0] + o * nx).astype(int), 0, gx.shape[1] - 1)
        y = np.clip((pts[:, 1] + o * ny).astype(int), 0, gx.shape[0] - 1)
        val.append(np.abs(gx[y, x] * nx + gy[y, x] * ny))
    return float(np.minimum(np.max(val, 0), 3).mean())


class Udsnit:
    def __init__(self, foto, P):
        p = foto.pix(P)
        x0, y0 = np.floor(p.min(0) - 45).astype(int)
        x1, y1 = np.ceil(p.max(0) + 45).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0)
        self.foto, self.o = foto, np.array([x0, y0], float)
        self.a = foto.laes(x0, y0, min(x1, foto.cols) - x0, min(y1, foto.rows) - y0)
        g = graa(self.a.astype(float))
        gy, gx = np.gradient(g)
        norm = np.percentile(np.hypot(gx, gy), 75) + 1e-6
        self.gx, self.gy = gx / norm, gy / norm
        self.skub = np.zeros(2)

    def pix(self, P):
        return self.foto.pix(P) - self.o + self.skub

    def juster(self, ring):
        """Skub +-15 px, saa tagkanten rammer billedets kanter (rest-fejl i orientering)."""
        p = self.pix(ring)
        best = (0, np.zeros(2))
        for dx in range(-14, 15, 2):
            for dy in range(-14, 15, 2):
                d = np.array([dx, dy])
                v = [kant(self.gx, self.gy, a + d, b + d) for a, b in zip(p[:-1], p[1:])]
                v = [x for x in v if x is not None]
                s = (np.mean(v) if v else 0) - .004 * np.hypot(dx, dy)
                if s > best[0]:
                    best = (s, d)
        self.skub = best[1].astype(float)


def hus3d(c, u, L, W, ze, form, rise, akse):
    """Tagflader og indre tagkanter for et rektangulaert hus. akse=1: kip paa den korte led."""
    if akse:
        u, L, W = np.array([-u[1], u[0]]), W, L
    v = np.array([-u[1], u[0]])

    def P(s, t, z):
        xy = c + u * s + v * t
        return np.array([xy[0], xy[1], z])
    k = [P(-L, -W, ze), P(L, -W, ze), P(L, W, ze), P(-L, W, ze)]
    if form == 'fladt':
        return [k], [], u
    ind = {'sadeltag': 0., 'halvvalm': min(.45 * W, .4 * L), 'valmtag': min(W, .92 * L)}[form]
    zr = ze + rise
    r0, r1 = P(-L + ind, 0, zr), P(L - ind, 0, zr)
    flader = [[k[0], k[1], r1, r0], [k[2], k[3], r0, r1]]
    kanter = [(r0, r1)]
    for s, r, a, b in ((-L, r0, k[3], k[0]), (L, r1, k[1], k[2])):
        if form == 'sadeltag':
            flader.append([a, b, r])                       # gavltrekant (vaeg)
            kanter += [(a, r), (b, r)]
        elif form == 'valmtag':
            flader.append([a, b, r])
            kanter += [(a, r), (b, r)]
        else:
            zm = ze + .55 * rise
            m0 = P(s, -W * .45 * (1 if s > 0 else -1), zm)
            m1 = P(s, W * .45 * (1 if s > 0 else -1), zm)
            flader.append([m0, m1, r])
            kanter += [(a, m0), (b, m1), (m0, m1), (m0, r), (m1, r)]
    return flader, kanter, u


def tagfit(uds, rekt, ze, kip=None, kipakse=None):
    """kip = maalt kiphoejde over tagkanten (fra hoejdeforskelle i GeoDanmark-omridset), ellers None."""
    c, u, L, W = rekt
    kand = []
    for akse in (0, 1):
        halv = L if akse else W
        if (kip and akse != kipakse) or (not kip and akse and L > 1.35 * W):
            continue
        for form in ('sadeltag', 'halvvalm', 'valmtag'):
            for h in ([math.degrees(math.atan2(kip, halv))] if kip else np.arange(10, 53, 3)):
                rise = math.tan(math.radians(h)) * halv
                _, kanter, _ = hus3d(c, u, L, W, ze, form, rise, akse)
                sv, vv = np.zeros(2), np.zeros(2)          # [kip, skraa kanter]
                for x in uds:
                    for i, (a, b) in enumerate(kanter):
                        p = x.pix(np.array([a, b]))
                        s = kant(x.gx, x.gy, p[0], p[1])
                        if s is None:
                            continue
                        laengde = np.hypot(*(p[1] - p[0]))
                        sv[min(i, 1)] += s * laengde
                        vv[min(i, 1)] += laengde
                if vv.all():
                    # baade kip og gavl/grat skal ses; en enkelt tilfaeldig soem maa ikke afgoere det
                    kand.append((float(np.sqrt(np.prod(sv / vv))), form, float(rise), int(round(h)), akse))
    # grundstoej: middel kantstyrke i udsnittene
    stoej = np.mean([np.minimum(np.hypot(x.gx, x.gy), 3).mean() for x in uds]) * .64
    # halvvalm har flest streger og vinder let tilfaeldigt: kraev et tydeligt forspring
    kand.sort(key=lambda k: -k[0] * (.93 if k[1] == 'halvvalm' else 1))
    top = kand[0]
    loeft = top[0] / stoej - 1
    andre = next((k[0] for k in kand if k[1] != top[1]), 0)
    margin = (top[0] - andre) / top[0]
    if loeft < .18 and not kip:
        return 'fladt', 0., 0, 0, float(np.clip(.6 - loeft * 2, .2, .6))
    sik = float(np.clip(.25 + loeft * .5 + margin * 3, .15, .9))
    return top[1], top[2], top[3], top[4], sik


def maske(form_, polys, skalering=1.0):
    m = Image.new('1', form_)
    d = ImageDraw.Draw(m)
    for p in polys:
        q = p.mean(0) + (p - p.mean(0)) * skalering
        d.polygon([tuple(v) for v in q], fill=1)
    return np.array(m)


def hovedfarve(px, k=3):
    """Stoerste farveklynge efter at dyb skygge/vinduer og hvide karme er skilt fra."""
    if len(px) < 25:
        return None
    l = graa(px)
    groen = (px[:, 1] > px[:, 0] * 1.04) & (px[:, 1] > px[:, 2] * 1.02)     # trae og hegn foran huset
    keep = (l > max(38, np.percentile(l, 22))) & (l < 242)
    px = px[keep ]
    if groen.mean() < .6:                      # ellers er det selve huset der er groent
        px = px[~groen[keep]]
    if len(px) < 20:
        return None
    l = graa(px)
    c = np.array([px[np.argsort(l)[int(q * (len(l) - 1))]] for q in np.linspace(.15, .85, k)])
    for _ in range(8):
        lab = np.argmin(((px[:, None] - c[None]) ** 2).sum(2), 1)
        c = np.array([px[lab == i].mean(0) if (lab == i).any() else c[i] for i in range(k)])
    antal = np.bincount(lab, minlength=k)
    i = int(np.argmax(antal))
    return np.median(px[lab == i], 0), float(antal[i] / len(px)), len(px)


def medoid(proever, lys):
    """Vaegtet medoid af (lyshed, farve, andel, pixels): farven der ligner de andre mest."""
    farver = np.array([p[1] for p in proever])
    vaegt = np.array([p[2] * p[3] * (p[0] / 255) ** lys for p in proever])
    afst = np.linalg.norm(farver[:, None] - farver[None], axis=2)
    farve = farver[int(np.argmin(afst @ vaegt))]
    return farve, float(np.average(np.linalg.norm(farver - farve, axis=1), weights=vaegt))


def hexf(c):
    return '#%02x%02x%02x' % tuple(int(round(v)) for v in c)


def materiale(rgb, haeld, form):
    h, l, s = colorsys.rgb_to_hls(*(np.array(rgb) / 255))
    h *= 360
    if form == 'fladt':
        return 'pap/fladt', .6
    if (h < 28 or h > 340) and s > .18:
        return 'tegl', float(np.clip(.45 + s, 0, .85))
    if 25 <= h < 55 and s > .10 and haeld >= 40 and l < .6:
        return 'straa', .35
    if l < .42:
        return 'skifer/pap/sort tegl', .4
    return 'fibercement/metal', .3


def vaegflader(ring, zg, ze):
    areal = np.sum(ring[:-1, 0] * ring[1:, 1] - ring[1:, 0] * ring[:-1, 1])
    for a, b in zip(ring[:-1], ring[1:]):
        d = (b - a)[:2]
        n = np.hypot(*d)
        if n < 2.5:
            continue
        normal = np.array([d[1], -d[0]]) / n * (1 if areal > 0 else -1)
        yield a[:2], b[:2], n, normal


def vinduer(x, a, b, n, zg, ze):
    """Ret facaden op (10 cm/px) og find moerke felter i vinduesstoerrelse; returner raekkernes hoejder."""
    nu, nv = int(n * 10), int((ze - zg) * 10)
    if nu < 30 or nv < 18:
        return None
    s = (np.arange(nu) + .5) / nu
    z = ze - (np.arange(nv) + .5) / 10
    P = np.zeros((nv, nu, 3))
    P[..., :2] = a + (b - a) * s[None, :, None]
    P[..., 2] = z[:, None]
    p = x.pix(P.reshape(-1, 3)).reshape(nv, nu, 2)
    ix = np.clip(p[..., 0].astype(int), 0, x.a.shape[1] - 1)
    iy = np.clip(p[..., 1].astype(int), 0, x.a.shape[0] - 1)
    t = graa(x.a[iy, ix].astype(float))
    m = t < np.median(t) - max(18, .45 * t.std())
    m[:2] = m[:, :2] = m[:, -2:] = False
    set_ = np.zeros_like(m)
    felter = []
    for r, k in zip(*np.nonzero(m)):
        if set_[r, k]:
            continue
        stak, comp = [(r, k)], []
        set_[r, k] = True
        while stak:
            i, j = stak.pop()
            comp.append((i, j))
            for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                y, xx = i + di, j + dj
                if 0 <= y < nv and 0 <= xx < nu and m[y, xx] and not set_[y, xx]:
                    set_[y, xx] = True
                    stak.append((y, xx))
        c = np.array(comp)
        h, w = np.ptp(c[:, 0]) + 1, np.ptp(c[:, 1]) + 1
        if 5 <= w <= 25 and 6 <= h <= 24 and len(c) > .5 * w * h:
            felter.append((ze - zg) - c[:, 0].mean() / 10)
    raekker = []
    for h in sorted(felter):
        if not raekker or h - np.mean(raekker[-1]) > 1.7:
            raekker.append([h])
        else:
            raekker[-1].append(h)
    return len([r for r in raekker if len(r) >= 2]), len(felter)


def skorstene(uds, rekt, ze, form, rise, akse):
    """Moerke/afvigende knopper lige over kippen, set i mindst to fotos samme sted langs kippen."""
    if form == 'fladt':
        return 0, .2
    c, u, L, W = rekt
    _, kanter, _ = hus3d(c, u, L, W, ze, form, rise, akse)
    r0, r1 = kanter[0]
    n = max(int(np.linalg.norm(r1 - r0) * 4), 8)
    stemmer = np.zeros(n)
    for x in uds:
        if x.foto.retning == 'nadir':
            continue
        over = x.pix(r0 + (r1 - r0) * np.linspace(0, 1, n)[:, None] + [0, 0, .55])
        side = x.pix(r0 + (r1 - r0) * np.linspace(0, 1, n)[:, None] - [0, 0, .7])
        g = graa(x.a.astype(float))

        def v(p):
            return g[np.clip(p[:, 1].astype(int), 0, g.shape[0] - 1), np.clip(p[:, 0].astype(int), 0, g.shape[1] - 1)]
        a, b = v(over), v(side)
        stemmer += (np.abs(a - np.median(a)) > 38) & (np.abs(a - np.median(a)) > np.abs(b - np.median(b)) + 8)
    hit = stemmer >= 2
    grupper = 0
    i = 0
    while i < n:
        if hit[i]:
            j = i
            while j < n and hit[j]:
                j += 1
            grupper += 2 <= j - i <= 6
            i = j
        else:
            i += 1
    return min(int(grupper), 3), .3


def felt(v, s, kilde='aflæst fra foto'):
    return {'v': v, 'sikkerhed': round(float(s), 2), 'kilde': kilde}


def gavlspids(ring, c, u, L, W):
    """Er en gavlspids maalt ind i omridset (hoejt punkt midt paa en kortside)? -> tagkant, kiphoejde, akse."""
    z = ring[:, 2]
    lav = float(z.min())
    if (z < lav + .4).mean() < .35:                # tagkanten skal vaere det almindelige niveau
        return float(np.median(z)), None, None
    s = (ring[:, :2] - c) @ u / L
    t = (ring[:, :2] - c) @ np.array([-u[1], u[0]]) / W
    hoej = (z > lav + .5) & (z < lav + 8)
    for akse, (langs, tvaers) in enumerate(((s, t), (t, s))):
        spids = hoej & (np.abs(tvaers) < .35) & (np.abs(langs) > .75)
        if spids.any() and W < 7.5:               # brede, sammensatte huse: hoejdeforskel er ikke en kip
            ze = float(np.median(z[z < lav + .4]))
            return ze, float(z[spids].max()) - ze, akse
    return float(np.median(z)), None, None


def analyser(b, fotos, andre, grund, kontrol):
    ring = max(geom(b['geometri']), key=len)
    c, u, L, W, fyld, areal = rektangel(ring[:, :2])
    ze, kip, kipakse = gavlspids(ring, c, u, L, W)
    d = np.hypot(*(grund[:, :2] - c).T)
    i = np.argsort(d)[:6]
    zg = float(np.average(grund[i, 2], weights=1 / (d[i] + 1) ** 2))
    zg = min(zg, ze - 1.8)
    hel = np.r_[ring, np.c_[ring[:, :2], np.full(len(ring), zg)], np.c_[ring[:, :2], np.full(len(ring), ze + max(2., W))]]
    uds = [Udsnit(f, hel) for f in vaelg_fotos(fotos, hel)]
    if not uds:
        return None, None
    tagring = ring.copy()
    for x in uds:
        x.juster(tagring)
    rekt = (c, u, L, W)
    form, rise, haeld, akse, s_form = tagfit(uds, rekt, ze, kip, kipakse)
    if fyld < .75:
        s_form *= .6
    flader, kanter, ua = hus3d(c, u, L, W, ze, form, rise, akse)
    tagfl = flader[:2] if form in ('sadeltag', 'halvvalm') else flader

    # tagfarve: pr. foto og flade, vaelg den lyseste halvdel (solsiden)
    proever = []
    for x in uds:
        for fl in tagfl:
            p = x.pix(np.array(fl))
            m = maske((x.a.shape[1], x.a.shape[0]), [p], .72)
            r = hovedfarve(x.a[m].astype(float))
            if r:
                proever.append((graa(r[0]), r[0], r[1], r[2]))
    tag = vaeg = None
    if proever:
        tag, spred = medoid(proever, 1)
        s_tag = float(np.clip(.9 - spred / 90, .2, .9))

    # vaegge: kun flader der vender mod kameraet og ikke er daekket af naboen
    vp, raekker = [], []
    for x in uds:
        if x.foto.retning == 'nadir':
            continue
        mod = x.foto.C[:2] - c
        mod /= np.linalg.norm(mod)
        kamafst = np.linalg.norm(x.foto.C[:2] - c)
        skjul = []
        for o in andre:
            if np.linalg.norm(x.foto.C[:2] - o['c']) < kamafst and np.linalg.norm(o['c'] - c) < 45:
                pp = x.pix(np.r_[o['ring'], np.c_[o['ring'][:, :2], np.full(len(o['ring']), zg)]])
                skjul.append(haaland(pp))
        skm = maske((x.a.shape[1], x.a.shape[0]), skjul) if skjul else np.zeros(x.a.shape[:2], bool)
        for a, bb, n, normal in vaegflader(ring, zg, ze):
            if normal @ mod < .45:
                continue
            q = np.array([[*a, zg + .5], [*bb, zg + .5], [*bb, ze - .25], [*a, ze - .25]])
            p = x.pix(q)
            m = maske((x.a.shape[1], x.a.shape[0]), [p], .86) & ~skm
            synlig = m.sum() / max(maske((x.a.shape[1], x.a.shape[0]), [p], .86).sum(), 1)
            if synlig < .6:
                continue
            r = hovedfarve(x.a[m].astype(float))
            if r:
                vp.append((graa(r[0]), r[0], r[1], r[2]))
            if n >= 5 and synlig > .85 and normal @ mod > .7:
                v = vinduer(x, a, bb, n, zg, ze)
                if v:
                    raekker.append((n, v[0], v[1]))
    if vp:
        vaeg, spred = medoid(vp, 1)          # solbelyste sider vejer tungere
        s_vaeg = float(np.clip(.75 - spred / 110, .15, .75))

    vraek = None
    if raekker:
        vals = np.repeat([r[1] for r in raekker], [max(int(r[0]), 1) for r in raekker])
        vraek = int(np.median(vals))
    hoejde = ze - zg
    etager = 1 if hoejde < 4.3 else 2 if hoejde < 6.9 else 3 if hoejde < 9.6 else 4
    sk, s_sk = skorstene(uds, rekt, ze, form, rise, akse)

    ud = {
        'bbr_uuid': b.get('bbruuid'),
        'centrum': [round(float(c[0]), 1), round(float(c[1]), 1)],
        'maal': {'laengde': round(float(2 * L), 1), 'bredde': round(float(2 * W), 1), 'tagkant': round(hoejde, 1),
                 'kipretning_grader': round(math.degrees(math.atan2(ua[1], ua[0])) % 180), 'rektangulaer': round(float(fyld), 2)},
        'tagform': felt(form, s_form),
        'taghaeldning': felt(haeld, .85, 'data') if kip and form != 'fladt' else felt(haeld, s_form * .6),
        'kiphoejde': felt(round(hoejde + kip, 1), .85, 'data') if kip else felt(round(hoejde + rise, 1), s_form * .5),
        'gavle': felt(2 if form in ('sadeltag', 'halvvalm') else 0, s_form),
        'skorstene': felt(sk, s_sk * .5, 'gættet'),
        'vinduesraekker': felt(vraek, .2) if vraek else felt(etager, .25, 'gættet'),
        'etager': felt(etager, .6 if abs(hoejde - 4.3) > .7 and abs(hoejde - 6.9) > .7 else .4, 'gættet'),
        'tagfarve': felt(hexf(tag), s_tag) if tag is not None else felt('#8a4a3a', .05, 'gættet'),
        'vaegfarve': felt(hexf(vaeg), s_vaeg) if vaeg is not None else felt('#d8d0c0', .05, 'gættet'),
        'fotos': sorted(x.foto.retning for x in uds),
    }
    mat, s_m = materiale(tag if tag is not None else (128, 128, 128), haeld, form)
    ud['tagmateriale'] = felt(mat, s_m if tag is not None else .05, 'gættet')

    billeder = None
    if kontrol:
        billeder = {}
        for x in uds:
            im = Image.fromarray(x.a).convert('RGB')
            dr = ImageDraw.Draw(im)
            dr.line([tuple(v) for v in x.pix(ring)], fill=(0, 255, 255), width=1)
            dr.line([tuple(v) for v in x.pix(np.c_[ring[:, :2], np.full(len(ring), zg)])], fill=(255, 255, 0), width=1)
            for a, bb in kanter:
                dr.line([tuple(v) for v in x.pix(np.array([a, bb]))], fill=(255, 0, 255), width=1)
            raa = Image.fromarray(x.a)
            billeder[x.foto.retning] = (raa, im)
    return ud, billeder


def haaland(p):
    """Konveks haylster (monotone chain), til skygge fra nabohuse."""
    pts = sorted(map(tuple, p))

    def halv(seq):
        h = []
        for q in seq:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(q)
        return h[:-1]
    return np.array(halv(pts) + halv(pts[::-1]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--gpkg', required=True)
    ap.add_argument('--bbox', required=True, help='V,S,O,N i EPSG:25832')
    ap.add_argument('--ud', required=True)
    ap.add_argument('--noglefil', default='~/Documents/TACK-referencer/byer/dataforsyningen-token.txt')
    ap.add_argument('--ids', help='JSON-fil med GeoDanmark id_lokalid')
    ap.add_argument('--naer', help='x,y: tag de --antal huse der ligger naermest')
    ap.add_argument('--antal', type=int, default=0)
    ap.add_argument('--kontrol', help='mappe til kontroludsnit (kun lokalt, aldrig i repoet)')
    a = ap.parse_args()
    t0 = time.time()
    token = open(os.path.expanduser(a.noglefil)).read().strip()
    bbox = [float(v) for v in a.bbox.split(',')]
    db = sqlite3.connect('file:' + os.path.abspath(a.gpkg) + '?mode=ro', uri=True)
    grund = terraen(db)
    huse = []
    for b in lag(db, 'bygning'):
        ring = max(geom(b['geometri']), key=len)
        c = ring[:, :2].mean(0)
        if bbox[0] <= c[0] <= bbox[2] and bbox[1] <= c[1] <= bbox[3]:
            b['ring'], b['c'] = ring, c
            huse.append(b)
    valg = [b for b in huse if b.get('bygningstype') == 'Bygning' and rektangel(b['ring'][:, :2])[5] >= 25]
    if a.ids:
        j = json.load(open(a.ids))

        def find(o):
            if isinstance(o, str):
                yield o.lower()
            elif isinstance(o, dict):
                for k, v in o.items():
                    yield k.lower()
                    yield from find(v)
            elif isinstance(o, list):
                for v in o:
                    yield from find(v)
        ids = set(find(j))
        valg = [b for b in huse if str(b['id_lokalid']).lower() in ids]
    if a.naer:
        p = np.array([float(v) for v in a.naer.split(',')])
        valg.sort(key=lambda b: np.linalg.norm(b['c'] - p))
    if a.antal:
        valg = valg[:a.antal]
    with rasterio.Env(GDAL_HTTP_HEADERS='token: ' + token, GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', VSI_CACHE=True):
        aar, items = hent_items(token, bbox)
        fotos = [Foto(i) for i in items]
        ud = {}
        if a.kontrol:
            os.makedirs(a.kontrol, exist_ok=True)
        for n, b in enumerate(valg):
            r, bil = analyser(b, fotos, [o for o in huse if o is not b], grund, a.kontrol)
            if r is None:
                continue
            ud[str(b['id_lokalid'])] = r
            if bil:
                for ret, (raa, im) in bil.items():
                    raa.save(f'{a.kontrol}/{b["id_lokalid"]}_{ret}.jpg', quality=88)
                    im.save(f'{a.kontrol}/{b["id_lokalid"]}_{ret}_o.jpg', quality=88)
            print(f'{n + 1}/{len(valg)} {r["tagform"]["v"]} {r["tagfarve"]["v"]} {r["vaegfarve"]["v"]}', flush=True)
    meta = {'kilder': 'GeoDanmark og Skraafoto, Klimadatastyrelsen, CC BY 4.0', 'skraafoto_aar': aar,
            'bbox_25832': bbox, 'huse': len(ud), 'sekunder': round(time.time() - t0),
            'udsnit': STATS['udsnit'], 'pixeldata_udpakket_mb': round(STATS['bytes_px'] / 1e6, 1)}
    with open(a.ud, 'w') as f:
        json.dump({'meta': meta, 'huse': ud}, f, ensure_ascii=False, separators=(',', ':'))
    print(json.dumps(meta, ensure_ascii=False))


if __name__ == '__main__':
    main()
