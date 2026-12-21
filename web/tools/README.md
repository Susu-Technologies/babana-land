# Refaire la carte

1. `python tools/elev.py elev.json` : relief SRTM (OpenTopoData, environ 2 minutes).
2. Télécharger les données OpenStreetMap depuis Overpass dans `mvog.json` :

```
[out:json][timeout:160][bbox:3.8435,11.5135,3.8633,11.5275];
(way[highway];way[building];way[waterway];way[landuse];way[leisure];way[amenity];way[shop];way[office=government];node[amenity];node[shop];node[office=government];);
out geom;
```

3. `python tools/prep.py mvog.json elev.json mvog-data.js`

L'origine (3,8515° N, 11,5205° E) ne doit pas changer : les parties enregistrées s'y réfèrent.
Version actuelle : extrait du 2026-12-16, agrandi vers le nord jusqu'à la Poste centrale.

## Hauteur des immeubles et image satellite

Après toute régénération des empreintes, recalculer heights.js en conservant leur ordre. Utiliser Python avec numpy et rasterio. Les deux arguments sont les GeoTIFF de [Google Research Open Buildings](https://sites.research.google/gr/open-buildings/temporal) 2023, adaptés sous ODbL.

```
python tools/heights.py tile_XOczHfjA_-k.tif tile_w82vnU2JG-Y.tif
```

Les fichiers sources sont disponibles dans [la tuile sud](https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/108bc_2023_06_30/tile_XOczHfjA_-k.tif) et [la tuile nord](https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/108bc_2023_06_30/tile_w82vnU2JG-Y.tif). Une valeur nulle signifie qu’il faut privilégier le nombre de niveaux déjà renseigné ou appliquer une approximation. Le modèle estime une hauteur, sans décrire l’aspect de la façade.

La vue satellite utilise yaounde.jpeg, une extraction reprojetée du [composite en couleurs naturelles Sentinel-2](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/N/QK/2024/12/S2A_32NQK_20241201_0_L2A/TCI.tif), en EPSG:4326 sur la boîte 11.4283047122, 3.7588923345, 11.6126952878, 3.9441076655, avec interpolation bilinéaire sur 2048 × 2048 pixels. Le relief périphérique de Godot utilise la même emprise pour [GLO-30](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N03_00_E011_00_DEM/Copernicus_DSM_COG_10_N03_00_E011_00_DEM.tif) en 640 × 640 échantillons, décimètres non signés, 16 bits petit-boutistes, du nord au sud. Les mentions de provenance complètes figurent dans ../godot-web/README.md depuis web.
