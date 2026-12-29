"""Small street furniture for Baltupiai. -Y faces street, Blender Z is up."""

import math
import sys
from pathlib import Path
import bmesh

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    reset_scene,
    make_pbr_material,
    add_box as box,
    add_cylinder as pipe,
    add_loft,
    add_snow_pillow as drift,
    finalize_mesh as finish,
    export_glb,
)

reset_scene()


def mat(name, rgb, rough=0.54, metal=0.16):
    return make_pbr_material(
        name, base_color=(*rgb, 1), roughness_val=rough, metallic_val=metal
    )


steel = mat("BaltGalvanized", (0.33, 0.37, 0.38), 0.34, 0.68)
iron = mat("BaltRubber", (0.032, 0.036, 0.038), 0.83, 0.08)
snow = mat("BaltPowder", (0.77, 0.8, 0.83), 0.9, 0)
enamel = mat("BaltEnamel", (0.90, 0.89, 0.84), 0.41, 0.2)
# Seven columns of doors, central recessed terminal, locks, foot rail and overhang.
body, trim, doors, cap = (bmesh.new() for _ in range(4))
box(body, 0, 0, 1.12, 3.8, 0.85, 2.1)
box(body, 0, 0, 0.085, 3.76, 0.81, 0.17)
for i in range(8):
    x = (i - 3.5) * 0.467
    z = 0.17
    for h in (
        [0.49, 0.34, 0.79, 0.16]
        if i == 3
        else [0.49, 0.34, 0.245, 0.225, 0.16, 0.16, 0.16]
    ):
        if i == 3 and h == 0.79:
            box(trim, x, -0.444, z + 0.67, 0.36, 0.028, 0.05)
            box(trim, x, -0.449, z + 0.25, 0.16, 0.047, 0.097)
            for k in range(4):
                box(trim, x - 0.1 + k * 0.065, -0.45, z + 0.104, 0.04, 0.034, 0.02)
        else:
            box(doors, x, -0.441, z + h * 0.5, 0.452, 0.031, h - 0.012)
            box(trim, x + 0.181, -0.461, z + h * 0.55, 0.034, 0.012, 0.024)
        z += h
box(doors, 0, -0.441, 2.066, 3.8, 0.059, 0.21)
box(trim, 0, 0, 2.2, 3.87, 0.96, 0.073)
drift(cap, 0, 0, 2.23, 3.92, 0.98, 0.088, 0, nx=19, ny=6, skirt_drop=0.035)
for suffix, mesh, m in [
    ("Body", body, iron),
    ("Trim", trim, steel),
    ("Coat", doors, enamel),
    ("Snow", cap, snow),
]:
    finish("BaltLocker_" + suffix, mesh, [m])
# Rounded collection bells with a double lifting ring and recessed rubber aperture.
for name, rgb in [
    ("Glass", (0.035, 0.22, 0.11)),
    ("Paper", (0.029, 0.154, 0.37)),
    ("Plastic", (0.71, 0.46, 0.046)),
]:
    shell, bits, cap = (bmesh.new() for _ in range(3))
    # A continuous bell has no coincident interior lids between sections.
    profile = [(0, 0.60), (0.18, 0.625), (0.88, 0.581),
               (1.05, 0.52), (1.21, 0.39), (1.27, 0.24)]
    add_loft(shell, [
        [(r * math.cos(j * math.tau / 16), r * math.sin(j * math.tau / 16), z)
         for j in range(16)] for z, r in profile
    ], smooth=False)
    for z in (0.14, 0.89):
        r = 0.633 if z < 0.5 else 0.59
        pipe(bits, 0, 0, z, r, r, 0.037, 16)
    pipe(bits, 0, -0.54, 1.01, 0.135, 0.126, 0.089, 16, rot_x=math.pi / 2)
    box(bits, 0, -0.584, 0.65, 0.51, 0.071, 0.172)
    for x in (-0.058, 0.058):
        pipe(bits, x, 0, 1.297, 0.018, 0.018, 0.17, 8)
    pipe(bits, 0, 0, 1.38, 0.018, 0.018, 0.15, 8, rot_y=math.pi / 2)
    drift(cap, 0, 0, 1.24, 0.61, 0.62, 0.077, 0, nx=5, ny=5, skirt_drop=0.064)
    for suffix, mesh, m in [
        ("Body", shell, mat("Balt" + name, rgb)),
        ("Trim", bits, iron),
        ("Snow", cap, snow),
    ]:
        finish("Balt" + name + "_" + suffix, mesh, [m])
# Continuous radiused stainless steel U with bolted flange plates.
rack = bmesh.new()
profile = [(-0.495, 0)]
for j in range(2):
    for i in range(7):
        a = math.pi - (j + i / 6) * math.pi / 2
        profile.append(
            (
                (-0.35 if not j else 0.35) + 0.145 * math.cos(a),
                0.674 + 0.145 * math.sin(a),
            )
        )
profile.append((0.495, 0))
for (a, b), (c, d) in zip(profile, profile[1:]):
    pipe(
        rack,
        (a + c) / 2,
        0,
        (b + d) / 2,
        0.028,
        0.028,
        math.hypot(a - c, b - d) + 0.006,
        9,
        rot_y=math.atan2(c - a, d - b),
    )
for x in (-0.495, 0.495):
    pipe(rack, x, 0, 0.009, 0.092, 0.092, 0.018, 10)
    for y in (-0.053, 0.053):
        pipe(rack, x, y, 0.022, 0.011, 0.011, 0.012, 6)
finish("BaltRack_Body", rack, [steel])
export_glb("balt_props.glb")
