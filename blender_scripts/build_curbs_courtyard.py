#!/usr/bin/env python3
"""Generate non-identical concrete curbs (intact, worn, chipped, broken, sunken)
and authentic post-Soviet Lithuanian winter courtyard objects in Blender 5.3.1.

Exports public/assets/curbs_courtyard.glb (Draco + WebP).
Coordinate convention: Blender (X, Y, Z) -> Three.js (X, Z, -Y), ground at Z = 0.
Curb blocks align along Blender Y (length 0.99 m) with road-facing beveled face toward -X!
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    add_box,
    add_cylinder,
    add_snow_pillow,
    export_glb,
    finalize_mesh,
    make_pbr_material,
    make_snow_material,
    pil_uv,
    reset_scene,
)


def make_beveled_curb_block(
    bm: bmesh.types.BMesh,
    y0: float,
    y1: float,
    x_road: float = -0.10,
    x_back: float = 0.10,
    z_bot: float = -0.06,
    z_top: float = 0.215,
    bevel_x: float = 0.044,
    bevel_z: float = 0.042,
    n_seg: int = 8,
    jitter: float = 0.0,
    wear: float = 0.0,
    chip_zones: list[tuple[float, float, float, float]] | None = None,
    tilt_x: float = 0.0,
    tilt_y: float = 0.0,
    z_shift: float = 0.0,
    seed: int = 1,
    uv_ext: tuple[float, float, float, float] = (0.0, 0.52, 1.0, 1.0),
    uv_frac: tuple[float, float, float, float] = (0.0, 0.0, 1.0, 0.48),
) -> None:
    """Create a realistic precast concrete curb stone with chamfered front lip, organic wear, and 3D chipped/spalled voids."""
    rng = random.Random(seed)
    uv_layer = bm.loops.layers.uv.verify()

    # Cross-section profile (7 pts closed loop around block, CCW looking from +Y):
    # (x, z, is_front_top_lip)
    def section_pts(y_pos: float) -> list[tuple[float, float, bool]]:
        # Check if y_pos falls inside a spalled/chipped zone
        chip_dx = 0.0
        chip_dz = 0.0
        is_chipped = False
        if chip_zones:
            for cy, half_len, depth_x, depth_z in chip_zones:
                d = abs(y_pos - cy)
                if d < half_len:
                    k = math.cos((d / half_len) * math.pi * 0.5) ** 0.7
                    j = 0.72 + 0.52 * rng.random()
                    chip_dx = max(chip_dx, depth_x * k * j)
                    chip_dz = max(chip_dz, depth_z * k * j)
                    is_chipped = True

        w_extra = wear * (0.65 + 0.55 * rng.random())
        bx = bevel_x + w_extra + chip_dx
        bz = bevel_z + w_extra + chip_dz
        jx = (rng.random() - 0.5) * jitter
        jz = (rng.random() - 0.5) * jitter
        return [
            (x_road, z_bot, False),
            (x_back, z_bot, False),
            (x_back, z_top + jz * 0.5, False),
            (x_road + min(0.145, bx) + jx, z_top + jz - chip_dz * 0.35, is_chipped),
            (x_road + jx * 0.6 + chip_dx * 0.45, z_top - min(0.135, bz) + jz, is_chipped),
            (x_road + jx * 0.3, z_bot + 0.07, False),
        ]

    rings: list[tuple[list[bmesh.types.BMVert], list[bool]]] = []
    cy_mid = (y0 + y1) * 0.5
    rot = Matrix.Rotation(tilt_x, 4, "X") @ Matrix.Rotation(tilt_y, 4, "Y")
    for i in range(n_seg + 1):
        t = i / n_seg
        # Slight mortar chamfer inset on end caps
        end_inset = 0.005 if (i == 0 or i == n_seg) else 0.0
        y = y0 + (y1 - y0) * t
        pts = section_pts(y)
        verts = []
        flags = []
        for px, pz, fl in pts:
            v_local = Vector((px, y - cy_mid, pz))
            if end_inset > 0:
                v_local.x *= 0.96
                if pz > 0:
                    v_local.z -= end_inset
            v_rot = rot @ v_local + Vector((0.0, cy_mid, z_shift))
            verts.append(bm.verts.new(v_rot))
            flags.append(fl)
        rings.append((verts, flags))

    def map_uv(rect: tuple[float, float, float, float], u: float, v: float) -> tuple[float, float]:
        return (rect[0] + u * (rect[2] - rect[0]), rect[1] + v * (rect[3] - rect[1]))

    m = len(rings[0][0])
    for i in range(n_seg):
        r0, f0 = rings[i]
        r1, f1 = rings[i + 1]
        v0, v1 = i / n_seg, (i + 1) / n_seg
        for k in range(m):
            kn = (k + 1) % m
            face = bm.faces.new((r0[k], r1[k], r1[kn], r0[kn]))
            chipped_face = (f0[k] or f0[kn] or f1[k] or f1[kn]) and k in (2, 3, 4)
            face.smooth = not chipped_face
            rect = uv_frac if chipped_face else uv_ext
            u0, u1 = k / m, (k + 1) / m
            for loop, (lu, lv) in zip(face.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                loop[uv_layer].uv = map_uv(rect, lu, lv)

    # End caps (mortar joints)
    for end_ring, rev in ((rings[0][0], True), (rings[-1][0], False)):
        vs = list(reversed(end_ring)) if rev else end_ring
        face = bm.faces.new(vs)
        face.smooth = False
        for loop in face.loops:
            loop[uv_layer].uv = map_uv(uv_frac if abs(y1 - y0) < 0.7 else uv_ext, 0.5, 0.5)


def build_curbs(mat_curb: bpy.types.Material) -> None:
    uv_ext = pil_uv(8, 8, 1016, 504, 1024, 1024)
    uv_frac = pil_uv(8, 520, 1016, 1016, 1024, 1024)

    # 1. CurbIntactA: Crisp precast concrete curb stone (Ref Image 1 & 2)
    bm = bmesh.new()
    make_beveled_curb_block(bm, -0.492, 0.492, n_seg=6, jitter=0.004, seed=101, uv_ext=uv_ext, uv_frac=uv_frac)
    finalize_mesh("CurbIntactA_Body", bm, [mat_curb])

    # 2. CurbIntactB: Aged slightly offset precast curb stone with subtle edge micro-wear
    bm = bmesh.new()
    make_beveled_curb_block(
        bm, -0.492, 0.492, n_seg=8, jitter=0.006, wear=0.008, tilt_x=0.012, z_shift=0.005, seed=102, uv_ext=uv_ext, uv_frac=uv_frac
    )
    finalize_mesh("CurbIntactB_Body", bm, [mat_curb])

    # 3. CurbWorn: Snowplow-abraded concrete curb with eroded front chamfer
    bm = bmesh.new()
    make_beveled_curb_block(
        bm,
        -0.492,
        0.492,
        n_seg=10,
        jitter=0.009,
        wear=0.022,
        chip_zones=[(-0.18, 0.16, 0.024, 0.020), (0.24, 0.14, 0.020, 0.018)],
        seed=103,
        uv_ext=uv_ext,
        uv_frac=uv_frac,
    )
    finalize_mesh("CurbWorn_Body", bm, [mat_curb])

    # 4. CurbChipped: Deep spalled/chipped front top edge exposing jagged interior concrete (Ref Image 3!)
    bm = bmesh.new()
    make_beveled_curb_block(
        bm,
        -0.492,
        0.492,
        n_seg=14,
        jitter=0.012,
        wear=0.016,
        chip_zones=[(-0.12, 0.28, 0.088, 0.072), (0.31, 0.14, 0.048, 0.044)],
        seed=104,
        uv_ext=uv_ext,
        uv_frac=uv_frac,
    )
    # 2 small broken concrete chips lying in the road gutter right below the chipped lip
    add_box(bm, -0.135, -0.08, 0.014, 0.06, 0.09, 0.032, rot_x=0.3, rot_z=0.5, uv_rect=uv_frac)
    add_box(bm, -0.155, 0.09, 0.011, 0.05, 0.06, 0.024, rot_y=-0.25, rot_z=-0.7, uv_rect=uv_frac)
    finalize_mesh("CurbChipped_Body", bm, [mat_curb])

    # 5. CurbBroken: Deeply cracked & shattered concrete curb split into two tilted halves + crumbling rubble (Ref Image 3!)
    bm = bmesh.new()
    # Left broken half — sunken & chipped heavily near center fracture
    make_beveled_curb_block(
        bm,
        -0.492,
        -0.022,
        n_seg=10,
        jitter=0.014,
        wear=0.018,
        chip_zones=[(-0.08, 0.24, 0.105, 0.088)],
        tilt_x=0.055,
        tilt_y=0.042,
        z_shift=-0.016,
        seed=105,
        uv_ext=uv_ext,
        uv_frac=uv_frac,
    )
    # Right broken half — cracked away, leaning slightly backward with shattered front corner
    make_beveled_curb_block(
        bm,
        0.024,
        0.492,
        n_seg=10,
        jitter=0.014,
        wear=0.015,
        chip_zones=[(0.12, 0.22, 0.095, 0.078)],
        tilt_x=-0.048,
        tilt_y=-0.036,
        z_shift=-0.008,
        seed=106,
        uv_ext=uv_ext,
        uv_frac=uv_frac,
    )
    # Crumbling broken concrete chunks resting in the gutter & crack gap
    add_box(bm, -0.145, -0.03, 0.022, 0.085, 0.11, 0.048, rot_x=0.22, rot_y=-0.35, rot_z=0.4, uv_rect=uv_frac)
    add_box(bm, -0.185, 0.14, 0.016, 0.065, 0.08, 0.034, rot_x=-0.18, rot_z=-0.9, uv_rect=uv_frac)
    add_box(bm, -0.125, -0.22, 0.013, 0.055, 0.065, 0.028, rot_y=0.4, rot_z=1.1, uv_rect=uv_frac)
    finalize_mesh("CurbBroken_Body", bm, [mat_curb])

    # 6. CurbSunken: Frost-heaved sunken tilted curb block with broken corner
    bm = bmesh.new()
    make_beveled_curb_block(
        bm,
        -0.488,
        0.488,
        n_seg=10,
        jitter=0.010,
        wear=0.020,
        chip_zones=[(0.22, 0.20, 0.065, 0.056)],
        tilt_x=-0.045,
        tilt_y=0.065,
        z_shift=-0.036,
        seed=107,
        uv_ext=uv_ext,
        uv_frac=uv_frac,
    )
    finalize_mesh("CurbSunken_Body", bm, [mat_curb])


def build_courtyard_props(mat_cy: bpy.types.Material, mat_snow: bpy.types.Material) -> None:
    uv_teal = pil_uv(8, 8, 162, 504, 1024, 1024)
    uv_red = pil_uv(178, 8, 332, 504, 1024, 1024)
    uv_ochre = pil_uv(348, 8, 504, 504, 1024, 1024)
    uv_wood = pil_uv(520, 8, 1016, 504, 1024, 1024)
    uv_iron = pil_uv(8, 520, 504, 1016, 1024, 1024)
    uv_conc = pil_uv(520, 520, 1016, 1016, 1024, 1024)

    # 1. CourtyardBenchDeluxe (curved cast-iron frame, 6 wooden slats, armrests, smooth snow cushions)
    bm, bms = bmesh.new(), bmesh.new()
    for sy in (-0.78, 0.78):
        # Curved cast-iron front & rear legs + seat rail + armrest loop
        add_box(bm, -0.22, sy, 0.22, 0.06, 0.055, 0.44, rot_y=0.14, uv_rect=uv_iron)
        add_box(bm, 0.22, sy, 0.22, 0.06, 0.055, 0.44, rot_y=-0.12, uv_rect=uv_iron)
        add_box(bm, 0.0, sy, 0.42, 0.56, 0.055, 0.06, uv_rect=uv_iron)
        add_box(bm, 0.25, sy, 0.67, 0.055, 0.055, 0.54, rot_y=0.22, uv_rect=uv_iron)
        add_box(bm, -0.24, sy, 0.52, 0.045, 0.045, 0.20, uv_rect=uv_iron)
        add_box(bm, 0.0, sy, 0.61, 0.52, 0.048, 0.042, uv_rect=uv_iron)
    # 3 contoured seat slats + 3 angled backrest slats
    for sx, sz in [(-0.18, 0.455), (0.0, 0.45), (0.17, 0.458)]:
        add_box(bm, sx, 0.0, sz, 0.13, 1.98, 0.038, uv_rect=uv_wood)
    for bx, bz in [(0.24, 0.62), (0.28, 0.76), (0.31, 0.90)]:
        add_box(bm, bx, 0.0, bz, 0.038, 1.98, 0.115, rot_y=0.22, uv_rect=uv_wood)
    # Soft sculpted snow pillows across seat & top backrest
    add_snow_pillow(bms, -0.02, 0.0, 0.47, 0.48, 1.92, 0.14, 0, nx=5, ny=8, seed=401)
    add_snow_pillow(bms, 0.31, 0.0, 0.96, 0.14, 1.92, 0.09, 0, nx=3, ny=7, seed=402)
    finalize_mesh("CourtyardBenchDeluxe_Body", bm, [mat_cy])
    finalize_mesh("CourtyardBenchDeluxe_Snow", bms, [mat_snow])

    # 2. CourtyardCarpetRack (Iconic Soviet steel carpet-beating frame — "kilimų daužyklė"!)
    bm, bms = bmesh.new(), bmesh.new()
    for sy in (-1.32, 1.32):
        add_cylinder(bm, 0.0, sy, 0.14, 0.14, 0.12, 0.28, segments=8, uv_rect=uv_conc)
        add_cylinder(bm, 0.0, sy, 1.10, 0.042, 0.042, 2.20, segments=10, uv_rect=uv_teal)
        # Diagonal base support struts
        for sx in (-0.36, 0.36):
            add_cylinder(bm, sx * 0.5, sy, 0.32, 0.026, 0.026, 0.74, segments=8, rot_y=-sx * 1.45, uv_rect=uv_teal)
    # Upper double horizontal carpet-hanging pipes + lower side stiffening rail
    add_cylinder(bm, 0.0, 0.0, 2.16, 0.042, 0.042, 2.72, segments=10, rot_x=math.pi / 2, uv_rect=uv_teal)
    add_cylinder(bm, 0.0, 0.0, 1.72, 0.032, 0.032, 2.66, segments=8, rot_x=math.pi / 2, uv_rect=uv_teal)
    add_snow_pillow(bms, 0.0, 0.0, 2.20, 0.13, 2.66, 0.075, 0, nx=3, ny=8, seed=403)
    add_snow_pillow(bms, 0.0, 0.0, 1.75, 0.10, 2.60, 0.055, 0, nx=3, ny=7, seed=404)
    finalize_mesh("CourtyardCarpetRack_Body", bm, [mat_cy])
    finalize_mesh("CourtyardCarpetRack_Snow", bms, [mat_snow])

    # 3. CourtyardSwing (Classic Soviet mikrorajonas 2-seat A-frame steel swing set!)
    bm, bms = bmesh.new(), bmesh.new()
    for sy in (-1.62, 1.62):
        # A-frame legs tilted inward toward top beam (z = 2.55)
        for sx in (-0.75, 0.75):
            p0 = Vector((sx, sy, 0.0))
            p1 = Vector((0.0, sy, 2.55))
            mid = (p0 + p1) * 0.5
            diff = p1 - p0
            q = Vector((0.0, 0.0, 1.0)).rotation_difference(diff.normalized())
            e = q.to_euler()
            add_cylinder(bm, mid.x, mid.y, mid.z, 0.042, 0.042, diff.length, segments=10, rot_x=e.x, rot_y=e.y, rot_z=e.z, uv_rect=uv_red)
        # Mid horizontal A-brace
        add_cylinder(bm, 0.0, sy, 1.12, 0.026, 0.026, 0.88, segments=8, rot_y=math.pi / 2, uv_rect=uv_ochre)
    # Top crossbar
    add_cylinder(bm, 0.0, 0.0, 2.55, 0.048, 0.048, 3.44, segments=10, rot_x=math.pi / 2, uv_rect=uv_teal)
    add_snow_pillow(bms, 0.0, 0.0, 2.60, 0.16, 3.38, 0.085, 0, nx=3, ny=9, seed=405)
    # 2 hanging swing seats (rigid Soviet steel rods + wooden seat boards + snow!)
    for seat_y in (-0.64, 0.64):
        for rod_dy in (-0.23, 0.23):
            add_cylinder(bm, 0.0, seat_y + rod_dy, 1.56, 0.012, 0.012, 1.94, segments=6, uv_rect=uv_iron)
        add_box(bm, 0.0, seat_y, 0.58, 0.34, 0.50, 0.045, uv_rect=uv_wood)
        add_box(bm, 0.16, seat_y, 0.74, 0.035, 0.50, 0.24, rot_y=0.14, uv_rect=uv_wood)
        add_snow_pillow(bms, -0.02, seat_y, 0.60, 0.32, 0.46, 0.08, 0, nx=3, ny=4, seed=406 + int(seat_y * 10))
    finalize_mesh("CourtyardSwing_Body", bm, [mat_cy])
    finalize_mesh("CourtyardSwing_Snow", bms, [mat_snow])

    # 4. CourtyardClimber (Vintage Soviet arched steel playground ladder climber!)
    bm, bms = bmesh.new(), bmesh.new()
    arch_r = 1.25
    n_arc = 10
    for sx in (-0.34, 0.34):
        for i in range(n_arc):
            a0 = (i / n_arc) * math.pi
            a1 = ((i + 1) / n_arc) * math.pi
            p0 = Vector((sx, -math.cos(a0) * arch_r, math.sin(a0) * arch_r + 0.05))
            p1 = Vector((sx, -math.cos(a1) * arch_r, math.sin(a1) * arch_r + 0.05))
            mid = (p0 + p1) * 0.5
            diff = p1 - p0
            q = Vector((0.0, 0.0, 1.0)).rotation_difference(diff.normalized())
            e = q.to_euler()
            add_cylinder(bm, mid.x, mid.y, mid.z, 0.028, 0.028, diff.length + 0.02, segments=8, rot_x=e.x, rot_y=e.y, rot_z=e.z, uv_rect=uv_teal)
    for i in range(1, n_arc):
        a = (i / n_arc) * math.pi
        ry = -math.cos(a) * arch_r
        rz = math.sin(a) * arch_r + 0.05
        add_cylinder(bm, 0.0, ry, rz, 0.020, 0.020, 0.72, segments=8, rot_y=math.pi / 2, uv_rect=uv_ochre if i % 2 else uv_red)
        if rz > 0.72:
            add_snow_pillow(bms, 0.0, ry, rz + 0.02, 0.68, 0.08, 0.045, 0, nx=4, ny=2, seed=410 + i)
    finalize_mesh("CourtyardClimber_Body", bm, [mat_cy])
    finalize_mesh("CourtyardClimber_Snow", bms, [mat_snow])

    # 5. CourtyardSandbox (2.8 x 2.8 m painted timber sandbox filled with sculpted winter snow!)
    bm, bms = bmesh.new(), bmesh.new()
    for side_y in (-1.34, 1.34):
        add_box(bm, 0.0, side_y, 0.18, 2.80, 0.14, 0.36, uv_rect=uv_ochre)
        add_box(bm, 0.0, side_y, 0.37, 2.88, 0.22, 0.045, uv_rect=uv_wood)
    for side_x in (-1.34, 1.34):
        add_box(bm, side_x, 0.0, 0.18, 0.14, 2.58, 0.36, uv_rect=uv_teal)
        add_box(bm, side_x, 0.0, 0.37, 0.22, 2.66, 0.045, uv_rect=uv_wood)
    # Billowing sculpted snow filling the sandbox interior & overlapping rim edges
    add_snow_pillow(bms, 0.0, 0.0, 0.16, 2.74, 2.74, 0.34, 0, nx=7, ny=7, seed=420)
    add_snow_pillow(bms, 0.45, -0.35, 0.24, 1.45, 1.55, 0.24, 0, nx=5, ny=5, seed=421)
    finalize_mesh("CourtyardSandbox_Body", bm, [mat_cy])
    finalize_mesh("CourtyardSandbox_Snow", bms, [mat_snow])

    # 6. CourtyardWheelStop (Precast concrete parking bumper stop + snow drift)
    bm, bms = bmesh.new(), bmesh.new()
    add_box(bm, 0.0, 0.0, 0.075, 0.20, 1.84, 0.15, uv_rect=uv_conc)
    add_box(bm, 0.0, 0.0, 0.155, 0.14, 1.80, 0.03, uv_rect=uv_conc)
    add_snow_pillow(bms, 0.04, 0.0, 0.0, 0.42, 1.88, 0.20, 0, nx=4, ny=6, seed=425)
    finalize_mesh("CourtyardWheelStop_Body", bm, [mat_cy])
    finalize_mesh("CourtyardWheelStop_Snow", bms, [mat_snow])

    # 7. CourtyardSteps (3 concrete terrace steps + frosted steel winter handrail)
    bm, bms = bmesh.new(), bmesh.new()
    for step_i in range(3):
        add_box(bm, step_i * 0.34 - 0.34, 0.0, (step_i + 1) * 0.085, 0.36, 2.15, (step_i + 1) * 0.17, uv_rect=uv_conc)
        add_snow_pillow(bms, step_i * 0.34 - 0.24, 0.78, (step_i + 1) * 0.17, 0.28, 0.56, 0.07, 0, nx=3, ny=3, seed=430 + step_i)
    for sy in (-1.02, 1.02):
        add_cylinder(bm, -0.45, sy, 0.52, 0.025, 0.025, 1.02, segments=8, uv_rect=uv_iron)
        add_cylinder(bm, 0.42, sy, 0.86, 0.025, 0.025, 1.02, segments=8, uv_rect=uv_iron)
        add_cylinder(bm, -0.02, sy, 1.15, 0.028, 0.028, 1.06, segments=8, rot_y=1.18, uv_rect=uv_iron)
    finalize_mesh("CourtyardSteps_Body", bm, [mat_cy])
    finalize_mesh("CourtyardSteps_Snow", bms, [mat_snow])


def main() -> None:
    reset_scene()
    mat_curb = make_pbr_material(
        "CurbConcreteMat",
        albedo="curb_concrete_albedo.png",
        rough="curb_concrete_rough.png",
        normal="curb_concrete_normal.png",
        roughness_val=0.88,
        metallic_val=0.0,
        normal_strength=1.45,
    )
    mat_cy = make_pbr_material(
        "CourtyardPropMat",
        albedo="courtyard_props_albedo.png",
        rough="courtyard_props_rough.png",
        normal="courtyard_props_normal.png",
        roughness_val=0.76,
        metallic_val=0.18,
        normal_strength=1.2,
    )
    mat_snow = make_snow_material("CourtyardSnow")

    build_curbs(mat_curb)
    build_courtyard_props(mat_cy, mat_snow)
    export_glb("curbs_courtyard.glb")


if __name__ == "__main__":
    main()
