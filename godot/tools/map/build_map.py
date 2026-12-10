#!/usr/bin/env python3
"""
Banana Land — construction de la carte réelle de Mvog-Mbi (Yaoundé) à partir de données libres.

Sources :
  * OpenStreetMap (© contributeurs OpenStreetMap, ODbL 1.0) : Overpass API, puis l'API OSM 0.6 /map en secours.
  * Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018,
    fourni dans le cadre du programme Copernicus), via le bucket public AWS s3://copernicus-dem-30m.

Usage :
  python3 build_map.py                                   # Mvog-Mbi, 1 200 m x 1 200 m
  python3 build_map.py --center 3.8508 11.5212 --size 1200 --out ../../assets/map/mvog_mbi
  python3 build_map.py --bbox 3.8454 11.5158 3.8562 11.5266   # sud ouest nord est

Sorties (versionnées, compactes) dans --out :
  heightmap.png    relief 16 bits (niveaux de gris), grille régulière, voir map.json > meta.grid
  groundcover.png  couverture du sol 8 bits RGB (latérite, herbe, forêt, eau), même grille
  map.json         routes (graphe : nœuds + arêtes polylignes, type, largeur, revêtement, nom),
                   trottoirs, POI, lieux du jeu, arbres, zones
  buildings.json   empreintes des bâtiments (décimètres) + niveaux, toit, couleur

Repère du jeu : origine au centre, x vers l'est, z vers le sud (le nord est -z), unités en mètres.
Dépendances : numpy, scipy, shapely, pillow, tifffile, imagecodecs (pip install ...).
Les téléchargements sont mis en cache dans --cache (par défaut ~/.cache/bananaland-map).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

UA = "BananaLand-mapbuilder/1.0 (+https://github.com/SteveRuben/moto-yaounde)"
OVERPASS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
OSM_API = "https://api.openstreetmap.org/api/0.6/map?bbox={w},{s},{e},{n}"
COP_URL = "https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif"

# --------------------------------------------------------------------------- routes
ROAD_TYPES = {
    # type: (largeur par défaut m, revêtement par défaut, rang)
    "trunk": (12.0, "asphalt", 6), "trunk_link": (7.0, "asphalt", 5),
    "primary": (10.0, "asphalt", 5), "primary_link": (7.0, "asphalt", 4),
    "secondary": (9.0, "asphalt", 4), "secondary_link": (6.5, "asphalt", 3),
    "tertiary": (7.5, "asphalt", 3), "tertiary_link": (6.0, "asphalt", 2),
    "unclassified": (6.0, "laterite", 2), "residential": (5.5, "laterite", 1),
    "living_street": (5.0, "laterite", 1), "service": (4.0, "laterite", 0),
    "track": (3.5, "laterite", 0),
}
PAVED = {"asphalt", "paved", "concrete", "concrete:plates", "concrete:lanes", "paving_stones", "sett", "chipseal", "metal"}
UNPAVED = {"unpaved", "ground", "dirt", "earth", "compacted", "gravel", "fine_gravel", "sand", "mud", "grass", "pebblestone", "rock"}
SIDEWALK_TYPES = {"trunk", "primary", "secondary"}   # axes principaux : trottoirs + bordures

POI_KEYS = ("amenity", "shop", "office", "tourism", "leisure", "craft", "healthcare")
POI_KEEP = {
    "marketplace", "fuel", "pharmacy", "school", "college", "university", "kindergarten", "hospital", "clinic",
    "doctors", "place_of_worship", "bank", "police", "bus_station", "car_repair", "motorcycle", "restaurant",
    "bar", "pub", "fast_food", "cafe", "hotel", "bakery", "supermarket", "convenience", "hardware", "library",
    "post_office", "townhall", "marketplace", "car_wash", "sports_centre", "stadium", "cinema", "nightclub",
}
AREA_TAGS = {
    ("landuse", "grass"): "grass", ("landuse", "meadow"): "grass", ("landuse", "farmland"): "farm",
    ("landuse", "forest"): "forest", ("natural", "wood"): "forest", ("leisure", "park"): "grass",
    ("leisure", "garden"): "grass", ("leisure", "pitch"): "pitch", ("landuse", "cemetery"): "cemetery",
    ("amenity", "grave_yard"): "cemetery", ("natural", "water"): "water", ("landuse", "basin"): "water",
    ("amenity", "parking"): "parking", ("amenity", "marketplace"): "market", ("leisure", "village_green"): "grass",
    ("natural", "scrub"): "forest", ("natural", "grassland"): "grass",
}

WALL_COLORS = 10   # nombre de teintes de crépi (palette côté Godot)


# --------------------------------------------------------------------------- utilitaires
def log(*a):
    print(*a, file=sys.stderr, flush=True)


def http_get(url, data=None, timeout=180):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def stable_rand(key: str, salt: str = "") -> float:
    h = hashlib.sha1((salt + key).encode()).digest()
    return int.from_bytes(h[:4], "little") / 2**32


class Proj:
    """Projection locale équirectangulaire (erreur < 1 cm sur 1-2 km)."""

    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        p = math.radians(lat0)
        self.my = 111132.92 - 559.82 * math.cos(2 * p) + 1.175 * math.cos(4 * p)
        self.mx = 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p)

    def xy(self, lat, lon):
        return (lon - self.lon0) * self.mx, -(lat - self.lat0) * self.my   # x est, z sud

    def ll(self, x, z):
        return self.lat0 - z / self.my, self.lon0 + x / self.mx


# --------------------------------------------------------------------------- OSM
def overpass_query(s, w, n, e):
    bb = f"({s},{w},{n},{e})"
    parts = [f'way["highway"]{bb};', f'way["building"]{bb};', f'relation["building"]{bb};']
    for k in ("amenity", "shop", "office", "tourism", "leisure", "landuse", "natural", "craft", "healthcare"):
        parts.append(f'nwr["{k}"]{bb};')
    parts.append(f'nwr["name"]["highway"]{bb};')
    return f"[out:json][timeout:120];({''.join(parts)});out body;>;out skel qt;"


def parse_overpass(js):
    nodes, ways, rels = {}, [], []
    for el in js["elements"]:
        t = el["type"]
        if t == "node":
            nodes[el["id"]] = (el["lat"], el["lon"], el.get("tags", {}))
        elif t == "way":
            ways.append((el["id"], el.get("nodes", []), el.get("tags", {})))
        elif t == "relation":
            rels.append((el["id"], [(m["type"], m["ref"], m.get("role", "")) for m in el.get("members", [])], el.get("tags", {})))
    return nodes, ways, rels


def parse_osm_xml(raw):
    root = ET.fromstring(raw)
    nodes, ways, rels = {}, [], []
    for el in root:
        tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
        if el.tag == "node":
            nodes[int(el.get("id"))] = (float(el.get("lat")), float(el.get("lon")), tags)
        elif el.tag == "way":
            ways.append((int(el.get("id")), [int(nd.get("ref")) for nd in el.findall("nd")], tags))
        elif el.tag == "relation":
            rels.append((int(el.get("id")), [(m.get("type"), int(m.get("ref")), m.get("role", "")) for m in el.findall("member")], tags))
    return nodes, ways, rels


def fetch_osm(s, w, n, e, cache):
    key = hashlib.sha1(f"{s:.5f},{w:.5f},{n:.5f},{e:.5f}".encode()).hexdigest()[:12]
    for ext in ("json", "osm"):
        p = os.path.join(cache, f"osm_{key}.{ext}")
        if os.path.exists(p):
            log(f"OSM : cache {p}")
            raw = open(p, "rb").read()
            return (parse_overpass(json.loads(raw)) if ext == "json" else parse_osm_xml(raw)), "cache"
    q = overpass_query(s, w, n, e).encode()
    failures = 0
    for url in OVERPASS:
        for attempt in range(2):
            try:
                log(f"OSM : Overpass {url} (essai {attempt + 1})")
                raw = http_get(url, urllib.parse.urlencode({"data": q}).encode())
                js = json.loads(raw)
                if not js.get("elements"):
                    raise RuntimeError("réponse vide")
                open(os.path.join(cache, f"osm_{key}.json"), "wb").write(raw)
                return parse_overpass(js), url
            except Exception as ex:  # noqa: BLE001
                failures += 1
                log(f"   échec : {str(ex)[:120]}")
                time.sleep(2)
    # secours : API OSM 0.6 (limite 0,25 deg², 50 000 nœuds) — largement suffisant pour 1-2 km
    url = OSM_API.format(s=s, w=w, n=n, e=e)
    log(f"OSM : Overpass indisponible ({failures} échecs) -> API OSM {url}")
    raw = http_get(url)
    open(os.path.join(cache, f"osm_{key}.osm"), "wb").write(raw)
    return parse_osm_xml(raw), "api.openstreetmap.org/api/0.6/map"


# --------------------------------------------------------------------------- DEM
def read_cop_tile(lat_i, lon_i, cache):
    ns = f"N{lat_i:02d}" if lat_i >= 0 else f"S{-lat_i:02d}"
    ew = f"E{lon_i:03d}" if lon_i >= 0 else f"W{-lon_i:03d}"
    name = f"Copernicus_DSM_COG_10_{ns}_00_{ew}_00_DEM"
    path = os.path.join(cache, name + ".tif")
    if not os.path.exists(path):
        url = COP_URL.format(n=name)
        log(f"DEM : téléchargement {url}")
        open(path, "wb").write(http_get(url, timeout=600))
    import tifffile
    with tifffile.TiffFile(path) as t:
        page = t.pages[0]
        arr = page.asarray().astype(np.float64)
        scale = page.tags["ModelPixelScaleTag"].value
        tie = page.tags["ModelTiepointTag"].value
    return arr, tie[3], tie[4], scale[0], scale[1], name


def sample_dem(lats, lons, cache):
    """Échantillonne le DEM (bicubique) aux lat/lon données. Un seul carreau 1°x1° suffit en général."""
    lat_i, lon_i = int(math.floor(float(np.mean(lats)))), int(math.floor(float(np.mean(lons))))
    arr, lon0, lat0, dx, dy, name = read_cop_tile(lat_i, lon_i, cache)
    # coin haut-gauche du pixel (0,0) = (lat0, lon0) ; centre du pixel à +0,5
    rows = (lat0 - lats) / dy - 0.5
    cols = (lons - lon0) / dx - 0.5
    if rows.min() < 2 or cols.min() < 2 or rows.max() > arr.shape[0] - 3 or cols.max() > arr.shape[1] - 3:
        raise SystemExit("La zone touche le bord d'un carreau DEM : non géré (déplacer légèrement la bbox).")
    # DSM -> pseudo-terrain : une ouverture morphologique 3x3 (90 m) retire bâtiments et bosquets,
    # puis un léger flou supprime l'effet d'escalier des pixels de 30 m.
    r0, r1 = int(rows.min()) - 8, int(rows.max()) + 9
    c0, c1 = int(cols.min()) - 8, int(cols.max()) + 9
    sub = arr[r0:r1, c0:c1]
    dtm = ndimage.grey_opening(sub, size=(3, 3))
    dtm = 0.65 * dtm + 0.35 * sub
    dtm = ndimage.gaussian_filter(dtm, 0.8)
    out = ndimage.map_coordinates(dtm, [rows - r0, cols - c0], order=3, mode="nearest")
    return out, name


# --------------------------------------------------------------------------- géométrie
def clip_polyline(pts, half):
    """Découpe une polyligne [(x,z,id)] au carré [-half, half]. Renvoie une liste de morceaux."""
    def inside(p):
        return -half <= p[0] <= half and -half <= p[1] <= half

    pieces, cur = [], []
    for i, p in enumerate(pts):
        if inside(p):
            if not cur and i > 0:
                q = pts[i - 1]
                cur.append(_border_point(q, p, half))
            cur.append(p)
        else:
            if cur:
                cur.append(_border_point(cur[-1], p, half))
                pieces.append(cur)
                cur = []
            elif i > 0 and not inside(pts[i - 1]):
                seg = LineString([pts[i - 1][:2], p[:2]]).intersection(box(-half, -half, half, half))
                if not seg.is_empty and seg.geom_type == "LineString" and seg.length > 1:
                    c = list(seg.coords)
                    pieces.append([(c[0][0], c[0][1], None), (c[-1][0], c[-1][1], None)])
    if cur:
        pieces.append(cur)
    return [pc for pc in pieces if len(pc) >= 2]


def _border_point(a, b, half):
    seg = LineString([a[:2], b[:2]])
    inter = seg.intersection(box(-half, -half, half, half).exterior)
    if inter.is_empty:
        return (b[0], b[1], None) if abs(b[0]) <= half and abs(b[1]) <= half else (a[0], a[1], None)
    pts = [inter] if inter.geom_type == "Point" else list(getattr(inter, "geoms", [inter]))
    pts = [p for p in pts if p.geom_type == "Point"]
    p = min(pts, key=lambda q: Point(a[:2]).distance(q))
    return (p.x, p.y, None)


def offset_polyline(pts, d):
    """Décale une polyligne de d (positif = à droite du sens de parcours, repère x est / z sud)."""
    pts = np.asarray(pts, dtype=float)
    n = len(pts)
    out = np.zeros_like(pts)
    for i in range(n):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t1 = pts[i] - pts[i - 1]; t1 /= max(np.linalg.norm(t1), 1e-6)
            t2 = pts[i + 1] - pts[i]; t2 /= max(np.linalg.norm(t2), 1e-6)
            t = t1 + t2
        t = t / max(np.linalg.norm(t), 1e-6)
        right = np.array([-t[1], t[0]])   # droite du sens de parcours quand z pointe vers le sud
        # miter limité
        scale = 1.0
        if 0 < i < n - 1:
            t1 = pts[i] - pts[i - 1]; t1 /= max(np.linalg.norm(t1), 1e-6)
            cosang = max(0.5, float(np.dot(right, np.array([-t1[1], t1[0]]))))
            scale = 1.0 / cosang
        out[i] = pts[i] + right * d * scale
    return out


def densify(pts, step):
    out = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        L = math.dist(a, b)
        k = max(1, int(math.ceil(L / step)))
        for j in range(1, k + 1):
            t = j / k
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def parse_width(tags, default):
    w = tags.get("width") or tags.get("est_width")
    if w:
        try:
            v = float(w.replace("m", "").replace(",", ".").strip())
            if 2.5 <= v <= 30:
                return v
        except ValueError:
            pass
    lanes = tags.get("lanes")
    if lanes and lanes.isdigit():
        return max(default, min(4, int(lanes)) * 3.2)
    return default


def surface_of(tags, default):
    s = (tags.get("surface") or "").lower()
    if s in PAVED:
        return "concrete" if s.startswith("concrete") or s in ("paving_stones", "sett") else "asphalt"
    if s in UNPAVED:
        return "laterite"
    return default


# --------------------------------------------------------------------------- construction
def build(args):
    if args.bbox:
        s, w, n, e = args.bbox
        lat0, lon0 = (s + n) / 2, (w + e) / 2
    else:
        lat0, lon0 = args.center
    pj = Proj(lat0, lon0)
    half = args.size / 2
    if args.bbox:
        x0, z0 = pj.xy(n, w)
        x1, z1 = pj.xy(s, e)
        half = min(x1 - x0, z1 - z0) / 2
    # bbox géographique (avec 120 m de marge pour attraper les routes qui sortent)
    mlat_n, mlon_w = pj.ll(-(half + 120), -(half + 120))
    mlat_s, mlon_e = pj.ll(half + 120, half + 120)
    s, w, n, e = mlat_s, mlon_w, mlat_n, mlon_e
    os.makedirs(args.cache, exist_ok=True)
    os.makedirs(args.out, exist_ok=True)

    (nodes, ways, rels), osm_source = fetch_osm(round(s, 5), round(w, 5), round(n, 5), round(e, 5), args.cache)
    log(f"OSM : {len(nodes)} nœuds, {len(ways)} chemins, {len(rels)} relations")
    P = {nid: pj.xy(v[0], v[1]) for nid, v in nodes.items()}

    # ------------------------------------------------------------------ relief
    res = args.grid
    gn = int(round(2 * half / res)) + 1
    xs = np.linspace(-half, half, gn)
    zs = np.linspace(-half, half, gn)
    X, Z = np.meshgrid(xs, zs)                         # [row=z, col=x]
    lat_g = lat0 - Z / pj.my
    lon_g = lon0 + X / pj.mx
    H, dem_name = sample_dem(lat_g.ravel(), lon_g.ravel(), args.cache)
    H = H.reshape(gn, gn)
    H = ndimage.gaussian_filter(H, 2.0)                  # sigma 4 m : relief doux, pentes réelles conservées

    def to_px(x, z):
        return (x + half) / res, (z + half) / res

    # ------------------------------------------------------------------ routes : graphe
    usage = {}
    road_ways = []
    for wid, nds, tags in ways:
        hw = tags.get("highway")
        if hw not in ROAD_TYPES or tags.get("area") == "yes" or tags.get("access") in ("private", "no"):
            continue
        nds = [x for x in nds if x in P]
        if len(nds) < 2:
            continue
        road_ways.append((wid, nds, tags))
        for i, x in enumerate(nds):
            usage[x] = usage.get(x, 0) + (2 if i in (0, len(nds) - 1) else 1)

    node_index, node_xy = {}, []

    def nid_of(key, x, z):
        if key not in node_index:
            node_index[key] = len(node_xy)
            node_xy.append((x, z))
        return node_index[key]

    edges = []
    clip = half - 2.0
    for wid, nds, tags in road_ways:
        hw = tags["highway"]
        wdef, sdef, rank = ROAD_TYPES[hw]
        width = parse_width(tags, wdef)
        surf = surface_of(tags, sdef)
        name = tags.get("name", "")
        oneway = 1 if tags.get("oneway") in ("yes", "1", "true") else (-1 if tags.get("oneway") == "-1" else 0)
        pts = [(P[x][0], P[x][1], x) for x in nds]
        for k, piece in enumerate(clip_polyline(pts, clip)):
            # découpe aux nœuds partagés (carrefours)
            cur = [piece[0]]
            for p in piece[1:]:
                cur.append(p)
                if p[2] is not None and usage.get(p[2], 0) > 1 and p is not piece[-1]:
                    edges.append((cur, hw, width, surf, name, oneway, rank, wid))
                    cur = [p]
            if len(cur) >= 2:
                edges.append((cur, hw, width, surf, name, oneway, rank, wid))

    E = []
    for cur, hw, width, surf, name, oneway, rank, wid in edges:
        a = cur[0]; b = cur[-1]
        ka = a[2] if a[2] is not None else ("b", round(a[0], 1), round(a[1], 1))
        kb = b[2] if b[2] is not None else ("b", round(b[0], 1), round(b[1], 1))
        ia, ib = nid_of(ka, a[0], a[1]), nid_of(kb, b[0], b[1])
        poly = [(p[0], p[1]) for p in cur]
        # supprime les doublons consécutifs
        poly = [p for i, p in enumerate(poly) if i == 0 or math.dist(p, poly[i - 1]) > 0.05]
        L = sum(math.dist(p, q) for p, q in zip(poly[:-1], poly[1:]))
        if L < 0.5 or len(poly) < 2:
            continue
        E.append(dict(a=ia, b=ib, t=hw, w=round(width, 1), s=surf, n=name, o=oneway, r=rank, p=poly, L=L, osm=wid))
    # dédoublonnage des arêtes identiques (chemins superposés)
    seen, E2 = set(), []
    for ed in E:
        key = (min(ed["a"], ed["b"]), max(ed["a"], ed["b"]), round(ed["L"], 0))
        if key in seen:
            continue
        seen.add(key); E2.append(ed)
    E = E2
    # garde la plus grande composante connexe (les morceaux isolés au bord sont inutiles au GPS)
    adj = {}
    for i, ed in enumerate(E):
        adj.setdefault(ed["a"], []).append(ed["b"]); adj.setdefault(ed["b"], []).append(ed["a"])
    comp, groups = {}, []
    for start in adj:
        if start in comp:
            continue
        stack, members = [start], []
        comp[start] = start
        while stack:
            u = stack.pop(); members.append(u)
            for v in adj[u]:
                if v not in comp:
                    comp[v] = start; stack.append(v)
        groups.append(members)
    # garde les composantes d'au moins 6 nœuds (les bouts isolés au bord de la zone ne servent à rien)
    keep_nodes = set(v for g in groups if len(g) >= 6 for v in g)
    dropped = sum(1 for ed in E if ed["a"] not in keep_nodes)
    n_comp = sum(1 for g in groups if len(g) >= 6)
    if os.environ.get("MAP_DEBUG"):
        sizes = {}
        for v, c in comp.items():
            sizes[c] = sizes.get(c, 0) + 1
        log("composantes :", sorted(sizes.values(), reverse=True)[:15])
    E = [ed for ed in E if ed["a"] in keep_nodes]
    remap, nodes_out = {}, []
    for ed in E:
        for k in ("a", "b"):
            if ed[k] not in remap:
                remap[ed[k]] = len(nodes_out); nodes_out.append(node_xy[ed[k]])
            ed[k] = remap[ed[k]]
    road_km = sum(ed["L"] for ed in E) / 1000
    log(f"Routes : {len(E)} arêtes, {len(nodes_out)} nœuds, {road_km:.2f} km, {n_comp} réseau(x) connexe(s) ({dropped} arêtes isolées retirées)")

    # ------------------------------------------------------------------ trottoirs (axes principaux)
    corridors = [LineString(ed["p"]).buffer(ed["w"] / 2, cap_style="flat") for ed in E]
    corr_tree = STRtree(corridors)
    sidewalks = []
    for i, ed in enumerate(E):
        if ed["t"].replace("_link", "") not in SIDEWALK_TYPES or ed["s"] == "laterite":
            continue
        sw = 3.0 if ed["t"] == "trunk" else 2.5
        dense = densify(ed["p"], 1.5)
        if len(dense) < 3:
            continue
        for side in (+1, -1):
            curb = offset_polyline(dense, side * ed["w"] / 2)
            outer = offset_polyline(dense, side * (ed["w"] / 2 + sw))
            run = []
            for c, o in zip(curb, outer):
                mid = Point((c[0] + o[0]) / 2, (c[1] + o[1]) / 2)
                bad = abs(c[0]) > clip - 3 or abs(c[1]) > clip - 3
                if not bad:
                    for j in corr_tree.query(mid.buffer(sw / 2 + 1.2)):
                        if j != i and corridors[j].distance(mid) < sw / 2 + 1.2:
                            bad = True; break
                if bad:
                    if len(run) >= 4:
                        sidewalks.append((run, sw))
                    run = []
                else:
                    run.append((float(c[0]), float(c[1])))
            if len(run) >= 4:
                sidewalks.append((run, sw))
    # orientation : l'extérieur du trottoir doit être à droite du sens de parcours
    sw_out = []
    for run, sw in sidewalks:
        # côté droit testé : si le point décalé à droite tombe dans la chaussée, on inverse
        test = offset_polyline(run[:2] if len(run) >= 2 else run, 0.6)[0]
        if any(c.contains(Point(test[0], test[1])) for c in corridors if c.distance(Point(test[0], test[1])) < 0.01):
            run = run[::-1]
        L = sum(math.dist(p, q) for p, q in zip(run[:-1], run[1:]))
        if L >= 5:
            sw_out.append(dict(w=sw, p=run))
    sw_polys = []
    for s_ in sw_out:
        o = offset_polyline(s_["p"], s_["w"])
        sw_polys.append(Polygon(list(s_["p"]) + [tuple(q) for q in o[::-1]]).buffer(0))
    log(f"Trottoirs : {len(sw_out)} tronçons, {sum(sum(math.dist(p, q) for p, q in zip(s_['p'][:-1], s_['p'][1:])) for s_ in sw_out)/1000:.2f} km")

    # ------------------------------------------------------------------ relief des routes
    # Les routes suivent une version lissée du relief (sigma 12 m) : profil en long doux, carrefours cohérents.
    Hs = ndimage.gaussian_filter(H, 6.0)
    core = Image.new("L", (gn, gn), 0)
    dr = ImageDraw.Draw(core)
    for ed in E:
        extra = 2.5 + (3.0 if ed["t"] in SIDEWALK_TYPES else 0.0)
        wpx = max(1, int(round((ed["w"] + 2 * extra) / res)))
        pts = [to_px(x, z) for x, z in ed["p"]]
        dr.line(pts, fill=255, width=wpx, joint="curve")
        for p in (pts[0], pts[-1]):
            r = wpx / 2
            dr.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=255)
    core = np.asarray(core) > 0
    dist = ndimage.distance_transform_edt(~core) * res
    mask = np.clip(1.0 - dist / 7.0, 0.0, 1.0)
    mask = mask * mask * (3 - 2 * mask)
    H = H * (1 - mask) + Hs * mask

    hmin, hmax = float(H.min()), float(H.max())
    # pente max le long des routes (sur 10 m)
    def h_at(x, z):
        px, pz = to_px(x, z)
        return float(ndimage.map_coordinates(H, [[pz], [px]], order=1)[0])

    max_grade, grade_at = 0.0, None
    for ed in E:
        d = densify(ed["p"], 5.0)
        hs = [h_at(x, z) for x, z in d]
        for i in range(len(d) - 2):
            L = math.dist(d[i], d[i + 2])
            if L > 8:
                g = abs(hs[i + 2] - hs[i]) / L
                if g > max_grade:
                    max_grade, grade_at = g, (d[i], d[i + 2], ed["n"])
    log(f"Relief : {hmin:.1f} → {hmax:.1f} m (dénivelé {hmax - hmin:.1f} m), pente max sur route {max_grade*100:.1f} %")

    # ------------------------------------------------------------------ bâtiments
    road_space = unary_union([LineString(ed["p"]).buffer(ed["w"] / 2 + 0.6, cap_style="round") for ed in E] + sw_polys)
    road_parts = list(getattr(road_space, "geoms", [road_space]))
    road_tree = STRtree(road_parts)
    bounds = box(-clip + 4, -clip + 4, clip - 4, clip - 4)
    blds = []
    kinds = {}
    def ring_of(nds):
        pts = [P[x] for x in nds if x in P]
        return pts if len(pts) >= 4 else None

    raw_b = []
    for wid, nds, tags in ways:
        if "building" in tags and tags.get("building") not in ("no", "roof", "construction"):
            r = ring_of(nds)
            if r:
                raw_b.append((wid, r, tags))
    for rid, members, tags in rels:
        if "building" in tags:
            way_by_id = {w_[0]: w_ for w_ in ways}
            for typ, ref, role in members:
                if typ == "way" and role == "outer" and ref in way_by_id:
                    r = ring_of(way_by_id[ref][1])
                    if r:
                        raw_b.append((ref, r, tags))
    dropped_b = 0
    for wid, ring, tags in raw_b:
        try:
            poly = Polygon(ring).buffer(0)
        except Exception:  # noqa: BLE001
            continue
        if poly.is_empty or not poly.intersects(bounds):
            continue
        poly = poly.intersection(bounds)
        a0 = poly.area
        hits = [road_parts[j] for j in road_tree.query(poly)]
        if hits:
            poly = poly.difference(unary_union(hits))
        if poly.is_empty:
            dropped_b += 1; continue
        if poly.geom_type != "Polygon":
            poly = max(poly.geoms, key=lambda g: g.area)
        if poly.area < 6 or poly.area < 0.45 * a0:
            dropped_b += 1; continue
        poly = Polygon(poly.exterior).simplify(0.25, preserve_topology=True)
        if poly.is_empty or poly.geom_type != "Polygon" or poly.area < 6:
            dropped_b += 1; continue
        if not poly.exterior.is_ccw:
            poly = Polygon(list(poly.exterior.coords)[::-1])
        coords = list(poly.exterior.coords)[:-1]
        area = poly.area
        btype = tags.get("building", "yes")
        lv = tags.get("building:levels")
        key = str(wid)
        rnd = stable_rand(key, "lv")
        if lv and lv.replace(".", "").isdigit():
            levels = max(1, min(6, int(float(lv))))
        elif btype in ("church", "cathedral"):
            levels = 3
        elif btype in ("hangar", "warehouse", "industrial"):
            levels = 2
        elif area < 45:
            levels = 1
        elif area < 150:
            levels = 1 if rnd < 0.72 else 2
        elif area < 400:
            levels = 1 if rnd < 0.4 else (2 if rnd < 0.85 else 3)
        else:
            levels = 2 if rnd < 0.6 else 3
        # toit : tôle à deux pans sur les maisons basses, dalle béton (toit-terrasse) sur les immeubles
        mrr = poly.minimum_rotated_rectangle
        rectness = area / max(mrr.area, 1e-6)
        roof = 0  # 0 = tôle à deux pans, 1 = dalle plate (béton), 2 = tôle à un pan
        # À Mvog-Mbi la tôle domine : dalle surtout sur les immeubles à étages et les grands bâtiments
        if (levels >= 2 and stable_rand(key, "roof") < 0.3) or (levels >= 3 and stable_rand(key, "roof") < 0.55) or area > 900:
            roof = 1
        elif rectness < 0.8 or len(coords) > 4:
            roof = 2
        if btype in ("hangar", "warehouse"):
            roof = 2
        color = int(stable_rand(key, "col") * WALL_COLORS)
        kind = {"church": 1, "school": 2, "public": 3, "hangar": 4}.get(btype, 0)
        kinds[kind] = kinds.get(kind, 0) + 1
        flat = [levels, roof, color, kind]
        for x, z in coords:
            flat += [int(round(x * 10)), int(round(z * 10))]
        blds.append(flat)
    log(f"Bâtiments : {len(blds)} gardés, {dropped_b} écartés (sur la chaussée ou trop rognés)")

    # ------------------------------------------------------------------ POI, zones, arbres
    edge_lines = [LineString(ed["p"]) for ed in E]
    line_tree = STRtree(edge_lines)

    def snap(x, z, prefer_major=False):
        p = Point(x, z)
        cand = line_tree.query(p.buffer(120))
        if len(cand) == 0:
            cand = range(len(edge_lines))
        best, bd = None, 1e9
        for j in cand:
            d = edge_lines[j].distance(p) - (2.0 * E[j]["r"] if prefer_major else 0)
            if d < bd:
                bd, best = d, j
        ln = edge_lines[best]
        t = ln.project(p)
        q = ln.interpolate(t)
        q2 = ln.interpolate(min(ln.length, t + 1.0)); q1 = ln.interpolate(max(0.0, t - 1.0))
        dx, dz = q2.x - q1.x, q2.y - q1.y
        L = math.hypot(dx, dz) or 1.0
        dx, dz = dx / L, dz / L
        # point d'arrivée : sur la chaussée, côté du lieu, 1,5 m avant le bord
        nx, nz = -dz, dx
        side = 1.0 if (x - q.x) * nx + (z - q.y) * nz >= 0 else -1.0
        off = max(0.0, E[best]["w"] / 2 - 1.4)
        return int(best), (q.x + nx * side * off, q.y + nz * side * off), (dx, dz), side

    def centroid_of(nds):
        r = ring_of(nds)
        if not r:
            return None
        pg = Polygon(r).buffer(0)
        return (pg.centroid.x, pg.centroid.y), pg

    pois, areas, trees = [], [], []
    feats = []  # (tags, (x,z), polygon|None)
    for nid, (la, lo, tags) in nodes.items():
        if tags:
            feats.append((tags, P[nid], None))
            if tags.get("natural") == "tree":
                x, z = P[nid]
                if abs(x) < clip - 3 and abs(z) < clip - 3:
                    trees.append((x, z))
    for wid, nds, tags in ways:
        if not tags or "highway" in tags:
            continue
        c = centroid_of(nds) if nds and nds[0] == nds[-1] else None
        if c:
            feats.append((tags, c[0], c[1]))
            for (k, v), kind in AREA_TAGS.items():
                if tags.get(k) == v:
                    pg = c[1].intersection(box(-half, -half, half, half))
                    if not pg.is_empty and pg.area > 30:
                        if pg.geom_type != "Polygon":
                            pg = max(pg.geoms, key=lambda g: g.area)
                        pg = pg.simplify(0.8)
                        areas.append(dict(k=kind, p=[[round(x, 1), round(z, 1)] for x, z in list(pg.exterior.coords)[:-1]]))
                    break
    for tags, (x, z), pg in feats:
        kind = None
        for k in POI_KEYS:
            if tags.get(k) in POI_KEEP:
                kind = tags[k]; break
        if not kind or not tags.get("name"):
            continue
        if abs(x) > clip - 10 or abs(z) > clip - 10:
            continue
        j, arr, d, side = snap(x, z)
        pois.append(dict(n=tags["name"].strip(), k=kind, p=[round(x, 1), round(z, 1)], a=[round(arr[0], 2), round(arr[1], 2)],
                         d=[round(d[0], 3), round(d[1], 3)], e=j))
    # dédoublonnage nom + type proche
    uniq, seen = [], {}
    for p_ in pois:
        key = (p_["n"].lower(), p_["k"])
        if key in seen and math.dist(seen[key], p_["p"]) < 60:
            continue
        seen[key] = p_["p"]; uniq.append(p_)
    pois = uniq
    log(f"POI : {len(pois)} lieux nommés, {len(areas)} zones, {len(trees)} arbres OSM")

    # ------------------------------------------------------------------ lieux du gameplay
    def nearest_poi(kinds_, name_hint=None):
        c = [p_ for p_ in pois if p_["k"] in kinds_ and (name_hint is None or name_hint.lower() in p_["n"].lower())]
        return min(c, key=lambda p_: math.hypot(*p_["p"])) if c else None

    landmarks = {}

    def add_lm(key, label, x, z, prefer_major=True, poly=None):
        j, arr, d, side = snap(x, z, prefer_major)
        lm = dict(label=label, p=[round(x, 1), round(z, 1)], a=[round(arr[0], 2), round(arr[1], 2)],
                  d=[round(d[0], 3), round(d[1], 3)], side=side, e=j)
        if poly is not None:
            lm["poly"] = [[round(px, 1), round(pz, 1)] for px, pz in list(poly.exterior.coords)[:-1]]
        landmarks[key] = lm

    market = None
    for tags, (x, z), pg in feats:
        if tags.get("amenity") == "marketplace" and "mvog" in (tags.get("name", "").lower()) and (market is None or pg is not None):
            market = (x, z, pg)
    if market:
        add_lm("Marché Mvog-Mbi", "Marché Mvog-Mbi", market[0], market[1], True, market[2])
    junction = None
    for nid, (la, lo, tags) in nodes.items():
        if "carrefour" in tags.get("name", "").lower() and "mvog" in tags.get("name", "").lower():
            junction = P[nid]
    if junction is None:
        junction = pj.xy(3.8509556, 11.5216468)   # Nominatim : « Carrefour Mvog Mbi » (jonction)
    # le carrefour : nœud du graphe le plus proche
    jn = min(range(len(nodes_out)), key=lambda i: math.dist(nodes_out[i], junction))
    jx, jz = nodes_out[jn]
    landmarks["Carrefour"] = dict(label="Carrefour Mvog-Mbi", p=[round(jx, 1), round(jz, 1)], a=[round(jx, 2), round(jz, 2)], d=[1, 0], side=1, e=-1, node=jn)
    for key, kinds_, label_fmt in (("Station", {"fuel"}, "Station {n}"), ("Garage", {"car_repair", "motorcycle"}, "Garage de Tonton ({n})"),
                                   ("Église", {"place_of_worship"}, "{n}"), ("Gare routière", {"bus_station"}, "Gare routière {n}"),
                                   ("Pharmacie", {"pharmacy"}, "{n}"), ("École", {"school", "college", "university"}, "{n}"),
                                   ("Hôpital", {"hospital"}, "{n}")):
        p_ = nearest_poi(kinds_)
        if p_ is None:
            log(f"   lieu « {key} » : aucun POI OSM correspondant, ignoré")
            continue
        add_lm(key, label_fmt.format(n=p_["n"]), p_["p"][0], p_["p"][1], key in ("Station", "Gare routière"))
    for k, v in landmarks.items():
        log(f"   {k:16s} -> {v['label']}  ({v['p'][0]:.0f}, {v['p'][1]:.0f})")

    # ------------------------------------------------------------------ couverture du sol
    gc = np.zeros((gn, gn, 3), np.uint8)
    img = Image.new("L", (gn, gn), 0)
    d2 = ImageDraw.Draw(img)
    for b in blds:
        pts = [to_px(b[4 + 2 * i] / 10, b[5 + 2 * i] / 10) for i in range((len(b) - 4) // 2)]
        d2.polygon(pts, fill=255)
    built = np.asarray(img) > 0
    dist_b = ndimage.distance_transform_edt(~built) * res
    noise = ndimage.gaussian_filter(np.random.default_rng(237).standard_normal((gn, gn)), 3.0)
    noise = noise / (np.abs(noise).max() + 1e-6)
    veg = np.clip((dist_b - 7.0 + noise * 6.0) / 10.0, 0.0, 1.0)            # végétation loin des maisons
    for kind_val, cls in (("grass", 0.85), ("forest", 1.0), ("farm", 0.75), ("pitch", 0.9), ("cemetery", 0.6)):
        im = Image.new("L", (gn, gn), 0)
        dd = ImageDraw.Draw(im)
        for ar in areas:
            if ar["k"] == kind_val:
                dd.polygon([to_px(x, z) for x, z in ar["p"]], fill=255)
        m = ndimage.gaussian_filter(np.asarray(im, np.float32) / 255.0, 1.0)
        veg = np.maximum(veg, m * cls)
    veg = veg * (1 - mask * 0.9)
    water = Image.new("L", (gn, gn), 0)
    dw = ImageDraw.Draw(water)
    for ar in areas:
        if ar["k"] == "water":
            dw.polygon([to_px(x, z) for x, z in ar["p"]], fill=255)
    water = np.asarray(water) > 0
    gc[..., 0] = np.clip(veg * 255, 0, 255).astype(np.uint8)                   # R : végétation
    gc[..., 1] = np.clip(np.clip(noise * 0.5 + 0.5, 0, 1) * 255, 0, 255)       # G : variation (bruit)
    gc[..., 2] = np.where(water, 255, 0).astype(np.uint8)                      # B : eau
    Image.fromarray(gc, "RGB").save(os.path.join(args.out, "groundcover.png"), optimize=True)

    # ------------------------------------------------------------------ écriture
    H16 = np.round((H - hmin) / max(hmax - hmin, 1e-6) * 65535).astype(np.uint16)
    Image.fromarray(H16).save(os.path.join(args.out, "heightmap.png"), optimize=True)

    def flat(poly, nd=1):
        out = []
        for x, z in poly:
            out += [round(x, nd), round(z, nd)]
        return out

    meta = dict(
        name=args.name, center=[round(lat0, 6), round(lon0, 6)], size=round(2 * half, 1),
        bbox=[round(pj.ll(half, 0)[0], 6), round(pj.ll(0, -half)[1], 6), round(pj.ll(-half, 0)[0], 6), round(pj.ll(0, half)[1], 6)],
        axes="x = est, z = sud, origine au centre, mètres",
        grid=dict(file="heightmap.png", n=gn, res=res, hmin=round(hmin, 3), hmax=round(hmax, 3), cover="groundcover.png",
                  cover_channels="R végétation, G variation, B eau"),
        stats=dict(road_km=round(road_km, 2), edges=len(E), nodes=len(nodes_out), buildings=len(blds),
                   relief_m=round(hmax - hmin, 1), max_road_grade_pct=round(max_grade * 100, 1),
                   max_grade_road=grade_at[2] if grade_at else ""),
        sources=dict(osm=osm_source, dem=dem_name),
        attribution=["© contributeurs OpenStreetMap (ODbL 1.0) — openstreetmap.org/copyright",
                     "Copernicus DEM GLO-30 © DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018, programme Copernicus"],
        generated=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        generator="godot/tools/map/build_map.py",
    )
    data = dict(
        meta=meta,
        nodes=[[round(x, 2), round(z, 2)] for x, z in nodes_out],
        edges=[dict(a=ed["a"], b=ed["b"], t=ed["t"], w=ed["w"], s=ed["s"], n=ed["n"], o=ed["o"], p=flat(ed["p"], 2)) for ed in E],
        sidewalks=[dict(w=s_["w"], p=flat(s_["p"], 2)) for s_ in sw_out],
        landmarks=landmarks,
        pois=pois,
        areas=areas,
        trees=flat(trees, 1),
    )
    with open(os.path.join(args.out, "map.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(args.out, "buildings.json"), "w", encoding="utf-8") as f:
        f.write('{"format":"[niveaux, toit(0 tôle 2 pans|1 dalle|2 tôle 1 pan), couleur, type(0 maison|1 église|2 école|3 public|4 hangar), x0,z0,x1,z1... en décimètres, sens trigo]","b":[\n')
        f.write(",\n".join(json.dumps(b, separators=(",", ":")) for b in blds))
        f.write("\n]}\n")
    log(f"Écrit dans {args.out}")
    print(json.dumps(meta["stats"], ensure_ascii=False))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--center", nargs=2, type=float, default=[3.8508, 11.5212], metavar=("LAT", "LON"),
                    help="centre (défaut : entre le marché et le carrefour Mvog-Mbi, vérifié via Nominatim)")
    ap.add_argument("--size", type=float, default=1200.0, help="côté de la zone carrée en mètres (défaut 1200)")
    ap.add_argument("--bbox", nargs=4, type=float, metavar=("SUD", "OUEST", "NORD", "EST"), help="bbox explicite (remplace --center/--size)")
    ap.add_argument("--grid", type=float, default=2.0, help="pas de la grille de relief en mètres (défaut 2)")
    ap.add_argument("--name", default="Mvog-Mbi, Yaoundé")
    ap.add_argument("--out", default=os.path.normpath(os.path.join(here, "../../assets/map/mvog_mbi")))
    ap.add_argument("--cache", default=os.path.expanduser("~/.cache/bananaland-map"))
    build(ap.parse_args())


if __name__ == "__main__":
    main()
