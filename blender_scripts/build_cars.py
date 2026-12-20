#!/usr/bin/env python3
"""Generate 6 high-detail sculpted European winter parked cars in Blender 5.3.1.

Exports public/assets/cars.glb (Draco + WebP).
Car nose faces Blender +Y -> Three.js -Z. Ground sits at Z = 0.
Each variant exports 3 clean instanced meshes:
  <Name>_Body  (sculpted curved bodywork with flared wheel arches & roof crown; tintable per instance)
  <Name>_Trim  (curved frosted/scraped glass, 3D spoked alloy wheels, recessed wheel wells, lights, grilles, wipers, LT plates, mirrors, exhaust)
  <Name>_Snow  (smooth high-resolution sculpted snow blankets resting on roof, hood, cowl, trunk & mirrors)
"""

from __future__ import annotations

import math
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
    add_snow_pillow,
    export_glb,
    finalize_mesh,
    make_pbr_material,
    make_snow_material,
    pil_uv,
    reset_scene,
)


def car_body_ring(
    y: float,
    half_w: float,
    z_bot: float,
    z_top: float,
    wb_f: float,
    wb_r: float,
    wheel_r: float,
    taper: float = 0.09,
    crown: float = 0.042,
    n: int = 24,
) -> list[tuple[float, float, float]]:
    """Smooth automotive cross-section ring with sculpted tumblehome, hood/deck crown & clean gentle fender flares."""
    fender_flare = 0.0
    arch_r = wheel_r + 0.14
    for wy in (wb_f, wb_r):
        dy = abs(y - wy)
        if dy < arch_r:
            u = 0.5 * (1.0 + math.cos((dy / arch_r) * math.pi))
            fender_flare = max(fender_flare, u * 0.028)

    pts: list[tuple[float, float, float]] = []
    for i in range(n):
        a = ((i + 0.5) / n) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        rx = math.copysign(abs(ca) ** 0.44, ca)
        ry = math.copysign(abs(sa) ** 0.50, sa)
        t = 0.5 + 0.5 * ry
        swell = 0.032 * math.sin(t * math.pi) + fender_flare * math.sin(t * math.pi)
        w_here = half_w * (1.0 - taper * (t ** 1.45) + swell)
        x = w_here * rx
        top_curve = crown * (1.0 - rx * rx) * (t ** 2.0)
        z = z_bot + (z_top - z_bot) * t + top_curve
        pts.append((x, y, z))
    return pts


def greenhouse_ring(
    y: float,
    half_w: float,
    z_bot: float,
    z_top: float,
    crown: float = 0.055,
    n: int = 18,
) -> list[tuple[float, float, float]]:
    """Curved automotive cabin/roof cross-section ring with tumblehome & arched roof crown."""
    pts: list[tuple[float, float, float]] = []
    for i in range(n):
        a = ((i + 0.5) / n) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        rx = math.copysign(abs(ca) ** 0.48, ca)
        ry = math.copysign(abs(sa) ** 0.55, sa)
        t = 0.5 + 0.5 * ry
        x = half_w * (1.0 - 0.14 * t) * rx
        z = z_bot + (z_top - z_bot) * t + crown * (1.0 - rx * rx) * t
        pts.append((x, y, z))
    return pts


