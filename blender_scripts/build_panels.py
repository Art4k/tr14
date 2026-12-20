#!/usr/bin/env python3
"""Generate detailed 5-story and 9-story Soviet concrete panel apartment blocks (1-464LI series).

Exports public/assets/panel_buildings.glb with Draco compression and WebP textures.
Each variant is split into material-grouped meshes for efficient GPU InstancedMesh rendering:
  Panel5A_Concrete, Panel5A_Windows, Panel5A_Balcony, Panel5A_Snow, Panel5A_Metal, Panel5A_Number
  Panel5B_*, Panel9A_*, Panel9B_*
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bmesh
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    add_box,
    add_cylinder,
    add_quad,
    add_snow_pillow,
    export_glb,
    finalize_mesh,
    make_pbr_material,
    make_snow_material,
    pil_uv,
    reset_scene,
)


def make_materials() -> dict[str, bpy.types.Material]:
    concrete = make_pbr_material(
        "PanelConcrete",
        albedo="panel_concrete_albedo.png",
        rough="panel_concrete_rough.png",
        normal="panel_concrete_normal.png",
        roughness_val=0.92,
        normal_strength=1.4,
    )
    windows = make_pbr_material(
        "PanelWindows",
        albedo="panel_windows_albedo.png",
        rough="panel_windows_rough.png",
        normal="panel_windows_normal.png",
        emissive="panel_windows_emissive.png",
        roughness_val=0.35,
        emission_strength=1.55,
        normal_strength=0.9,
    )
    balcony = make_pbr_material(
        "PanelBalcony",
        albedo="panel_balcony_albedo.png",
        rough="panel_balcony_rough.png",
        normal="panel_balcony_normal.png",
        emissive="panel_balcony_emissive.png",
        roughness_val=0.88,
        emission_strength=0.95,
        normal_strength=1.15,
    )
    snow = make_snow_material("PanelSnow")
    metal = make_pbr_material(
        "PanelMetal",
        albedo="urban_props_albedo.png",
        rough="urban_props_rough.png",
        normal="urban_props_normal.png",
        emissive="urban_props_emissive.png",
        roughness_val=0.58,
        metallic_val=0.35,
        emission_strength=2.2,
    )
    numbers = make_pbr_material(
        "PanelNumbers",
        albedo="panel_numbers_albedo.png",
        roughness_val=0.88,
    )
    # Give stairwell columns weathered concrete seams & water staining instead of flat clean untextured color.
    stairwell = make_pbr_material(
        "PanelStairwell",
        albedo="panel_concrete_albedo.png",
        rough="panel_concrete_rough.png",
        normal="panel_concrete_normal.png",
        roughness_val=0.92,
        normal_strength=1.35,
    )
    return {
        "Concrete": concrete,
        "Windows": windows,
        "Balcony": balcony,
        "Snow": snow,
        "Metal": metal,
        "Number": numbers,
        "Stairwell": stairwell,
    }


def window_uv(col: int, row: int) -> tuple[float, float, float, float]:
    # 8x4 grid in panel_windows_*.png (1024x1024)
    c = col % 8
    r = row % 4
    return pil_uv(c * 128 + 2, r * 256 + 2, (c + 1) * 128 - 2, (r + 1) * 256 - 2, 1024, 1024)


def balcony_uv(style: int) -> tuple[float, float, float, float]:
    # 4 columns in panel_balcony_*.png (1024x512): 0=concrete, 1=wood, 2=pvc, 3=rail
    c = style % 4
    return pil_uv(c * 256 + 2, 2, (c + 1) * 256 - 2, 510, 1024, 512)


def number_uv(idx: int) -> tuple[float, float, float, float]:
    # 2x2 grid in panel_numbers_albedo.png (512x512)
    c = idx % 2
    r = (idx // 2) % 2
    return pil_uv(c * 256 + 2, r * 256 + 2, (c + 1) * 256 - 2, (r + 1) * 256 - 2, 512, 512)


def build_panel_variant(
    name: str,
    floors: int,
    width_x: float,
    length_y: float,
    num_idx: int,
    seed: int,
    mats: dict[str, bpy.types.Material],
) -> None:
    rng = random.Random(seed)
    floor_h = 2.82
    plinth_h = 0.92
    roof_z = plinth_h + floors * floor_h
    parapet_h = 0.62
    hw = width_x * 0.5
    hl = length_y * 0.5

    bms = {k: bmesh.new() for k in mats}
    bm_c = bms["Concrete"]
    bm_w = bms["Windows"]
    bm_b = bms["Balcony"]
    bm_s = bms["Snow"]
    bm_m = bms["Metal"]
    bm_n = bms["Number"]
    bm_st = bms["Stairwell"]

    uv_dark_metal = pil_uv(520, 780, 760, 1016, 1024, 1024)
    uv_lamp_lens = pil_uv(520, 520, 760, 760, 1024, 1024)
    uv_white_concrete = pil_uv(12, 780, 500, 1016, 1024, 1024)
    uv_vent_metal = pil_uv(520, 8, 1010, 248, 1024, 1024)

    # 1. Plinth / foundation band (slightly wider recessed concrete base)
    add_box(bm_m, 0.0, 0.0, plinth_h * 0.5, width_x + 0.18, length_y + 0.18, plinth_h, uv_rect=uv_dark_metal)
    # Main concrete structural slab body (tile every 11.2m so each 256px sub-panel ~ 2.8m)
    add_box(bm_c, 0.0, 0.0, plinth_h + (roof_z - plinth_h) * 0.5, width_x, length_y, roof_z - plinth_h, world_tile=(12.0, 11.28))

    # Corner vertical concrete pilasters (giving crisp depth at corners & section joints)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(
                bm_c,
                sx * (hw - 0.12),
                sy * (hl - 0.12),
                plinth_h + (roof_z - plinth_h) * 0.5,
                0.38,
                0.38,
                roof_z - plinth_h + 0.1,
                world_tile=(12.0, 11.28),
            )
    # Mid-section expansion seam pilaster
    add_box(bm_c, 0.0, 0.0, plinth_h + (roof_z - plinth_h) * 0.5, width_x + 0.12, 0.34, roof_z - plinth_h, world_tile=(12.0, 11.28))

    # Parapet walls around flat roof + snow-capped coping
    pt = 0.36
    add_box(bm_c, -hw + pt * 0.5, 0.0, roof_z + parapet_h * 0.5, pt, length_y + 0.1, parapet_h, world_tile=(12.0, 11.28))
    add_box(bm_c, hw - pt * 0.5, 0.0, roof_z + parapet_h * 0.5, pt, length_y + 0.1, parapet_h, world_tile=(12.0, 11.28))
    add_box(bm_c, 0.0, -hl + pt * 0.5, roof_z + parapet_h * 0.5, width_x, pt, parapet_h, world_tile=(12.0, 11.28))
    add_box(bm_c, 0.0, hl - pt * 0.5, roof_z + parapet_h * 0.5, width_x, pt, parapet_h, world_tile=(12.0, 11.28))
    # Dark tar roof deck
    add_box(bm_m, 0.0, 0.0, roof_z + 0.04, width_x - 0.5, length_y - 0.5, 0.08, uv_rect=uv_dark_metal)
    # Sculpted snow blanket + parapet snow caps on roof
    add_snow_pillow(bm_s, 0.0, 0.0, roof_z + 0.08, width_x - 0.7, length_y - 0.7, 0.28, 0, nx=5, ny=8, seed=seed + 10, skirt_drop=0.01)
    add_snow_pillow(bm_s, -hw + pt * 0.5, 0.0, roof_z + parapet_h, pt + 0.14, length_y + 0.14, 0.16, 0, nx=2, ny=8, seed=seed + 11)
    add_snow_pillow(bm_s, hw - pt * 0.5, 0.0, roof_z + parapet_h, pt + 0.14, length_y + 0.14, 0.16, 0, nx=2, ny=8, seed=seed + 12)
    add_snow_pillow(bm_s, 0.0, -hl + pt * 0.5, roof_z + parapet_h, width_x + 0.12, pt + 0.14, 0.16, 0, nx=4, ny=2, seed=seed + 13)
    add_snow_pillow(bm_s, 0.0, hl - pt * 0.5, roof_z + parapet_h, width_x + 0.12, pt + 0.14, 0.16, 0, nx=4, ny=2, seed=seed + 14)

    # 2. Vertical White-Trimmed Stairwell Columns + Entrances (Stogeliai) at y = ±7.2 m on front (-X)
    stair_ys = [-length_y * 0.25, length_y * 0.25]
    for si, sy in enumerate(stair_ys):
        # Distinct weathered off-white concrete stairwell strip (1-464LI Vilnius panel block)
        col_w = 2.65
        add_box(
            bm_st,
            -hw - 0.06,
            sy,
            plinth_h + (roof_z - plinth_h) * 0.5,
            0.16,
            col_w,
            roof_z - plinth_h + parapet_h,
            world_tile=(8.0, 11.28),
        )
        # Side vertical trim ribs framing the stairwell column
        for dsy in (-col_w * 0.48, col_w * 0.48):
            add_box(
                bm_st,
                -hw - 0.14,
                sy + dsy,
                plinth_h + (roof_z - plinth_h) * 0.5,
                0.12,
                0.18,
                roof_z - plinth_h + parapet_h,
                world_tile=(8.0, 11.28),
            )
        # Horizontal stairwell landing windows mapped to row 3 (dark or dim fluorescent green #b8e6c8!)
        for fl in range(1, floors):
            wz = plinth_h + fl * floor_h + 0.25
            # Deep dark reveal frame
            add_box(bm_m, -hw - 0.12, sy, wz, 0.10, 1.48, 0.86, uv_rect=uv_dark_metal)
            # Stairwell window pane (row 3 exclusively so fluorescent green stays in hallways!)
            wcol = (si * 3 + fl * 2 + seed) % 8
            wrow = 3
            add_box(
                bm_w,
                -hw - 0.175,
                sy,
                wz,
                0.03,
                1.36,
                0.72,
                face_uvs={"-x": window_uv(wcol, wrow)},
                uv_rect=window_uv(wcol, wrow),
            )
            # Snow-piled sill under each stairwell window
            add_box(bm_st, -hw - 0.21, sy, wz - 0.44, 0.18, 1.56, 0.08, world_tile=(8.0, 11.28))
            add_snow_pillow(bm_s, -hw - 0.22, sy, wz - 0.40, 0.20, 1.52, 0.09, 0, nx=2, ny=3, seed=seed + fl * 17 + si)

        # Entrance Canopy (Stogelis) + Metal Door + Steps + Wall-Mounted Orange Lamp (Image 2!)
        # Concrete steps & threshold
        add_box(bm_c, -hw - 0.65, sy, 0.12, 1.4, 2.5, 0.24, world_tile=(4.0, 4.0))
        add_box(bm_c, -hw - 1.15, sy, 0.06, 0.6, 2.5, 0.12, world_tile=(4.0, 4.0))
        # Dark recessed metal entrance door + surround + intercom
        add_box(bm_m, -hw - 0.12, sy, 1.24, 0.22, 1.72, 2.28, uv_rect=uv_dark_metal)
        add_box(bm_m, -hw - 0.22, sy + 0.48, 1.24, 0.06, 0.08, 0.38, uv_rect=uv_white_concrete)
        # Canopy roof slab (protrudes 1.65 m out) + side fascia lip
        canopy_z = 2.66
        add_box(bm_c, -hw - 0.85, sy, canopy_z, 1.75, 2.86, 0.22, world_tile=(4.0, 4.0))
        # Thick sculpted snow blanket on entrance canopy (very prominent in Image 2!)
        add_snow_pillow(bm_s, -hw - 0.86, sy, canopy_z + 0.11, 1.82, 2.94, 0.26, 0, nx=3, ny=4, seed=seed + 50 + si)
        # Metal support columns under front corners of canopy
        for py_off in (-1.24, 1.24):
            add_cylinder(bm_m, -hw - 1.58, sy + py_off, canopy_z * 0.5, 0.048, 0.048, canopy_z, segments=8, uv_rect=uv_dark_metal)
            # Side snow drift tucked beside steps
            add_snow_pillow(bm_s, -hw - 0.78, sy + py_off * 1.35, 0.0, 1.35, 0.85, 0.34, 0, nx=3, ny=3, seed=seed + 60 + si * 7)
        # Wall-mounted sodium entrance lamp fixture above canopy (glowing warm amber!)
        lamp_z = 3.22
        add_box(bm_m, -hw - 0.36, sy + 0.78, lamp_z, 0.52, 0.24, 0.14, uv_rect=uv_dark_metal)
        add_box(bm_m, -hw - 0.44, sy + 0.78, lamp_z - 0.07, 0.38, 0.20, 0.06, uv_rect=uv_lamp_lens)

    # 3. Recessed Apartment Windows & Mismatched Balconies (Front -X & Back +X)
    # Define bay Y coordinates along the length_y (8 bays across 28..30 m)
    n_bays = 8
    bay_span = (length_y - 1.4) / n_bays
    bay_ys = [(-hl + 0.7 + (i + 0.5) * bay_span) for i in range(n_bays)]

    # Decide which bay indices are balcony stacks (avoiding stairwell columns on front!)
    # Stairwells sit near bay 1-2 and bay 5-6 on front (-X)
    front_stair_bays = {
        min(range(n_bays), key=lambda i: abs(bay_ys[i] - stair_ys[0])),
        min(range(n_bays), key=lambda i: abs(bay_ys[i] - stair_ys[1])),
    }
    front_balcony_bays = {0, 3, 4, 7} - front_stair_bays
    back_balcony_bays = {1, 2, 5, 6}

    for side_sign in (-1, 1):
        face_x = side_sign * hw
        out_x = side_sign  # outward normal direction
        balc_set = front_balcony_bays if side_sign == -1 else back_balcony_bays
        stair_set = front_stair_bays if side_sign == -1 else set()

        for bi, by in enumerate(bay_ys):
            if bi in stair_set:
                continue
            is_balc = bi in balc_set

            for fl in range(floors):
                z_floor = plinth_h + fl * floor_h
                w_center_z = z_floor + 1.52

                if is_balc and fl >= 1:
                    # --- Mismatched 3D Soviet Balcony / Loggia ---
                    # Deterministic per-apartment style: mix of PVC glazed, brown wood enclosed, open concrete, slatted rail
                    style_roll = rng.random()
                    b_style = 2 if style_roll < 0.38 else 1 if style_roll < 0.64 else 0 if style_roll < 0.84 else 3
                    b_depth = 1.08
                    b_width = bay_span * 0.90
                    bx = face_x + out_x * (b_depth * 0.5)

                    # Balcony concrete floor slab (protrudes out from wall)
                    add_box(bm_c, bx, by, z_floor + 0.09, b_depth + 0.08, b_width + 0.08, 0.18, world_tile=(6.0, 6.0))

                    if b_style in (1, 2):
                        # Enclosed loggia (brown weathered wood OR white PVC glazed)
                        uv_b = balcony_uv(b_style)
                        # Full-height enclosed front & side panels
                        add_box(
                            bm_b,
                            bx,
                            by,
                            z_floor + floor_h * 0.50,
                            b_depth,
                            b_width,
                            floor_h - 0.14,
                            uv_rect=uv_b,
                        )
                        # Slight snow ridge along top ledge & outer sill
                        add_snow_pillow(
                            bm_s,
                            face_x + out_x * (b_depth + 0.02),
                            by,
                            z_floor + floor_h * 0.49,
                            0.18,
                            b_width * 0.96,
                            0.09,
                            0,
                            nx=2,
                            ny=3,
                            seed=seed + fl * 31 + bi * 7 + side_sign,
                        )
                        if fl == floors - 1:
                            # Topmost balcony roof overhang + heavy snow cap
                            add_box(bm_c, bx, by, z_floor + floor_h + 0.04, b_depth + 0.2, b_width + 0.16, 0.14, world_tile=(6.0, 6.0))
                            add_snow_pillow(bm_s, bx, by, z_floor + floor_h + 0.11, b_depth + 0.24, b_width + 0.2, 0.22, 0, nx=3, ny=3, seed=seed + 90 + bi)
                    else:
                        # Open balcony (concrete parapet OR slatted Soviet railing) + recessed window behind it
                        uv_b = balcony_uv(b_style)
                        par_h = 1.06
                        # Front parapet wall
                        add_box(bm_b, face_x + out_x * (b_depth - 0.07), by, z_floor + 0.18 + par_h * 0.5, 0.14, b_width, par_h, uv_rect=uv_b)
                        # Left & right parapet returns
                        for dy_s in (-b_width * 0.46, b_width * 0.46):
                            add_box(bm_b, bx, by + dy_s, z_floor + 0.18 + par_h * 0.5, b_depth, 0.12, par_h, uv_rect=uv_b)
                        # Sculpted snow drift piled thick on top of open balcony railing (like Image 3!)
                        add_snow_pillow(
                            bm_s,
                            face_x + out_x * (b_depth - 0.06),
                            by,
                            z_floor + 0.18 + par_h,
                            0.28,
                            b_width + 0.06,
                            0.18,
                            0,
                            nx=2,
                            ny=4,
                            seed=seed + fl * 41 + bi * 13 + side_sign,
                        )
                        # Recessed balcony door/window behind parapet (apartment rows 0..2 only!)
                        wcol = (bi * 3 + fl * 5 + seed) % 8
                        wrow = (fl + bi * 2) % 3
                        px = face_x + out_x * 0.04
                        p0 = (px, by - 0.78, z_floor + 0.35)
                        p1 = (px, by + 0.78, z_floor + 0.35)
                        p2 = (px, by + 0.78, z_floor + 2.28)
                        p3 = (px, by - 0.78, z_floor + 2.28)
                        if side_sign > 0:
                            p0, p1, p2, p3 = p1, p0, p3, p2
                        add_quad(bm_w, p0, p1, p2, p3, uv_rect=window_uv(wcol, wrow))
                else:
                    # --- Recessed Standard Apartment Window with 3D Reveal Frame + Snow-Piled Sill ---
                    win_w = 1.66
                    win_h = 1.48
                    reveal_d = 0.22
                    # Top lintel, left/right concrete jamb cheeks (creating real 3D recessed window niche!)
                    add_box(bm_c, face_x + out_x * (reveal_d * 0.5), by, w_center_z + win_h * 0.5 + 0.09, reveal_d, win_w + 0.24, 0.18, world_tile=(8.0, 8.0))
                    for dy_j in (-(win_w * 0.5 + 0.07), win_w * 0.5 + 0.07):
                        add_box(bm_c, face_x + out_x * (reveal_d * 0.45), by + dy_j, w_center_z, reveal_d * 0.9, 0.14, win_h + 0.04, world_tile=(8.0, 8.0))
                    # Recessed window pane solid thin box (apartment rows 0..2 only!)
                    wcol = (bi * 3 + fl * 5 + (1 if side_sign > 0 else 0) + seed) % 8
                    wrow = (fl * 3 + bi) % 3
                    add_box(
                        bm_w,
                        face_x + out_x * 0.045,
                        by,
                        w_center_z,
                        0.04,
                        win_w,
                        win_h,
                        uv_rect=window_uv(wcol, wrow),
                    )
                    # Protruding concrete sill + sculpted snow ridge on front-facing windows (skip back-side snow pillows for lean tris)
                    sill_z = w_center_z - win_h * 0.5 - 0.05
                    add_box(bm_st, face_x + out_x * 0.15, by, sill_z, 0.30, win_w + 0.24, 0.10, world_tile=(8.0, 11.28))
                    if side_sign < 0:
                        add_snow_pillow(
                            bm_s,
                            face_x + out_x * 0.17,
                            by,
                            sill_z + 0.05,
                            0.28,
                            win_w + 0.18,
                            0.12 + rng.uniform(0.0, 0.04),
                            0,
                            nx=2,
                            ny=2,
                            seed=seed + fl * 53 + bi * 19,
                        )

    # 4. Gable End Walls (±Y): Side Window Stack + Painted Building Number ("45", "47", "19", "27")
    for sy_sign in (-1, 1):
        gy = sy_sign * hl
        # Concrete vertical architectural trim strip on gable end
        add_box(bm_st, 0.0, gy + sy_sign * 0.05, plinth_h + (roof_z - plinth_h) * 0.5, 1.35, 0.12, roof_z - plinth_h + parapet_h, world_tile=(8.0, 11.28))
        # Small corner gable windows on one side (apartment rows 0..2 only!)
        for fl in range(1, floors):
            wz = plinth_h + fl * floor_h + 1.52
            wx = -hw * 0.54
            add_box(bm_st, wx, gy + sy_sign * 0.12, wz - 0.72, 1.25, 0.24, 0.10, world_tile=(8.0, 11.28))
            add_snow_pillow(bm_s, wx, gy + sy_sign * 0.14, wz - 0.67, 1.20, 0.22, 0.10, 0, nx=2, ny=2, seed=seed + fl * 71 + sy_sign)
            add_box(
                bm_w,
                wx,
                gy + sy_sign * 0.045,
                wz,
                1.12,
                0.04,
                1.32,
                uv_rect=window_uv((fl * 2 + seed) % 8, (fl + sy_sign) % 3),
            )

        # Large painted/plaqued building number on the street-facing side of each gable wall (Image 1!)
        nz = roof_z - 3.6 if floors <= 5 else roof_z - 5.2
        nx_pos = -hw * 0.44 if num_idx % 2 == 0 else hw * 0.42
        nsize = 2.65
        add_box(
            bm_n,
            nx_pos,
            gy + sy_sign * 0.06,
            nz,
            nsize,
            0.05,
            nsize,
            uv_rect=number_uv(num_idx),
        )

    # 5. Rooftop Ventilation Boxes, Elevator Machine Rooms (9-story) & Aerials
    for vy in (-length_y * 0.34, -length_y * 0.10, length_y * 0.14, length_y * 0.36):
        vx = rng.uniform(-1.8, 1.8)
        add_box(bm_c, vx, vy, roof_z + 0.68, 1.45, 1.65, 1.36, world_tile=(4.0, 4.0))
        add_box(bm_m, vx, vy, roof_z + 1.42, 1.62, 1.82, 0.14, uv_rect=uv_dark_metal)
        add_snow_pillow(bm_s, vx, vy, roof_z + 1.49, 1.56, 1.76, 0.18, 0, nx=2, ny=2, seed=seed + int(vy * 10))
    if floors >= 9:
        # Elevator machine room penthouses above each stairwell (iconic on 9-story Vilnius blocks!)
        for si, sy in enumerate(stair_ys):
            add_box(bm_c, -0.4, sy, roof_z + 1.55, 3.8, 4.4, 3.1, world_tile=(6.0, 6.0))
            add_box(bm_m, -0.4, sy, roof_z + 3.16, 4.05, 4.65, 0.16, uv_rect=uv_dark_metal)
            add_snow_pillow(bm_s, -0.4, sy, roof_z + 3.24, 3.95, 4.55, 0.24, 0, nx=3, ny=3, seed=seed + 200 + si)
            # Small machine-room louvered door
            add_box(bm_m, -2.32, sy, roof_z + 1.15, 0.08, 0.95, 1.85, uv_rect=uv_vent_metal)
    # Classic Soviet rooftop TV antenna masts
    for ay in (-length_y * 0.22, length_y * 0.28):
        add_cylinder(bm_m, 1.2, ay, roof_z + 2.2, 0.035, 0.025, 4.4, segments=6, uv_rect=uv_dark_metal)
        for hz in (3.1, 3.7, 4.1):
            add_box(bm_m, 1.2, ay, roof_z + hz, 0.04, 1.65, 0.04, uv_rect=uv_dark_metal)

    # Finalize one cleanly named mesh per material group for GPU instancing
    for key, bm in bms.items():
        if len(bm.verts) == 0:
            bm.free()
            continue
        finalize_mesh(f"{name}_{key}", bm, [mats[key]])


def build_far_panel(name: str, mats: dict[str, bpy.types.Material]) -> None:
    """Lean background-row 9-story Soviet panel block (~300 tris) for dense fog-blended skyline."""
    w, l, h = 12.6, 30.0, 26.8
    hw = w * 0.5
    bm_c, bm_w, bm_s, bm_st = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_c, 0.0, 0.0, h * 0.5, w, l, h, world_tile=(12.0, 11.28))
    add_box(bm_s, 0.0, 0.0, h + 0.18, w + 0.2, l + 0.2, 0.36)
    # Weathered stairwell columns & rooftop elevator penthouses
    for sy in (-7.5, 7.5):
        add_box(bm_st, -hw - 0.06, sy, h * 0.5, 0.14, 2.6, h, world_tile=(8.0, 11.28))
        add_box(bm_c, 0.0, sy, h + 1.5, 3.8, 4.4, 3.0, world_tile=(6.0, 6.0))
    # Tiled apartment window strips mapped only to rows 0..2 (0.25..1.0 in Blender V = PIL rows 0..2)
    for side in (-1, 1):
        for bi, by in enumerate((-11.2, -3.6, 3.6, 11.2)):
            add_box(
                bm_w,
                side * (hw + 0.04),
                by,
                h * 0.52,
                0.04,
                5.4,
                h - 2.2,
                uv_rect=(0.0, 0.25, 0.375, 1.0) if (bi + side) % 2 == 0 else (0.5, 0.25, 0.875, 1.0),
            )
    finalize_mesh(f"{name}_Concrete", bm_c, [mats["Concrete"]])
    finalize_mesh(f"{name}_Windows", bm_w, [mats["Windows"]])
    finalize_mesh(f"{name}_Snow", bm_s, [mats["Snow"]])
    finalize_mesh(f"{name}_Stairwell", bm_st, [mats["Stairwell"]])


def main() -> None:
    reset_scene()
    mats = make_materials()
    build_panel_variant("Panel5A", floors=5, width_x=12.2, length_y=28.0, num_idx=0, seed=101, mats=mats)
    build_panel_variant("Panel5B", floors=5, width_x=12.4, length_y=28.0, num_idx=1, seed=202, mats=mats)
    build_panel_variant("Panel9A", floors=9, width_x=12.6, length_y=30.0, num_idx=2, seed=303, mats=mats)
    build_panel_variant("Panel9B", floors=9, width_x=12.6, length_y=30.0, num_idx=3, seed=404, mats=mats)
    build_far_panel("Panel9Far", mats)
    export_glb("panel_buildings.glb")


if __name__ == "__main__":
    main()
