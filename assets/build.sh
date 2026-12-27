#!/bin/sh
set -eu
build_vehicle() {
  "${BLENDER:-blender}" -b -t 2 --python-exit-code 1 -P "assets/$1.py"
  node assets/pack.mjs "public/$2.glb"
}
case "${1:-all}" in
  crew) build_vehicle crew crew ;;
  1615) build_vehicle vehicle 1615 ;;
  ikarus) build_vehicle ikarus ikarus ;;
  all) build_vehicle vehicle 1615; build_vehicle ikarus ikarus; build_vehicle crew crew ;;
  *) echo "Usage: sh assets/build.sh [1615|ikarus|crew|all]" >&2; exit 2 ;;
esac