def add_3d_wheel(
    bm_t: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    side: int,
    wheel_r: float,
    tire_w: float,
    uv_plastic: tuple[float, float, float, float],
    uv_wheel: tuple[float, float, float, float],
) -> None:
    """Build a realistic 3D tire with chamfered tread shoulders, recessed dark wheel well, and 3D 5-spoke rim!"""
    # Deep dark recessed wheel-arch housing + curved dark plastic fender lip framing the tire cleanly!
    add_cylinder(
        bm_t,
        cx - side * 0.04,
        cy,
        cz + 0.02,
        wheel_r + 0.068,
        wheel_r + 0.068,
        tire_w + 0.07,
        segments=20,
        rot_y=math.pi / 2,
        uv_rect=uv_plastic,
    )
    # Main rounded tread band (24 segments) + tapered outer/inner rubber sidewalls
    add_cylinder(bm_t, cx, cy, cz, wheel_r, wheel_r, tire_w * 0.72, segments=24, rot_y=math.pi / 2, uv_rect=uv_plastic)
    add_cylinder(
        bm_t,
        cx + side * (tire_w * 0.42),
        cy,
        cz,
        wheel_r * 0.94 if side > 0 else wheel_r,
        wheel_r if side > 0 else wheel_r * 0.94,
        tire_w * 0.14,
        segments=24,
        rot_y=math.pi / 2,
        uv_rect=uv_plastic,
    )
    add_cylinder(
        bm_t,
        cx - side * (tire_w * 0.42),
        cy,
        cz,
        wheel_r if side > 0 else wheel_r * 0.94,
        wheel_r * 0.94 if side > 0 else wheel_r,
        tire_w * 0.14,
        segments=24,
        rot_y=math.pi / 2,
        uv_rect=uv_plastic,
    )
    # Recessed metallic brake backing / rim barrel + outer alloy face + 3D 5-spoke ribs + center hub!
    rim_r = wheel_r * 0.64
    face_x = cx + side * (tire_w * 0.49)
    add_cylinder(bm_t, face_x - side * 0.02, cy, cz, rim_r, rim_r, 0.035, segments=20, rot_y=math.pi / 2, uv_rect=uv_wheel)
    add_cylinder(bm_t, face_x + side * 0.004, cy, cz, rim_r * 0.24, rim_r * 0.20, 0.03, segments=12, rot_y=math.pi / 2, uv_rect=uv_wheel)
    # 5 sculpted 3D alloy spokes radiating from hub to rim lip
    for k in range(5):
        ang = (k / 5.0) * math.pi * 2.0 + 0.25
        sy = cy + math.cos(ang) * rim_r * 0.50
        sz = cz + math.sin(ang) * rim_r * 0.50
        add_box(bm_t, face_x - side * 0.002, sy, sz, 0.022, rim_r * 0.78, 0.044, rot_x=ang, uv_rect=uv_wheel)


