#!/bin/bash
# Régénère les GLB des acteurs IA présents dans ai/*.json (Blender 4.3 headless).
cd "$(dirname "$0")"
for j in ${@:-*.json}; do
  blender -b --python ../ai_pipeline.py -- "$j" > "/tmp/ai_${j%.json}.log" 2>&1
  grep -E "^(TRIS|HANDS|EXPORTED)|Error" "/tmp/ai_${j%.json}.log"
done
