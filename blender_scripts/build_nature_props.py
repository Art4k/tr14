#!/usr/bin/env python3
"""Generate winter foliage, sculpted 3D snowbanks, and Lithuanian urban street props.

Exports:
  1. public/assets/foliage.glb      (Spruces, Birches, Deciduous trees, Snow bushes/hedges, 3D snowbanks)
  2. public/assets/urban_props.glb  (Streetlamps, benches, bins, dumpster enclosures, utility boxes,
                                     bollards, metal railings, blue Lithuanian road signs, manholes,
                                     storm drains, and Soviet perimeter garage bays)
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
    add_quad,
    add_snow_pillow,
    export_glb,
    finalize_mesh,
    make_pbr_material,
    make_snow_material,
    pil_uv,
    reset_scene,
)


# ---------------------------------------------------------------------------
# FOLIAGE & SCULPTED 3D SNOWBANKS (public/assets/foliage.glb)
# Realistic mid-height snow-covered Lithuanian Spruces & Firs ONLY:
#   SpruceA (9.2 m Eglė), SpruceB (8.2 m Eglė), FirA (8.8 m Kėnis), FirB (7.8 m Kėnis)
# ---------------------------------------------------------------------------

# 2-half Conifer Bark Atlas UVs (1024x1024 -> left: Norway Spruce, right: Silver Fir)
UV_BARK_SPRUCE = pil_uv(4, 4, 508, 1020, 1024, 1024)
UV_BARK_FIR = pil_uv(516, 4, 1020, 1020, 1024, 1024)

# 2-half Conifer Bough Fronds Atlas UVs (2048x1024 -> left: Norway Spruce, right: Silver Fir)
UV_FROND_SPRUCE = pil_uv(8, 8, 1016, 1016, 2048, 1024)
UV_FROND_FIR = pil_uv(1032, 8, 2040, 1016, 2048, 1024)

# Frosted twig UV kept solely for SnowBush courtyard shrubs
UV_TWIGS_DECID = (0.5, 0.0, 1.0, 1.0)


def _parallel_frame(tangent: Vector, ref_right: Vector) -> tuple[Vector, Vector]:
    t = tangent.normalized()
    r = ref_right - t * ref_right.dot(t)
    if r.length < 1e-5:
        alt = Vector((1.0, 0.0, 0.0)) if abs(t.x) < 0.8 else Vector((0.0, 1.0, 0.0))
        r = alt - t * alt.dot(t)
    r.normalize()
    u = t.cross(r).normalized()
    return r, u


def add_curved_branch(
    bm_bark: bmesh.types.BMesh,
    bm_snow: bmesh.types.BMesh | None,
    pts: list[Vector],
    r0: float,
    r1: float,
    segs: int,
    uv_bark: tuple[float, float, float, float],
    snow_cap: bool = True,
    snow_scale: float = 0.72,
    v_range: tuple[float, float] = (0.0, 1.0),
) -> None:
    """Sweep a smooth continuous tapered 3D tube along pts using parallel-transport rings,
    optionally draping a rounded 3D snow ribbon along the upper (+Z) face of non-vertical limbs."""
    if len(pts) < 2:
        return
    u0, v_lo, u1, v_hi = uv_bark
    uv_layer = bm_bark.loops.layers.uv.verify()

    rings = []
    ref_r = Vector((1.0, 0.0, 0.0))
    n_pts = len(pts)
    for i, p in enumerate(pts):
        if i == 0:
            t_vec = pts[1] - pts[0]
        elif i == n_pts - 1:
            t_vec = pts[-1] - pts[-2]
        else:
            t_vec = pts[i + 1] - pts[i - 1]
        if t_vec.length < 1e-5:
            t_vec = Vector((0.0, 0.0, 1.0))
        ref_r, ref_u = _parallel_frame(t_vec, ref_r)
        frac = i / max(1, n_pts - 1)
        rad = r0 + (r1 - r0) * frac
        ring = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            offset = (ref_r * math.cos(a) + ref_u * math.sin(a)) * rad
            ring.append(bm_bark.verts.new(p + offset))
        rings.append(ring)

    for i in range(n_pts - 1):
        va = v_lo + (v_hi - v_lo) * (v_range[0] + (v_range[1] - v_range[0]) * (i / max(1, n_pts - 1)))
        vb = v_lo + (v_hi - v_lo) * (v_range[0] + (v_range[1] - v_range[0]) * ((i + 1) / max(1, n_pts - 1)))
        ra, rb = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            ua = u0 + (u1 - u0) * (s / segs)
            ub = u0 + (u1 - u0) * ((s + 1) / segs)
            f = bm_bark.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
            f.smooth = True
            for loop, uv in zip(f.loops, [(ua, va), (ub, va), (ub, vb), (ua, vb)]):
                loop[uv_layer].uv = uv

    # Drape sculpted 3D snow ribbon cleanly along the top (+Z) ridge of non-vertical limbs
    if bm_snow is not None and snow_cap:
        uv_s = bm_snow.loops.layers.uv.verify()
        s_rings = []
        up_world = Vector((0.0, 0.0, 1.0))
        for i, p in enumerate(pts):
            if i == 0:
                t_vec = (pts[1] - pts[0]).normalized()
            elif i == n_pts - 1:
                t_vec = (pts[-1] - pts[-2]).normalized()
            else:
                t_vec = (pts[i + 1] - pts[i - 1]).normalized()
            if abs(t_vec.z) > 0.90:
                s_rings.append(None)
                continue
            side = t_vec.cross(up_world).normalized()
            up_loc = side.cross(t_vec).normalized()
            frac = i / max(1, n_pts - 1)
            rad = r0 + (r1 - r0) * frac
            # Taper snow smoothly at both ends of each limb ribbon
            end_t = math.sin(frac * math.pi) ** 0.55 if n_pts > 2 else 1.0
            hw = max(0.018, rad * snow_scale * 1.15 * end_t)
            hh = max(0.018, rad * snow_scale * 0.95 * end_t)
            base_z = p + up_loc * (rad * 0.62)
            s_rings.append([
                bm_snow.verts.new(base_z - side * hw),
                bm_snow.verts.new(base_z - side * hw * 0.45 + up_loc * hh * 0.88),
                bm_snow.verts.new(base_z + side * hw * 0.45 + up_loc * hh * 0.88),
                bm_snow.verts.new(base_z + side * hw),
                bm_snow.verts.new(base_z - up_loc * rad * 0.12),
            ])
        for i in range(n_pts - 1):
            ra, rb = s_rings[i], s_rings[i + 1]
            if ra is None or rb is None:
                continue
            k = len(ra)
            for s in range(k):
                sn = (s + 1) % k
                f = bm_snow.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                f.smooth = True
                for loop, uv in zip(f.loops, [(s / k, i / n_pts), (sn / k, i / n_pts), (sn / k, (i + 1) / n_pts), (s / k, (i + 1) / n_pts)]):
                    loop[uv_s].uv = uv


def add_conifer_bough(
    bm_bough: bmesh.types.BMesh,
    bm_snow: bmesh.types.BMesh,
    origin: Vector,
    yaw: float,
    reach: float,
    width: float,
    droop: float,
    uv_rect: tuple[float, float, float, float],
    snow_thick: float,
    rng: random.Random,
    is_fir: bool = False,
    add_sub_wings: bool = True,
    add_hanging_sprig: bool = False,
) -> None:
    """Build a fluffy feathery 3D conifer bough with lateral angled sub-frond wings, optional
    drooping spruce under-sprig, and a delicate narrow spine-embedded snow crest (never chunky
    white wedges sticking past the dark evergreen needle fringes!)."""
    u0, v0, u1, v1 = uv_rect
    uv_b = bm_bough.loops.layers.uv.verify()
    uv_s = bm_snow.loops.layers.uv.verify()

    fwd = Vector((math.cos(yaw), math.sin(yaw), 0.0))
    side = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    n_len = 4
    n_w = 3

    def bough_z(t: float) -> float:
        if is_fir:
            # Silver Fir: flatter horizontal shelf with a gentle upward tip curl
            return -droop * 0.45 * math.sin(t * math.pi * 0.78) + droop * 0.22 * (t ** 2.6)
        # Norway Spruce: graceful downward sag under winter snow with upturned needle tip
        return -droop * math.sin(t * math.pi * 0.74) + droop * 0.28 * (t ** 2.8)

    def emit_frond_strip(f_orig: Vector, f_dir: Vector, f_side: Vector, f_reach: float, f_width: float, f_droop: float, roll_ang: float = 0.0) -> None:
        rs = f_side * math.cos(roll_ang) + Vector((0.0, 0.0, math.sin(roll_ang)))
        grid = []
        for il in range(n_len + 1):
            t = il / n_len
            hw = f_width * 0.5 * (0.28 + 0.72 * math.sin(min(1.0, t * 1.12) * math.pi * 0.88))
            pz = -f_droop * (0.45 if is_fir else 1.0) * math.sin(t * math.pi * 0.74) + f_droop * 0.24 * (t ** 2.6)
            row = []
            for iw in range(n_w):
                ft = (iw / (n_w - 1)) * 2.0 - 1.0
                dip = -abs(ft) * f_width * (0.11 if is_fir else 0.16) * (1.0 - t * 0.35)
                row.append(bm_bough.verts.new(f_orig + f_dir * (t * f_reach) + rs * (ft * hw) + Vector((0.0, 0.0, pz + dip))))
            grid.append(row)
        for il in range(n_len):
            va = v0 + (v1 - v0) * (il / n_len)
            vb = v0 + (v1 - v0) * ((il + 1) / n_len)
            for iw in range(n_w - 1):
                ua = u0 + (u1 - u0) * (iw / (n_w - 1))
                ub = u0 + (u1 - u0) * ((iw + 1) / (n_w - 1))
                f = bm_bough.faces.new((grid[il][iw], grid[il][iw + 1], grid[il + 1][iw + 1], grid[il + 1][iw]))
                f.smooth = True
                for loop, uv in zip(f.loops, [(ua, va), (ub, va), (ub, vb), (ua, vb)]):
                    loop[uv_b].uv = uv

    # 1. Primary arching 3D frond
    emit_frond_strip(origin, fwd, side, reach, width, droop, rng.uniform(-0.08, 0.08))

    # 2. Angled lateral sub-frond wings for rich 3D volume from every camera angle
    if add_sub_wings and reach > 0.75:
        for sgn in (-1, 1):
            w_yaw = yaw + sgn * rng.uniform(0.46, 0.62)
            wf = Vector((math.cos(w_yaw), math.sin(w_yaw), 0.0))
            ws = Vector((-math.sin(w_yaw), math.cos(w_yaw), 0.0))
            t_attach = rng.uniform(0.24, 0.38)
            w_orig = origin + fwd * (reach * t_attach) + Vector((0.0, 0.0, bough_z(t_attach) + 0.02))
            emit_frond_strip(
                w_orig,
                wf,
                ws,
                reach * rng.uniform(0.56, 0.68),
                width * rng.uniform(0.58, 0.72),
                droop * (0.55 if is_fir else 0.78),
                sgn * rng.uniform(0.16, 0.30),
            )

    # 3. Subtle hanging Norway Spruce under-sprig on lower/mid whorls
    if add_hanging_sprig:
        h_orig = origin + fwd * (reach * 0.48) + Vector((0.0, 0.0, bough_z(0.48) - 0.04))
        h_side = side * math.cos(0.42) + Vector((0.0, 0.0, math.sin(0.42)))
        emit_frond_strip(h_orig, fwd, h_side, reach * 0.50, width * 0.50, droop * 1.15, 0.28)

    # 4. Delicate narrow spine-embedded 3D snow crest (tapers cleanly to zero BEFORE outer needle tips!)
    if snow_thick > 0.008 and reach > 0.65:
        t_start = 0.14
        t_end = 0.78
        s_grid = []
        for il in range(n_len + 1):
            ft_l = il / n_len
            t = t_start + (t_end - t_start) * ft_l
            env = math.sin(ft_l * math.pi) ** 0.75
            # Strictly narrower than the green frond underneath (<= 0.44 * width) so needles always frame it!
            hw = width * 0.21 * (0.28 + 0.72 * env) * rng.uniform(0.92, 1.08)
            pz = bough_z(t)
            row = []
            for iw in range(3):
                ft_w = iw - 1.0  # -1, 0, +1
                h_z = (1.0 - abs(ft_w) * 0.92) * snow_thick * env
                pt = origin + fwd * (t * reach) + side * (ft_w * hw) + Vector((0.0, 0.0, pz + h_z - 0.015 * abs(ft_w) + 0.012))
                row.append(bm_snow.verts.new(pt))
            s_grid.append(row)
        for il in range(n_len):
            for iw in range(2):
                f = bm_snow.faces.new((s_grid[il][iw], s_grid[il][iw + 1], s_grid[il + 1][iw + 1], s_grid[il + 1][iw]))
                f.smooth = True
                for loop, uv in zip(f.loops, [(iw / 2, il / n_len), ((iw + 1) / 2, il / n_len), ((iw + 1) / 2, (il + 1) / n_len), (iw / 2, (il + 1) / n_len)]):
                    loop[uv_s].uv = uv


def build_conifer(
    name: str,
    height: float,
    base_radius: float,
    tiers: int,
    is_fir: bool,
    seed: int,
    mat_bark: bpy.types.Material,
    mat_bough: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    """Realistic mid-height snow-covered Lithuanian Norway Spruce (Eglė) or Silver Fir (Kėnis)."""
    rng = random.Random(seed)
    bm_tr, bm_bg, bm_sn = bmesh.new(), bmesh.new(), bmesh.new()
    uv_bark = UV_BARK_FIR if is_fir else UV_BARK_SPRUCE
    uv_frond = UV_FROND_FIR if is_fir else UV_FROND_SPRUCE

    sway_x = rng.uniform(-0.10, 0.10)
    sway_y = rng.uniform(-0.10, 0.10)
    trunk_pts = [
        Vector((0.0, 0.0, -0.45)),
        Vector((0.0, 0.0, height * 0.22)),
        Vector((sway_x * 0.5, sway_y * 0.5, height * 0.50)),
        Vector((sway_x, sway_y, height * 0.78)),
        Vector((sway_x * 0.65, sway_y * 0.65, height * 0.96)),
    ]
    add_curved_branch(bm_tr, None, trunk_pts, 0.21 if height > 8.5 else 0.17, 0.032, 8, uv_bark, snow_cap=False)

    z_start = 0.54 if is_fir else 0.50
    for t in range(tiers):
        k = t / max(1, tiers - 1)
        z_tier = z_start + k * (height - z_start - 0.72)
        tx = sway_x * (0.45 + 0.55 * math.sin(k * math.pi))
        ty = sway_y * (0.45 + 0.55 * math.sin(k * math.pi))
        # Natural full conical profile (no sparse edge-on gaps!)
        taper = (1.0 - k * (0.80 if is_fir else 0.88)) ** (0.76 if is_fir else 0.86)
        reach_base = base_radius * taper + (0.28 if is_fir else 0.22)
        n_boughs = 8 if k < 0.35 else 7 if k < 0.70 else 6 if k < 0.88 else 4
        yaw_off = t * 0.74 + rng.uniform(-0.16, 0.16)
        for bi in range(n_boughs):
            yaw = yaw_off + (bi / n_boughs) * math.pi * 2.0 + rng.uniform(-0.20, 0.20)
            reach = reach_base * rng.uniform(0.88, 1.12)
            width = reach * (rng.uniform(0.82, 0.98) if is_fir else rng.uniform(0.78, 0.94))
            droop = reach * ((0.24 if is_fir else 0.34) * (1.0 - k * 0.32))
            orig = Vector((tx, ty, z_tier + rng.uniform(-0.10, 0.10)))
            if k < 0.48:
                b_end = orig + Vector((math.cos(yaw) * reach * 0.44, math.sin(yaw) * reach * 0.44, -droop * 0.28))
                add_curved_branch(bm_tr, None, [orig, b_end], 0.048 * (1 - k * 0.45), 0.018, 5, uv_bark, snow_cap=False)
            # Subtle 3D snow crest on alternating boughs/tiers (atlas carries lush snowy fronds!)
            s_thick = (0.068 if is_fir else 0.058) * (1.0 - k * 0.38) if (t % 2 == 0 or bi % 2 == 0) else 0.0
            add_conifer_bough(
                bm_bg,
                bm_sn,
                orig,
                yaw,
                reach,
                width,
                droop,
                uv_frond,
                snow_thick=s_thick,
                rng=rng,
                is_fir=is_fir,
                add_sub_wings=(k < 0.88),
                add_hanging_sprig=(not is_fir and 0.08 < k < 0.68 and bi % 2 == 0),
            )

    # Crown apex leader tuft
    top_pos = Vector((sway_x * 0.65, sway_y * 0.65, height - 0.82))
    for i in range(4 if is_fir else 3):
        yaw = i * (math.pi * 2.0 / (4 if is_fir else 3))
        add_conifer_bough(bm_bg, bm_sn, top_pos, yaw, 0.72 if is_fir else 0.56, 0.54 if is_fir else 0.42, -0.34 if is_fir else -0.44, uv_frond, 0.036, rng, is_fir, False, False)

    finalize_mesh(f"{name}_Trunk", bm_tr, [mat_bark])
    finalize_mesh(f"{name}_Boughs", bm_bg, [mat_bough])
    finalize_mesh(f"{name}_Snow", bm_sn, [mat_snow])


def build_bushes_and_snowbanks(
    mat_twigs: bpy.types.Material,
    mat_bough: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    # 1. SnowBush: lush organic frosted winter shrub (dense twig crown + low bumpy snow cushion)
    bm_tw = bmesh.new()
    bm_sn = bmesh.new()
    rng_b = random.Random(71)
    for k in range(5):
        a = k * (math.pi / 5.0) + rng_b.uniform(-0.15, 0.15)
        ox, oy = rng_b.uniform(-0.22, 0.22), rng_b.uniform(-0.22, 0.22)
        dx, dy = math.cos(a) * 1.15, math.sin(a) * 1.15
        add_quad(bm_tw, (ox - dx, oy - dy, 0.02), (ox + dx, oy + dy, 0.02), (ox + dx, oy + dy, 1.55), (ox - dx, oy - dy, 1.55), uv_rect=UV_TWIGS_DECID)
    add_snow_pillow(bm_sn, 0.0, 0.0, 0.0, 1.75, 1.65, 0.32, 0, nx=5, ny=5, seed=71)
    add_snow_pillow(bm_sn, 0.28, -0.20, 0.16, 1.05, 0.95, 0.24, 0, nx=4, ny=4, seed=72)
    finalize_mesh("SnowBush_Twigs", bm_tw, [mat_twigs])
    finalize_mesh("SnowBush_Snow", bm_sn, [mat_snow])

    # 2. SnowHedge: trimmed courtyard hedge heavily covered in sculpted snow (spruce left half)
    bm_hb = bmesh.new()
    bm_hs = bmesh.new()
    add_box(bm_hb, 0.0, 0.0, 0.42, 1.05, 3.2, 0.84, uv_rect=(0.06, 0.12, 0.44, 0.88))
    add_snow_pillow(bm_hs, 0.0, 0.0, 0.78, 1.24, 3.36, 0.34, 0, nx=4, ny=7, seed=73)
    add_snow_pillow(bm_hs, 0.0, 0.0, 0.0, 1.58, 3.65, 0.24, 0, nx=4, ny=6, seed=74)
    finalize_mesh("SnowHedge_Body", bm_hb, [mat_bough])
    finalize_mesh("SnowHedge_Snow", bm_hs, [mat_snow])

    # 3. High-detail smooth sculpted 3D Snowbanks & Snowdrifts
    for sname, sx, sy, sh, nx, ny, seed in [
        ("SnowbankLong", 2.1, 6.4, 0.52, 7, 14, 81),
        ("SnowbankCorner", 3.5, 3.2, 0.62, 8, 8, 82),
        ("SnowDriftMound", 4.8, 4.0, 0.44, 8, 8, 83),
    ]:
        bm = bmesh.new()
        add_snow_pillow(bm, 0.0, 0.0, 0.0, sx, sy, sh, 0, nx=nx, ny=ny, seed=seed)
        add_snow_pillow(bm, sx * 0.14, sy * 0.14, 0.0, sx * 0.76, sy * 0.62, sh * 0.72, 0, nx=6, ny=8, seed=seed + 9)
        finalize_mesh(f"{sname}_Snow", bm, [mat_snow])


def build_foliage_glb() -> None:
    reset_scene()
    mat_bark = make_pbr_material(
        "BarkMat",
        albedo="bark_albedo.png",
        rough="bark_rough.png",
        normal="bark_normal.png",
        roughness_val=0.92,
        normal_strength=1.45,
    )
    mat_bough = make_pbr_material(
        "SpruceMat",
        albedo="spruce_bough_rgba.png",
        rough="spruce_bough_rough.png",
        normal="spruce_bough_normal.png",
        roughness_val=1.0,
        normal_strength=1.25,
        alpha_mode="CLIP",
        alpha_clip=0.34,
        double_sided=True,
    )
    mat_twigs = make_pbr_material(
        "TwigsMat",
        albedo="winter_twigs_rgba.png",
        normal="winter_twigs_normal.png",
        roughness_val=0.88,
        normal_strength=1.15,
        alpha_mode="CLIP",
        alpha_clip=0.32,
        double_sided=True,
    )
    mat_snow = make_snow_material("FoliageSnow")

    # Balanced mid-height (~7.8..9.2 m) realistic lush Lithuanian spruces & silver firs ONLY
    build_conifer("SpruceA", height=9.2, base_radius=2.55, tiers=16, is_fir=False, seed=301, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_conifer("SpruceB", height=8.2, base_radius=2.35, tiers=14, is_fir=False, seed=302, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_conifer("FirA", height=8.8, base_radius=2.45, tiers=16, is_fir=True, seed=303, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_conifer("FirB", height=7.8, base_radius=2.20, tiers=14, is_fir=True, seed=304, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_bushes_and_snowbanks(mat_twigs, mat_bough, mat_snow)
    export_glb("foliage.glb")


# ---------------------------------------------------------------------------
# URBAN STREET PROPS, STREETLAMPS, SIGNS & GARAGES (public/assets/urban_props.glb)
# ---------------------------------------------------------------------------
def build_urban_props_glb() -> None:
    reset_scene()
    mat_prop = make_pbr_material(
        "UrbanPropMat",
        albedo="urban_props_albedo.png",
        rough="urban_props_rough.png",
        normal="urban_props_normal.png",
        emissive="urban_props_emissive.png",
        roughness_val=0.72,
        metallic_val=0.22,
        emission_strength=2.1,
        normal_strength=1.1,
    )
    mat_snow = make_snow_material("PropSnow")

    # UVs in urban_props_*.png (1024x1024)
    uv_sign_cross = pil_uv(10, 10, 246, 246, 1024, 1024)
    uv_sign_nostop = pil_uv(262, 6, 506, 250, 1024, 1024)
    uv_garage_door = pil_uv(518, 6, 1018, 250, 1024, 1024)
    uv_util = pil_uv(6, 262, 506, 506, 1024, 1024)
    uv_manhole = pil_uv(518, 262, 762, 506, 1024, 1024)
    uv_drain = pil_uv(774, 262, 1018, 506, 1024, 1024)
    uv_wood = pil_uv(6, 518, 506, 762, 1024, 1024)
    uv_concrete = pil_uv(6, 774, 250, 1018, 1024, 1024)
    uv_saltbin = pil_uv(262, 774, 506, 1018, 1024, 1024)
    uv_lamp = pil_uv(518, 518, 762, 762, 1024, 1024)
    uv_dumpster = pil_uv(774, 518, 1018, 1018, 1024, 1024)
    uv_iron = pil_uv(518, 774, 762, 1018, 1024, 1024)

    # 1. StreetlampMain (8.8 m arched streetlamp like Image 9 — arm extends toward -X!)
    bm, bms = bmesh.new(), bmesh.new()
    add_cylinder(bm, 0.0, 0.0, 0.60, 0.19, 0.16, 1.20, segments=8, uv_rect=uv_concrete)
    add_cylinder(bm, 0.0, 0.0, 4.40, 0.14, 0.08, 7.60, segments=8, uv_rect=uv_concrete)
    # Curved segmented gooseneck arm reaching -2.9 m over the street
    arm_pts = [
        (0.0, 8.10), (-0.18, 8.52), (-0.55, 8.84), (-1.18, 8.98), (-2.05, 8.94), (-2.85, 8.86)
    ]
    for (x0, z0), (x1, z1) in zip(arm_pts, arm_pts[1:]):
        p0, p1 = Vector((x0, 0.0, z0)), Vector((x1, 0.0, z1))
        mid = (p0 + p1) * 0.5
        diff = p1 - p0
        q = Vector((0.0, 0.0, 1.0)).rotation_difference(diff.normalized())
        e = q.to_euler()
        add_cylinder(bm, mid.x, 0.0, mid.z, 0.048, 0.042, diff.length + 0.04, segments=6, rot_x=e.x, rot_y=e.y, rot_z=e.z, uv_rect=uv_iron)
    # Cobra-head luminaire + glowing warm amber sodium lens + snow cap!
    add_box(bm, -2.96, 0.0, 8.85, 0.92, 0.40, 0.19, uv_rect=uv_iron)
    add_box(bm, -2.98, 0.0, 8.74, 0.74, 0.30, 0.08, uv_rect=uv_lamp)
    add_snow_pillow(bms, -2.96, 0.0, 8.94, 0.90, 0.38, 0.10, 0, nx=3, ny=2, seed=201)
    finalize_mesh("StreetlampMain_Body", bm, [mat_prop])
    finalize_mesh("StreetlampMain_Snow", bms, [mat_snow])

    # 2. StreetlampCourtyard (5.6 m footpath / yard lamp pole like Image 7!)
    bm, bms = bmesh.new(), bmesh.new()
    add_cylinder(bm, 0.0, 0.0, 2.80, 0.10, 0.065, 5.60, segments=8, uv_rect=uv_iron)
    add_box(bm, -0.32, 0.0, 5.58, 0.78, 0.28, 0.15, uv_rect=uv_iron)
    add_box(bm, -0.38, 0.0, 5.49, 0.58, 0.22, 0.07, uv_rect=uv_lamp)
    add_snow_pillow(bms, -0.32, 0.0, 5.66, 0.76, 0.28, 0.09, 0, nx=2, ny=2, seed=203)
    finalize_mesh("StreetlampCourtyard_Body", bm, [mat_prop])
    finalize_mesh("StreetlampCourtyard_Snow", bms, [mat_snow])

    # 3. CourtyardBench (1.9 m classic wooden-slat + concrete-leg bench with snow)
    bm, bms = bmesh.new(), bmesh.new()
    for dy in (-0.74, 0.74):
        add_box(bm, 0.0, dy, 0.24, 0.52, 0.10, 0.48, uv_rect=uv_concrete)
        add_box(bm, 0.22, dy, 0.62, 0.07, 0.06, 0.52, rot_y=0.16, uv_rect=uv_iron)
    for sx in (-0.16, 0.0, 0.16):
        add_box(bm, sx, 0.0, 0.49, 0.12, 1.88, 0.045, uv_rect=uv_wood)
    for bz in (0.68, 0.84):
        add_box(bm, 0.24, 0.0, bz, 0.045, 1.88, 0.12, rot_y=0.16, uv_rect=uv_wood)
    add_snow_pillow(bms, -0.02, 0.0, 0.51, 0.46, 1.84, 0.12, 0, nx=2, ny=4, seed=205)
    add_snow_pillow(bms, 0.25, 0.0, 0.90, 0.12, 1.84, 0.08, 0, nx=2, ny=4, seed=206)
    finalize_mesh("CourtyardBench_Body", bm, [mat_prop])
    finalize_mesh("CourtyardBench_Snow", bms, [mat_snow])

    # 4. TrashBin (hooded municipal bin)
    bm, bms = bmesh.new(), bmesh.new()
    add_cylinder(bm, 0.0, 0.0, 0.40, 0.20, 0.23, 0.74, segments=10, uv_rect=uv_dumpster)
    add_cylinder(bm, 0.0, 0.0, 0.90, 0.26, 0.20, 0.12, segments=10, uv_rect=uv_iron)
    for sy in (-0.21, 0.21):
        add_box(bm, 0.0, sy, 0.78, 0.04, 0.03, 0.22, uv_rect=uv_iron)
    add_snow_pillow(bms, 0.0, 0.0, 0.96, 0.44, 0.44, 0.09, 0, nx=2, ny=2, seed=207)
    finalize_mesh("TrashBin_Body", bm, [mat_prop])
    finalize_mesh("TrashBin_Snow", bms, [mat_snow])

    # 5. DumpsterArea (4.6 m x 2.3 m fenced courtyard garbage container area with 2 dumpsters!)
    bm, bms = bmesh.new(), bmesh.new()
    # Concrete pad
    add_box(bm, 0.0, 0.0, 0.04, 2.30, 4.60, 0.08, uv_rect=uv_concrete)
    # 3-sided corrugated metal fence enclosure (open on -X front for access)
    add_box(bm, 1.08, 0.0, 0.88, 0.08, 4.50, 1.66, uv_rect=uv_garage_door)
    for sy in (-2.24, 2.24):
        add_box(bm, 0.0, sy, 0.88, 2.20, 0.08, 1.66, uv_rect=uv_garage_door)
    for sx, sy in [(-1.08, -2.24), (-1.08, 2.24), (1.08, -2.24), (1.08, 2.24), (1.08, 0.0)]:
        add_box(bm, sx, sy, 0.92, 0.10, 0.10, 1.78, uv_rect=uv_iron)
    # 2 green wheeled municipal dumpsters inside
    for dy in (-1.05, 1.05):
        add_box(bm, 0.12, dy, 0.68, 1.08, 1.38, 1.06, uv_rect=uv_dumpster)
        add_box(bm, 0.12, dy, 1.24, 1.14, 1.44, 0.14, uv_rect=uv_iron)
        add_snow_pillow(bms, 0.12, dy, 1.31, 1.10, 1.38, 0.16, 0, nx=3, ny=3, seed=208 + int(dy * 10))
    add_snow_pillow(bms, 1.08, 0.0, 1.71, 0.24, 4.56, 0.12, 0, nx=2, ny=5, seed=209)
    finalize_mesh("DumpsterArea_Body", bm, [mat_prop])
    finalize_mesh("DumpsterArea_Snow", bms, [mat_snow])

    # 6. UtilityBox (electrical / telecom transformer cabinet on concrete plinth)
    bm, bms = bmesh.new(), bmesh.new()
    add_box(bm, 0.0, 0.0, 0.16, 0.78, 1.36, 0.32, uv_rect=uv_concrete)
    add_box(bm, 0.0, 0.0, 0.98, 0.68, 1.26, 1.34, face_uvs={"-x": uv_util, "+x": uv_util}, uv_rect=uv_iron)
    add_box(bm, 0.0, 0.0, 1.68, 0.76, 1.34, 0.08, uv_rect=uv_iron)
    add_snow_pillow(bms, 0.0, 0.0, 1.72, 0.74, 1.32, 0.14, 0, nx=2, ny=3, seed=210)
    finalize_mesh("UtilityBox_Body", bm, [mat_prop])
    finalize_mesh("UtilityBox_Snow", bms, [mat_snow])

    # 7. ConcreteBollard
    bm, bms = bmesh.new(), bmesh.new()
    add_cylinder(bm, 0.0, 0.0, 0.36, 0.17, 0.13, 0.72, segments=8, uv_rect=uv_concrete)
    add_snow_pillow(bms, 0.0, 0.0, 0.72, 0.28, 0.28, 0.09, 0, nx=2, ny=2, seed=211)
    finalize_mesh("ConcreteBollard_Body", bm, [mat_prop])
    finalize_mesh("ConcreteBollard_Snow", bms, [mat_snow])

    # 8. MetalRailing (3.0 m low tubular courtyard fence)
    bm, bms = bmesh.new(), bmesh.new()
    for dy in (-1.42, 0.0, 1.42):
        add_cylinder(bm, 0.0, dy, 0.42, 0.032, 0.032, 0.84, segments=6, uv_rect=uv_iron)
    for hz in (0.34, 0.78):
        add_box(bm, 0.0, 0.0, hz, 0.05, 3.00, 0.05, uv_rect=uv_iron)
    add_snow_pillow(bms, 0.0, 0.0, 0.80, 0.10, 2.96, 0.06, 0, nx=2, ny=5, seed=212)
    finalize_mesh("MetalRailing_Body", bm, [mat_prop])
    finalize_mesh("MetalRailing_Snow", bms, [mat_snow])

    # 9. Lithuanian Road Signs (Crosswalk & No Stopping — Images 6 & 9!)
    for sname, uv_face, is_round in [
        ("SignCrosswalk", uv_sign_cross, False),
        ("SignNoStop", uv_sign_nostop, True),
    ]:
        bm, bms = bmesh.new(), bmesh.new()
        add_cylinder(bm, 0.0, 0.0, 1.52, 0.038, 0.035, 3.04, segments=8, uv_rect=uv_iron)
        if is_round:
            cyl_faces = add_cylinder(
                bm, 0.0, -0.05, 2.68, 0.34, 0.34, 0.036, segments=24, rot_x=math.pi / 2, uv_rect=uv_iron
            )
            # Map radial circular UVs strictly inside the red circle [272..496, 16..240] directly onto the
            # closed manifold front cylinder cap (ZERO black square, ZERO normal-flip risk!)
            uv_layer = bm.loops.layers.uv.verify()
            uc = 384.0 / 1024.0
            vc = 1.0 - 128.0 / 1024.0
            ru = 108.0 / 1024.0
            rv = 108.0 / 1024.0
            for f in cyl_faces:
                if f.normal.y < -0.9:
                    f.smooth = False
                    for loop in f.loops:
                        co = loop.vert.co
                        dx = co.x / 0.34
                        dz = (co.z - 2.68) / 0.34
                        loop[uv_layer].uv = (uc + dx * ru, vc + dz * rv)
            add_snow_pillow(bms, 0.0, -0.05, 3.00, 0.30, 0.10, 0.055, 0, nx=2, ny=2, seed=213)
        else:
            add_box(bm, 0.0, -0.04, 2.68, 0.68, 0.04, 0.68, face_uvs={"-y": uv_face, "+y": uv_face}, uv_rect=uv_iron)
            add_snow_pillow(bms, 0.0, -0.04, 3.02, 0.56, 0.14, 0.07, 0, nx=2, ny=2, seed=213)
        finalize_mesh(f"{sname}_Body", bm, [mat_prop])
        finalize_mesh(f"{sname}_Snow", bms, [mat_snow])

    # 10. ManholeCover (concrete collar + cast-iron lid) & DrainGrate (curb catch basin)
    bm = bmesh.new()
    add_cylinder(bm, 0.0, 0.0, 0.008, 0.56, 0.52, 0.016, segments=16, uv_rect=uv_concrete)
    add_cylinder(bm, 0.0, 0.0, 0.016, 0.42, 0.41, 0.014, segments=16, uv_rect=uv_manhole)
    finalize_mesh("ManholeCover_Body", bm, [mat_prop])

    bm = bmesh.new()
    add_box(bm, 0.0, 0.0, 0.009, 0.62, 0.78, 0.018, uv_rect=uv_concrete)
    add_box(bm, 0.0, 0.0, 0.017, 0.48, 0.64, 0.012, uv_rect=uv_drain)
    finalize_mesh("DrainGrate_Body", bm, [mat_prop])

    # 10b. Flush Natural Road Potholes (weathered crumbling asphalt lip + glossy wet slush puddle center!)
    mat_puddle = make_pbr_material(
        "RoadPuddleMat",
        base_color=(0.07, 0.085, 0.11, 1.0),
        roughness_val=0.06,
        metallic_val=0.22,
    )
    mat_pot_rim = make_pbr_material(
        "RoadPotholeRimMat",
        base_color=(0.24, 0.25, 0.27, 1.0),
        roughness_val=0.86,
        metallic_val=0.0,
    )
    mat_slush = make_pbr_material(
        "RoadSlushMat",
        base_color=(0.34, 0.32, 0.30, 1.0),
        roughness_val=0.88,
        metallic_val=0.0,
    )
    for pname, rx, ry, seed in [("RoadPotholeA", 0.56, 0.76, 301), ("RoadPotholeB", 0.42, 0.60, 302)]:
        rng_p = random.Random(seed)
        bm_rim = bmesh.new()
        bm_wet = bmesh.new()
        uv_r = bm_rim.loops.layers.uv.verify()
        uv_w = bm_wet.loops.layers.uv.verify()
        n_seg = 16
        outer_v, inner_v, wet_v = [], [], []
        wet_center = bm_wet.verts.new((0.0, 0.0, 0.005))
        for i in range(n_seg):
            a = (i / n_seg) * math.pi * 2.0
            rad_j = 0.76 + 0.34 * math.sin(a * 3.0 + seed) + 0.14 * rng_p.random()
            ox, oy = math.cos(a) * rx * rad_j, math.sin(a) * ry * rad_j
            ix, iy = ox * 0.74, oy * 0.74
            outer_v.append(bm_rim.verts.new((ox, oy, 0.001)))
            inner_v.append(bm_rim.verts.new((ix, iy, 0.011)))
            wet_v.append(bm_wet.verts.new((ix * 1.04, iy * 1.04, 0.006)))
        for i in range(n_seg):
            j = (i + 1) % n_seg
            f = bm_rim.faces.new((outer_v[i], outer_v[j], inner_v[j], inner_v[i]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_r].uv = (0.12, 0.88)
            fw = bm_wet.faces.new((wet_center, wet_v[i], wet_v[j]))
            fw.smooth = True
            for loop in fw.loops:
                loop[uv_w].uv = (0.5, 0.5)
        finalize_mesh(f"{pname}_Rim", bm_rim, [mat_pot_rim])
        finalize_mesh(f"{pname}_Wet", bm_wet, [mat_puddle])

    # 10c. Dirty frozen road-slush chunks dropped from car wheel arches along gutters
    bm_sc = bmesh.new()
    add_snow_pillow(bm_sc, 0.0, 0.0, 0.0, 0.52, 0.68, 0.14, 0, nx=5, ny=5, seed=310)
    add_snow_pillow(bm_sc, 0.34, -0.22, 0.0, 0.32, 0.38, 0.10, 0, nx=4, ny=4, seed=311)
    finalize_mesh("SlushChunk_Slush", bm_sc, [mat_slush])

    # 10d. Iconic Lithuanian yellow winter grit/salt box ("SMĖLIS") placed near sidewalks & crossings
    bm, bms = bmesh.new(), bmesh.new()
    add_box(bm, 0.0, 0.0, 0.42, 0.84, 1.18, 0.84, face_uvs={"-x": uv_saltbin, "+x": uv_saltbin, "-y": uv_saltbin, "+y": uv_saltbin}, uv_rect=uv_saltbin)
    add_box(bm, 0.0, 0.0, 0.87, 0.90, 1.24, 0.09, uv_rect=uv_saltbin)
    add_snow_pillow(bms, 0.0, 0.0, 0.91, 0.88, 1.20, 0.14, 0, nx=4, ny=5, seed=315)
    finalize_mesh("SaltBin_Body", bm, [mat_prop])
    finalize_mesh("SaltBin_Snow", bms, [mat_snow])

    # 11. GarageUnit (6.8 m x 3.44 m Soviet perimeter concrete garage bay with steel doors — Image 1!)
    bm, bms = bmesh.new(), bmesh.new()
    add_box(bm, 0.0, 0.0, 1.54, 6.80, 3.44, 3.08, uv_rect=uv_concrete)
    # Recessed dark door opening & double weathered steel garage doors on -X (or +X)
    add_box(bm, -3.42, 0.0, 1.38, 0.10, 2.94, 2.62, face_uvs={"-x": uv_garage_door}, uv_rect=uv_iron)
    add_box(bm, 3.42, 0.0, 1.38, 0.10, 2.94, 2.62, face_uvs={"+x": uv_garage_door}, uv_rect=uv_iron)
    # Concrete roof coping + thick sculpted winter snow
    add_box(bm, 0.0, 0.0, 3.16, 7.06, 3.50, 0.18, uv_rect=uv_concrete)
    add_snow_pillow(bms, 0.0, 0.0, 3.25, 7.02, 3.46, 0.24, 0, nx=4, ny=3, seed=220)
    finalize_mesh("GarageUnit_Body", bm, [mat_prop])
    finalize_mesh("GarageUnit_Snow", bms, [mat_snow])

    export_glb("urban_props.glb")


def main() -> None:
    build_foliage_glb()
    if "--foliage-only" not in sys.argv:
        build_urban_props_glb()


if __name__ == "__main__":
    main()
