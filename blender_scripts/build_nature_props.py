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
# 6 realistic snow-covered Lithuanian winter tree species:
#   SpruceTall (Eglė 11.4m), SpruceMed (Eglė 7.8m), PineTall (Pušis 12.6m),
#   BirchTree (Beržas 10.4m), DeciduousTree (Liepa 10.6m), MapleTree (Klevas 9.8m)
# ---------------------------------------------------------------------------

# 4-strip Lithuanian Bark Atlas UVs (1024x1024 -> 4 vertical strips of 256x1024)
UV_BARK_BIRCH = pil_uv(4, 4, 252, 1020, 1024, 1024)
UV_BARK_PINE = pil_uv(260, 4, 508, 1020, 1024, 1024)
UV_BARK_SPRUCE = pil_uv(516, 4, 764, 1020, 1024, 1024)
UV_BARK_DECID = pil_uv(772, 4, 1020, 1020, 1024, 1024)

# Conifer bough fronds atlas UVs (1024x1024: top half spruce, bottom half Scots pine)
UV_FROND_SPRUCE = pil_uv(6, 6, 1018, 506, 1024, 1024)
UV_FROND_PINE = pil_uv(6, 518, 1018, 1018, 1024, 1024)

# Frosted winter twig spray atlas UVs (2048x1024: left weeping birch, right linden/maple)
UV_TWIGS_BIRCH = (0.0, 0.0, 0.5, 1.0)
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
    add_under_sprig: bool = True,
) -> None:
    """Build an arching 3D conifer bough frond (V-trough + subtle upturned tip + intersecting under-sprig)
    with a draped 3D sculpted snow cushion following its droop curve."""
    u0, v0, u1, v1 = uv_rect
    uv_b = bm_bough.loops.layers.uv.verify()
    uv_s = bm_snow.loops.layers.uv.verify()

    fwd = Vector((math.cos(yaw), math.sin(yaw), 0.0))
    side = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    n_len = 4
    n_w = 3

    def bough_z(t: float) -> float:
        # Arch slightly outward, sag gently under snow load, subtle upward sweep at needle tip
        return -droop * math.sin(t * math.pi * 0.72) + droop * 0.24 * (t ** 3)

    # Primary arching V-trough frond
    grid = []
    for il in range(n_len + 1):
        t = il / n_len
        hw = width * 0.5 * (0.34 + 0.66 * math.sin(min(1.0, t * 1.15) * math.pi * 0.85))
        pz = bough_z(t)
        row = []
        for iw in range(n_w):
            ft = (iw / (n_w - 1)) * 2.0 - 1.0  # -1, 0, +1
            dip = -abs(ft) * width * 0.14 * (1.0 - t * 0.35)
            pt = origin + fwd * (t * reach) + side * (ft * hw) + Vector((0.0, 0.0, pz + dip))
            row.append(bm_bough.verts.new(pt))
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

    # Angled intersecting under-sprig plane for rich 3D needle volume from low angles
    if add_under_sprig:
        twist = rng.uniform(0.32, 0.48) * (1 if rng.random() < 0.5 else -1)
        s_vec = side * math.cos(twist) + Vector((0.0, 0.0, math.sin(twist)))
        s_rows = []
        for il in range(3):
            t = il / 2.0
            hw = width * 0.44 * (0.4 + 0.6 * (1.0 - t * 0.5))
            c = origin + fwd * (t * reach * 0.94) + Vector((0.0, 0.0, bough_z(t) - 0.08))
            s_rows.append([bm_bough.verts.new(c - s_vec * hw), bm_bough.verts.new(c + s_vec * hw)])
        for il in range(2):
            va = v0 + (v1 - v0) * (il / 2.0)
            vb = v0 + (v1 - v0) * ((il + 1) / 2.0)
            f = bm_bough.faces.new((s_rows[il][0], s_rows[il][1], s_rows[il + 1][1], s_rows[il + 1][0]))
            f.smooth = True
            for loop, uv in zip(f.loops, [(u0, va), (u1, va), (u1, vb), (u0, vb)]):
                loop[uv_b].uv = uv

    # Draped 3D curved snow cushion hugging the upper side of the drooping bough frond
    if snow_thick > 0.01:
        top_grid = []
        bot_grid = []
        for il in range(n_len + 1):
            t = il / n_len
            len_env = math.sin(t * math.pi) ** 0.45 if 0 < t < 1 else 0.25
            hw = width * 0.36 * (0.45 + 0.55 * len_env) * rng.uniform(0.92, 1.08)
            pz = bough_z(t)
            t_row, b_row = [], []
            for iw in range(n_w):
                ft = (iw / (n_w - 1)) * 2.0 - 1.0
                crown = (1.0 - ft * ft * 0.72) * snow_thick * (0.45 + 0.55 * len_env)
                dip = -abs(ft) * width * 0.09
                base_p = origin + fwd * (0.08 * reach + t * reach * 0.84) + side * (ft * hw) + Vector((0.0, 0.0, pz + dip + 0.02))
                t_row.append(bm_snow.verts.new(base_p + Vector((0.0, 0.0, crown))))
                b_row.append(bm_snow.verts.new(base_p - Vector((0.0, 0.0, 0.02))))
            top_grid.append(t_row)
            bot_grid.append(b_row)
        for il in range(n_len):
            for iw in range(n_w - 1):
                ft_f = bm_snow.faces.new((top_grid[il][iw], top_grid[il][iw + 1], top_grid[il + 1][iw + 1], top_grid[il + 1][iw]))
                ft_f.smooth = True
                for loop, uv in zip(ft_f.loops, [(iw / 2, il / n_len), ((iw + 1) / 2, il / n_len), ((iw + 1) / 2, (il + 1) / n_len), (iw / 2, (il + 1) / n_len)]):
                    loop[uv_s].uv = uv
        # Stitch outer snow skirt edges cleanly so snow pads read solid from low street angles
        for il in range(n_len):
            for col_i, flip in ((0, True), (n_w - 1, False)):
                verts = (bot_grid[il][col_i], bot_grid[il + 1][col_i], top_grid[il + 1][col_i], top_grid[il][col_i])
                if flip:
                    verts = (verts[0], verts[3], verts[2], verts[1])
                fs = bm_snow.faces.new(verts)
                fs.smooth = True
                for loop in fs.loops:
                    loop[uv_s].uv = (0.5, il / n_len)


