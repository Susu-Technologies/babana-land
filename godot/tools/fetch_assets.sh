#!/usr/bin/env bash
# Re-télécharge les modèles 3D et sons CC0 utilisés par Moto Yaoundé (vérifiés le 2026-12-09).
# Usage : bash tools/fetch_assets.sh   (depuis le dossier godot/)
# Dépendances : curl, unzip, python3.
set -euo pipefail
cd "$(dirname "$0")/.."
UA="Mozilla/5.0"
TMP=$(mktemp -d)
A=assets/models
mkdir -p $A/characters $A/vehicles/Textures $A/buildings/Textures $A/props/Textures assets/audio

# ---------- Grab3D (CC0 1.0) : liens directs
curl -fL -A "$UA" -o $A/characters/man_tshirt.glb     https://grab3d.com/dl/man-in-t-shirt-rigged/man-in-t-shirt-rigged.glb
curl -fL -A "$UA" -o $A/characters/woman_business.glb https://grab3d.com/dl/business-woman-rigged/business-woman-rigged.glb
curl -fL -A "$UA" -o $A/vehicles/motorcycle.glb       https://grab3d.com/dl/motorcycle/motorcycle-light.glb

# ---------- Kenney (CC0 1.0) : la page donne un identifiant, /download-link/<id> renvoie un lien signé
kenney() {
  local slug=$1 html id url
  html=$(curl -fsL -A "$UA" -c "$TMP/cj" -b "$TMP/cj" "https://kenney.nl/assets/$slug")
  id=$(echo "$html" | grep -oE "data-download-id='[0-9a-f]+'" | head -1 | cut -d"'" -f2)
  url=$(curl -fsL -A "$UA" -b "$TMP/cj" -H "Referer: https://kenney.nl/assets/$slug" "https://kenney.nl/download-link/$id" \
        | python3 -c 'import sys,json;print(json.load(sys.stdin)["url"])')
  curl -fsL -A "$UA" -b "$TMP/cj" -o "$TMP/$slug.zip" "$url"
  mkdir -p "$TMP/$slug" && unzip -q -o "$TMP/$slug.zip" -d "$TMP/$slug"
}
kenney car-kit
for c in taxi sedan van truck suv hatchback-sports; do cp "$TMP/car-kit/Models/GLB format/$c.glb" $A/vehicles/; done
cp "$TMP/car-kit/Models/GLB format/Textures/colormap.png" $A/vehicles/Textures/

kenney city-kit-commercial
for b in a b c d e f g h i j k l m n; do cp "$TMP/city-kit-commercial/Models/GLB format/building-$b.glb" $A/buildings/; done
cp "$TMP/city-kit-commercial/Models/GLB format/Textures/colormap.png" $A/buildings/Textures/
for p in detail-parasol-a detail-parasol-b detail-awning; do cp "$TMP/city-kit-commercial/Models/GLB format/$p.glb" $A/props/; done
cp "$TMP/city-kit-commercial/Models/GLB format/Textures/colormap.png" $A/props/Textures/

kenney impact-sounds
S="$TMP/impact-sounds/Audio"
cp $S/impactPlate_heavy_000.ogg assets/audio/curb_hit.ogg
cp $S/impactPlate_heavy_001.ogg assets/audio/curb_hit2.ogg
cp $S/impactGeneric_light_000.ogg assets/audio/bump_light.ogg
cp $S/impactMetal_heavy_000.ogg assets/audio/crash.ogg

rm -rf "$TMP"
echo "Assets téléchargés. Ouvre le projet dans Godot pour les importer."
