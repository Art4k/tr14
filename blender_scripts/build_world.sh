#!/bin/sh
set -eu
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
BLENDER_BIN="${BLENDER:-blender}"

echo "=== 1. Generating shared PBR texture atlases ==="
python3 "$DIR/generate_textures.py"

echo "=== 2. Building Soviet panel blocks (panel_buildings.glb) ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_panels.py"

echo "=== 3. Building Lithuanian kiosks (kiosk_spauda.glb, kiosk_kebabai.glb) ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_kiosks.py"

echo "=== 4. Building 6 European snow-covered car variants (cars.glb) ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_cars.py"

echo "=== 5. Building winter foliage, snowbanks & urban props (foliage.glb, urban_props.glb) ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_nature_props.py"

echo "=== 6. Building concrete curbs & courtyard props (curbs_courtyard.glb) ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_curbs_courtyard.py"

echo "=== 7. Building the winter transit shelter (winter_stop.glb) ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_stop.py"

echo "=== 8. Building Baltupiai parcel lockers, recycling bins and bicycle stand ==="
"$BLENDER_BIN" -b --python-exit-code 1 -P "$DIR/build_balt.py"

echo "=== World asset build complete ==="
ls -lh "$DIR/../public/assets/"*.glb
