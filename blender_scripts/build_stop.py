"""Vilnius winter stop. Curved canopy, rolled steel framing and a backlit poster case.

The local -X side opens toward the road. The bench and printed panels are
positioned separately in the client. Coordinates here use Blender's Z up.
"""
import math
import random
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (add_box, add_cylinder, add_snow_pillow, export_glb, finalize_mesh,
                    make_pbr_material, reset_scene)

reset_scene()
rng = random.Random(416)
frame = bmesh.new()
trim = bmesh.new()
glass = bmesh.new()
snow = bmesh.new()
steel = make_pbr_material('StopSteel', base_color=(.054, .112, .121, 1),
                          metallic_val=.47, roughness_val=.48)
alloy = make_pbr_material('StopTrim', base_color=(.38, .40, .37, 1),
                          metallic_val=.68, roughness_val=.4)
pane = make_pbr_material('StopGlass', base_color=(.60, .75, .77, .23),
                         alpha_mode='BLEND', double_sided=True)
powder = make_pbr_material('StopSnowCap', base_color=(.82, .88, .91, 1))
uv = (0, 0, 1, 1)

# Precast post shoes, clamp rails and laminated glass. Leave the base open for snow.
for y in [-2.16, -.72, .72, 2.16]:
    add_box(frame, .95, y, 1.2, .085, .072, 2.40)
    add_box(trim, .95, y, .13, .16, .15, .26)
    for h in [.36, 1.63, 2.09]:
        add_box(trim, .901, y, h, .023, .16, .066)
        add_cylinder(frame, .889, y, h, .015, .015, .014, rot_y=math.pi/2)
for y in [-1.44, 0, 1.44]:
    add_box(glass, .94, y, 1.248, .012, 1.385, 2.03, uv_rect=uv)
    for h in [.185, 2.285]:
        add_box(frame, .94, y, h, .065, 1.44, .072)
for y in [-2.17, 2.17]:
    add_box(frame, -.68, y, 1.18, .07, .068, 2.36)
    add_box(trim, -.68, y, .13, .14, .14, .26)
    for h in [.19, 2.24]:
        add_box(frame, .135, y, h, 1.65, .072, .07)
    add_box(frame, .13, y, 2.01, .81, .052, .067, rot_y=.66)
add_box(glass, .135, 2.17, 1.21, 1.56, .012, 1.98, uv_rect=uv)
# Recess the poster into the roadside end, visible on approach.
add_box(frame, .14, -2.17, 1.22, 1.43, .136, 2.11)
for y in [-2.236, -2.104]:
    for x in [-.534, .814]:
        add_box(trim, x, y, 1.22, .021, .034, 2.05)
    for z in [.21, 2.23]:
        add_box(trim, .14, y, z, 1.37, .032, .025)

# Galvanised barrel roof. Use one continuous curved snow skin over the ribs.
steps = 20
angle = .46
radius = 2.66
def roof(t):
    return radius*math.sin(t), 2.66-radius*(1-math.cos(t))

for k in range(steps):
    t = angle*((k+.5)*2/steps-1)
    x, z = roof(t)
    length = 2*radius*math.sin(angle/steps) + .002
    add_box(frame, x, 0, z, length, 4.65, .043, rot_y=t)
    for y in [-2.27, -.72, .72, 2.27]:
        add_box(trim, x, y, z-.048, length, .044, .07, rot_y=t)
for x in [-1.16, 1.16]:
    add_box(frame, x, 0, 2.34, .098, 4.7, .116)
    add_box(trim, x, 0, 2.384, .112, 4.72, .027)
for x in [-.86, .86]:
    add_box(frame, x, 0, 2.36, .12, 4.43, .10)
add_box(frame, -1.16, 0, 2.187, .1, 3.86, .395)
add_box(trim, -1.162, 0, 1.997, .116, 3.88, .024)

add_snow_pillow(snow, 0, 0, 2.689, 2.42, 4.79, .138, 0, nx=24, ny=24,
                seed=172, skirt_drop=.067)
for v in snow.verts:
    x,y,z = v.co
    v.co.z = z + math.sqrt(radius*radius-x*x) - radius + .009*math.cos(9*y+2*x)
for _ in range(32):
    y = rng.choice([1.62, -1.55, .52]) + rng.uniform(-.24, .24)
    h = rng.uniform(.048, .17)
    add_cylinder(snow, -1.197, y, 2.39-h*.5, .001, rng.uniform(.007,.017), h, 5)
# Separate route sign, with a round pole, tightening bands and an overhanging snow lip.
add_cylinder(trim, -.86, 2.62, 1.54, .046, .039, 3.08)
add_cylinder(frame, -.86, 2.62, .23, .097, .063, .46)
add_box(frame, -.86, 2.67, 2.77, .60, .077, .808)
add_snow_pillow(snow, -.86, 2.67, 3.17, .624, .111, .049, 0, nx=10, ny=4, skirt_drop=.015)
for h in [1.32, 1.68, 2.48, 3.03]:
    add_cylinder(frame, -.86, 2.62, h, .055, .055, .065)
add_box(frame, -.921, 2.62, 1.51, .074, .402, .558)

for suffix, mesh, material in [('Frame',frame,steel), ('Trim',trim,alloy),
                              ('Glass',glass,pane), ('Snow',snow,powder)]:
    finalize_mesh('WinterStop_'+suffix, mesh, [material])
export_glb('winter_stop.glb')
