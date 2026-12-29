#!/usr/bin/env python3
"""Generate 6 realistic, high-detail 1980s–1990s post-Soviet / European winter parked cars in Blender 5.3.1.

Models inspired directly by iconic 1980s–1990s Lithuanian street classics:
  1. CarAudi80    — 1984 Audi 80 B2 (boxy wedge sedan, 4-ring slatted grille, black bumpers, 5-spoke alloys)
  2. CarBMWE32    — 1990 BMW 7-Series E32 / E34 (twin kidney grilles, 4 round headlamps, BBS mesh alloys)
  3. CarMercW124  — 1991 Mercedes-Benz W124 (tall chrome radiator grille + hood star, Sacco cladding, 15-hole discs)
  4. CarLada2106  — 1985 Lada VAZ-2106 "Žigulys" (chrome mesh grille, 4 round lamps, chrome bumper + rubber fangs)
  5. CarLadaNiva  — 1987 Lada Niva VAZ-2121 4x4 (3-door tall off-roader, fender eyebrow blinkers, tube bumpers, mudflaps)
  6. CarAudi100   — 1989 Audi 100 C3 "Silkė" (sleek aero long sedan, 4-ring grille, full-width rear taillight bar)

Exports public/assets/cars.glb (Draco + WebP).
Car nose faces Blender +Y -> Three.js -Z. Ground sits at Z = 0.
Each variant exports 3 clean instanced meshes:
  <Name>_Body  (crisp period-accurate 1980s–90s bodywork, roof & pillars; tintable per instance)
  <Name>_Trim  (period grilles, 3D round/rect headlamps, chrome/black bumpers, 3D interiors, frosted glass, period wheels, LT plates)
  <Name>_Snow  (conforming sloped 3D winter snow blankets on roofs, hoods, windshields, trunks, bumpers & mirrors)
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    add_box,
    add_cylinder,
    add_loft,
    add_quad,
    export_glb,
    finalize_mesh,
    make_pbr_material,
    make_snow_material,
    pil_uv,
    reset_scene,
)

# ---------------------------------------------------------------------------
# UV coordinates in car_trim_*.png (2048 x 1024)
# ---------------------------------------------------------------------------
W_TEX, H_TEX = 2048, 1024
UV_WS = pil_uv(6, 6, 634, 314, W_TEX, H_TEX)
UV_SIDE_G = pil_uv(646, 6, 1274, 314, W_TEX, H_TEX)
UV_TIRE = pil_uv(1286, 6, 1530, 250, W_TEX, H_TEX)
UV_CHROME = pil_uv(1542, 6, 1786, 250, W_TEX, H_TEX)
UV_SACCO = pil_uv(1798, 6, 2042, 250, W_TEX, H_TEX)
UV_PLASTIC = pil_uv(1286, 262, 1530, 378, W_TEX, H_TEX)
UV_INTERIOR = pil_uv(1542, 262, 1786, 378, W_TEX, H_TEX)
UV_WELL = pil_uv(1798, 262, 2042, 378, W_TEX, H_TEX)

UV_PLATES = [
    pil_uv(6, 326, 314, 410, W_TEX, H_TEX),
    pil_uv(326, 326, 634, 410, W_TEX, H_TEX),
    pil_uv(6, 422, 314, 506, W_TEX, H_TEX),
    pil_uv(326, 422, 634, 506, W_TEX, H_TEX),
]

UV_HEAD_RECT = pil_uv(644, 324, 892, 412, W_TEX, H_TEX)
UV_AMBER = pil_uv(900, 324, 1020, 412, W_TEX, H_TEX)
UV_FOG = pil_uv(1158, 326, 1274, 442, W_TEX, H_TEX)
UV_TAIL = pil_uv(644, 420, 1020, 508, W_TEX, H_TEX)
UV_TAIL_BAR = pil_uv(1028, 452, 1276, 508, W_TEX, H_TEX)

UV_GRILLE_AUDI = pil_uv(6, 518, 506, 762, W_TEX, H_TEX)
UV_GRILLE_BMW = pil_uv(518, 518, 1018, 762, W_TEX, H_TEX)
UV_GRILLE_MERC = pil_uv(1030, 518, 1274, 762, W_TEX, H_TEX)
UV_GRILLE_LADA06 = pil_uv(1286, 518, 1786, 762, W_TEX, H_TEX)
UV_GRILLE_NIVA = pil_uv(1798, 518, 2042, 762, W_TEX, H_TEX)
UV_TREAD_SNOW = pil_uv(1540, 772, 2044, 1020, W_TEX, H_TEX)

# Center pixel coordinates (cx, cy, radius) for circular radial UV mappings (wheels & round headlights)
ROUND_HEAD_UV = (1088.0 / W_TEX, 1.0 - 384.0 / H_TEX, 58.0 / W_TEX, 58.0 / H_TEX)
WHEEL_CENTERS = {
    "audi80": (128.0 / W_TEX, 1.0 - 896.0 / H_TEX),
    "bmw": (384.0 / W_TEX, 1.0 - 896.0 / H_TEX),
    "merc": (640.0 / W_TEX, 1.0 - 896.0 / H_TEX),
    "lada06": (896.0 / W_TEX, 1.0 - 896.0 / H_TEX),
    "niva": (1152.0 / W_TEX, 1.0 - 896.0 / H_TEX),
    "audi100": (1408.0 / W_TEX, 1.0 - 896.0 / H_TEX),
}
WHEEL_RU = 120.0 / W_TEX
WHEEL_RV = 120.0 / H_TEX


# ---------------------------------------------------------------------------
# Crisp 1980s–1990s Automotive Hull & Conforming Snow Helpers
# ---------------------------------------------------------------------------
def vintage_body_ring(
    y: float,
    half_w: float,
    z_bot: float,
    z_top: float,
    wb_f: float,
    wb_r: float,
    wheel_r: float,
    boxiness: float = 0.78,
    crown: float = 0.028,
    tumble: float = 0.055,
) -> list[tuple[float, float, float]]:
    """Crisp 20-point 1980s–90s automotive cross-section with distinct rocker, flat doors, beltline crease & flat hood."""
    # Real wheel-arch cutout relief so lower body lifts cleanly above the tires!
    arch_flare = 0.0
    arch_lift = 0.0
    arch_r = wheel_r + 0.095
    for wy in (wb_f, wb_r):
        dy = abs(y - wy)
        if dy < arch_r:
            u = math.sqrt(max(0.0, 1.0 - (dy / arch_r) ** 2))
            arch_flare = max(arch_flare, u * 0.022)
            arch_lift = max(arch_lift, u * (wheel_r * 0.72))

    zb = z_bot
    # This profile is also used for the thin roof. A chassis-sized
    # minimum used to put its middle ring above the shoulder and invert it.
    h = z_top - zb
    w_low = half_w * (0.93 + 0.04 * boxiness)
    w_mid = half_w * (1.00 + arch_flare)
    w_sh = half_w * (0.985 - tumble * 0.4 + arch_flare * 0.5)
    w_top = half_w * (0.94 - tumble)

    z_rock = zb + min(h * 0.14, 0.09) + arch_lift * 0.35
    z_mid = zb + h * 0.48
    z_sh = z_top - min(h * 0.12, 0.075)
    z_edge = z_top - 0.014

    # 20 ordered CCW points around cross-section (from bottom-right up, across top, down left, across bottom)
    # Right side (+X) bottom to top, across hood/deck, left side (-X) top to bottom
    right = [
        (w_low * 0.76, y, zb),
        (w_low, y, z_rock),
        (w_mid, y, z_mid),
        (w_sh, y, z_sh),
        (w_top, y, z_edge),
        (w_top * 0.68, y, z_top + crown * 0.58),
        (w_top * 0.34, y, z_top + crown * 0.90),
        (0.0, y, z_top + crown),
    ]
    left = [(-x, yy, zz) for (x, yy, zz) in reversed(right[:-1])]
    # Bottom center + lower pan transitions
    pts = right + left + [(0.0, y, zb)]
    # Ensure consistent 16-point ring
    return pts


def add_round_lamp(
    bm_t: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    radius: float,
    depth: float = 0.045,
) -> None:
    """Create a 3D circular chrome-bezel vintage round headlamp facing +Y with radial lens UVs (zero square box!)."""
    faces = add_cylinder(
        bm_t,
        cx,
        cy,
        cz,
        radius,
        radius,
        depth,
        segments=18,
        rot_x=math.pi / 2,
        uv_rect=UV_CHROME,
        smooth=True,
    )
    uv_layer = bm_t.loops.layers.uv.verify()
    uc, vc, ru, rv = ROUND_HEAD_UV
    for f in faces:
        if f.normal.y > 0.85:
            f.smooth = False
            for loop in f.loops:
                co = loop.vert.co
                dx = (co.x - cx) / max(1e-4, radius)
                dz = (co.z - cz) / max(1e-4, radius)
                loop[uv_layer].uv = (uc + dx * ru, vc + dz * rv)


def add_vintage_wheel(
    bm_t: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    side: int,
    wheel_r: float,
    tire_w: float,
    wheel_style: str,
) -> None:
    """Build a crisp 3D winter tire (snow-packed rubber tread!) + recessed wheel well + circular period rim."""
    # Deep dark recessed wheel-well liner tucked cleanly behind the tire
    add_cylinder(
        bm_t,
        cx - side * 0.055,
        cy,
        cz + 0.025,
        wheel_r + 0.055,
        wheel_r + 0.055,
        tire_w + 0.06,
        segments=20,
        rot_y=math.pi / 2,
        uv_rect=UV_WELL,
    )

    # Outer rubber tread cylinder with snow packed into winter tread grooves (mapped to UV_TREAD_SNOW!)
    add_cylinder(
        bm_t,
        cx,
        cy,
        cz,
        wheel_r,
        wheel_r,
        tire_w * 0.72,
        segments=24,
        rot_y=math.pi / 2,
        uv_rect=UV_TREAD_SNOW,
        smooth=True,
    )
    # Tapered tire shoulder rings
    for sgn_w in (-1, 1):
        r_out = wheel_r * 0.93
        r1 = wheel_r if (sgn_w * side < 0) else r_out
        r2 = r_out if (sgn_w * side < 0) else wheel_r
        add_cylinder(
            bm_t,
            cx + sgn_w * side * (tire_w * 0.42),
            cy,
            cz,
            r1,
            r2,
            tire_w * 0.14,
            segments=24,
            rot_y=math.pi / 2,
            uv_rect=UV_TIRE,
            smooth=True,
        )

    # Closed 24-segment circular outer wheel + tire sidewall face mapped radially onto the car's exact period wheel!
    face_cyl = add_cylinder(
        bm_t,
        cx + side * (tire_w * 0.46),
        cy,
        cz,
        wheel_r * 0.94,
        wheel_r * 0.94,
        0.045,
        segments=24,
        rot_y=math.pi / 2,
        uv_rect=UV_TIRE,
        smooth=False,
    )
    uv_layer = bm_t.loops.layers.uv.verify()
    uc, vc = WHEEL_CENTERS[wheel_style]
    for f in face_cyl:
        if f.normal.x * side > 0.85:
            f.smooth = False
            for loop in f.loops:
                co = loop.vert.co
                dy = (co.y - cy) / max(1e-4, wheel_r * 0.94)
                dz = (co.z - cz) / max(1e-4, wheel_r * 0.94)
                loop[uv_layer].uv = (uc + dy * WHEEL_RU * side, vc + dz * WHEEL_RV)

    # Subtle 3D protruding center hub cap (domed chrome on Lada 2106, subtle alloy center cap on others!)
    hub_r = wheel_r * (0.34 if wheel_style == "lada06" else 0.16)
    hub_d = 0.036 if wheel_style == "lada06" else 0.020
    add_cylinder(
        bm_t,
        cx + side * (tire_w * 0.495),
        cy,
        cz,
        hub_r * 0.82 if side > 0 else hub_r,
        hub_r if side > 0 else hub_r * 0.82,
        hub_d,
        segments=16,
        rot_y=math.pi / 2,
        uv_rect=UV_CHROME if wheel_style in ("lada06", "niva") else UV_SACCO,
        smooth=True,
    )


def add_sloped_snow_blanket(
    bm: bmesh.types.BMesh,
    hw_back: float,
    hw_front: float,
    y_back: float,
    z_back: float,
    y_front: float,
    z_front: float,
    thick_back: float,
    thick_front: float,
    crown: float = 0.03,
    nx: int = 8,
    ny: int = 9,
    seed: int = 1,
    skirt_drop: float = 0.028,
    wind_skew: float = 0.0,
    cx: float = 0.0,
) -> None:
    """Organically rounded, wind-carved conforming 3D snow blanket that hugs sloped roofs, hoods, windshields & trunks."""
    if thick_back < 0.008 and thick_front < 0.008:
        return
    uv_layer = bm.loops.layers.uv.verify()
    rng = random.Random(seed)
    p1, p2, p3 = rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)
    grid: list[list[bmesh.types.BMVert]] = []

    for j in range(ny + 1):
        ty = j / ny  # 0 = back, 1 = front
        y = y_back + (y_front - y_back) * ty
        z_surf = z_back + (z_front - z_back) * ty
        hw = hw_back + (hw_front - hw_back) * ty
        thick_y = thick_back + (thick_front - thick_back) * ty
        row: list[bmesh.types.BMVert] = []
        for i in range(nx + 1):
            tx = i / nx
            ux = (tx - 0.5) * 2.0  # -1..+1
            uy = (ty - 0.5) * 2.0
            x = cx + ux * hw

            # Superelliptical rounded-corner snow profile so drifts NEVER look like sharp rectangular slabs!
            rad = (abs(ux) ** 3.2 + abs(uy) ** 3.2) ** (1.0 / 3.2)
            dome = max(0.0, 1.0 - min(1.0, rad) ** 2.2) ** 0.62
            if dome < 0.02:
                z_off = -skirt_drop
            else:
                asym = 1.0 + wind_skew * ux * 0.28
                fbm = (
                    0.50 * math.sin(ux * 3.1 + uy * 2.2 + p1)
                    + 0.30 * math.cos(ux * 5.7 - uy * 4.4 + p2)
                    + 0.20 * math.sin((ux + uy) * 7.8 + p3)
                )
                z_off = thick_y * dome * asym * (0.84 + 0.22 * fbm) - skirt_drop * (1.0 - dome) ** 2.0

            z = z_surf + crown * max(0.0, 1.0 - ux * ux) + z_off
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for j in range(ny):
        for i in range(nx):
            v0, v1 = grid[j][i], grid[j][i + 1]
            v2, v3 = grid[j + 1][i + 1], grid[j + 1][i]
            f = bm.faces.new((v0, v1, v2, v3))
            f.material_index = 0
            f.smooth = True
            f.normal_update()
            if f.normal.z < 0.0:
                f.normal_flip()
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x * 0.52, co.y * 0.52)


def add_angled_pillar(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    thick_x: float,
    thick_y: float,
    uv_rect: tuple[float, float, float, float] = (0.0, 0.0, 1.0, 1.0),
) -> None:
    mid = (p0 + p1) * 0.5
    diff = p1 - p0
    dlen = diff.length
    if dlen < 0.04:
        return
    q = Vector((0.0, 0.0, 1.0)).rotation_difference(diff.normalized())
    e = q.to_euler()
    add_box(bm, mid.x, mid.y, mid.z, thick_x, thick_y, dlen, rot_x=e.x, rot_y=e.y, rot_z=e.z, uv_rect=uv_rect)


# ---------------------------------------------------------------------------
# Main 1980s–1990s Vintage Car Builder
# ---------------------------------------------------------------------------
def build_vintage_car(
    name: str,
    spec: dict,
    mat_paint: bpy.types.Material,
    mat_trim: bpy.types.Material,
    mat_glass: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    bm_b = bmesh.new()
    bm_t = bmesh.new()
    bm_g = bmesh.new()
    bm_s = bmesh.new()

    kind = spec["kind"]
    length = spec["length"]
    width = spec["width"]
    hw = width * 0.5
    waist = spec["waist"]
    hood_z = spec["hood_z"]
    nose_z = spec["nose_z"]
    rear_z = spec["rear_z"]
    roof_z = spec["roof_z"]
    ws_foot = spec["ws_foot"]
    ws_top = spec["ws_top"]
    roof_back = spec["roof_back"]
    rear_foot = spec["rear_foot"]
    wheel_r = spec["wheel_r"]
    tire_w = spec.get("tire_w", 0.21)
    wb_f = spec["wb_f"]
    wb_r = spec["wb_r"]
    ground_z = spec["ground_z"]
    boxiness = spec.get("boxiness", 0.80)
    crown = spec.get("crown", 0.026)
    tumble = spec.get("tumble", 0.055)
    wheel_style = spec["wheel_style"]
    plate_uv = UV_PLATES[spec["plate_idx"] % len(UV_PLATES)]
    snow_lvl = spec.get("snow_lvl", 1.0)
    seed = spec["seed"]
    is_niva = kind == "niva"
    hl = length * 0.5

    # 1. Crisp 1980s–1990s Lower Hull (14 precision stations with flat boxy front/rear fascias & wheel-arch cutouts!)
    stations = [
        (-hl, hw * 0.94, ground_z + 0.10, rear_z - 0.05),
        (-hl + 0.06, hw * 0.98, ground_z + 0.04, rear_z),
        (-hl + 0.22, hw * 0.99, ground_z + 0.01, rear_z + 0.01),
        (wb_r - 0.26, hw * 1.00, ground_z, waist),
        (wb_r, hw * 1.01, ground_z, waist + 0.01),
        (wb_r + 0.28, hw * 1.00, ground_z, waist),
        (0.0, hw * 1.00, ground_z, waist),
        (ws_foot - 0.08, hw * 1.00, ground_z, waist),
        (ws_foot + 0.06, hw * 0.99, ground_z, hood_z),
        (wb_f - 0.24, hw * 1.00, ground_z, hood_z - 0.02),
        (wb_f, hw * 1.01, ground_z, hood_z - 0.04),
        (wb_f + 0.26, hw * 0.99, ground_z + 0.01, (hood_z + nose_z) * 0.5),
        (hl - 0.10, hw * 0.97, ground_z + 0.04, nose_z + 0.01),
        (hl, hw * 0.95, ground_z + 0.09, nose_z - 0.03),
    ]
    stations.sort(key=lambda s: s[0])
    body_rings = [
        vintage_body_ring(y, w, zb, zt, wb_f, wb_r, wheel_r, boxiness, crown, tumble)
        for (y, w, zb, zt) in stations
    ]
    add_loft(bm_b, body_rings, smooth=True)

    # 2. Proportional 1980s Greenhouse Cabin: Solid Painted Roof + Recessed 3D Interior + Closed Manifold Glossy Frosted Glass Shell!
    cab_wb = hw * (0.91 if is_niva else 0.90)
    cab_wt = hw * (0.82 if is_niva else 0.78)

    # Solid painted 1980s roof panel cleanly overlapping top of all pillars & window seals (ZERO floating gap!)
    roof_stations = [
        (roof_back - 0.04, cab_wt * 0.96, roof_z - 0.068, roof_z - 0.005),
        (roof_back + 0.14, cab_wt * 1.01, roof_z - 0.072, roof_z + 0.014),
        ((roof_back + ws_top) * 0.5, cab_wt * 1.02, roof_z - 0.072, roof_z + 0.022),
        (ws_top - 0.14, cab_wt * 1.01, roof_z - 0.072, roof_z + 0.012),
        (ws_top + 0.04, cab_wt * 0.96, roof_z - 0.068, roof_z - 0.006),
    ]
    roof_rings = [
        vintage_body_ring(y, w, zb, zt, 99.0, -99.0, 0.1, boxiness=0.90, crown=0.034, tumble=0.015)
        for (y, w, zb, zt) in roof_stations
    ]
    add_loft(bm_b, roof_rings, smooth=True)

    # Recessed 3D Cabin Interior (dashboard, steering wheel, front/rear seats & headrests faintly visible through frosted glass!)
    add_box(bm_t, 0.0, ws_foot - 0.22, waist + 0.04, cab_wb * 1.56, 0.34, 0.20, uv_rect=UV_INTERIOR)
    add_cylinder(
        bm_t, -cab_wb * 0.42, ws_foot - 0.44, waist + 0.16, 0.16, 0.16, 0.032,
        segments=14, rot_x=math.pi / 2 - 0.34, uv_rect=UV_PLASTIC,
    )
    mid_y = (ws_top + roof_back) * 0.52
    for sx in (-cab_wb * 0.40, cab_wb * 0.40):
        add_box(bm_t, sx, mid_y - 0.14, waist + 0.05, 0.44, 0.15, 0.36, rot_x=0.18, uv_rect=UV_INTERIOR)
        add_box(bm_t, sx, mid_y - 0.18, waist + 0.32, 0.21, 0.10, 0.17, uv_rect=UV_INTERIOR)
        add_box(bm_t, sx, roof_back + 0.26, waist + 0.25, 0.22, 0.10, 0.16, uv_rect=UV_INTERIOR)

    # Closed manifold glossy frosted glass cabin shell (bm_g — ZERO backface culling on ANY window!)
    # Built as a solid closed 8-vertex trapezoidal prism matching exact pillar angles, mapped cleanly to UV_WS & UV_SIDE_G!
    z_g0 = waist - 0.01
    z_g1 = roof_z - 0.045
    g_verts = [
        bm_g.verts.new((-cab_wb * 0.89, rear_foot + 0.01, z_g0)),  # 0: rear-left bot
        bm_g.verts.new((cab_wb * 0.89, rear_foot + 0.01, z_g0)),   # 1: rear-right bot
        bm_g.verts.new((cab_wb * 0.89, ws_foot - 0.01, z_g0)),     # 2: front-right bot
        bm_g.verts.new((-cab_wb * 0.89, ws_foot - 0.01, z_g0)),    # 3: front-left bot
        bm_g.verts.new((-cab_wt * 0.90, roof_back + 0.01, z_g1)),  # 4: rear-left top
        bm_g.verts.new((cab_wt * 0.90, roof_back + 0.01, z_g1)),   # 5: rear-right top
        bm_g.verts.new((cab_wt * 0.90, ws_top - 0.01, z_g1)),      # 6: front-right top
        bm_g.verts.new((-cab_wt * 0.90, ws_top - 0.01, z_g1)),     # 7: front-left top
    ]
    uv_g = bm_g.loops.layers.uv.verify()
    glass_quads = [
        ((3, 2, 6, 7), UV_WS),      # Front windshield (+Y)
        ((1, 0, 4, 5), UV_SIDE_G),  # Rear window (-Y)
        ((2, 1, 5, 6), UV_SIDE_G),  # Right side glass (+X)
        ((0, 3, 7, 4), UV_SIDE_G),  # Left side glass (-X)
        ((7, 6, 5, 4), UV_INTERIOR),# Hidden roof underside cap (makes shell closed manifold!)
        ((0, 1, 2, 3), UV_INTERIOR),# Hidden floor cap (makes shell closed manifold!)
    ]
    for (i0, i1, i2, i3), rect in glass_quads:
        f = bm_g.faces.new((g_verts[i0], g_verts[i1], g_verts[i2], g_verts[i3]))
        f.material_index = 0
        f.smooth = False
        u0, v0, u1, v1 = rect
        for loop, uv_pt in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
            loop[uv_g].uv = uv_pt

    # Crisp 3D A / B / C Pillars anchored cleanly into BOTH waist beltline AND solid roof rail!
    b_y = (ws_top + roof_back) * 0.5 + (0.04 if is_niva else -0.02)
    chrome_win = kind in ("bmw", "merc", "lada06")
    trim_uv = UV_CHROME if chrome_win else UV_PLASTIC

    for s in (-1, 1):
        # A-pillar (tucked cleanly flush into roof rail — zero corner overhang)
        add_angled_pillar(
            bm_b,
            Vector((s * cab_wb * 0.91, ws_foot - 0.02, waist - 0.02)),
            Vector((s * cab_wt * 0.92, ws_top - 0.025, roof_z - 0.052)),
            0.058, 0.068,
        )
        # B-pillar
        add_angled_pillar(
            bm_t if kind in ("audi80", "audi100", "bmw") else bm_b,
            Vector((s * cab_wb * 0.92, b_y, waist - 0.02)),
            Vector((s * cab_wt * 0.925, b_y, roof_z - 0.045)),
            0.050, 0.088 if not is_niva else 0.11,
            uv_rect=UV_PLASTIC,
        )
        # C-pillar (top endpoint offset by c_thick so angled box corner NEVER pokes above the roof!)
        c_thick = 0.23 if is_niva else 0.21 if kind in ("merc", "bmw") else 0.17
        add_angled_pillar(
            bm_b,
            Vector((s * cab_wb * 0.90, rear_foot + 0.12, waist - 0.02)),
            Vector((s * cab_wt * 0.915, roof_back + 0.15, roof_z - 0.032 - c_thick * 0.36)),
            0.064, c_thick,
        )
        # Lower window sill weatherstrip & crisp roof rain-gutter trim
        add_box(bm_t, s * (cab_wb * 0.925), (ws_foot + rear_foot) * 0.5, waist + 0.018, 0.028, (ws_foot - rear_foot) * 0.96, 0.026, uv_rect=trim_uv)
        add_box(bm_t, s * (cab_wt * 0.95), (ws_top + roof_back) * 0.5, roof_z - 0.042, 0.028, (ws_top - roof_back) * 0.98, 0.024, uv_rect=trim_uv)

        # Period Wing Mirrors (slim chrome on Lada 2106, body-painted aero on BMW/W124, boxy matte-black on Audi/Niva)
        m_y = ws_foot - 0.24
        if kind == "lada06":
            if s < 0:  # Classic driver-side rectangular chrome mirror on VAZ-2106 (Photo 4!)
                add_box(bm_t, s * (hw + 0.04), m_y, waist + 0.07, 0.09, 0.028, 0.026, uv_rect=UV_CHROME)
                add_box(bm_t, s * (hw + 0.11), m_y, waist + 0.09, 0.13, 0.055, 0.078, uv_rect=UV_CHROME)
        else:
            m_bm = bm_b if kind in ("bmw", "merc") else bm_t
            add_box(bm_t, s * (hw + 0.025), m_y, waist + 0.055, 0.09, 0.04, 0.038, uv_rect=UV_PLASTIC)
            add_box(m_bm, s * (hw + 0.105), m_y, waist + 0.09, 0.145, 0.085, 0.092, uv_rect=UV_PLASTIC)
            add_box(bm_t, s * (hw + 0.105), m_y - 0.038, waist + 0.09, 0.125, 0.018, 0.076, uv_rect=UV_SIDE_G)

        # Door handles (2 on 3-door Niva, 4 on sedans)
        handle_uv = UV_CHROME if kind in ("lada06", "niva") else UV_PLASTIC
        handle_ys = [b_y + 0.18] if is_niva else [b_y + 0.22, max(rear_foot + 0.34, b_y - 0.68)]
        for hy in handle_ys:
            add_box(bm_t, s * (hw + 0.002), hy, waist - 0.09, 0.034, 0.135, 0.030, uv_rect=handle_uv)

        # 4 Period-Accurate 3D Wheels with Snow-Packed Winter Tire Treads!
        for wy in (wb_f, wb_r):
            add_vintage_wheel(bm_t, s * (hw - 0.095), wy, wheel_r, s, wheel_r, tire_w, wheel_style)

    # Twin windshield wipers resting along cowl
    for wx in (-0.26, 0.20):
        add_box(bm_t, wx, ws_foot + 0.01, waist + 0.038, 0.44, 0.018, 0.018, rot_z=0.12, uv_rect=UV_PLASTIC)

    # -----------------------------------------------------------------------
    # 3. Model-Specific Authentic 1980s–1990s Grilles, Headlights, Bumpers & Trim!
    # -----------------------------------------------------------------------
    if kind == "audi80":
        # Photo 1: 1984 Audi 80 B2 — wide flush black slatted 4-ring grille, rect lamps + flush amber corners, chunky black bumpers, rear lip spoiler
        fz = nose_z - 0.125
        add_box(bm_t, 0.0, hl - 0.002, fz, width * 0.48, 0.065, 0.175, uv_rect=UV_GRILLE_AUDI)
        for s in (-1, 1):
            add_box(bm_t, s * hw * 0.65, hl - 0.005, fz, 0.27, 0.065, 0.168, uv_rect=UV_HEAD_RECT)
            add_box(bm_t, s * (hw * 0.89), hl - 0.038, fz, 0.105, 0.125, 0.162, uv_rect=UV_AMBER)
            add_box(bm_t, s * (hw + 0.002), 0.0, waist - 0.30, 0.025, length * 0.56, 0.038, uv_rect=UV_PLASTIC)
            add_box(bm_t, s * hw * 0.64, -hl + 0.005, rear_z - 0.13, 0.36, 0.06, 0.16, uv_rect=UV_TAIL)
        # Chunky matte-black 1980s wrap-around front & rear bumpers
        add_box(bm_t, 0.0, hl + 0.045, ground_z + 0.19, width * 1.00, 0.16, 0.145, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, -hl - 0.04, ground_z + 0.21, width * 1.00, 0.16, 0.145, uv_rect=UV_PLASTIC)
        # Subtle black trunk lip spoiler (visible on Photo 1!)
        add_box(bm_t, 0.0, -hl + 0.07, rear_z + 0.032, width * 0.86, 0.085, 0.042, uv_rect=UV_PLASTIC)
        # Plates (front mounted tucked below bumper like Photo 1!)
        add_box(bm_t, 0.0, hl + 0.06, ground_z + 0.095, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_box(bm_t, 0.0, -hl - 0.025, rear_z - 0.13, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_cylinder(bm_t, -hw * 0.54, -hl - 0.04, ground_z + 0.07, 0.028, 0.028, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=UV_CHROME)

    elif kind == "bmw":
        # Photo 2: 1990 BMW 7-Series E32 — twin chrome kidney grilles, FOUR 3D round headlamps, flush amber corners, chrome-trimmed bumper, fogs
        fz = nose_z - 0.12
        # Recessed matte-black full-width front headlamp mask
        add_box(bm_t, 0.0, hl - 0.015, fz, width * 0.88, 0.055, 0.175, uv_rect=UV_PLASTIC)
        # Twin chrome-framed BMW kidney grille proudly centered
        add_box(bm_t, 0.0, hl + 0.008, fz + 0.005, 0.42, 0.065, 0.195, uv_rect=UV_GRILLE_BMW)
        for s in (-1, 1):
            # FOUR genuine 3D round headlights (inner & outer round projector lamps!)
            add_round_lamp(bm_t, s * (hw * 0.46), hl + 0.005, fz, 0.078, 0.048)
            add_round_lamp(bm_t, s * (hw * 0.67), hl - 0.002, fz, 0.078, 0.048)
            # Flush wrap-around amber corner turn indicator
            add_box(bm_t, s * (hw * 0.88), hl - 0.04, fz, 0.10, 0.12, 0.155, uv_rect=UV_AMBER)
            # Recessed lower fog lamps in front apron
            add_box(bm_t, s * (hw * 0.58), hl + 0.002, ground_z + 0.095, 0.17, 0.04, 0.075, uv_rect=UV_FOG)
            # Side molding with chrome strip
            add_box(bm_t, s * (hw + 0.003), 0.0, waist - 0.28, 0.028, length * 0.62, 0.044, uv_rect=UV_PLASTIC)
            add_box(bm_t, s * (hw + 0.006), 0.0, waist - 0.258, 0.024, length * 0.62, 0.014, uv_rect=UV_CHROME)
            # Wide E32 rear tail clusters
            add_box(bm_t, s * hw * 0.63, -hl + 0.005, rear_z - 0.125, 0.44, 0.055, 0.165, uv_rect=UV_TAIL)
        # Prominent German bumper with black rub-strip + crisp upper chrome accent bar
        add_box(bm_t, 0.0, hl + 0.04, ground_z + 0.21, width * 0.99, 0.15, 0.115, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, hl + 0.045, ground_z + 0.272, width * 0.98, 0.14, 0.026, uv_rect=UV_CHROME)
        add_box(bm_t, 0.0, -hl - 0.04, ground_z + 0.22, width * 0.99, 0.15, 0.115, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, -hl - 0.045, ground_z + 0.282, width * 0.98, 0.14, 0.026, uv_rect=UV_CHROME)
        # Plates & twin BMW exhaust tips
        add_box(bm_t, 0.0, hl + 0.12, ground_z + 0.175, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_box(bm_t, 0.0, -hl - 0.025, rear_z - 0.125, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        for ex in (-hw * 0.56, -hw * 0.46):
            add_cylinder(bm_t, ex, -hl - 0.05, ground_z + 0.075, 0.026, 0.026, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=UV_CHROME)

    elif kind == "merc":
        # Photo 3: 1991 Mercedes-Benz W124 — tall chrome radiator grille + 3D standing hood star, Sacco lower cladding, large rect lamps
        fz = nose_z - 0.12
        # Iconic tall proud Mercedes chrome radiator shell rising into hood line!
        add_box(bm_t, 0.0, hl + 0.012, fz + 0.035, 0.54, 0.085, 0.275, uv_rect=UV_GRILLE_MERC)
        # 3D standing silver Mercedes hood ornament star on tiny pedestal!
        add_cylinder(bm_t, 0.0, hl - 0.06, nose_z + 0.032, 0.012, 0.010, 0.055, segments=8, uv_rect=UV_CHROME)
        add_cylinder(bm_t, 0.0, hl - 0.06, nose_z + 0.075, 0.034, 0.034, 0.010, segments=14, rot_x=math.pi / 2, uv_rect=UV_CHROME)
        for s in (-1, 1):
            # Large square-rectangular W124 fluted glass headlamps + flush tall wraparound amber blinkers
            add_box(bm_t, s * hw * 0.61, hl - 0.005, fz + 0.005, 0.30, 0.065, 0.20, uv_rect=UV_HEAD_RECT)
            add_box(bm_t, s * (hw * 0.88), hl - 0.042, fz + 0.005, 0.105, 0.135, 0.195, uv_rect=UV_AMBER)
            # Signature Mercedes W124 contrasting Sacco lower-body cladding panels + thin chrome belt trim!
            add_box(bm_t, s * (hw + 0.004), 0.0, ground_z + 0.22, 0.032, length * 0.60, 0.32, uv_rect=UV_SACCO)
            add_box(bm_t, s * (hw + 0.010), 0.0, ground_z + 0.382, 0.026, length * 0.62, 0.018, uv_rect=UV_CHROME)
            # Ribbed W124 horizontal taillights
            add_box(bm_t, s * hw * 0.64, -hl + 0.005, rear_z - 0.13, 0.38, 0.055, 0.175, uv_rect=UV_TAIL)
        # Integrated W124 wraparound bumpers with wide black center rub-strip
        add_box(bm_t, 0.0, hl + 0.04, ground_z + 0.16, width * 0.99, 0.15, 0.19, uv_rect=UV_SACCO)
        add_box(bm_t, 0.0, hl + 0.055, ground_z + 0.21, width * 1.00, 0.135, 0.075, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, -hl - 0.04, ground_z + 0.18, width * 0.99, 0.15, 0.19, uv_rect=UV_SACCO)
        add_box(bm_t, 0.0, -hl - 0.055, ground_z + 0.23, width * 1.00, 0.135, 0.075, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, hl + 0.125, ground_z + 0.17, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_box(bm_t, 0.0, -hl - 0.025, rear_z - 0.13, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_cylinder(bm_t, -hw * 0.54, -hl - 0.04, ground_z + 0.07, 0.028, 0.028, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=UV_CHROME)

    elif kind == "lada06":
        # Photo 4: 1985 Lada VAZ-2106 ("Žigulys") — chrome egg-crate grille, 4 round chrome headlamps, thin chrome blade bumpers + vertical rubber fangs!
        fz = nose_z - 0.12
        # Full-width bright chrome egg-crate mesh grille + Lada Viking-ship badge
        add_box(bm_t, 0.0, hl - 0.002, fz, width * 0.92, 0.055, 0.195, uv_rect=UV_GRILLE_LADA06)
        for s in (-1, 1):
            # FOUR iconic 3D round chrome-ringed headlights inside the chrome grille!
            add_round_lamp(bm_t, s * (hw * 0.52), hl + 0.012, fz, 0.076, 0.052)
            add_round_lamp(bm_t, s * (hw * 0.74), hl + 0.010, fz, 0.076, 0.052)
            # Rectangular amber/clear parking & turn signals tucked BELOW the grille, ABOVE the chrome bumper!
            add_box(bm_t, s * (hw * 0.68), hl + 0.005, fz - 0.145, 0.16, 0.045, 0.055, uv_rect=UV_AMBER)
            # Iconic vertical black rubber-tipped bumper overriders (fangs!) front & rear
            add_box(bm_t, s * (hw * 0.44), hl + 0.115, ground_z + 0.195, 0.046, 0.075, 0.195, uv_rect=UV_PLASTIC)
            add_box(bm_t, s * (hw * 0.44), hl + 0.095, ground_z + 0.195, 0.052, 0.055, 0.175, uv_rect=UV_CHROME)
            add_box(bm_t, s * (hw * 0.44), -hl - 0.115, ground_z + 0.21, 0.046, 0.075, 0.185, uv_rect=UV_PLASTIC)
            # Classic thin chrome body-side spear molding + chrome-framed VAZ-2106 horizontal tail lamps
            add_box(bm_t, s * (hw + 0.004), 0.0, waist - 0.15, 0.022, length * 0.78, 0.024, uv_rect=UV_CHROME)
            add_box(bm_t, s * hw * 0.64, -hl + 0.005, rear_z - 0.15, 0.34, 0.05, 0.125, uv_rect=UV_TAIL)
        # Thin gleaming Soviet chrome steel blade bumpers on recessed mounts
        add_box(bm_t, 0.0, hl + 0.085, ground_z + 0.185, width * 1.02, 0.095, 0.075, uv_rect=UV_CHROME)
        add_box(bm_t, 0.0, -hl - 0.085, ground_z + 0.20, width * 1.02, 0.095, 0.075, uv_rect=UV_CHROME)
        add_box(bm_t, 0.0, hl + 0.03, ground_z + 0.09, 0.46, 0.02, 0.10, uv_rect=plate_uv)
        add_box(bm_t, 0.0, -hl - 0.025, rear_z - 0.15, 0.46, 0.02, 0.10, uv_rect=plate_uv)
        add_cylinder(bm_t, -hw * 0.50, -hl - 0.06, ground_z + 0.065, 0.024, 0.024, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=UV_CHROME)

    elif kind == "niva":
        # Photo 5: 1987 Lada Niva VAZ-2121 4x4 — recessed black grille + 2 round lamps, SIGNATURE top-of-fender eyebrow blinkers, aluminum tube bumpers, mudflaps!
        fz = nose_z - 0.165
        # Recessed matte-black full-width front grille + Lada crest
        add_box(bm_t, 0.0, hl - 0.015, fz, width * 0.88, 0.055, 0.20, uv_rect=UV_GRILLE_NIVA)
        for s in (-1, 1):
            # TWO large round recessed headlights with tiny Soviet headlamp wipers!
            add_round_lamp(bm_t, s * (hw * 0.68), hl + 0.005, fz, 0.095, 0.055)
            add_box(bm_t, s * (hw * 0.58), hl + 0.032, fz - 0.055, 0.13, 0.014, 0.014, rot_y=s * 0.22, uv_rect=UV_PLASTIC)
            # ICONIC LADA NIVA SIGNATURE: rectangular amber/white eyebrow blinkers perched ON TOP of front fenders!
            add_box(bm_t, s * (hw * 0.72), hl - 0.05, nose_z + 0.018, 0.175, 0.095, 0.065, uv_rect=UV_PLASTIC)
            add_box(bm_t, s * (hw * 0.72), hl - 0.002, nose_z + 0.018, 0.155, 0.022, 0.048, uv_rect=UV_AMBER)
            # Side amber fender repeater + black lower rocker sill strip + C-pillar extractor louver vents
            add_box(bm_t, s * (hw + 0.005), wb_f + 0.22, nose_z - 0.06, 0.022, 0.085, 0.036, uv_rect=UV_AMBER)
            add_box(bm_t, s * (hw + 0.004), 0.0, ground_z + 0.06, 0.032, length * 0.54, 0.10, uv_rect=UV_PLASTIC)
            add_box(bm_t, s * (cab_wt * 0.94), roof_back + 0.09, waist + 0.24, 0.036, 0.12, 0.22, uv_rect=UV_PLASTIC)
            # Rugged black rubber 4x4 mudflaps hanging cleanly behind front & rear tires!
            for wy in (wb_f, wb_r):
                add_box(bm_t, s * (hw - 0.10), wy - wheel_r - 0.04, ground_z + 0.01, 0.22, 0.025, 0.24, uv_rect=UV_PLASTIC)
            # High-mounted rectangular Niva rear tail lamps
            add_box(bm_t, s * hw * 0.66, -hl + 0.005, waist - 0.06, 0.28, 0.055, 0.145, uv_rect=UV_TAIL)
        # Protruding brushed-aluminum tube steel bumpers with chunky matte-black plastic end-caps!
        for b_y, b_z in ((hl + 0.095, ground_z + 0.175), (-hl - 0.095, ground_z + 0.20)):
            add_box(bm_t, 0.0, b_y, b_z, width * 0.80, 0.095, 0.082, uv_rect=UV_SACCO)
            for s in (-1, 1):
                add_box(bm_t, s * hw * 0.90, b_y - math.copysign(0.03, b_y), b_z, 0.17, 0.145, 0.088, uv_rect=UV_PLASTIC)
                add_box(bm_t, s * hw * 0.52, b_y - math.copysign(0.06, b_y), b_z, 0.055, 0.12, 0.048, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, hl + 0.145, ground_z + 0.165, 0.46, 0.02, 0.10, uv_rect=plate_uv)
        add_box(bm_t, 0.0, -hl - 0.025, waist - 0.06, 0.46, 0.02, 0.10, uv_rect=plate_uv)
        add_cylinder(bm_t, -hw * 0.46, -hl - 0.05, ground_z + 0.09, 0.026, 0.026, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=UV_CHROME)

    else:  # "audi100"
        # Photo 6: 1989 Audi 100 C3 ("Silkė") — sleek aero wedge, flush 4-ring slatted grille, flush rectangular lamps + amber corners, thick black body rub-strip, full-width red rear tail bar!
        fz = nose_z - 0.12
        add_box(bm_t, 0.0, hl - 0.002, fz, width * 0.48, 0.06, 0.165, uv_rect=UV_GRILLE_AUDI)
        for s in (-1, 1):
            add_box(bm_t, s * hw * 0.65, hl - 0.005, fz, 0.30, 0.065, 0.165, uv_rect=UV_HEAD_RECT)
            add_box(bm_t, s * (hw * 0.88), hl - 0.042, fz, 0.105, 0.135, 0.16, uv_rect=UV_AMBER)
            add_box(bm_t, s * (hw * 0.58), hl + 0.002, ground_z + 0.105, 0.16, 0.04, 0.068, uv_rect=UV_FOG)
            # Signature wide black rubber protective body molding strip running full flank (Photo 6!)
            add_box(bm_t, s * (hw + 0.004), 0.0, waist - 0.29, 0.032, length * 0.64, 0.072, uv_rect=UV_PLASTIC)
            # Flush wrap-around rear tail lamps
            add_box(bm_t, s * hw * 0.66, -hl + 0.005, rear_z - 0.135, 0.40, 0.055, 0.165, uv_rect=UV_TAIL)
        # Signature Audi 100 C3 full-width red center reflector bar across trunk lid!
        add_box(bm_t, 0.0, -hl + 0.002, rear_z - 0.135, width * 0.50, 0.05, 0.155, uv_rect=UV_TAIL_BAR)
        # Integrated aero front & rear bumpers with black impact strip
        add_box(bm_t, 0.0, hl + 0.035, ground_z + 0.21, width * 0.99, 0.15, 0.12, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, -hl - 0.035, ground_z + 0.22, width * 0.99, 0.15, 0.125, uv_rect=UV_PLASTIC)
        add_box(bm_t, 0.0, hl + 0.115, ground_z + 0.145, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_box(bm_t, 0.0, -hl - 0.02, ground_z + 0.34, 0.48, 0.02, 0.105, uv_rect=plate_uv)
        add_cylinder(bm_t, -hw * 0.52, -hl - 0.04, ground_z + 0.075, 0.028, 0.028, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=UV_CHROME)

    # -----------------------------------------------------------------------
    # 4. Conforming, Realistic Multi-Layer 3D Winter Snow Coverage!
    #    Hugs the exact roof crown, sloped hood, inclined windshield/rear glass, trunk deck, bumpers & mirrors!
    # -----------------------------------------------------------------------
    wind_skew = 0.45 if (seed % 2 == 0) else -0.45

    # 4A. Thick sculpted snow blanket conforming across the entire roof & overhanging rain gutters
    add_sloped_snow_blanket(
        bm_s,
        cab_wt * 0.96, cab_wt * 0.95,
        roof_back - 0.04, roof_z + 0.012,
        ws_top + 0.04, roof_z + 0.008,
        thick_back=0.165 * snow_lvl,
        thick_front=0.155 * snow_lvl,
        crown=0.036,
        nx=8, ny=10,
        seed=seed + 1,
        skirt_drop=0.048,
        wind_skew=wind_skew,
    )

    # 4B. Conforming sloped hood snow blanket (thickest sheltered by windshield cowl, tapering gently toward front grille!)
    add_sloped_snow_blanket(
        bm_s,
        hw * 0.90, hw * 0.84,
        ws_foot + 0.01, hood_z + 0.005,
        hl - 0.09, nose_z + 0.010,
        thick_back=0.145 * snow_lvl,
        thick_front=0.068 * snow_lvl,
        crown=0.025,
        nx=8, ny=8,
        seed=seed + 2,
        skirt_drop=0.032,
        wind_skew=wind_skew,
    )

    # 4C. Realistic snow drift wedged softly into windshield wiper cowl + feathering onto lower windshield glass
    ws_mid_f = 0.26 if snow_lvl > 0.95 else 0.20
    ws_y_mid = ws_foot + (ws_top - ws_foot) * ws_mid_f
    ws_z_mid = waist + 0.01 + (roof_z - 0.045 - (waist + 0.01)) * ws_mid_f
    add_sloped_snow_blanket(
        bm_s,
        cab_wt * 0.84, cab_wb * 0.86,
        ws_y_mid, ws_z_mid,
        ws_foot + 0.03, waist + 0.012,
        thick_back=0.012 * snow_lvl,
        thick_front=0.092 * snow_lvl,
        crown=0.018,
        nx=7, ny=5,
        seed=seed + 3,
        skirt_drop=0.018,
        wind_skew=wind_skew,
    )

    # 4D. Conforming rear-window lower snow drift (feathering smoothly onto sloped rear glass)
    rw_mid_f = 0.32 if snow_lvl > 0.9 else 0.22
    rw_y_mid = rear_foot + (roof_back - rear_foot) * rw_mid_f
    rw_z_mid = waist + 0.01 + (roof_z - 0.045 - (waist + 0.01)) * rw_mid_f
    add_sloped_snow_blanket(
        bm_s,
        cab_wb * 0.84, cab_wt * 0.82,
        rear_foot - 0.02, waist + 0.012,
        rw_y_mid, rw_z_mid,
        thick_back=0.088 * snow_lvl,
        thick_front=0.012 * snow_lvl,
        crown=0.018,
        nx=7, ny=5,
        seed=seed + 4,
        skirt_drop=0.018,
        wind_skew=-wind_skew,
    )

    # 4E. Conforming Trunk Deck Snow Cushion (on all 5 sedans — Audi 80, BMW E32, Mercedes W124, Lada 2106, Audi 100!)
    trunk_len = rear_foot - (-hl + 0.06)
    if trunk_len > 0.25:
        add_sloped_snow_blanket(
            bm_s,
            hw * 0.86, hw * 0.89,
            -hl + 0.06, rear_z + 0.005,
            rear_foot + 0.02, waist + 0.005,
            thick_back=0.088 * snow_lvl,
            thick_front=0.145 * snow_lvl,
            crown=0.024,
            nx=7, ny=6,
            seed=seed + 5,
            skirt_drop=0.035,
            wind_skew=-wind_skew,
        )

    # 4F. Crisp little snow shelves resting ON TOP of protruding 1980s front & rear bumpers + side mirrors!
    fb_y = hl + (0.095 if kind in ("lada06", "niva") else 0.045)
    fb_z = ground_z + (0.22 if kind in ("lada06", "niva") else 0.265)
    add_sloped_snow_blanket(
        bm_s,
        hw * 0.82, hw * 0.80,
        fb_y - 0.055, fb_z,
        fb_y + 0.045, fb_z - 0.005,
        thick_back=0.048 * snow_lvl,
        thick_front=0.032 * snow_lvl,
        crown=0.008,
        nx=5, ny=3,
        seed=seed + 6,
        skirt_drop=0.016,
    )
    rb_y = -hl - (0.095 if kind in ("lada06", "niva") else 0.045)
    rb_z = ground_z + (0.24 if kind in ("lada06", "niva") else 0.275)
    add_sloped_snow_blanket(
        bm_s,
        hw * 0.80, hw * 0.82,
        rb_y - 0.045, rb_z - 0.005,
        rb_y + 0.055, rb_z,
        thick_back=0.032 * snow_lvl,
        thick_front=0.048 * snow_lvl,
        crown=0.008,
        nx=5, ny=3,
        seed=seed + 7,
        skirt_drop=0.016,
    )
    # Tiny snow tufts perched on top of wing mirrors
    for s in (-1, 1):
        if kind == "lada06" and s > 0:
            continue
        mx = s * (hw + 0.105)
        add_sloped_snow_blanket(
            bm_s,
            0.058, 0.058,
            ws_foot - 0.28, waist + 0.132,
            ws_foot - 0.20, waist + 0.132,
            thick_back=0.028 * snow_lvl,
            thick_front=0.028 * snow_lvl,
            crown=0.005,
            nx=2, ny=2,
            seed=seed + 10 + s,
            skirt_drop=0.008,
            cx=mx,
        )

    finalize_mesh(f"{name}_Body", bm_b, [mat_paint])
    finalize_mesh(f"{name}_Trim", bm_t, [mat_trim])
    finalize_mesh(f"{name}_Glass", bm_g, [mat_glass])
    finalize_mesh(f"{name}_Snow", bm_s, [mat_snow])


def main() -> None:
    reset_scene()
    mat_paint = make_pbr_material(
        "CarPaint",
        base_color=(0.86, 0.86, 0.86, 1.0),
        roughness_val=0.28,
        metallic_val=0.38,
    )
    mat_trim = make_pbr_material(
        "CarTrim",
        albedo="car_trim_albedo.png",
        rough="car_trim_rough.png",
        normal="car_trim_normal.png",
        emissive="car_trim_emissive.png",
        roughness_val=0.40,
        metallic_val=0.28,
        emission_strength=0.0,
    )
    mat_glass = make_pbr_material(
        "CarGlass",
        albedo="car_trim_albedo.png",
        rough="car_trim_rough.png",
        roughness_val=0.18,
        metallic_val=0.15,
    )
    mat_snow = make_snow_material("CarSnow")

    # 6 Authentic 1980s–1990s European & Post-Soviet Legends (proportional metre dimensions!)
    variants = [
        # 1. 1984 Audi 80 B2 (Photo 1 — crisp wedge sedan, light-to-medium snow dusting)
        dict(
            name="CarAudi80", kind="audi80", wheel_style="audi80", plate_idx=0, seed=11,
            length=4.40, width=1.69, ground_z=0.19, waist=0.83, hood_z=0.81, nose_z=0.73, rear_z=0.85, roof_z=1.36,
            ws_foot=0.78, ws_top=0.26, roof_back=-0.94, rear_foot=-1.46, wheel_r=0.30, tire_w=0.20, wb_f=1.27, wb_r=-1.27,
            boxiness=0.86, crown=0.022, tumble=0.055, snow_lvl=0.86,
        ),
        # 2. 1990 BMW 7-Series E32 / E34 (Photo 2 — long sleek German executive sedan, medium snow blanket)
        dict(
            name="CarBMWE32", kind="bmw", wheel_style="bmw", plate_idx=1, seed=22,
            length=4.84, width=1.82, ground_z=0.18, waist=0.84, hood_z=0.82, nose_z=0.74, rear_z=0.87, roof_z=1.40,
            ws_foot=0.86, ws_top=0.26, roof_back=-1.04, rear_foot=-1.62, wheel_r=0.315, tire_w=0.22, wb_f=1.42, wb_r=-1.40,
            boxiness=0.80, crown=0.026, tumble=0.062, snow_lvl=1.02,
        ),
        # 3. 1991 Mercedes-Benz W124 (Photo 3 — stately 3-box executive Benz with Sacco panels & hood star)
        dict(
            name="CarMercW124", kind="merc", wheel_style="merc", plate_idx=2, seed=33,
            length=4.74, width=1.74, ground_z=0.19, waist=0.86, hood_z=0.84, nose_z=0.77, rear_z=0.88, roof_z=1.43,
            ws_foot=0.82, ws_top=0.28, roof_back=-0.98, rear_foot=-1.56, wheel_r=0.31, tire_w=0.21, wb_f=1.40, wb_r=-1.40,
            boxiness=0.84, crown=0.024, tumble=0.055, snow_lvl=0.95,
        ),
        # 4. 1985 Lada VAZ-2106 "Žigulys" (Photo 4 — classic Soviet upright sedan, heavily snowed-in overnight!)
        dict(
            name="CarLada2106", kind="lada06", wheel_style="lada06", plate_idx=3, seed=44,
            length=4.18, width=1.62, ground_z=0.20, waist=0.84, hood_z=0.82, nose_z=0.78, rear_z=0.82, roof_z=1.43,
            ws_foot=0.68, ws_top=0.32, roof_back=-0.88, rear_foot=-1.32, wheel_r=0.295, tire_w=0.185, wb_f=1.22, wb_r=-1.20,
            boxiness=0.92, crown=0.020, tumble=0.042, snow_lvl=1.18,
        ),
        # 5. 1987 Lada Niva VAZ-2121 4x4 (Photo 5 — tall rugged boxy Soviet 3-door 4x4 with eyebrow blinkers!)
        dict(
            name="CarLadaNiva", kind="niva", wheel_style="niva", plate_idx=0, seed=55,
            length=3.76, width=1.68, ground_z=0.26, waist=0.98, hood_z=0.96, nose_z=0.92, rear_z=0.96, roof_z=1.63,
            ws_foot=0.56, ws_top=0.24, roof_back=-1.24, rear_foot=-1.72, wheel_r=0.345, tire_w=0.21, wb_f=1.10, wb_r=-1.10,
            boxiness=0.90, crown=0.022, tumble=0.045, snow_lvl=0.92,
        ),
        # 6. 1989 Audi 100 C3 "Silkė" (Photo 6 — sleek long-wheelbase aero sedan, heavy winter snow cap!)
        dict(
            name="CarAudi100", kind="audi100", wheel_style="audi100", plate_idx=1, seed=66,
            length=4.78, width=1.80, ground_z=0.19, waist=0.85, hood_z=0.82, nose_z=0.72, rear_z=0.87, roof_z=1.41,
            ws_foot=0.88, ws_top=0.24, roof_back=-1.04, rear_foot=-1.68, wheel_r=0.31, tire_w=0.21, wb_f=1.36, wb_r=-1.34,
            boxiness=0.76, crown=0.028, tumble=0.068, snow_lvl=1.12,
        ),
    ]

    for spec in variants:
        build_vintage_car(spec["name"], spec, mat_paint, mat_trim, mat_glass, mat_snow)

    export_glb("cars.glb")


if __name__ == "__main__":
    main()