def add_twig_cluster(
    bm_twigs: bmesh.types.BMesh,
    center: Vector,
    w: float,
    h: float,
    uv_rect: tuple[float, float, float, float],
    pendulous: bool,
    rng: random.Random,
) -> None:
    """Compact 3-card 3D frosted twig cluster placed at real branch tips (no giant trunk billboards!)."""
    base_a = rng.random() * math.pi
    z_shift = -h * 0.34 if pendulous else h * 0.16
    for k in range(3):
        a = base_a + k * (math.pi / 3.0) + rng.uniform(-0.18, 0.18)
        tilt = rng.uniform(-0.18, 0.18)
        dx, dy = math.cos(a) * w * 0.5, math.sin(a) * w * 0.5
        tx, ty = -math.sin(a) * tilt * h * 0.5, math.cos(a) * tilt * h * 0.5
        cx, cy, cz = center.x, center.y, center.z + z_shift
        add_quad(
            bm_twigs,
            (cx - dx - tx, cy - dy - ty, cz - h * 0.5),
            (cx + dx - tx, cy + dy - ty, cz - h * 0.5),
            (cx + dx + tx, cy + dy + ty, cz + h * 0.5),
            (cx - dx + tx, cy - dy + ty, cz + h * 0.5),
            uv_rect=uv_rect,
        )


