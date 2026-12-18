#!/bin/sh
set -eu
"${BLENDER:-blender}" -b -t 2 --python-exit-code 1 -P assets/vehicle.py
node assets/pack.mjs
