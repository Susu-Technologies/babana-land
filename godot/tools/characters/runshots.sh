#!/bin/bash
# Usage : /tmp/runshots.sh <dossier_sortie> [scene_res] [args...]  — rendu réel Xvfb + llvmpipe (OpenGL 3)
source /workspace/work/tools/env-godot.sh
OUT=${1:-/workspace/work/char-shots}; shift
SCENE=${1:-}; [ -n "$SCENE" ] && shift
mkdir -p "$OUT"
pkill -f "Xvfb :77" 2>/dev/null; Xvfb :77 -screen 0 1280x720x24 >/dev/null 2>&1 & XP=$!
sleep 1
cd /workspace/work/bl-chars/godot
if [ -n "$SCENE" ]; then
  DISPLAY=:77 LIBGL_ALWAYS_SOFTWARE=1 timeout 600 $GODOT --rendering-driver opengl3 --path . "$SCENE" -- --shots-dir="$OUT" "$@"
else
  DISPLAY=:77 LIBGL_ALWAYS_SOFTWARE=1 timeout 600 $GODOT --rendering-driver opengl3 --path . -- --screenshots --shots-dir="$OUT" "$@"
fi
kill $XP