def build_spruce(
    name: str,
    height: float,
    base_radius: float,
    tiers: int,
    seed: int,
    mat_bark: bpy.types.Material,
    mat_bough: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    """Realistic Lithuanian Norway Spruce (Eglė) with individual arching 3D bough fronds & snow cushions."""
    rng = random.Random(seed)
    bm_tr, bm_bg, bm_sn = bmesh.new(), bmesh.new(), bmesh.new()

    # Tapered slightly curved spruce trunk anchored 0.45 m underground for slope/hill safety
    sway_x = rng.uniform(-0.14, 0.14)
    sway_y = rng.uniform(-0.14, 0.14)
    trunk_pts = [
        Vector((0.0, 0.0, -0.45)),
        Vector((0.0, 0.0, height * 0.18)),
        Vector((sway_x * 0.5, sway_y * 0.5, height * 0.45)),
        Vector((sway_x, sway_y, height * 0.72)),
        Vector((sway_x * 0.6, sway_y * 0.6, height * 0.94)),
    ]
    add_curved_branch(bm_tr, None, trunk_pts, 0.24 if height > 9.5 else 0.18, 0.035, 8, UV_BARK_SPRUCE, snow_cap=False)

    # Irregular whorls of individual drooping 3D spruce bough fronds
    for t in range(tiers):
        k = t / max(1, tiers - 1)
        z_tier = 0.62 + k * (height - 1.35)
        tx = sway_x * (0.5 + 0.5 * math.sin(k * math.pi))
        ty = sway_y * (0.5 + 0.5 * math.sin(k * math.pi))
        reach_base = base_radius * ((1.0 - k * 0.86) ** 0.82) + 0.24
        n_boughs = 7 if k < 0.35 else 6 if k < 0.70 else 5 if k < 0.90 else 4
        yaw_off = t * 0.68 + rng.uniform(-0.18, 0.18)
        for bi in range(n_boughs):
            yaw = yaw_off + (bi / n_boughs) * math.pi * 2.0 + rng.uniform(-0.22, 0.22)
            reach = reach_base * rng.uniform(0.84, 1.12)
            width = reach * rng.uniform(0.58, 0.76)
            droop = reach * (0.34 - 0.14 * k)
            orig = Vector((tx, ty, z_tier + rng.uniform(-0.14, 0.14)))
            # Inner woody branch stub visible under lower whorls
            if k < 0.55:
                b_end = orig + Vector((math.cos(yaw) * reach * 0.48, math.sin(yaw) * reach * 0.48, -droop * 0.35))
                add_curved_branch(bm_tr, None, [orig, b_end], 0.055 * (1 - k * 0.5), 0.02, 5, UV_BARK_SPRUCE, snow_cap=False)
            add_conifer_bough(
                bm_bg,
                bm_sn,
                orig,
                yaw,
                reach,
                width,
                droop,
                UV_FROND_SPRUCE,
                snow_thick=(0.15 if t % 2 == 0 else 0.11) * (1.0 - k * 0.45),
                rng=rng,
                add_under_sprig=(k < 0.82),
            )

    # Narrow snowy leader spire tuft at crown apex
    add_conifer_bough(bm_bg, bm_sn, Vector((sway_x * 0.6, sway_y * 0.6, height - 0.95)), 0.0, 0.65, 0.46, -0.45, UV_FROND_SPRUCE, 0.09, rng, True)
    add_conifer_bough(bm_bg, bm_sn, Vector((sway_x * 0.6, sway_y * 0.6, height - 0.95)), 2.1, 0.65, 0.46, -0.45, UV_FROND_SPRUCE, 0.09, rng, True)
    add_conifer_bough(bm_bg, bm_sn, Vector((sway_x * 0.6, sway_y * 0.6, height - 0.95)), 4.2, 0.65, 0.46, -0.45, UV_FROND_SPRUCE, 0.09, rng, True)

    finalize_mesh(f"{name}_Trunk", bm_tr, [mat_bark])
    finalize_mesh(f"{name}_Boughs", bm_bg, [mat_bough])
    finalize_mesh(f"{name}_Snow", bm_sn, [mat_snow])


def build_scots_pine(
    name: str,
    height: float,
    seed: int,
    mat_bark: bpy.types.Material,
    mat_bough: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    """Iconic Lithuanian Scots Pine (Pušis): bare fissured dark lower trunk transitioning to flaky
    warm cinnamon-orange upper bark, gnarly spreading upper boughs, blue-green needle tufts & snow."""
    rng = random.Random(seed)
    bm_tr, bm_bg, bm_sn = bmesh.new(), bmesh.new(), bmesh.new()

    lean_x = rng.uniform(-0.35, 0.35)
    lean_y = rng.uniform(-0.35, 0.35)
    trunk_pts = [
        Vector((0.0, 0.0, -0.45)),
        Vector((lean_x * 0.15, lean_y * 0.12, height * 0.22)),
        Vector((lean_x * 0.55, lean_y * 0.38, height * 0.48)),
        Vector((lean_x * 0.85, lean_y * 0.72, height * 0.72)),
        Vector((lean_x * 1.05, lean_y * 0.95, height * 0.90)),
    ]
    add_curved_branch(bm_tr, None, trunk_pts, 0.28, 0.085, 8, UV_BARK_PINE, snow_cap=False)

    # A couple of weathered bare lower stub branches along the bare middle trunk
    for sh, sa in ((0.38, 0.8), (0.47, 3.6), (0.54, 5.1)):
        base = trunk_pts[1].lerp(trunk_pts[3], (sh - 0.22) / 0.50)
        end = base + Vector((math.cos(sa) * 1.15, math.sin(sa) * 1.15, rng.uniform(-0.18, 0.18)))
        add_curved_branch(bm_tr, bm_sn, [base, (base + end) * 0.5 + Vector((0, 0, 0.10)), end], 0.06, 0.022, 5, UV_BARK_PINE, snow_cap=True, snow_scale=0.65, v_range=(0.55, 0.95))

    # Asymmetric picturesque high crown (z = 0.58..1.0 * height)
    n_limbs = 9
    for i in range(n_limbs):
        k = i / (n_limbs - 1)
        z_t = 0.58 + k * 0.32
        base = trunk_pts[2].lerp(trunk_pts[4], (z_t - 0.48) / 0.42)
        ang = i * 2.39996 + rng.uniform(-0.32, 0.32)
        spread = (2.85 - k * 1.15) * rng.uniform(0.84, 1.18)
        rise = rng.uniform(0.45, 1.25) + k * 0.65
        mid = base + Vector((math.cos(ang) * spread * 0.54, math.sin(ang) * spread * 0.54, rise * 0.36 + rng.uniform(-0.15, 0.22)))
        end = base + Vector((math.cos(ang) * spread, math.sin(ang) * spread, rise))
        add_curved_branch(bm_tr, bm_sn, [base, mid, end], 0.11 * (1 - k * 0.35), 0.04, 6, UV_BARK_PINE, snow_cap=True, snow_scale=0.72, v_range=(0.58, 0.98))

        # Clusters of arching pine needle bough pads with heavy sculpted snow cushions at limb ends
        for j in range(3):
            pa = ang + (j - 1) * 0.58 + rng.uniform(-0.18, 0.18)
            p_orig = mid.lerp(end, 0.55 + j * 0.22)
            p_reach = rng.uniform(1.35, 1.95) * (1.0 - k * 0.22)
            add_conifer_bough(bm_bg, bm_sn, p_orig, pa, p_reach, p_reach * 0.92, p_reach * 0.12, UV_FROND_PINE, 0.14, rng, True)
            # Side needle pad fork
            if j == 1:
                fork_end = mid + Vector((math.cos(pa + 0.65) * 1.05, math.sin(pa + 0.65) * 1.05, 0.28))
                add_curved_branch(bm_tr, bm_sn, [mid, fork_end], 0.055, 0.025, 5, UV_BARK_PINE, snow_cap=True, v_range=(0.62, 0.98))
                add_conifer_bough(bm_bg, bm_sn, fork_end, pa + 0.65, 1.25, 1.15, 0.10, UV_FROND_PINE, 0.13, rng, True)

    # Rounded umbrella crown cap pads
    top = trunk_pts[-1]
    for bi in range(4):
        yaw = bi * (math.pi * 0.5) + rng.uniform(-0.25, 0.25)
        add_conifer_bough(bm_bg, bm_sn, top + Vector((0, 0, 0.15)), yaw, 1.75, 1.55, 0.12, UV_FROND_PINE, 0.16, rng, True)

    finalize_mesh(f"{name}_Trunk", bm_tr, [mat_bark])
    finalize_mesh(f"{name}_Boughs", bm_bg, [mat_bough])
    finalize_mesh(f"{name}_Snow", bm_sn, [mat_snow])


def build_birch_tree(
    name: str,
    height: float,
    seed: int,
    mat_bark: bpy.types.Material,
    mat_twigs: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    """Lithuanian Silver Birch (Beržas): graceful white-barked trunk with black fissured base,
    curved ascending 3D branches, snow ribbons & compact pendulous frosted twig/catkin tip clusters."""
    rng = random.Random(seed)
    bm_tr, bm_tw, bm_sn = bmesh.new(), bmesh.new(), bmesh.new()

    sx = rng.uniform(-0.24, 0.24)
    sy = rng.uniform(-0.24, 0.24)
    trunk_pts = [
        Vector((0.0, 0.0, -0.45)),
        Vector((sx * 0.25, sy * 0.15, height * 0.22)),
        Vector((sx * 0.72, sy * 0.55, height * 0.48)),
        Vector((sx * 0.95, sy * 0.85, height * 0.72)),
        Vector((sx * 1.15, sy * 1.05, height * 0.92)),
    ]
    add_curved_branch(bm_tr, None, trunk_pts, 0.18, 0.04, 8, UV_BARK_BIRCH, snow_cap=False)

    # Secondary upper fork leader for authentic graceful Silver Birch silhouette
    fork_base = trunk_pts[2].lerp(trunk_pts[3], 0.35)
    f_ang = rng.random() * math.pi * 2.0
    fork_pts = [
        fork_base,
        fork_base + Vector((math.cos(f_ang) * 0.65, math.sin(f_ang) * 0.65, height * 0.14)),
        fork_base + Vector((math.cos(f_ang) * 1.15, math.sin(f_ang) * 1.15, height * 0.29)),
    ]
    add_curved_branch(bm_tr, bm_sn, fork_pts, 0.09, 0.032, 6, UV_BARK_BIRCH, snow_cap=True, snow_scale=0.68, v_range=(0.35, 0.98))
    add_twig_cluster(bm_tw, fork_pts[-1], 2.1, 2.2, UV_TWIGS_BIRCH, pendulous=True, rng=rng)

    # 11 curved ascending primary limbs -> weeping secondary shoots & pendulous twig clusters
    n_main = 11
    for i in range(n_main):
        k = i / (n_main - 1)
        t_h = 0.36 + k * 0.50
        seg = min(3, int(t_h * 4))
        lt = (t_h * 4) - seg
        base = trunk_pts[seg].lerp(trunk_pts[seg + 1], lt)
        ang = i * 2.39996 + rng.uniform(-0.24, 0.24)
        spread = height * (0.28 * (1.0 - k * 0.52)) * rng.uniform(0.84, 1.16)
        rise = height * rng.uniform(0.14, 0.24) * (1.0 - k * 0.2)
        mid = base + Vector((math.cos(ang) * spread * 0.55, math.sin(ang) * spread * 0.55, rise * 0.68))
        # Subtle graceful downward arch at limb tip
        end = base + Vector((math.cos(ang) * spread, math.sin(ang) * spread, rise * 0.85))
        add_curved_branch(bm_tr, bm_sn, [base, mid, end], 0.068 * (1 - k * 0.42), 0.022, 6, UV_BARK_BIRCH, snow_cap=True, snow_scale=0.72, v_range=(0.35, 0.98))
        add_twig_cluster(bm_tw, end, rng.uniform(1.85, 2.45), rng.uniform(2.0, 2.65), UV_TWIGS_BIRCH, pendulous=True, rng=rng)

        # Two secondary forks per lower/mid primary limb
        for sgn in (-1, 1):
            if k > 0.78 and sgn > 0:
                continue
            sa = ang + sgn * rng.uniform(0.42, 0.78)
            slen = spread * rng.uniform(0.48, 0.66)
            sub_mid = mid + Vector((math.cos(sa) * slen * 0.55, math.sin(sa) * slen * 0.55, rise * 0.25))
            sub_end = mid + Vector((math.cos(sa) * slen, math.sin(sa) * slen, rise * 0.10))
            add_curved_branch(bm_tr, bm_sn, [mid, sub_mid, sub_end], 0.036, 0.015, 5, UV_BARK_BIRCH, snow_cap=True, snow_scale=0.68, v_range=(0.45, 0.98))
            add_twig_cluster(bm_tw, sub_end, rng.uniform(1.65, 2.15), rng.uniform(1.85, 2.35), UV_TWIGS_BIRCH, pendulous=True, rng=rng)

    add_twig_cluster(bm_tw, trunk_pts[-1], 1.9, 2.2, UV_TWIGS_BIRCH, pendulous=True, rng=rng)

    finalize_mesh(f"{name}_Trunk", bm_tr, [mat_bark])
    finalize_mesh(f"{name}_Canopy", bm_tw, [mat_twigs])
    finalize_mesh(f"{name}_Snow", bm_sn, [mat_snow])


def build_deciduous_tree(
    name: str,
    height: float,
    broad_maple: bool,
    seed: int,
    mat_bark: bpy.types.Material,
    mat_twigs: bpy.types.Material,
    mat_snow: bpy.types.Material,
) -> None:
    """Realistic Lithuanian Small-leaved Linden (Liepa) or Norway Maple (Klevas) with thick buttressed
    furrowed trunk, 3-order curved 3D branches, snow ribbons/crotches & frosted tip clusters."""
    rng = random.Random(seed)
    bm_tr, bm_tw, bm_sn = bmesh.new(), bmesh.new(), bmesh.new()

    fork_z = height * (0.28 if broad_maple else 0.32)
    r_base = 0.27 if broad_maple else 0.28
    trunk_pts = [
        Vector((0.0, 0.0, -0.45)),
        Vector((rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), fork_z * 0.45)),
        Vector((rng.uniform(-0.14, 0.14), rng.uniform(-0.14, 0.14), fork_z)),
    ]
    add_curved_branch(bm_tr, None, trunk_pts, r_base, r_base * 0.68, 8, UV_BARK_DECID, snow_cap=False)

    # Crotch snow cushion nestled inside the main trunk fork
    fork_top = trunk_pts[-1]
    add_snow_pillow(bm_sn, fork_top.x, fork_top.y, fork_top.z + 0.05, 0.46, 0.46, 0.16, 0, nx=3, ny=3, seed=seed + 5)

    n_boughs = 7 if broad_maple else 6
    for i in range(n_boughs):
        ang = (i / n_boughs) * math.pi * 2.0 + rng.uniform(-0.28, 0.28)
        elev = rng.uniform(0.38, 0.68) if broad_maple else rng.uniform(0.56, 0.94)
        b_len = height * (rng.uniform(0.42, 0.56) if broad_maple else rng.uniform(0.44, 0.58))
        p0 = fork_top - Vector((0, 0, rng.uniform(0.0, 0.45)))
        p1 = p0 + Vector((math.cos(ang) * b_len * 0.46, math.sin(ang) * b_len * 0.46, b_len * elev * 0.48))
        p2 = p0 + Vector((math.cos(ang + rng.uniform(-0.16, 0.16)) * b_len, math.sin(ang + rng.uniform(-0.16, 0.16)) * b_len, b_len * elev * 0.88))
        add_curved_branch(bm_tr, bm_sn, [p0, p1, p2], r_base * 0.42, 0.068, 6, UV_BARK_DECID, snow_cap=True, snow_scale=0.80)

        # Secondary limbs fanning outward and upward
        for j, sgn in enumerate((-1, 0, 1)):
            sa = ang + sgn * rng.uniform(0.44, 0.82)
            s_origin = p1.lerp(p2, 0.35 + j * 0.30)
            s_len = b_len * rng.uniform(0.48, 0.68)
            s_elev = rng.uniform(0.30, 0.68) if sgn != 0 else rng.uniform(0.52, 0.86)
            s_mid = s_origin + Vector((math.cos(sa) * s_len * 0.52, math.sin(sa) * s_len * 0.52, s_len * s_elev * 0.56))
            s_end = s_origin + Vector((math.cos(sa) * s_len, math.sin(sa) * s_len, s_len * s_elev))
            add_curved_branch(bm_tr, bm_sn, [s_origin, s_mid, s_end], 0.072, 0.025, 5, UV_BARK_DECID, snow_cap=True, snow_scale=0.75)
            add_twig_cluster(bm_tw, s_end, rng.uniform(2.0, 2.6), rng.uniform(1.85, 2.35), UV_TWIGS_DECID, pendulous=False, rng=rng)

            # Tertiary twigs on side limbs for airy dome fullness
            if sgn != 0:
                ta = sa + sgn * rng.uniform(0.38, 0.68)
                t_end = s_mid + Vector((math.cos(ta) * s_len * 0.56, math.sin(ta) * s_len * 0.56, s_len * 0.32))
                add_curved_branch(bm_tr, bm_sn, [s_mid, t_end], 0.036, 0.016, 4, UV_BARK_DECID, snow_cap=True, snow_scale=0.68)
                add_twig_cluster(bm_tw, t_end, rng.uniform(1.75, 2.25), rng.uniform(1.65, 2.15), UV_TWIGS_DECID, pendulous=False, rng=rng)

    # Central leader limb rising into upper crown
    l_end = fork_top + Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), height * (0.64 if broad_maple else 0.68)))
    add_curved_branch(bm_tr, bm_sn, [fork_top, fork_top.lerp(l_end, 0.5) + Vector((0.18, -0.14, 0)), l_end], r_base * 0.38, 0.04, 6, UV_BARK_DECID, snow_cap=True)
    add_twig_cluster(bm_tw, l_end, 2.4, 2.2, UV_TWIGS_DECID, pendulous=False, rng=rng)

    finalize_mesh(f"{name}_Trunk", bm_tr, [mat_bark])
    finalize_mesh(f"{name}_Canopy", bm_tw, [mat_twigs])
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

    # 2. SnowHedge: trimmed courtyard hedge heavily covered in sculpted snow (uses top spruce-needle half)
    bm_hb = bmesh.new()
    bm_hs = bmesh.new()
    add_box(bm_hb, 0.0, 0.0, 0.42, 1.05, 3.2, 0.84, uv_rect=(0.15, 0.56, 0.85, 0.94))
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
        normal="spruce_bough_normal.png",
        roughness_val=0.86,
        normal_strength=1.25,
        alpha_mode="CLIP",
        alpha_clip=0.36,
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

    build_spruce("SpruceTall", height=11.4, base_radius=2.65, tiers=14, seed=101, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_spruce("SpruceMed", height=7.8, base_radius=2.15, tiers=10, seed=102, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_scots_pine("PineTall", height=12.6, seed=105, mat_bark=mat_bark, mat_bough=mat_bough, mat_snow=mat_snow)
    build_birch_tree("BirchTree", height=10.4, seed=103, mat_bark=mat_bark, mat_twigs=mat_twigs, mat_snow=mat_snow)
    build_deciduous_tree("DeciduousTree", height=10.6, broad_maple=False, seed=104, mat_bark=mat_bark, mat_twigs=mat_twigs, mat_snow=mat_snow)
    build_deciduous_tree("MapleTree", height=9.8, broad_maple=True, seed=106, mat_bark=mat_bark, mat_twigs=mat_twigs, mat_snow=mat_snow)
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
