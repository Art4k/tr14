#!/usr/bin/env python3
"""Generate the two iconic Lithuanian winter street kiosks in Blender 5.3.1:
  1. public/assets/kiosk_spauda.glb  ("LIETUVOS SPAUDA" hexagonal/chamfered kiosk)
  2. public/assets/kiosk_kebabai.glb ("KEBABAI" corrugated metal kiosk with neon OPEN sign)

Front serving face points toward Blender -X (Three.js -X, facing the main road when placed on +X sidewalk).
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


def build_lietuvos_spauda() -> None:
    reset_scene()

    mat_main = make_pbr_material(
        "SpaudaMain",
        albedo="kiosk_spauda_albedo.png",
        rough="kiosk_spauda_rough.png",
        normal="kiosk_spauda_normal.png",
        emissive="kiosk_spauda_emissive.png",
        roughness_val=0.52,
        emission_strength=1.55,
        normal_strength=1.0,
    )
    mat_glass = make_pbr_material(
        "SpaudaGlass",
        base_color=(0.76, 0.86, 0.92, 0.24),
        roughness_val=0.12,
        metallic_val=0.1,
        alpha_mode="BLEND",
    )
    mat_snow = make_snow_material("SpaudaSnow")

    bm = bmesh.new()
    bm_g = bmesh.new()
    bm_s = bmesh.new()

    # Texture UVs in kiosk_spauda_*.png (2048x1024)
    uv_ezys = pil_uv(4, 4, 1020, 156, 2048, 1024)
    uv_ls = pil_uv(1028, 4, 2044, 156, 2048, 1024)
    uv_coffee = pil_uv(4, 164, 508, 836, 2048, 1024)
    uv_mags = pil_uv(516, 164, 1532, 756, 2048, 1024)
    uv_mags_l = pil_uv(516, 164, 1020, 756, 2048, 1024)
    uv_mags_r = pil_uv(1024, 164, 1532, 756, 2048, 1024)
    uv_yellow = pil_uv(516, 764, 916, 1020, 2048, 1024)
    uv_promo = pil_uv(924, 764, 1532, 1020, 2048, 1024)
    uv_roof = pil_uv(1540, 164, 2044, 596, 2048, 1024)
    uv_white = pil_uv(1540, 604, 2044, 832, 2048, 1024)
    uv_plinth = pil_uv(1540, 844, 2044, 1020, 2048, 1024)
    uv_red_trim = pil_uv(8, 848, 504, 1020, 2048, 1024)

    # Footprint: chamfered hexagonal/octagonal classic Lithuanian newsstand (~2.5 m deep x 3.2 m wide)
    # Front faces -X; -Y faces oncoming traffic from depot!
    w_x = 2.46
    w_y = 3.20
    hx, hy = w_x * 0.5, w_y * 0.5
    cham = 0.52  # chamfered front corners giving the iconic octagonal/hexagonal kiosk feel

    # 1. Weathered concrete leveling blocks & dark metal lower plinth (z = 0..0.24)
    for sx in (-hx + 0.25, hx - 0.25):
        for sy in (-hy + 0.25, hy - 0.25):
            add_box(bm, sx, sy, 0.05, 0.34, 0.34, 0.10, uv_rect=uv_plinth)
    add_box(bm, 0.0, 0.0, 0.16, w_x - 0.06, w_y - 0.06, 0.20, uv_rect=uv_plinth)

    # 2. Inner recessed warm illuminated kiosk core (filled with magazines, snacks, counter!)
    # Recessed 0.24 m behind glass so display bays have real physical depth!
    core_x0, core_x1 = -hx + 0.26, hx - 0.14
    core_y0, core_y1 = -hy + 0.26, hy - 0.26
    add_box(
        bm,
        (core_x0 + core_x1) * 0.5,
        0.0,
        1.42,
        core_x1 - core_x0,
        core_y1 - core_y0,
        2.32,
        face_uvs={
            "-x": uv_mags,
            "-y": uv_mags_l,
            "+y": uv_mags_r,
            "+x": uv_red_trim,
            "+z": uv_white,
            "-z": uv_plinth,
        },
    )

    # 3D stepped interior magazine shelves & colorful snack/magazine stacks behind the front windows!
    for tier in range(4):
        tz = 0.88 + tier * 0.34
        tx = -hx + 0.16 + tier * 0.04
        add_box(bm, tx, 0.0, tz, 0.16, w_y - 0.72, 0.03, uv_rect=uv_white)
        for k in range(7):
            my = -1.06 + k * 0.35
            # Slight angled magazine pack
            add_box(
                bm,
                tx - 0.04,
                my,
                tz + 0.14,
                0.04,
                0.24,
                0.26,
                uv_rect=pil_uv(530 + (k * 130) % 920, 240 + (tier * 115) % 420, 610 + (k * 130) % 920, 340 + (tier * 115) % 420, 2048, 1024),
                rot_y=-0.18,
            )

    # 3. Structural Corner Posts, White Window Frames, Lower Promotional Kick-Panels & Coffee Poster
    # Lower solid base panels (z = 0.24..0.82)
    add_box(bm, -hx + 0.04, -0.75, 0.53, 0.10, 1.32, 0.58, face_uvs={"-x": uv_promo, "+x": uv_plinth}, uv_rect=uv_red_trim)
    add_box(bm, -hx + 0.04, 0.62, 0.53, 0.10, 0.96, 0.58, face_uvs={"-x": uv_yellow, "+x": uv_plinth}, uv_rect=uv_red_trim)
    add_box(bm, -hx + 0.04, 1.30, 0.53, 0.10, 0.48, 0.58, face_uvs={"-x": uv_promo, "+x": uv_plinth}, uv_rect=uv_red_trim)

    # Side (-Y) facing oncoming traffic: iconic red "Visada šviežia kava 2.99" poster on left half + glazed display on right!
    add_box(
        bm,
        0.54,
        -hy + 0.05,
        1.32,
        1.22,
        0.10,
        2.14,
        face_uvs={"-y": uv_coffee, "+y": uv_red_trim},
        uv_rect=uv_red_trim,
    )
    add_box(bm, -0.58, -hy + 0.05, 0.53, 1.04, 0.10, 0.58, face_uvs={"-y": uv_promo}, uv_rect=uv_red_trim)

    # Opposite side (+Y) & Back (+X) weathered kiosk walls + service door
    add_box(bm, 0.54, hy - 0.05, 1.32, 1.22, 0.10, 2.14, face_uvs={"+y": uv_coffee}, uv_rect=uv_red_trim)
    add_box(bm, -0.58, hy - 0.05, 0.53, 1.04, 0.10, 0.58, face_uvs={"+y": uv_promo}, uv_rect=uv_red_trim)
    add_box(bm, hx - 0.05, 0.0, 1.34, 0.12, w_y - 0.08, 2.22, uv_rect=uv_red_trim)
    # Back service door
    add_box(bm, hx + 0.02, 0.35, 1.18, 0.06, 0.86, 1.92, uv_rect=uv_plinth)

    # White structural mullions & roller-shutter housings around display windows
    # Vertical posts along front (-X)
    for py in (-hy + 0.06, -0.52, 0.16, 1.02, hy - 0.06):
        add_box(bm, -hx + 0.04, py, 1.38, 0.11, 0.09, 2.24, uv_rect=uv_white)
    # Corner red accent pillars
    for sx in (-hx + 0.02, hx - 0.02):
        for sy in (-hy + 0.02, hy - 0.02):
            add_box(bm, sx, sy, 1.38, 0.13, 0.13, 2.28, uv_rect=uv_red_trim)
    # Horizontal window sills, transom bars & serving hatch counter shelf
    add_box(bm, -hx + 0.02, 0.0, 0.84, 0.14, w_y - 0.04, 0.08, uv_rect=uv_white)
    # Serving counter ledge at the hatch (y = 0.16..1.02)
    add_box(bm, -hx - 0.14, 0.59, 0.96, 0.34, 0.92, 0.05, uv_rect=uv_white)
    # Small hatch pass-through bar
    add_box(bm, -hx + 0.02, 0.59, 1.46, 0.10, 0.86, 0.06, uv_rect=uv_white)
    # White roller-shutter header boxes right under fascia (signature feature of Ref Image 4!)
    add_box(bm, -hx - 0.04, 0.0, 2.38, 0.22, w_y + 0.04, 0.22, uv_rect=uv_white)
    add_box(bm, -0.58, -hy - 0.03, 2.38, 1.24, 0.18, 0.22, uv_rect=uv_white)
    add_box(bm, -0.58, hy + 0.03, 2.38, 1.24, 0.18, 0.22, uv_rect=uv_white)

    # Glazed window panes (separate transparent glossy glass mesh)
    add_quad(
        bm_g,
        (-hx + 0.01, -hy + 0.10, 0.88),
        (-hx + 0.01, hy - 0.10, 0.88),
        (-hx + 0.01, hy - 0.10, 2.28),
        (-hx + 0.01, -hy + 0.10, 2.28),
    )
    add_quad(
        bm_g,
        (-hx + 0.10, -hy + 0.01, 0.88),
        (-0.08, -hy + 0.01, 0.88),
        (-0.08, -hy + 0.01, 2.28),
        (-hx + 0.10, -hy + 0.01, 2.28),
    )
    add_quad(
        bm_g,
        (-0.08, hy - 0.01, 0.88),
        (-hx + 0.10, hy - 0.01, 0.88),
        (-hx + 0.10, hy - 0.01, 2.28),
        (-0.08, hy - 0.01, 2.28),
    )

    # 4. Iconic Dark Red "LIETUVOS SPAUDA" + "ežys" Upper Overhanging Fascia (z = 2.48..2.84)
    fas_x = w_x + 0.42
    fas_y = w_y + 0.44
    add_box(
        bm,
        -0.04,
        0.0,
        2.66,
        fas_x,
        fas_y,
        0.34,
        face_uvs={
            "-x": uv_ls,
            "-y": uv_ezys,
            "+y": uv_ls,
            "+x": uv_red_trim,
            "+z": uv_roof,
            "-z": uv_white,
        },
    )
    # Thin projecting metal roof drip rim above fascia
    add_box(bm, -0.04, 0.0, 2.84, fas_x + 0.14, fas_y + 0.14, 0.05, uv_rect=uv_red_trim)

    # 5. Classic Pitched Faded-Red Pyramidal/Hipped Metal Roof (z = 2.86..3.52) + Heavy Winter Snow!
    uv_layer = bm.loops.layers.uv.verify()
    rx0, rx1 = -fas_x * 0.46, fas_x * 0.44
    ry0, ry1 = -fas_y * 0.46, fas_y * 0.46
    ridge_z = 3.54
    base_z = 2.86
    # 4 base corners + 2 hipped ridge endpoints
    v0 = bm.verts.new((rx0, ry0, base_z))
    v1 = bm.verts.new((rx1, ry0, base_z))
    v2 = bm.verts.new((rx1, ry1, base_z))
    v3 = bm.verts.new((rx0, ry1, base_z))
    vr0 = bm.verts.new((0.0, -0.45, ridge_z))
    vr1 = bm.verts.new((0.0, 0.45, ridge_z))
    roof_faces = [
        bm.faces.new((v0, v1, vr0)),
        bm.faces.new((v1, v2, vr1, vr0)),
        bm.faces.new((v2, v3, vr1)),
        bm.faces.new((v3, v0, vr0, vr1)),
    ]
    u0, vv0, u1, vv1 = uv_roof
    for f in roof_faces:
        for idx_l, loop in enumerate(f.loops):
            tx = 0.0 if idx_l in (0, 3) else 1.0
            ty = 0.0 if idx_l < 2 else 1.0
            loop[uv_layer].uv = (u0 + tx * (u1 - u0), vv0 + ty * (vv1 - vv0))

    # Sculpted winter snow blanket resting on the pitched roof + eaves drifts + base snow!
    rng_s = random.Random(44)
    uv_s = bm_s.loops.layers.uv.verify()
    # Subdivided pyramidal snow cap matching the pitched roof with soft billowing thickness
    nx_r, ny_r = 6, 8
    grid_s = []
    for iy in range(ny_r + 1):
        row_s = []
        ty = iy / ny_r
        y = (ry0 - 0.06) + ty * ((ry1 + 0.06) - (ry0 - 0.06))
        for ix in range(nx_r + 1):
            tx = ix / nx_r
            x = (rx0 - 0.06) + tx * ((rx1 + 0.06) - (rx0 - 0.06))
            # Distance from hipped ridge line x=0, y in [-0.45, 0.45]
            dx_n = abs(x) / max(0.1, fas_x * 0.48)
            dy_n = max(0.0, abs(y) - 0.45) / max(0.1, fas_y * 0.48 - 0.45)
            slope_t = max(0.0, 1.0 - max(dx_n, dy_n))
            roof_h_at = base_z + (ridge_z - base_z) * slope_t
            edge_fade = math.sin(tx * math.pi) * math.sin(ty * math.pi)
            thick = 0.05 + 0.16 * (edge_fade ** 0.45) * (0.8 + 0.4 * rng_s.random())
            row_s.append(bm_s.verts.new((x, y, roof_h_at + thick)))
        grid_s.append(row_s)
    for iy in range(ny_r):
        for ix in range(nx_r):
            f = bm_s.faces.new((grid_s[iy][ix], grid_s[iy][ix + 1], grid_s[iy + 1][ix + 1], grid_s[iy + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_s].uv = (loop.vert.co.x * 0.5, loop.vert.co.y * 0.5)
    # Snow rim on top of fascia lip & tucked around back corners
    add_snow_pillow(bm_s, hx + 0.22, 0.0, 0.0, 0.65, w_y * 0.9, 0.28, 0, nx=3, ny=5, seed=45)
    add_snow_pillow(bm_s, 0.4, -hy - 0.18, 0.0, 1.3, 0.5, 0.22, 0, nx=3, ny=3, seed=46)
    add_snow_pillow(bm_s, 0.4, hy + 0.18, 0.0, 1.3, 0.5, 0.22, 0, nx=3, ny=3, seed=47)

    finalize_mesh("Spauda_Body", bm, [mat_main])
    finalize_mesh("Spauda_Glass", bm_g, [mat_glass])
    finalize_mesh("Spauda_Snow", bm_s, [mat_snow])
    export_glb("kiosk_spauda.glb")


def build_kebabai() -> None:
    reset_scene()

    mat_main = make_pbr_material(
        "KebabaiMain",
        albedo="kiosk_kebabai_albedo.png",
        rough="kiosk_kebabai_rough.png",
        normal="kiosk_kebabai_normal.png",
        emissive="kiosk_kebabai_emissive.png",
        roughness_val=0.48,
        metallic_val=0.25,
        emission_strength=1.75,
        normal_strength=1.4,
    )
    mat_glass = make_pbr_material(
        "KebabaiGlass",
        base_color=(0.72, 0.80, 0.88, 0.22),
        roughness_val=0.10,
        metallic_val=0.1,
        alpha_mode="BLEND",
    )
    mat_snow = make_snow_material("KebabaiSnow")
    mat_bin = make_pbr_material(
        "KebabaiBin",
        albedo="urban_props_albedo.png",
        rough="urban_props_rough.png",
        normal="urban_props_normal.png",
        roughness_val=0.65,
        metallic_val=0.25,
    )

    bm = bmesh.new()
    bm_g = bmesh.new()
    bm_s = bmesh.new()
    bm_bin = bmesh.new()

    # Texture UVs in kiosk_kebabai_*.png (2048x1024)
    uv_metal = pil_uv(4, 4, 1020, 508, 2048, 1024)
    uv_sign = pil_uv(4, 516, 1020, 732, 2048, 1024)
    uv_awning = pil_uv(4, 740, 1020, 1020, 2048, 1024)
    uv_food = pil_uv(1028, 4, 1532, 508, 2048, 1024)
    uv_menu = pil_uv(1540, 4, 2044, 508, 2048, 1024)
    uv_kitchen = pil_uv(1028, 516, 1660, 1020, 2048, 1024)
    uv_open = pil_uv(1668, 516, 2044, 764, 2048, 1024)
    uv_frame = pil_uv(1668, 772, 2044, 1020, 2048, 1024)

    # Rectangular corrugated grey metal kiosk (~2.40 m deep x 3.90 m wide x 2.75 m body)
    w_x, w_y, h_body = 2.40, 3.90, 2.74
    hx, hy = w_x * 0.5, w_y * 0.5

    # 1. Main Corrugated Metal Body
    add_box(bm, 0.0, 0.0, h_body * 0.5, w_x, w_y, h_body, uv_rect=uv_metal)
    # Upper cornice trim flashing
    add_box(bm, 0.0, 0.0, h_body + 0.05, w_x + 0.18, w_y + 0.18, 0.10, uv_rect=uv_awning)
    # Sculpted snow drift across flat roof
    add_snow_pillow(bm_s, 0.0, 0.0, h_body + 0.10, w_x + 0.14, w_y + 0.14, 0.24, 0, nx=4, ny=6, seed=55)

    # 2. Bright Red Glowing Rooftop "KEBABAI" Signboard (with skewer icon, Image 5!)
    sign_h = 0.62
    sign_w = 3.55
    sign_z = h_body + 0.12 + sign_h * 0.5
    add_box(
        bm,
        -hx + 0.10,
        0.0,
        sign_z,
        0.16,
        sign_w,
        sign_h,
        face_uvs={"-x": uv_sign, "+x": uv_sign, "-y": uv_frame, "+y": uv_frame, "+z": uv_frame, "-z": uv_frame},
    )
    # Steel mounting struts behind sign
    for sy in (-1.35, 0.0, 1.35):
        add_box(bm, -hx + 0.26, sy, h_body + 0.34, 0.24, 0.06, 0.48, uv_rect=uv_frame)
    # Thin ribbon of snow along top edge of sign
    add_snow_pillow(bm_s, -hx + 0.10, 0.0, sign_z + sign_h * 0.5, 0.20, sign_w + 0.04, 0.08, 0, nx=2, ny=5, seed=56)

    # 3. Dark-Framed Serving Counter Window (center of front -X wall) + Interior Kitchen + Red Neon "OPEN"
    win_w, win_h = 1.62, 1.12
    win_z = 1.56
    # Dark charcoal outer frame
    add_box(bm, -hx - 0.04, 0.0, win_z + win_h * 0.5 + 0.04, 0.14, win_w + 0.16, 0.09, uv_rect=uv_frame)
    add_box(bm, -hx - 0.04, 0.0, win_z - win_h * 0.5 - 0.04, 0.14, win_w + 0.16, 0.09, uv_rect=uv_frame)
    for dy_f in (-(win_w * 0.5 + 0.04), win_w * 0.5 + 0.04):
        add_box(bm, -hx - 0.04, dy_f, win_z, 0.14, 0.09, win_h + 0.16, uv_rect=uv_frame)
    # Sliding serving hatch inner mullions (matching Image 5's horizontal bar & center vertical)
    add_box(bm, -hx - 0.03, 0.0, win_z - 0.06, 0.08, win_w, 0.07, uv_rect=uv_frame)
    add_box(bm, -hx - 0.03, 0.12, win_z - 0.31, 0.08, 0.07, 0.52, uv_rect=uv_frame)
    # White exterior serving counter ledge
    add_box(bm, -hx - 0.16, 0.0, win_z - win_h * 0.5 - 0.05, 0.32, win_w + 0.22, 0.05, uv_rect=uv_awning)

    # Warm glowing kitchen backdrop as solid thin panel inside serving cavity (prevents normal flip!)
    add_box(
        bm,
        -hx + 0.02,
        0.0,
        win_z,
        0.05,
        win_w * 0.98,
        win_h * 0.96,
        face_uvs={"-x": uv_kitchen},
        uv_rect=uv_frame,
    )
    # Glowing Red Neon "OPEN" Sign inside the lower-left serving pane (Image 5!)
    add_box(
        bm,
        -hx - 0.025,
        -0.42,
        win_z - 0.28,
        0.03,
        0.52,
        0.28,
        face_uvs={"-x": uv_open},
        uv_rect=uv_frame,
    )
    # Glossy window glass in front
    add_quad(
        bm_g,
        (-hx - 0.055, -win_w * 0.48, win_z - win_h * 0.48),
        (-hx - 0.055, win_w * 0.48, win_z - win_h * 0.48),
        (-hx - 0.055, win_w * 0.48, win_z + win_h * 0.48),
        (-hx - 0.055, -win_w * 0.48, win_z + win_h * 0.48),
    )

    # 4. Backlit Yellow Food Photo & "MENIU" Lightbox Panels (solid 3D boxes so normals always face out!)
    for py_p, uv_p, pw_p in [(-1.34, uv_food, 0.88), (1.34, uv_menu, 0.88)]:
        add_box(bm, -hx - 0.04, py_p, 1.56, 0.11, pw_p + 0.12, 1.24, uv_rect=uv_frame)
        add_box(
            bm,
            -hx - 0.095,
            py_p,
            1.56,
            0.03,
            pw_p,
            1.12,
            face_uvs={"-x": uv_p},
            uv_rect=uv_frame,
        )
    # Side backlit photo panels (-Y and +Y) as solid 3D boxes so oncoming street views see glowing yellow kebab signage!
    for sy_sign in (-1, 1):
        py_s = sy_sign * (hy + 0.04)
        add_box(bm, -0.35, py_s, 1.56, 1.08, 0.11, 1.18, uv_rect=uv_frame)
        face_key = "-y" if sy_sign < 0 else "+y"
        add_box(
            bm,
            -0.35,
            sy_sign * (hy + 0.095),
            1.56,
            0.98,
            0.03,
            1.08,
            face_uvs={face_key: uv_food if sy_sign < 0 else uv_menu},
            uv_rect=uv_frame,
        )

    # 5. White Scalloped Awning Dusted with Snow (over front serving counter, Image 5!)
    awn_w = 2.04
    awn_d = 0.78
    awn_top_z = 2.52
    awn_bot_z = 2.18
    # Sloped canopy top
    add_quad(
        bm,
        (-hx - awn_d, -awn_w * 0.5, awn_bot_z),
        (-hx - awn_d, awn_w * 0.5, awn_bot_z),
        (-hx, awn_w * 0.5, awn_top_z),
        (-hx, -awn_w * 0.5, awn_top_z),
        uv_rect=uv_awning,
    )
    # Side gusset triangles
    uv_layer = bm.loops.layers.uv.verify()
    au0, av0, au1, av1 = uv_awning
    for sy_s in (-1, 1):
        yy = sy_s * awn_w * 0.5
        va = bm.verts.new((-hx, yy, awn_top_z))
        vb = bm.verts.new((-hx, yy, awn_bot_z))
        vc = bm.verts.new((-hx - awn_d, yy, awn_bot_z))
        f = bm.faces.new((va, vb, vc) if sy_s > 0 else (vc, vb, va))
        for loop in f.loops:
            loop[uv_layer].uv = (au0 + 0.5 * (au1 - au0), av0 + 0.5 * (av1 - av0))
    # Scalloped valance teeth along front edge of awning!
    n_scallops = 14
    sc_step = awn_w / n_scallops
    for i in range(n_scallops):
        sy0 = -awn_w * 0.5 + i * sc_step
        sy1 = sy0 + sc_step
        sym = (sy0 + sy1) * 0.5
        v0 = bm.verts.new((-hx - awn_d, sy0, awn_bot_z))
        v1 = bm.verts.new((-hx - awn_d, sy1, awn_bot_z))
        v2 = bm.verts.new((-hx - awn_d, sy1 - sc_step * 0.14, awn_bot_z - 0.12))
        v3 = bm.verts.new((-hx - awn_d, sym, awn_bot_z - 0.16))
        v4 = bm.verts.new((-hx - awn_d, sy0 + sc_step * 0.14, awn_bot_z - 0.12))
        f = bm.faces.new((v0, v4, v3, v2, v1))
        for loop in f.loops:
            loop[uv_layer].uv = (au0 + 0.3 * (au1 - au0), av0 + 0.3 * (av1 - av0))

    # Snow blanket dusted along sloped awning top!
    uv_s = bm_s.loops.layers.uv.verify()
    nx_a, ny_a = 4, 6
    grid_a = []
    rng_a = random.Random(58)
    for iy in range(ny_a + 1):
        row_a = []
        ty = iy / ny_a
        y = -awn_w * 0.49 + ty * (awn_w * 0.98)
        for ix in range(nx_a + 1):
            tx = ix / nx_a
            x = -hx - tx * (awn_d * 0.98)
            z_base = awn_top_z + tx * (awn_bot_z - awn_top_z)
            edge = math.sin(tx * math.pi) * math.sin(ty * math.pi)
            thick = 0.02 + 0.11 * (edge ** 0.5) * (0.75 + 0.5 * rng_a.random())
            row_a.append(bm_s.verts.new((x, y, z_base + thick)))
        grid_a.append(row_a)
    for iy in range(ny_a):
        for ix in range(nx_a):
            f = bm_s.faces.new((grid_a[iy][ix], grid_a[iy][ix + 1], grid_a[iy + 1][ix + 1], grid_a[iy + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_s].uv = (loop.vert.co.x * 0.5, loop.vert.co.y * 0.5)

    # 6. Small Metal Street Trash Bin beside ordering window + base snow drifts
    uv_bin_dark = pil_uv(780, 520, 1016, 1016, 1024, 1024)
    uv_bin_iron = pil_uv(520, 780, 760, 1016, 1024, 1024)
    bx_t, by_t = -hx - 0.44, 1.72
    add_cylinder(bm_bin, bx_t, by_t, 0.38, 0.20, 0.23, 0.72, segments=12, uv_rect=uv_bin_dark)
    add_cylinder(bm_bin, bx_t, by_t, 0.88, 0.25, 0.21, 0.12, segments=12, uv_rect=uv_bin_iron)
    for ang in (0.0, math.pi):
        add_box(bm_bin, bx_t + math.cos(ang) * 0.21, by_t + math.sin(ang) * 0.21, 0.76, 0.03, 0.04, 0.22, uv_rect=uv_bin_iron)
    add_snow_pillow(bm_s, bx_t, by_t, 0.94, 0.42, 0.42, 0.09, 0, nx=2, ny=2, seed=59)

    # Snow drifts tucked around back & corners of Kebabai kiosk (leaving front ordering area slushy/walkable!)
    add_snow_pillow(bm_s, hx + 0.22, 0.0, 0.0, 0.65, w_y * 0.92, 0.30, 0, nx=3, ny=5, seed=60)
    add_snow_pillow(bm_s, 0.35, -hy - 0.22, 0.0, 1.5, 0.55, 0.24, 0, nx=3, ny=3, seed=61)
    add_snow_pillow(bm_s, 0.35, hy + 0.22, 0.0, 1.5, 0.55, 0.24, 0, nx=3, ny=3, seed=62)

    finalize_mesh("Kebabai_Body", bm, [mat_main])
    finalize_mesh("Kebabai_Glass", bm_g, [mat_glass])
    finalize_mesh("Kebabai_Snow", bm_s, [mat_snow])
    finalize_mesh("Kebabai_Bin", bm_bin, [mat_bin])
    export_glb("kiosk_kebabai.glb")


def main() -> None:
    build_lietuvos_spauda()
    build_kebabai()


if __name__ == "__main__":
    main()
