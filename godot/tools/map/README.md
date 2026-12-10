# Carte réelle (build_map.py)

Construit `assets/map/<zone>/` depuis OpenStreetMap (© contributeurs OpenStreetMap, ODbL) et le Copernicus DEM GLO-30.
Voir l'aide : `python3 build_map.py --help`. Les téléchargements sont mis en cache dans `~/.cache/bananaland-map`.
Le script est déterministe pour un même extrait OSM (hauteurs et couleurs tirées d'un hachage de l'identifiant OSM).
Overpass est essayé sur trois serveurs ; s'ils échouent, l'API OSM 0.6 `/map` est utilisée (limite 50 000 nœuds).