def build_car(
    name: str,
    spec: dict,
    mat_paint: bpy.types.Material,
    mat_trim: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    bm_b = bmesh.new()
    bm_t = bmesh.new()
    bm_s = bmesh.new()

    length = spec["length"]
    width = spec["width"]
    hw = width * 0.5
    waist = spec["waist"]
    hood_z = spec["hood_z"]
    roof_z = spec["roof_z"]
    ws_foot = spec["ws_foot"]
    ws_top = spec["ws_top"]
    roof_back = spec["roof_back"]
    rear_foot = spec["rear_foot"]
    wheel_r = spec["wheel_r"]
    wb_f = spec["wb_f"]
    wb_r = spec["wb_r"]
    ground_z = spec["ground_z"]
    seed = spec["seed"]
    is_suv = spec.get("suv", False)
    is_van = spec.get("van", False)
    hl = length * 0.5

    # UVs in car_trim_*.png (1024x512)
    uv_ws = pil_uv(6, 6, 506, 250, 1024, 512)
    uv_side_g = pil_uv(518, 6, 1018, 250, 1024, 512)
    uv_wheel = pil_uv(8, 264, 248, 504, 1024, 512)
    uv_plate = pil_uv(266, 264, 502, 316, 1024, 512) if (seed % 2 == 0) else pil_uv(266, 324, 502, 376, 1024, 512)
    uv_grille = pil_uv(260, 388, 508, 508, 1024, 512)
    uv_head = pil_uv(516, 260, 764, 380, 1024, 512)
    uv_tail = pil_uv(516, 388, 764, 508, 1024, 512)
    uv_plastic = pil_uv(776, 264, 1016, 504, 1024, 512)

    # 1. Multi-station (15 rings x 24 pts) smooth curved lower car body with real wheel-arch flares!
    rear_z = waist - 0.02 if not is_van else waist + 0.06
    stations = [
        (-hl, hw * 0.80, ground_z + 0.16, rear_z - 0.14, 0.14, 0.025),
        (-hl + 0.09, hw * 0.91, ground_z + 0.08, rear_z - 0.04, 0.12, 0.035),
        (-hl + 0.24, hw * 0.97, ground_z + 0.03, rear_z + 0.01, 0.10, 0.042),
        (wb_r - 0.24, hw * 0.99, ground_z, waist + 0.02, 0.09, 0.042),
        (wb_r, hw * 1.01, ground_z, waist + 0.03, 0.09, 0.042),
        (wb_r + 0.26, hw * 0.99, ground_z, waist + 0.02, 0.08, 0.040),
        (0.0, hw * 1.00, ground_z, waist + 0.02, 0.08, 0.040),
        (ws_foot - 0.15, hw * 0.99, ground_z, waist + 0.01, 0.08, 0.040),
        (ws_foot + 0.05, hw * 0.99, ground_z, hood_z + 0.03, 0.09, 0.048),
        (wb_f - 0.20, hw * 0.99, ground_z, hood_z + 0.01, 0.09, 0.050),
        (wb_f, hw * 1.01, ground_z, hood_z - 0.01, 0.10, 0.048),
        (wb_f + 0.24, hw * 0.97, ground_z + 0.02, hood_z - 0.05, 0.10, 0.042),
        (hl - 0.28, hw * 0.94, ground_z + 0.05, hood_z - 0.11, 0.11, 0.036),
        (hl - 0.10, hw * 0.87, ground_z + 0.09, hood_z - 0.18, 0.13, 0.028),
        (hl, hw * 0.78, ground_z + 0.17, hood_z - 0.25, 0.15, 0.020),
    ]
    # Keep station Y strictly sorted from rear (-hl) to front (+hl)
    stations.sort(key=lambda s: s[0])
    body_rings = [
        car_body_ring(y, w, zb, zt, wb_f, wb_r, wheel_r, taper, crown, 24)
        for (y, w, zb, zt, taper, crown) in stations
    ]
    add_loft(bm_b, body_rings, smooth=True)

    # 2. Curved sculpted cabin greenhouse + arched painted roof crown (wide proportional roof for vans & SUVs!)
    cabin_w_bot = hw * (0.93 if is_van else 0.90 if is_suv else 0.88)
    cabin_w_top = hw * (0.85 if is_van else 0.80 if is_suv else 0.74)
    roof_rings = [
        greenhouse_ring(roof_back - 0.05, cabin_w_top * 0.92, roof_z - 0.06, roof_z - 0.01, 0.045, 16),
        greenhouse_ring(roof_back + 0.16, cabin_w_top * 0.99, roof_z - 0.07, roof_z + 0.02, 0.062, 16),
        greenhouse_ring((roof_back + ws_top) * 0.5, cabin_w_top * 1.01, roof_z - 0.07, roof_z + 0.03, 0.068, 16),
        greenhouse_ring(ws_top - 0.16, cabin_w_top * 0.99, roof_z - 0.07, roof_z + 0.02, 0.060, 16),
        greenhouse_ring(ws_top + 0.04, cabin_w_top * 0.92, roof_z - 0.06, roof_z - 0.01, 0.042, 16),
    ]
    add_loft(bm_b, roof_rings, smooth=True)

    # Recessed dark frosted glass greenhouse core
    glass_rings = [
        greenhouse_ring(rear_foot + 0.03, cabin_w_bot * 0.96, waist - 0.04, waist + 0.04, 0.03, 16),
        greenhouse_ring(roof_back + 0.02, cabin_w_top * 0.95, waist - 0.04, roof_z - 0.035, 0.04, 16),
        greenhouse_ring((roof_back + ws_top) * 0.5, cabin_w_top * 0.96, waist - 0.04, roof_z - 0.03, 0.045, 16),
        greenhouse_ring(ws_top - 0.02, cabin_w_top * 0.95, waist - 0.04, roof_z - 0.035, 0.04, 16),
        greenhouse_ring(ws_foot - 0.03, cabin_w_bot * 0.96, waist - 0.04, waist + 0.04, 0.03, 16),
    ]
    add_loft(bm_t, glass_rings, smooth=True, uv_rect=uv_side_g)

    # Curved 3-panel wrap-around Frosted / Partially-Scraped Front Windshield!
    wb0, wt0 = cabin_w_bot * 0.85, cabin_w_top * 0.87
    for k in range(3):
        u0, u1 = k / 3.0, (k + 1) / 3.0
        t0, t1 = -1.0 + 2.0 * u0, -1.0 + 2.0 * u1
        bow0, bow1 = 0.045 * (1.0 - t0 * t0), 0.045 * (1.0 - t1 * t1)
        u_sub = (
            uv_ws[0] + (uv_ws[2] - uv_ws[0]) * u0,
            uv_ws[1],
            uv_ws[0] + (uv_ws[2] - uv_ws[0]) * u1,
            uv_ws[3],
        )
        add_quad(
            bm_t,
            (wb0 * t0, ws_foot + 0.005 + bow0, waist + 0.03),
            (wb0 * t1, ws_foot + 0.005 + bow1, waist + 0.03),
            (wt0 * t1, ws_top + 0.015 + bow1 * 0.8, roof_z - 0.035),
            (wt0 * t0, ws_top + 0.015 + bow0 * 0.8, roof_z - 0.035),
            uv_rect=u_sub,
        )
    # Curved Rear Glass
    add_quad(
        bm_t,
        (cabin_w_bot * 0.81, rear_foot - 0.015, waist + 0.03),
        (-cabin_w_bot * 0.81, rear_foot - 0.015, waist + 0.03),
        (-cabin_w_top * 0.85, roof_back - 0.015, roof_z - 0.035),
        (cabin_w_top * 0.85, roof_back - 0.015, roof_z - 0.035),
        uv_rect=uv_side_g,
    )

    # Painted A / B / C (and D) pillars + rubber side-window sills + aerodynamic mirrors + handles + lights + 3D wheels!
    mid_y = (ws_top + roof_back) * 0.5 - 0.04
    for s in (-1, 1):
        def add_pillar(y0: float, y1: float, thick_y: float, to_trim: bool = False) -> None:
            p0 = Vector((s * cabin_w_bot * 0.85, y0, waist + 0.02))
            p1 = Vector((s * cabin_w_top * 0.85, y1, roof_z - 0.085))
            mid = (p0 + p1) * 0.5
            diff = p1 - p0
            q = Vector((0.0, 0.0, 1.0)).rotation_difference(diff.normalized())
            e = q.to_euler()
            add_box(bm_t if to_trim else bm_b, mid.x, mid.y, mid.z, 0.048, thick_y * 0.78, diff.length * 0.90, rot_x=e.x, rot_y=e.y, rot_z=e.z, uv_rect=uv_plastic if to_trim else (0, 0, 1, 1))

        add_pillar(ws_foot - 0.03, ws_top - 0.02, 0.075)
        add_pillar(mid_y, mid_y, 0.095, to_trim=True)  # Blacked-out modern B-pillar trim
        add_pillar(rear_foot + 0.14, roof_back + 0.08, 0.21 if not is_van else 0.27)
        if is_suv or is_van or name == "CarWagon":
            # Sculpted roof rails on wagons, SUVs & vans
            add_box(bm_t, s * cabin_w_top * 0.82, (ws_top + roof_back) * 0.5, roof_z + 0.065, 0.038, (ws_top - roof_back) * 0.82, 0.034, uv_rect=uv_plastic)
            for ry_post in (ws_top - 0.22, roof_back + 0.22):
                add_box(bm_t, s * cabin_w_top * 0.82, ry_post, roof_z + 0.03, 0.038, 0.08, 0.055, uv_rect=uv_plastic)

        # Aerodynamic side mirrors on angled stalks + painted cap + snow dust
        add_box(bm_t, s * (hw + 0.03), ws_foot - 0.26, waist + 0.06, 0.10, 0.045, 0.045, rot_y=-s * 0.28, uv_rect=uv_plastic)
        add_box(bm_b, s * (hw + 0.11), ws_foot - 0.26, waist + 0.10, 0.15, 0.095, 0.095, rot_z=-s * 0.18)
        add_box(bm_t, s * (hw + 0.11), ws_foot - 0.30, waist + 0.10, 0.13, 0.02, 0.08, rot_z=-s * 0.18, uv_rect=uv_side_g)

        # Flush door handles + body side molding strip + side indicator repeaters
        for hy_off in (mid_y + 0.26, max(rear_foot + 0.45, mid_y - 0.62)):
            add_box(bm_t, s * (hw - 0.005), hy_off, waist - 0.09, 0.042, 0.15, 0.034, uv_rect=uv_plastic)
        add_box(bm_t, s * (hw - 0.006), 0.0, waist - 0.32, 0.028, length * 0.44, 0.042, uv_rect=uv_plastic)

        # Sculpted flush wrap-around headlights, lower fog lamps & multi-segment taillights (integrated cleanly into curved nose/tail!)
        add_box(bm_t, s * hw * 0.62, hl - 0.14, hood_z - 0.17, 0.34, 0.12, 0.13, rot_z=-s * 0.24, uv_rect=uv_head)
        add_box(bm_t, s * hw * 0.60, hl - 0.08, ground_z + 0.15, 0.15, 0.07, 0.06, rot_z=-s * 0.20, uv_rect=uv_head)
        add_box(bm_t, s * hw * 0.66, -hl + 0.12, rear_z - 0.15, 0.36, 0.11, 0.16, rot_z=s * 0.18, uv_rect=uv_tail)

        # 4 Realistic 3D Wheels tucked cleanly flush with fender face + 3D 5-spoke alloy rims!
        for wy in (wb_f, wb_r):
            add_3d_wheel(bm_t, s * (hw - 0.08), wy, wheel_r, s, wheel_r, 0.22, uv_plastic, uv_wheel)

    # Flush lower bumper trim skirt (body nose itself forms the smooth curved bumper — no protruding rectangular shelf!)
    add_box(bm_t, 0.0, hl - 0.06, ground_z + 0.09, width * 0.76, 0.12, 0.08, uv_rect=uv_plastic)
    add_box(bm_t, 0.0, -hl + 0.06, ground_z + 0.10, width * 0.78, 0.12, 0.09, uv_rect=uv_plastic)
    # Recessed radiator grille & lower air intake tucked into curved nose
    add_box(bm_t, 0.0, hl - 0.09, hood_z - 0.17, width * 0.40, 0.08, 0.13, uv_rect=uv_grille)
    add_box(bm_t, 0.0, hl - 0.03, ground_z + 0.13, width * 0.44, 0.06, 0.07, uv_rect=uv_grille)
    # Exhaust tailpipe under rear-left bumper
    add_cylinder(bm_t, -hw * 0.52, -hl + 0.02, ground_z + 0.06, 0.030, 0.030, 0.18, segments=10, rot_x=math.pi / 2, uv_rect=uv_wheel)
    # Front & rear LT EU license plates sitting flush against nose & tailgate
    add_box(bm_t, 0.0, hl + 0.008, ground_z + 0.20, 0.50, 0.02, 0.11, uv_rect=uv_plate)
    add_box(bm_t, 0.0, -hl - 0.008, ground_z + 0.34, 0.50, 0.02, 0.11, uv_rect=uv_plate)
    # Detailed windshield wipers
    for wx in (-0.28, 0.22):
        add_box(bm_t, wx, ws_foot - 0.01, waist + 0.055, 0.48, 0.022, 0.022, rot_z=0.14, uv_rect=uv_plastic)

    # 3. High-Resolution Smooth Curved 3D Winter Snow Blankets on Roof, Hood, Windshield Cowl & Trunk!
    roof_len = ws_top - roof_back
    add_snow_pillow(
        bm_s,
        0.0,
        (ws_top + roof_back) * 0.5,
        roof_z + 0.02,
        cabin_w_top * 1.84,
        roof_len + 0.12,
        0.18 if not is_van else 0.21,
        0,
        nx=7,
        ny=8,
        seed=seed + 1,
        skirt_drop=0.05,
    )
    hood_len = (hl - 0.18) - ws_foot
    if hood_len > 0.35:
        add_snow_pillow(
            bm_s,
            0.0,
            ws_foot + hood_len * 0.50,
            hood_z + 0.01,
            width * 0.84,
            hood_len * 0.94,
            0.14,
            0,
            nx=7,
            ny=6,
            seed=seed + 2,
            skirt_drop=0.05,
        )
    # Thick snow drift packed along windshield cowl / wiper base
    add_snow_pillow(
        bm_s,
        0.0,
        ws_foot - 0.05,
        waist + 0.03,
        width * 0.78,
        0.38,
        0.13,
        0,
        nx=6,
        ny=4,
        seed=seed + 3,
        skirt_drop=0.03,
    )
    trunk_len = rear_foot - (-hl + 0.12)
    if trunk_len > 0.28:
        add_snow_pillow(
            bm_s,
            0.0,
            -hl + 0.12 + trunk_len * 0.5,
            rear_z + 0.01,
            width * 0.80,
            trunk_len * 0.94,
            0.15,
            0,
            nx=6,
            ny=5,
            seed=seed + 4,
            skirt_drop=0.05,
        )
    add_snow_pillow(
        bm_s,
        0.0,
        roof_back - 0.08,
        roof_z - 0.04,
        cabin_w_top * 1.62,
        0.36,
        0.11,
        0,
        nx=5,
        ny=3,
        seed=seed + 5,
        skirt_drop=0.04,
    )

    finalize_mesh(f"{name}_Body", bm_b, [mat_paint])
    finalize_mesh(f"{name}_Trim", bm_t, [mat_trim])
    finalize_mesh(f"{name}_Snow", bm_s, [mat_snow])


def main() -> None:
    reset_scene()
    mat_paint = make_pbr_material(
        "CarPaint",
        base_color=(0.86, 0.86, 0.86, 1.0),
        roughness_val=0.28,
        metallic_val=0.42,
    )
    mat_trim = make_pbr_material(
        "CarTrim",
        albedo="car_trim_albedo.png",
        rough="car_trim_rough.png",
        normal="car_trim_normal.png",
        emissive="car_trim_emissive.png",
        roughness_val=0.42,
        metallic_val=0.24,
    )
    mat_snow = make_snow_material("CarSnow")

    variants = [
        dict(name="CarSedan", length=4.68, width=1.82, waist=0.88, hood_z=0.80, roof_z=1.43,
             ws_foot=0.98, ws_top=0.34, roof_back=-0.92, rear_foot=-1.56, wheel_r=0.32, wb_f=1.38, wb_r=-1.36, ground_z=0.21, seed=11),
        dict(name="CarHatch", length=4.20, width=1.79, waist=0.88, hood_z=0.81, roof_z=1.46,
             ws_foot=0.92, ws_top=0.30, roof_back=-1.28, rear_foot=-1.92, wheel_r=0.31, wb_f=1.24, wb_r=-1.26, ground_z=0.21, seed=22),
        dict(name="CarWagon", length=4.76, width=1.84, waist=0.88, hood_z=0.80, roof_z=1.48,
             ws_foot=0.96, ws_top=0.32, roof_back=-1.76, rear_foot=-2.18, wheel_r=0.32, wb_f=1.38, wb_r=-1.40, ground_z=0.21, seed=33),
        dict(name="CarSUV", length=4.54, width=1.88, waist=1.02, hood_z=0.96, roof_z=1.68,
             ws_foot=0.92, ws_top=0.34, roof_back=-1.54, rear_foot=-2.04, wheel_r=0.36, wb_f=1.34, wb_r=-1.34, ground_z=0.27, seed=44, suv=True),
        dict(name="CarOldSedan", length=4.44, width=1.76, waist=0.86, hood_z=0.79, roof_z=1.40,
             ws_foot=0.90, ws_top=0.38, roof_back=-0.88, rear_foot=-1.42, wheel_r=0.30, wb_f=1.28, wb_r=-1.28, ground_z=0.20, seed=55),
        dict(name="CarVan", length=4.50, width=1.86, waist=0.98, hood_z=0.90, roof_z=1.74,
             ws_foot=1.34, ws_top=0.88, roof_back=-1.96, rear_foot=-2.16, wheel_r=0.33, wb_f=1.34, wb_r=-1.34, ground_z=0.23, seed=66, van=True),
    ]

    for spec in variants:
        build_car(spec["name"], spec, mat_paint, mat_trim, mat_snow)

    export_glb("cars.glb")


if __name__ == "__main__":
    main()
