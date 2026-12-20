"""Convertit les données OpenStreetMap (Overpass, 'out geom') et la grille d'altitude SRTM
en un fichier data.js compact, en mètres, centré sur Mvog-Mbi (x vers l'est, z vers le sud).
Usage : python tools/prep.py mvog.json elev.json mvog-data.js"""
import json, math, re, sys
osm, elev, out = sys.argv[1:4]
d = json.load(open(osm, encoding='utf-8'))['elements']
E = json.load(open(elev))
LAT0, LON0 = 3.8515, 11.5205
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110574
xy = lambda la, lo: (round((lo - LON0) * KX, 1), round(-(la - LAT0) * KZ, 1))
# altitude : lissage léger (le SRTM est bruité de quelques mètres), puis on ramène à 0 = 700 m
n = E['n']; h = [E['h'][i*n:(i+1)*n] for i in range(n)]
for _ in range(1):
    h = [[sum(h[min(n-1, max(0, i+a))][min(n-1, max(0, j+b))] for a in (-1, 0, 1) for b in (-1, 0, 1)) / 9 for j in range(n)] for i in range(n)]
la0, la1, lo0, lo1 = E['bbox']
x0, z1 = xy(la0, lo0); x1, z0 = xy(la1, lo1)
# grille : ligne i = latitude croissante (donc z décroissant) ; on la retourne pour avoir z croissant
grid = [round(v - 700, 1) for row in reversed(h) for v in row]
RC = {'trunk': 0, 'primary': 1, 'primary_link': 1, 'secondary': 2, 'secondary_link': 2, 'tertiary': 3, 'tertiary_link': 3,
      'residential': 4, 'unclassified': 4, 'living_street': 4, 'service': 5, 'track': 6, 'path': 6}
GREEN = {'forest', 'grass', 'village_green', 'farmland', 'meadow', 'park', 'garden', 'pitch', 'recreation_ground', 'orchard', 'scrub'}
roads, bld, areas, water, pois = [], [], [], [], []
# Lieux administratifs utiles au jeu : Poste centrale, ministères, voirie municipale (fourrière).
def place(t):
    name = t.get('name', '')
    if re.search(r'\bminist', name, re.I) and not re.search(r'résidence', name, re.I): return 'government'
    if name == 'Voirie Municipale': return 'townhall'
    return t.get('amenity') or t.get('shop')
def flat(g): return [c for p in g for c in xy(p['lat'], p['lon'])]
for e in d:
    t = e.get('tags', {}); g = e.get('geometry')
    if e['type'] == 'node':
        k = place(t)
        if k and t.get('name'): pois.append([k, t['name'], *xy(e['lat'], e['lon'])])
        continue
    if not g: continue
    if 'highway' in t and t['highway'] in RC:
        sf = t.get('surface', '')
        paved = 1 if sf in ('asphalt', 'paved', 'concrete', 'paving_stones') else 0 if sf in ('ground', 'dirt', 'unpaved', 'gravel', 'compacted') else -1
        roads.append([RC[t['highway']], t.get('name', ''), flat(g), paved, 1 if t.get('oneway') == 'yes' else 0])
    elif 'building' in t:
        lv = t.get('building:levels', '')
        try: lv = int(float(lv))
        except ValueError: lv = 0
        bld.append([lv, flat(g), t['building']])
    elif 'waterway' in t:
        water.append(flat(g))
    else:
        k = t.get('landuse') or t.get('leisure') or t.get('amenity')
        if k in GREEN: areas.append(['green', flat(g)])
        elif k in ('marketplace', 'school', 'parking', 'commercial'): areas.append([k, flat(g)])
    k = place(t)
    if k and t.get('name') and g:
        cx = sum(p['lon'] for p in g) / len(g); cz = sum(p['lat'] for p in g) / len(g)
        pois.append([k, t['name'], *xy(cz, cx)])
for p in pois:
    if p[0] == 'government':  # noms raccourcis et coquilles d'OpenStreetMap corrigées
        name = p[1].split(',')[0].replace('Territoiriale', 'Territoriale').replace('Térritoiriale', 'Territoriale').replace('Developpement', 'Développement')
        p[1] = name.replace('Ministère Des', 'Ministère des').replace("de L'", "de l'").replace('’', "'")
data = {'src': 'OpenStreetMap contributors (ODbL), SRTM 30 m via OpenTopoData',
        'elev': {'n': n, 'x0': x0, 'x1': x1, 'z0': z0, 'z1': z1, 'h': grid},
        'roads': roads, 'bld': bld, 'areas': areas, 'water': water, 'pois': pois}
s = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
open(out, 'w', encoding='utf-8').write('window.MVOG=' + s + ';\n')
print(len(s) // 1024, 'Ko |', len(roads), 'routes |', len(bld), 'bâtiments |', len(areas), 'zones |', len(water), 'eaux |', len(pois), 'lieux')
print('emprise', x0, x1, z0, z1, 'alt', min(grid), max(grid))
