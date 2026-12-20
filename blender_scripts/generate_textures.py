#!/usr/bin/env python3
"""Procedural PBR texture atlas generator for the Winter Post-Soviet Lithuanian City overhaul.

Generates albedo, roughness, normal, and emissive PNG maps in blender_scripts/textures/.
Blender scripts pack these into Draco-compressed GLBs using WebP compression.
"""

from __future__ import annotations

import math
import os
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parent / "textures"
OUT_DIR.mkdir(parents=True, exist_ok=True)

FONT_SANS_BOLD = "/usr/share/fonts/noto/NotoSans-Bold.ttf"
FONT_SANS_REG = "/usr/share/fonts/noto/NotoSans-Regular.ttf"
FONT_SERIF_BOLD = "/usr/share/fonts/noto/NotoSerif-Bold.ttf"
FONT_MONO_BOLD = "/usr/share/fonts/noto/NotoSansMono-Bold.ttf"


def get_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    for candidate in (path, FONT_SANS_BOLD, "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf"):
        if os.path.exists(candidate):
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def clamp_u8(v: float) -> int:
    return 0 if v < 0 else 255 if v > 255 else int(v)


def value_noise_2d(w: int, h: int, seed: int, octaves: list[tuple[int, int, float]]) -> list[float]:
    rng = random.Random(seed)
    acc = [0.0] * (w * h)
    for nx, ny, weight in octaves:
        grid = [rng.random() for _ in range(nx * ny)]
        for y in range(h):
            fy = (y / h) * ny
            y0 = int(fy) % ny
            y1 = (y0 + 1) % ny
            ty = fy - int(fy)
            sy = ty * ty * (3.0 - 2.0 * ty)
            row_off = y * w
            g0 = y0 * nx
            g1 = y1 * nx
            for x in range(w):
                fx = (x / w) * nx
                x0 = int(fx) % nx
                x1 = (x0 + 1) % nx
                tx = fx - int(fx)
                sx = tx * tx * (3.0 - 2.0 * tx)
                a = grid[g0 + x0] * (1.0 - sx) + grid[g0 + x1] * sx
                b = grid[g1 + x0] * (1.0 - sx) + grid[g1 + x1] * sx
                acc[row_off + x] += weight * (a * (1.0 - sy) + b * sy)
    return acc


def height_to_normal(height_img: Image.Image, strength: float = 2.0) -> Image.Image:
    gray = height_img.convert("L")
    w, h = gray.size
    src = gray.tobytes()
    out = bytearray(w * h * 3)
    for y in range(h):
        ym = ((y - 1) % h) * w
        y0 = y * w
        yp = ((y + 1) % h) * w
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            tl = src[ym + xm]
            t = src[ym + x]
            tr = src[ym + xp]
            l = src[y0 + xm]
            r = src[y0 + xp]
            bl = src[yp + xm]
            b = src[yp + x]
            br = src[yp + xp]
            dx = ((tr + 2 * r + br) - (tl + 2 * l + bl)) * (strength / 1020.0)
            dy = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * (strength / 1020.0)
            dz = 1.0
            inv = 1.0 / math.sqrt(dx * dx + dy * dy + dz * dz)
            nx = (-dx * inv) * 0.5 + 0.5
            ny = (dy * inv) * 0.5 + 0.5
            nz = (dz * inv) * 0.5 + 0.5
            idx = (y0 + x) * 3
            out[idx] = clamp_u8(nx * 255)
            out[idx + 1] = clamp_u8(ny * 255)
            out[idx + 2] = clamp_u8(nz * 255)
    return Image.frombytes("RGB", (w, h), bytes(out))


def save_tex(img: Image.Image, name: str) -> None:
    img.save(OUT_DIR / name, format="PNG", optimize=True)


# ---------------------------------------------------------------------------
# 1. Soviet Concrete Panel Atlas (weathered 1-464LI precast slabs + seams + frost)
# ---------------------------------------------------------------------------
def build_panel_concrete() -> None:
    w, h = 1024, 1024
    rng = random.Random(104)
    nfield = value_noise_2d(w, h, 105, [(8, 8, 0.45), (24, 24, 0.30), (64, 64, 0.17), (160, 160, 0.08)])

    albedo = Image.new("RGB", (w, h), (118, 114, 106))
    rough = Image.new("L", (w, h), 215)
    height = Image.new("L", (w, h), 145)

    a_buf = bytearray(w * h * 3)
    r_buf = bytearray(w * h)
    h_buf = bytearray(w * h)

    # 4 x 4 grid of concrete panels (each 256 x 256) — weathered muted Lazdynai/Šeškinė concrete
    panel_w, panel_h = 256, 256
    panel_tints = []
    for _ in range(16):
        lum = rng.uniform(-16, 12)
        warm = rng.uniform(-3.5, 3.5)
        panel_tints.append((lum + warm, lum + warm * 0.4, lum - warm * 0.6))

    for y in range(h):
        py = y % panel_h
        gy = y // panel_h
        row = y * w
        for x in range(w):
            px = x % panel_w
            gx = x // panel_w
            i = row + x
            nv = nfield[i] - 0.5
            grain = (rng.random() - 0.5) * 16.0
            dt = panel_tints[gy * 4 + gx]

            # Muted weathered Soviet grey-beige / olive-grey precast concrete (high roughness 0.85–0.95)
            base_r = 106 + dt[0] + nv * 42 + grain
            base_g = 104 + dt[1] + nv * 40 + grain
            base_b = 98 + dt[2] + nv * 36 + grain
            # Map roughness strictly into 217..244 (0.85..0.95)
            rv = 228 + nv * 22 + grain * 0.45
            hv = 152 + nv * 46 + grain * 1.5

            # Deep recessed panel seam grooves with weathered spalled mortar lips
            edge_x = min(px, panel_w - 1 - px)
            edge_y = min(py, panel_h - 1 - py)
            edge = min(edge_x, edge_y)
            if edge < 5:
                base_r -= 56
                base_g -= 54
                base_b -= 48
                hv = 28
                rv = 244
            elif edge < 12:
                t = 1.0 - (edge - 5) / 7.0
                base_r += 16 * t
                base_g += 16 * t
                base_b += 18 * t
                hv = 172
                rv = 220

            # Fine dark aggregate pitting
            if rng.random() < 0.015:
                base_r -= 24
                base_g -= 24
                base_b -= 22
                hv -= 38

            # Subtle winter frost rime along horizontal top joints and corners
            if py < 22 and nv > 0.02:
                frost = max(0.0, (1.0 - py / 22.0) * (nv + 0.25) * 0.72)
                frost = min(0.55, frost)
                base_r = base_r * (1.0 - frost) + 198 * frost
                base_g = base_g * (1.0 - frost) + 206 * frost
                base_b = base_b * (1.0 - frost) + 216 * frost
                rv = rv * (1.0 - frost) + 236 * frost
                hv += 14 * frost

            idx3 = i * 3
            a_buf[idx3] = clamp_u8(base_r)
            a_buf[idx3 + 1] = clamp_u8(base_g)
            a_buf[idx3 + 2] = clamp_u8(base_b)
            r_buf[i] = clamp_u8(max(217.0, min(244.0, rv)))
            h_buf[i] = clamp_u8(hv)

    albedo = Image.frombytes("RGB", (w, h), bytes(a_buf))
    rough = Image.frombytes("L", (w, h), bytes(r_buf))
    height = Image.frombytes("L", (w, h), bytes(h_buf))

    # Pronounced dark vertical water-runoff staining beneath panel seams, roofs & balcony drip lines
    da = ImageDraw.Draw(albedo, "RGBA")
    dr = ImageDraw.Draw(rough)
    for _ in range(1100):
        sx = rng.randint(0, w - 1)
        sy = rng.choice([0, 256, 512, 768]) + rng.randint(0, 16)
        slen = rng.randint(32, 185)
        sw = rng.randint(2, 8)
        alpha = rng.randint(22, 72)
        da.rectangle([sx, sy, sx + sw, min(h - 1, sy + slen)], fill=(26, 24, 22, alpha))
        dr.rectangle([sx, sy, sx + sw, min(h - 1, sy + slen)], fill=rng.randint(218, 240))
    # Soft wide under-ledge moisture bands right beneath horizontal joints
    for jy in (5, 261, 517, 773):
        for band in range(38):
            a_band = int((1.0 - band / 38.0) * 38)
            da.line([(0, jy + band), (w, jy + band)], fill=(22, 21, 20, a_band))

    save_tex(albedo, "panel_concrete_albedo.png")
    save_tex(rough, "panel_concrete_rough.png")
    save_tex(height_to_normal(height, 3.0), "panel_concrete_normal.png")


# ---------------------------------------------------------------------------
# 2. Soviet Apartment Windows Atlas (8x4 bays, mostly dark/off + multi-hue night mix)
#    Rows 0..2 (24 apartment bays): 18 dark, 4 warm tungsten (#ffd28a), 2 cool TV blue (#7aa8ff)
#    Row 3 (8 stairwell landing bays): 5 dark, 3 dim hallway fluorescent green (#b8e6c8)
# ---------------------------------------------------------------------------
def build_panel_windows() -> None:
    cols, rows = 8, 4
    cw, ch = 128, 256
    w, h = cols * cw, rows * ch
    rng = random.Random(209)

    albedo = Image.new("RGB", (w, h), (14, 20, 28))
    emissive = Image.new("RGB", (w, h), (0, 0, 0))
    rough = Image.new("L", (w, h), 44)
    height = Image.new("L", (w, h), 100)

    da = ImageDraw.Draw(albedo, "RGBA")
    de = ImageDraw.Draw(emissive, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # Mostly dark/off window grid (9 of 32 = ~28% lit) with grounded Vilnius night light colors
    tungsten_indices = {2, 11, 16, 21}   # #ffd28a warm tungsten apartments
    tv_blue_indices = {6, 19}            # #7aa8ff cool TV-screen blue apartments
    stair_green_indices = {25, 28, 30}   # #b8e6c8 dim hallway fluorescent green (row 3!)

    warm_palettes = [
        ((255, 210, 138), (168, 108, 46)),  # #ffd28a cozy tungsten
        ((244, 190, 114), (148, 92, 38)),   # muted warm tungsten
    ]

    for row in range(rows):
        for col in range(cols):
            idx = row * cols + col
            x0, y0 = col * cw, row * ch
            x1, y1 = x0 + cw, y0 + ch
            is_tungsten = idx in tungsten_indices
            is_tv = idx in tv_blue_indices
            is_stair_green = idx in stair_green_indices

            # Muted weathered frame color: aged off-white PVC (72%) or dark Soviet wood/grey (28%)
            pvc = rng.random() < 0.72
            frame_col = (186, 190, 192) if pvc else (124, 118, 110)
            frame_dark = (118, 122, 126) if pvc else (74, 70, 64)

            # Outer frame perimeter
            da.rectangle([x0, y0, x1 - 1, y1 - 1], fill=frame_col)
            dr.rectangle([x0, y0, x1 - 1, y1 - 1], fill=190 if pvc else 218)
            dh.rectangle([x0, y0, x1 - 1, y1 - 1], fill=220)

            # Inner recessed glass area
            gx0, gy0, gx1, gy1 = x0 + 13, y0 + 15, x1 - 13, y1 - 16
            gw, gh = gx1 - gx0, gy1 - gy0

            if is_tungsten:
                top_c, bot_c = warm_palettes[idx % len(warm_palettes)]
                for yy in range(gy0, gy1):
                    t = (yy - gy0) / max(1, gh - 1)
                    boost = 1.0 + 0.12 * math.exp(-((t - 0.30) ** 2) / 0.08)
                    r = clamp_u8((top_c[0] * (1.0 - t) + bot_c[0] * t) * boost)
                    g = clamp_u8((top_c[1] * (1.0 - t) + bot_c[1] * t) * boost)
                    b = clamp_u8((top_c[2] * (1.0 - t) + bot_c[2] * t) * boost)
                    da.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))
                    de.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))

                # Subtle curtains / drapes along edges
                curtain_style = idx % 3
                if curtain_style in (0, 1):
                    cw_l = rng.randint(14, 28)
                    cw_r = rng.randint(14, 28)
                    curt_alpha = rng.randint(85, 145)
                    for side_x0, side_x1 in ((gx0, gx0 + cw_l), (gx1 - cw_r, gx1)):
                        da.rectangle([side_x0, gy0, side_x1, gy1], fill=(56, 36, 22, curt_alpha))
                        de.rectangle([side_x0, gy0, side_x1, gy1], fill=(28, 16, 8, curt_alpha + 25))
                        for px in range(side_x0 + 3, side_x1, 6):
                            de.line([(px, gy0), (px, gy1)], fill=(14, 8, 4, 120), width=2)
                else:
                    bh = rng.randint(38, 82)
                    for by in range(gy0, gy0 + bh, 6):
                        da.rectangle([gx0, by, gx1, by + 3], fill=(82, 62, 42, 160))
                        de.rectangle([gx0, by, gx1, by + 3], fill=(38, 22, 12, 175))

                # Interior silhouette: potted plant on sill
                if rng.random() < 0.7:
                    px = gx0 + rng.randint(24, gw - 24)
                    de.rectangle([px - 7, gy1 - 24, px + 7, gy1], fill=(20, 12, 8, 215))
                    da.rectangle([px - 7, gy1 - 24, px + 7, gy1], fill=(32, 22, 16, 220))
                    for ang in (-0.8, -0.35, 0.1, 0.55, 0.95):
                        lx = px + int(math.sin(ang) * 18)
                        ly = gy1 - 24 - int(math.cos(ang) * 20)
                        de.line([(px, gy1 - 22), (lx, ly)], fill=(16, 12, 8, 205), width=4)
                        da.line([(px, gy1 - 22), (lx, ly)], fill=(28, 24, 20, 200), width=4)
            elif is_tv:
                # Cool TV-screen blue (#7aa8ff -> #4870bf) glowing softly from lower center of dark room
                for yy in range(gy0, gy1):
                    t = (yy - gy0) / max(1, gh - 1)
                    glow_tv = 0.58 + 0.55 * math.exp(-((t - 0.62) ** 2) / 0.12)
                    r = clamp_u8(122 * glow_tv * 0.90)
                    g = clamp_u8(168 * glow_tv * 0.94)
                    b = clamp_u8(255 * glow_tv * 0.95)
                    da.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))
                    de.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))
                # Heavy dark drapes framing the flickering TV light
                for side_x0, side_x1 in ((gx0, gx0 + 22), (gx1 - 22, gx1)):
                    da.rectangle([side_x0, gy0, side_x1, gy1], fill=(18, 26, 40, 175))
                    de.rectangle([side_x0, gy0, side_x1, gy1], fill=(10, 16, 28, 185))
            elif is_stair_green:
                # Dim hallway fluorescent green (#b8e6c8 -> #7db091, muted ~65% brightness)
                for yy in range(gy0, gy1):
                    t = (yy - gy0) / max(1, gh - 1)
                    tube = 0.72 - 0.28 * t + 0.12 * math.exp(-((t - 0.18) ** 2) / 0.05)
                    r = clamp_u8(184 * tube * 0.72)
                    g = clamp_u8(230 * tube * 0.78)
                    b = clamp_u8(200 * tube * 0.74)
                    da.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))
                    de.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))
                # Frosted/wire-reinforced stairwell glass grime bar
                da.rectangle([gx0, gy1 - 36, gx1, gy1], fill=(64, 82, 72, 110))
                de.rectangle([gx0, gy1 - 36, gx1, gy1], fill=(32, 44, 38, 120))
            else:
                # Dark unlit night window with deep charcoal-navy glass (#080c12..#0e141c)
                for yy in range(gy0, gy1):
                    t = (yy - gy0) / max(1, gh - 1)
                    r = clamp_u8(14 - 6 * t)
                    g = clamp_u8(20 - 8 * t)
                    b = clamp_u8(28 - 10 * t)
                    da.line([(gx0, yy), (gx1, yy)], fill=(r, g, b, 255))
                # Subtle dark reflection streak
                da.polygon(
                    [(gx0 + 6, gy0 + 8), (gx0 + 44, gy0 + 8), (gx0 + 20, gy1 - 24), (gx0 + 6, gy1 - 24)],
                    fill=(48, 66, 88, 32),
                )
                # Subtle dark curtain silhouette inside unlit room
                da.rectangle([gx0, gy0, gx0 + 18, gy1], fill=(8, 12, 18, 150))
                da.rectangle([gx1 - 18, gy0, gx1, gy1], fill=(8, 12, 18, 150))

            # Glass roughness & recessed normal height
            dr.rectangle([gx0, gy0, gx1, gy1], fill=36)
            dh.rectangle([gx0, gy0, gx1, gy1], fill=55)

            # Frost condensation along bottom corners of glass
            for fy in range(gy1 - 22, gy1):
                a_frost = int(((fy - (gy1 - 22)) / 22.0) * 115)
                da.line([(gx0, fy), (gx1, fy)], fill=(205, 218, 230, a_frost))
                dr.line([(gx0, fy), (gx1, fy)], fill=150)

            # Mullions (classic Soviet 2/3 vertical split + upper transom bar)
            split_x = gx0 + int(gw * (0.58 if idx % 2 == 0 else 0.42))
            trans_y = gy0 + int(gh * 0.28)
            for target_draw, col_m in ((da, frame_col), (de, (0, 0, 0, 255))):
                target_draw.rectangle([split_x - 3, gy0, split_x + 3, gy1], fill=col_m)
                target_draw.rectangle([gx0, trans_y - 3, gx1, trans_y + 3], fill=col_m)
                # Inner shadow border
                target_draw.rectangle([gx0, gy0, gx1, gy0 + 4], fill=frame_dark if target_draw is da else (0, 0, 0, 255))
            dr.rectangle([split_x - 3, gy0, split_x + 3, gy1], fill=185)
            dr.rectangle([gx0, trans_y - 3, gx1, trans_y + 3], fill=185)
            dh.rectangle([split_x - 3, gy0, split_x + 3, gy1], fill=195)
            dh.rectangle([gx0, trans_y - 3, gx1, trans_y + 3], fill=195)

            # Outer concrete sill shadow + frosty white sill strip at very bottom
            da.rectangle([x0, y1 - 12, x1 - 1, y1 - 1], fill=(214, 222, 230))
            de.rectangle([x0, y1 - 14, x1 - 1, y1 - 1], fill=(0, 0, 0))
            dr.rectangle([x0, y1 - 12, x1 - 1, y1 - 1], fill=230)
            dh.rectangle([x0, y1 - 12, x1 - 1, y1 - 1], fill=245)

    save_tex(albedo, "panel_windows_albedo.png")
    save_tex(emissive, "panel_windows_emissive.png")
    save_tex(rough, "panel_windows_rough.png")
    save_tex(height_to_normal(height, 2.2), "panel_windows_normal.png")


# ---------------------------------------------------------------------------
# 3. Mismatched Balcony Cladding & Glazing Atlas (4 columns x 2 rows)
# ---------------------------------------------------------------------------
def build_panel_balcony() -> None:
    w, h = 1024, 512
    rng = random.Random(311)
    albedo = Image.new("RGB", (w, h), (98, 94, 88))
    emissive = Image.new("RGB", (w, h), (0, 0, 0))
    rough = Image.new("L", (w, h), 228)
    height = Image.new("L", (w, h), 140)

    da = ImageDraw.Draw(albedo, "RGBA")
    de = ImageDraw.Draw(emissive, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # Col 0 (0..256): Weathered grey concrete parapet slab with water staining & frost
    for y in range(h):
        for x in range(0, 256, 4):
            v = 100 + rng.randint(-12, 12)
            da.rectangle([x, y, x + 3, y], fill=(v + 2, v, v - 4))
    for x in range(10, 256, 18):
        da.rectangle([x, 0, x + 6, h], fill=(44, 42, 38, 150))
        dh.rectangle([x, 0, x + 6, h], fill=95)
    # Snow lip along top of parapet
    da.rectangle([0, 0, 256, 36], fill=(198, 206, 216))
    dh.rectangle([0, 0, 256, 36], fill=230)

    # Col 1 (256..512): Weathered brown wooden enclosed balcony (mostly dark, 1 dim tungsten pane)
    da.rectangle([256, 0, 512, 260], fill=(70, 48, 32))
    dh.rectangle([256, 0, 512, 260], fill=200)
    for k in range(4):
        px0 = 266 + k * 60
        px1 = px0 + 50
        lit = k == 1
        da.rectangle([px0, 18, px1, 244], fill=(182, 138, 82) if lit else (16, 22, 30))
        if lit:
            de.rectangle([px0, 18, px1, 244], fill=(158, 114, 62))
        dr.rectangle([px0, 18, px1, 244], fill=48)
        dh.rectangle([px0, 18, px1, 244], fill=70)
    # Lower horizontal weathered wood boards (260..512)
    for y in range(260, 512, 18):
        tone = rng.randint(66, 98)
        da.rectangle([256, y, 512, y + 16], fill=(tone, int(tone * 0.72), int(tone * 0.50)))
        da.rectangle([256, y + 16, 512, y + 18], fill=(32, 22, 14))
        dh.rectangle([256, y, 512, y + 16], fill=168)
        dh.rectangle([256, y + 16, 512, y + 18], fill=80)
        dr.rectangle([256, y, 512, y + 18], fill=236)

    # Col 2 (512..768): Dusty aged off-white PVC glazed loggia (muted from bright white + mostly dark)
    da.rectangle([512, 0, 768, 512], fill=(176, 180, 182))
    dr.rectangle([512, 0, 768, 512], fill=218)
    dh.rectangle([512, 0, 768, 512], fill=205)
    for k in range(4):
        px0 = 522 + k * 60
        px1 = px0 + 50
        lit = k == 2
        da.rectangle([px0, 16, px1, 252], fill=(196, 152, 92) if lit else (18, 24, 34))
        if lit:
            de.rectangle([px0, 16, px1, 252], fill=(174, 128, 70))
        da.rectangle([px0, 74, px1, 82], fill=(176, 180, 182))
        de.rectangle([px0, 74, px1, 82], fill=(0, 0, 0))
        dr.rectangle([px0, 16, px1, 252], fill=40)
        dh.rectangle([px0, 16, px1, 252], fill=75)
    # Lower aged PVC / painted concrete siding slats with water grime below rail
    for x in range(512, 768, 16):
        da.rectangle([x, 262, x + 13, 512], fill=(158, 162, 166))
        da.rectangle([x + 13, 262, x + 16, 512], fill=(104, 108, 112))
        dh.rectangle([x + 13, 262, x + 16, 512], fill=110)
    for band in range(44):
        da.line([(512, 260 + band), (768, 260 + band)], fill=(28, 28, 26, int((1 - band / 44) * 55)))

    # Col 3 (768..1024): Open slatted metal/concrete Soviet railing with frost
    da.rectangle([768, 0, 1024, 512], fill=(42, 46, 50))
    dh.rectangle([768, 0, 1024, 512], fill=80)
    for x in range(774, 1020, 18):
        da.rectangle([x, 22, x + 8, 496], fill=(134, 138, 142))
        da.rectangle([x, 22, x + 8, 92], fill=(192, 202, 212))  # frosted top pickets
        dh.rectangle([x, 22, x + 8, 496], fill=215)
    da.rectangle([768, 0, 1024, 28], fill=(202, 210, 220))  # snow-covered handrail
    da.rectangle([768, 476, 1024, 512], fill=(98, 96, 90))

    save_tex(albedo, "panel_balcony_albedo.png")
    save_tex(emissive, "panel_balcony_emissive.png")
    save_tex(rough, "panel_balcony_rough.png")
    save_tex(height_to_normal(height, 2.4), "panel_balcony_normal.png")


# ---------------------------------------------------------------------------
# 4. Building Numbers Gable Stencil Atlas (45, 47, 19, 27)
# ---------------------------------------------------------------------------
def build_panel_numbers() -> None:
    w, h = 512, 512
    img = Image.new("RGB", (w, h), (96, 94, 88))
    d = ImageDraw.Draw(img)
    f_big = get_font(FONT_SANS_BOLD, 136)
    f_sub = get_font(FONT_SANS_BOLD, 24)

    entries = [
        (0, 0, "45", "ANTAKALNIO G.", True),
        (256, 0, "47", "", False),
        (0, 256, "19", "ŽIRMŪNŲ G.", True),
        (256, 256, "27", "", False),
    ]
    for ox, oy, num, street, plaque in entries:
        if plaque:
            d.rectangle([ox + 16, oy + 20, ox + 240, oy + 236], fill=(46, 52, 58))
            d.rectangle([ox + 22, oy + 26, ox + 234, oy + 230], outline=(168, 174, 180), width=3)
            d.text((ox + 128, oy + 108), num, font=f_big, fill=(224, 228, 232), anchor="mm")
            d.line([(ox + 36, oy + 178), (ox + 220, oy + 178)], fill=(190, 194, 200), width=3)
            d.text((ox + 128, oy + 204), street, font=f_sub, fill=(210, 214, 220), anchor="mm")
        else:
            d.rectangle([ox, oy, ox + 256, oy + 256], fill=(104, 100, 92))
            d.text((ox + 128, oy + 128), num, font=f_big, fill=(198, 202, 206), anchor="mm")

    save_tex(img, "panel_numbers_albedo.png")


# ---------------------------------------------------------------------------
# 5. "Lietuvos Spauda" Kiosk Texture Atlas (matches Ref Image 4)
# ---------------------------------------------------------------------------
def build_kiosk_spauda() -> None:
    w, h = 2048, 1024
    rng = random.Random(404)
    albedo = Image.new("RGB", (w, h), (226, 226, 224))
    emissive = Image.new("RGB", (w, h), (0, 0, 0))
    rough = Image.new("L", (w, h), 145)
    height = Image.new("L", (w, h), 140)

    da = ImageDraw.Draw(albedo, "RGBA")
    de = ImageDraw.Draw(emissive, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # --- A. Left fascia: ežys + turquoise prepaid SIM promo (0..1024, 0..160) ---
    da.rectangle([0, 0, 260, 160], fill=(166, 26, 30))
    da.rectangle([260, 0, 1024, 160], fill=(24, 146, 142))
    da.rectangle([0, 146, 1024, 160], fill=(120, 22, 24))
    # Subtle glow on fascia
    de.rectangle([0, 0, 260, 146], fill=(58, 10, 10))
    de.rectangle([260, 0, 1024, 146], fill=(10, 56, 56))
    # Hedgehog circle + "ežys"
    da.ellipse([26, 36, 98, 108], fill=(28, 30, 34), outline=(235, 235, 235), width=4)
    da.ellipse([44, 52, 76, 84], fill=(230, 230, 226))
    da.text((178, 76), "ežys", font=get_font(FONT_SANS_BOLD, 56), fill=(248, 246, 244), anchor="mm")
    da.text((485, 52), "VIENA KORTELĖ", font=get_font(FONT_SANS_BOLD, 34), fill=(248, 250, 250), anchor="mm")
    da.text((485, 102), "VISIEMS TINKLAMS", font=get_font(FONT_SANS_BOLD, 34), fill=(248, 250, 250), anchor="mm")
    da.text((760, 78), "9", font=get_font(FONT_SANS_BOLD, 108), fill=(255, 255, 255), anchor="mm")
    da.text((885, 62), "CT/MIN", font=get_font(FONT_SANS_BOLD, 28), fill=(255, 255, 255), anchor="mm")
    da.text((885, 104), "Į VISUS TINKLUS", font=get_font(FONT_SANS_BOLD, 22), fill=(235, 250, 248), anchor="mm")
    de.text((485, 52), "VIENA KORTELĖ", font=get_font(FONT_SANS_BOLD, 34), fill=(110, 145, 145), anchor="mm")
    de.text((760, 78), "9", font=get_font(FONT_SANS_BOLD, 108), fill=(155, 185, 185), anchor="mm")

    # --- B. Right/Main fascia: dark crimson + circular logo + "LIETUVOS SPAUDA" (1024..2048, 0..160) ---
    da.rectangle([1024, 0, 2048, 160], fill=(142, 24, 28))
    da.rectangle([1024, 146, 2048, 160], fill=(96, 16, 18))
    de.rectangle([1024, 0, 2048, 146], fill=(95, 18, 18))
    # Circular white emblem with stylized crimson "LS"
    da.ellipse([1066, 24, 1178, 136], fill=(248, 246, 242))
    de.ellipse([1066, 24, 1178, 136], fill=(225, 205, 195))
    da.text((1122, 82), "LS", font=get_font(FONT_SERIF_BOLD, 56), fill=(142, 24, 28), anchor="mm")
    # Crisp white serif LIETUVOS SPAUDA
    f_ls = get_font(FONT_SERIF_BOLD, 80)
    da.text((1604, 80), "LIETUVOS SPAUDA", font=f_ls, fill=(252, 250, 246), anchor="mm")
    de.text((1604, 80), "LIETUVOS SPAUDA", font=f_ls, fill=(242, 224, 205), anchor="mm")

    # --- C. Side Coffee Poster: "Visada šviežia kava 2.99" (0..512, 160..840) ---
    for yy in range(160, 840):
        t = (yy - 160) / 680.0
        r = clamp_u8(178 - 38 * t)
        g = clamp_u8(28 - 10 * t)
        b = clamp_u8(32 - 12 * t)
        da.line([(0, yy), (512, yy)], fill=(r, g, b))
        de.line([(0, yy), (512, yy)], fill=(int(r * 0.28), int(g * 0.22), int(b * 0.18)))
    f_kav = get_font(FONT_SANS_BOLD, 74)
    da.text((34, 220), "Visada", font=f_kav, fill=(252, 250, 246), anchor="lm")
    da.text((34, 300), "šviežia", font=f_kav, fill=(252, 250, 246), anchor="lm")
    da.text((34, 380), "kava", font=f_kav, fill=(252, 250, 246), anchor="lm")
    de.text((34, 220), "Visada", font=f_kav, fill=(135, 125, 110), anchor="lm")
    de.text((34, 300), "šviežia", font=f_kav, fill=(135, 125, 110), anchor="lm")
    de.text((34, 380), "kava", font=f_kav, fill=(135, 125, 110), anchor="lm")
    # Price bubble 2.99
    da.ellipse([308, 360, 474, 526], fill=(252, 250, 246))
    de.ellipse([308, 360, 474, 526], fill=(125, 115, 102))
    da.text((391, 444), "2.99", font=get_font(FONT_SANS_BOLD, 66), fill=(176, 26, 30), anchor="mm")
    # Coffee cup graphic ("Pakeliui") + dark coffee + beans
    da.polygon([(115, 530), (355, 530), (318, 795), (152, 795)], fill=(214, 198, 178))
    for stripe in range(132, 342, 20):
        t_s = (stripe - 132) / 210.0
        bot_x = int(158 + t_s * 154)
        da.line([(stripe, 536), (bot_x, 792)], fill=(96, 66, 46), width=8)
    da.ellipse([115, 492, 355, 568], fill=(244, 240, 232), outline=(180, 170, 158), width=4)
    da.ellipse([136, 504, 334, 558], fill=(38, 22, 14))
    da.ellipse([168, 514, 242, 540], fill=(82, 54, 34))
    da.rectangle([144, 654, 326, 722], fill=(138, 22, 26, 220))
    da.text((235, 688), "Pakeliui", font=get_font(FONT_SERIF_BOLD, 44), fill=(252, 248, 240), anchor="mm")
    # Roasted coffee beans at lower right
    for bx, by in [(340, 770), (376, 745), (410, 780), (446, 756), (392, 812), (454, 804)]:
        da.ellipse([bx - 22, by - 14, bx + 22, by + 14], fill=(64, 36, 22), outline=(36, 18, 10), width=2)
        da.line([(bx - 16, by), (bx + 16, by)], fill=(30, 15, 8), width=2)
    # Soft vertical steam wisps
    for sx in (184, 232, 276):
        pts = [(sx + int(math.sin(k * 0.7) * 9), 488 - k * 14) for k in range(6)]
        da.line(pts, fill=(255, 240, 230, 95), width=7)

    # --- D. Interior Magazine/Newspaper Racks & Snacks (512..1536, 160..760) ---
    # Warm inviting tungsten-lit interior backdrop (balanced so colorful magazines stay crisp under bloom!)
    for yy in range(160, 760):
        t = (yy - 160) / 600.0
        r = clamp_u8(226 - 62 * t)
        g = clamp_u8(168 - 64 * t)
        b = clamp_u8(98 - 48 * t)
        da.line([(512, yy), (1536, yy)], fill=(r, g, b))
        de.line([(512, yy), (1536, yy)], fill=(clamp_u8(r * 0.52), clamp_u8(g * 0.44), clamp_u8(b * 0.28)))

    mag_colors = [
        (214, 48, 42), (42, 106, 178), (242, 236, 222), (235, 182, 38),
        (56, 142, 78), (168, 56, 128), (246, 122, 36), (34, 44, 62),
    ]
    # 4 tiered display shelves packed with magazines, papers, and colorful snack boxes
    for shelf_idx, sy in enumerate([245, 365, 485, 610]):
        da.rectangle([524, sy + 94, 1524, sy + 106], fill=(148, 138, 126))
        de.rectangle([524, sy + 94, 1524, sy + 106], fill=(42, 30, 18))
        for k in range(14):
            mx = 532 + k * 70 + rng.randint(-3, 3)
            mw = rng.randint(52, 62)
            mh = rng.randint(76, 92)
            my = sy + 94 - mh
            mc = mag_colors[(k * 3 + shelf_idx * 5) % len(mag_colors)]
            da.rectangle([mx, my, mx + mw, sy + 94], fill=mc, outline=(28, 24, 22), width=2)
            da.rectangle([mx + 4, my + 5, mx + mw - 4, my + 20], fill=(246, 240, 228))
            da.rectangle([mx + 6, my + 26, mx + mw - 6, my + 66], fill=(clamp_u8(mc[0] * 0.62), clamp_u8(mc[1] * 0.62), clamp_u8(mc[2] * 0.62)))
            de.rectangle(
                [mx, my, mx + mw, sy + 94],
                fill=(clamp_u8(mc[0] * 0.56 + 18), clamp_u8(mc[1] * 0.44 + 12), clamp_u8(mc[2] * 0.28 + 5)),
            )
            de.rectangle([mx + 4, my + 5, mx + mw - 4, my + 20], fill=(178, 146, 92))
    # Overhead fluorescent interior tube bar
    da.rectangle([540, 170, 1510, 192], fill=(255, 242, 212))
    de.rectangle([540, 170, 1510, 192], fill=(224, 186, 118))

    # --- E. Lower Promotional Kick-Panels (512..1536, 760..1024) ---
    # Bright yellow Perlas / drink promo (like center-right of Image 4!)
    da.rectangle([512, 760, 920, 1024], fill=(242, 214, 46))
    de.rectangle([512, 760, 920, 1024], fill=(72, 58, 12))
    da.ellipse([604, 790, 824, 988], fill=(248, 156, 28), outline=(255, 250, 210), width=5)
    da.text((714, 888), "PERLAS", font=get_font(FONT_SANS_BOLD, 44), fill=(36, 28, 22), anchor="mm")
    # White sticker promo panels
    da.rectangle([920, 760, 1536, 1024], fill=(232, 232, 228))
    for px in (940, 1244):
        da.rectangle([px, 780, px + 272, 998], fill=(246, 246, 242), outline=(140, 142, 146), width=4)
        da.rectangle([px + 12, 796, px + 148, 868], fill=(214, 62, 46))
        da.text((px + 80, 832), "AKCIJA", font=get_font(FONT_SANS_BOLD, 28), fill=(255, 255, 255), anchor="mm")
        da.text((px + 136, 920), "SPAUDA • KAVA", font=get_font(FONT_SANS_BOLD, 24), fill=(48, 52, 58), anchor="mm")
        da.text((px + 136, 956), "BILIETAI • KORTELĖS", font=get_font(FONT_SANS_BOLD, 20), fill=(82, 86, 92), anchor="mm")

    # Lower weathering grime along bottom edge of kick-panels & poster
    for yy in range(960, 1024):
        a_g = int(((yy - 960) / 64.0) * 140)
        da.line([(0, yy), (1536, yy)], fill=(48, 44, 42, a_g))
    for yy in range(840, 1024):
        # Weathered dark-red metal plinth / lower metal base
        t = (yy - 840) / 184.0
        da.line([(0, yy), (512, yy)], fill=(clamp_u8(116 - 42 * t), clamp_u8(30 - 12 * t), clamp_u8(32 - 12 * t)))

    # --- F. Pitched Faded-Red Metal Roof (1536..2048, 160..600) ---
    for yy in range(160, 600):
        for xx in range(1536, 2048, 8):
            v = rng.randint(-8, 8)
            da.rectangle([xx, yy, xx + 7, yy], fill=(clamp_u8(178 + v), clamp_u8(62 + v // 2), clamp_u8(58 + v // 2)))
    for xx in range(1552, 2048, 48):
        da.rectangle([xx, 160, xx + 5, 600], fill=(124, 38, 36))
        dh.rectangle([xx, 160, xx + 5, 600], fill=215)
    dr.rectangle([1536, 160, 2048, 600], fill=165)

    # --- G. Off-White Metal Trim & Roller-Shutter Box (1536..2048, 600..1024) ---
    da.rectangle([1536, 600, 2048, 1024], fill=(224, 226, 224))
    for yy in range(612, 820, 16):
        da.line([(1536, yy), (2048, yy)], fill=(176, 178, 180), width=2)
        dh.line([(1536, yy), (2048, yy)], fill=115, width=2)
    # Dark weathered iron base at 840..1024
    da.rectangle([1536, 840, 2048, 1024], fill=(64, 58, 56))
    dr.rectangle([1536, 840, 2048, 1024], fill=215)

    save_tex(albedo, "kiosk_spauda_albedo.png")
    save_tex(emissive, "kiosk_spauda_emissive.png")
    save_tex(rough, "kiosk_spauda_rough.png")
    save_tex(height_to_normal(height, 2.0), "kiosk_spauda_normal.png")


# ---------------------------------------------------------------------------
# 6. "Kebabai" Kiosk Texture Atlas (matches Ref Image 5)
# ---------------------------------------------------------------------------
def build_kiosk_kebabai() -> None:
    w, h = 2048, 1024
    rng = random.Random(505)
    albedo = Image.new("RGB", (w, h), (138, 144, 150))
    emissive = Image.new("RGB", (w, h), (0, 0, 0))
    rough = Image.new("L", (w, h), 132)
    height = Image.new("L", (w, h), 128)

    da = ImageDraw.Draw(albedo, "RGBA")
    de = ImageDraw.Draw(emissive, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # --- A. Corrugated Grey Galvanized Metal Siding (0..1024, 0..512) ---
    # Strong vertical trapezoidal ribs + winter salt/slush grime near base skirt
    for x in range(0, 1024):
        phase = (x % 16) / 16.0
        rib = math.sin(phase * math.pi * 2.0)
        shade = int(142 + rib * 28)
        hv = clamp_u8(128 + rib * 82)
        da.line([(x, 0), (x, 438)], fill=(shade - 3, shade, shade + 4))
        dh.line([(x, 0), (x, 438)], fill=hv)
        dr.line([(x, 0), (x, 438)], fill=clamp_u8(116 - rib * 24))
        # White ribbed base skirting (438..512)
        wshade = int(206 + rib * 22)
        da.line([(x, 438), (x, 512)], fill=(wshade, wshade + 2, wshade + 4))
        dh.line([(x, 438), (x, 512)], fill=hv)
    # Winter slush splash along bottom of white skirting
    for _ in range(1800):
        sx = rng.randint(0, 1023)
        sy = rng.randint(454, 511)
        da.rectangle([sx, sy, sx + rng.randint(1, 5), sy + rng.randint(1, 4)], fill=(72, 68, 66, rng.randint(45, 130)))

    # --- B. Bright Red Rooftop "KEBABAI" Sign + Skewer Icon (0..1024, 512..736) ---
    da.rectangle([0, 512, 1024, 736], fill=(218, 22, 26))
    de.rectangle([0, 512, 1024, 736], fill=(212, 24, 24))
    # Subtle bevel border
    da.rectangle([6, 518, 1018, 730], outline=(165, 16, 20), width=4)
    # Vertical doner kebab skewer icon (to the left of KEBABAI, matching Image 5!)
    cx = 216
    for target in (da, de):
        # Top skewer spike & disc
        target.line([(cx, 536), (cx, 714)], fill=(255, 255, 255), width=8)
        target.rectangle([cx - 30, 548, cx + 30, 558], fill=(255, 255, 255))
        # Stacked rotating meat cone (tapered rounded ribs)
        for j, (ry, rw) in enumerate([(568, 44), (588, 42), (608, 38), (628, 34), (648, 29), (668, 24), (686, 18)]):
            target.rounded_rectangle([cx - rw, ry, cx + rw, ry + 14], radius=6, fill=(255, 255, 255))
            # Thin red carve line
            target.line([(cx - rw + 8, ry + 7), (cx + rw - 8, ry + 7)], fill=(218, 22, 26), width=2)
        target.rectangle([cx - 26, 704, cx + 26, 714], fill=(255, 255, 255))
    # Bold crisp KEBABAI lettering
    f_keb = get_font(FONT_SANS_BOLD, 138)
    da.text((610, 626), "KEBABAI", font=f_keb, fill=(255, 255, 255), anchor="mm")
    de.text((610, 626), "KEBABAI", font=f_keb, fill=(255, 248, 242), anchor="mm")

    # --- C. White Scalloped Awning Canvas (0..1024, 736..1024) ---
    da.rectangle([0, 736, 1024, 1024], fill=(238, 242, 246))
    for x in range(0, 1024, 48):
        da.rectangle([x, 736, x + 22, 1024], fill=(224, 230, 236))
    dr.rectangle([0, 736, 1024, 1024], fill=215)

    # --- D. Backlit Yellow Food Photo Panel (1024..1536, 0..512) ---
    for yy in range(0, 512):
        t = yy / 512.0
        r = clamp_u8(248 - 18 * t)
        g = clamp_u8(194 - 32 * t)
        b = clamp_u8(52 - 14 * t)
        da.line([(1024, yy), (1536, yy)], fill=(r, g, b))
        de.line([(1024, yy), (1536, yy)], fill=(clamp_u8(r * 0.92), clamp_u8(g * 0.78), clamp_u8(b * 0.42)))
    # Illustrated rich kebab wrap/pita in center with layered shading
    kx, ky = 1280, 205
    da.ellipse([kx - 180, ky + 66, kx + 180, ky + 116], fill=(152, 98, 18, 165))
    # Back toasted pita rim
    da.rounded_rectangle([kx - 168, ky - 56, kx + 168, ky + 84], radius=62, fill=(184, 124, 58))
    # Lettuce / red cabbage / fresh tomato / seasoned grilled doner strips
    for _ in range(38):
        lx = kx + rng.randint(-148, 148)
        ly = ky + rng.randint(-64, -18)
        lr = rng.randint(18, 36)
        da.ellipse([lx - lr, ly - lr // 2, lx + lr, ly + lr // 2], fill=(rng.randint(58, 98), rng.randint(132, 168), rng.randint(38, 62)))
    for tx, ty in [(kx - 96, ky - 36), (kx - 16, ky - 54), (kx + 56, ky - 46), (kx + 112, ky - 30)]:
        da.ellipse([tx - 26, ty - 14, tx + 26, ty + 14], fill=(208, 38, 30), outline=(146, 20, 16), width=2)
        da.ellipse([tx - 12, ty - 7, tx + 8, ty + 3], fill=(242, 112, 96, 150))
    for _ in range(44):
        mx = kx + rng.randint(-128, 128)
        my = ky + rng.randint(-38, 4)
        mw = rng.randint(16, 30)
        mh = rng.randint(8, 15)
        shade = rng.randint(82, 138)
        da.ellipse([mx - mw, my - mh, mx + mw, my + mh], fill=(shade, int(shade * 0.56), int(shade * 0.30)))
    # Front folded grilled pita / lavaš pocket
    da.rounded_rectangle([kx - 166, ky - 16, kx + 166, ky + 92], radius=52, fill=(224, 166, 94), outline=(154, 98, 46), width=4)
    da.rounded_rectangle([kx - 152, ky - 8, kx + 152, ky + 48], radius=32, fill=(236, 186, 118, 140))
    for gx in range(kx - 122, kx + 124, 30):
        da.line([(gx, ky + 4), (gx + 22, ky + 82)], fill=(122, 68, 28, 190), width=6)
    # Creamy white garlic sauce & herb drizzle
    sauce_pts = [(kx - 118, ky - 14), (kx - 76, ky - 30), (kx - 26, ky - 10), (kx + 24, ky - 32), (kx + 72, ky - 12), (kx + 116, ky - 24)]
    da.line(sauce_pts, fill=(252, 248, 236), width=9)
    # Copy food area into emissive so backlit photo reads vividly at night
    food_crop = albedo.crop((1024, 0, 1536, 355)).point(lambda v: clamp_u8(v * 0.86))
    emissive.paste(food_crop, (1024, 0))
    # Phone number text at bottom (matching Image 5!)
    f_tel1 = get_font(FONT_SANS_BOLD, 28)
    f_tel2 = get_font(FONT_SANS_BOLD, 42)
    da.text((1280, 388), "Užsakymai priimami tel.", font=f_tel1, fill=(32, 24, 18), anchor="mm")
    da.text((1280, 444), "+370 695 77 009", font=f_tel2, fill=(24, 18, 14), anchor="mm")
    de.text((1280, 388), "Užsakymai priimami tel.", font=f_tel1, fill=(22, 16, 10), anchor="mm")
    de.text((1280, 444), "+370 695 77 009", font=f_tel2, fill=(18, 12, 8), anchor="mm")

    # --- E. Backlit Yellow "MENIU" Board (1536..2048, 0..512) ---
    for yy in range(0, 512):
        t = yy / 512.0
        r = clamp_u8(248 - 16 * t)
        g = clamp_u8(204 - 28 * t)
        b = clamp_u8(62 - 14 * t)
        da.line([(1536, yy), (2048, yy)], fill=(r, g, b))
        de.line([(1536, yy), (2048, yy)], fill=(clamp_u8(r * 0.90), clamp_u8(g * 0.78), clamp_u8(b * 0.44)))
    da.rectangle([1556, 20, 2028, 492], outline=(42, 32, 20), width=4)
    f_mt = get_font(FONT_SANS_BOLD, 48)
    f_mi = get_font(FONT_SANS_BOLD, 26)
    menu_rows = [
        ("KEBABAS LAVAŠE", "5.50 €"),
        ("KEBABAS BANDELĖJE", "5.50 €"),
        ("VIŠTIENOS KEBABAS", "6.00 €"),
        ("KEBABAS LĖKŠTĖJE", "7.50 €"),
        ("KIBINAI / ČEBUREKAI", "3.20 €"),
        ("BULVYTĖS FRI", "2.50 €"),
        ("KARŠTA KAVA / ARBATA", "2.00 €"),
    ]
    for target, ink in ((da, (28, 22, 16)), (de, (26, 18, 10))):
        target.text((1792, 62), "MENIU", font=f_mt, fill=ink, anchor="mm")
        target.line([(1584, 96), (2000, 96)], fill=ink, width=3)
        for idx_m, (item_txt, price_txt) in enumerate(menu_rows):
            my = 132 + idx_m * 49
            target.text((1584, my), item_txt, font=f_mi, fill=ink, anchor="lm")
            target.text((2000, my), price_txt, font=f_mi, fill=ink, anchor="rm")

    # --- F. Warm Kitchen Interior (1024..1664, 512..1024) & Neon "OPEN" Sign (1664..2048, 512..1024) ---
    # Balanced warm kitchen glow so the red neon OPEN sign pops vividly inside the serving window!
    for yy in range(512, 1024):
        t = (yy - 512) / 512.0
        r = clamp_u8(210 - 82 * t)
        g = clamp_u8(146 - 72 * t)
        b = clamp_u8(76 - 46 * t)
        da.line([(1024, yy), (1664, yy)], fill=(r, g, b))
        de.line([(1024, yy), (1664, yy)], fill=(clamp_u8(r * 0.56), clamp_u8(g * 0.44), clamp_u8(b * 0.24)))
    # Stainless steel kebab rotisserie & hood silhouette inside
    da.rectangle([1060, 524, 1628, 590], fill=(132, 138, 144))
    de.rectangle([1060, 524, 1628, 590], fill=(48, 42, 34))
    # Warm ceiling lamp bar
    da.rectangle([1120, 594, 1568, 616], fill=(255, 238, 196))
    de.rectangle([1120, 594, 1568, 616], fill=(214, 174, 108))
    # Kebab meat spit glowing warm brown
    da.rectangle([1272, 646, 1396, 878], fill=(112, 62, 32))
    de.rectangle([1272, 646, 1396, 878], fill=(78, 38, 16))
    # Glowing orange grill heaters beside spit
    da.rectangle([1402, 666, 1418, 860], fill=(255, 128, 38))
    de.rectangle([1402, 666, 1418, 860], fill=(242, 98, 22))
    # Counter top & dark backsplash
    da.rectangle([1024, 892, 1664, 1024], fill=(92, 96, 102))
    de.rectangle([1024, 892, 1664, 1024], fill=(24, 18, 14))

    # Neon "OPEN" sign panel (1664..2048, 512..768)
    da.rectangle([1664, 512, 2048, 768], fill=(20, 12, 14))
    de.rectangle([1664, 512, 2048, 768], fill=(18, 4, 6))
    # Outer glowing neon oval
    da.rounded_rectangle([1692, 542, 2020, 738], radius=48, outline=(255, 58, 46), width=12)
    de.rounded_rectangle([1688, 538, 2024, 742], radius=50, outline=(255, 36, 28), width=18)
    de.rounded_rectangle([1692, 542, 2020, 738], radius=48, outline=(255, 180, 165), width=6)
    f_open = get_font(FONT_SANS_BOLD, 102)
    da.text((1856, 642), "OPEN", font=f_open, fill=(255, 92, 72), anchor="mm")
    # Intense red/pink neon glow on emissive
    for ox, oy in [(-4, 0), (4, 0), (0, -4), (0, 4)]:
        de.text((1856 + ox, 642 + oy), "OPEN", font=f_open, fill=(255, 24, 18), anchor="mm")
    de.text((1856, 642), "OPEN", font=f_open, fill=(255, 198, 182), anchor="mm")

    # Dark charcoal window frame trim (1664..2048, 768..1024)
    da.rectangle([1664, 768, 2048, 1024], fill=(38, 42, 48))
    dr.rectangle([1664, 768, 2048, 1024], fill=130)

    save_tex(albedo, "kiosk_kebabai_albedo.png")
    save_tex(emissive, "kiosk_kebabai_emissive.png")
    save_tex(rough, "kiosk_kebabai_rough.png")
    save_tex(height_to_normal(height, 2.8), "kiosk_kebabai_normal.png")


# ---------------------------------------------------------------------------
# 7. Snow Surface Texture (crystalline wind-drifted snow)
# ---------------------------------------------------------------------------
def build_snow_surface() -> None:
    w, h = 512, 512
    rng = random.Random(606)
    nf = value_noise_2d(w, h, 607, [(6, 6, 0.50), (18, 18, 0.28), (48, 48, 0.14), (128, 128, 0.08)])
    a_buf = bytearray(w * h * 3)
    r_buf = bytearray(w * h)
    h_buf = bytearray(w * h)
    for i in range(w * h):
        v = nf[i] - 0.5
        sparkle = 1.0 if rng.random() > 0.988 else 0.0
        a_buf[i * 3] = clamp_u8(216 + v * 36 + sparkle * 30)
        a_buf[i * 3 + 1] = clamp_u8(224 + v * 32 + sparkle * 26)
        a_buf[i * 3 + 2] = clamp_u8(236 + v * 24 + sparkle * 18)
        r_buf[i] = clamp_u8(212 + v * 28 - sparkle * 145)
        h_buf[i] = clamp_u8(128 + v * 110)

    save_tex(Image.frombytes("RGB", (w, h), bytes(a_buf)), "snow_albedo.png")
    save_tex(Image.frombytes("L", (w, h), bytes(r_buf)), "snow_rough.png")
    save_tex(height_to_normal(Image.frombytes("L", (w, h), bytes(h_buf)), 1.6), "snow_normal.png")


# ---------------------------------------------------------------------------
# 8. 1980s–1990s Vintage Car Trim, Grilles, Period Wheels, Plates & Frosted Glass Atlas (2048x1024)
# ---------------------------------------------------------------------------
def build_car_trim() -> None:
    w, h = 2048, 1024
    rng = random.Random(707)
    albedo = Image.new("RGB", (w, h), (32, 35, 40))
    rough = Image.new("L", (w, h), 145)
    emissive = Image.new("RGB", (w, h), (0, 0, 0))  # Parked cars have lights OFF (realistic specular glints only!)
    height = Image.new("L", (w, h), 128)

    da = ImageDraw.Draw(albedo, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # 1. (0..640, 0..320): Realistic frosted winter windshield with crystal rime, edge snow & faint wiper arcs
    da.rectangle([0, 0, 640, 320], fill=(22, 32, 44))
    dr.rectangle([0, 0, 640, 320], fill=34)
    frost_layer = Image.new("RGBA", (640, 320), (0, 0, 0, 0))
    df = ImageDraw.Draw(frost_layer, "RGBA")
    for yy in range(0, 320):
        top_t = max(0.0, 1.0 - yy / 86.0)
        bot_t = max(0.0, (yy - 216) / 104.0)
        a_f = clamp_u8(min(1.0, (top_t ** 1.3) * 0.92 + (bot_t ** 1.1) * 0.98) * 215)
        if a_f > 2:
            df.line([(0, yy), (640, yy)], fill=(198, 212, 226, a_f))
    for xx in range(0, 104):
        a_f = clamp_u8(((1.0 - xx / 104.0) ** 1.3) * 185)
        df.line([(xx, 0), (xx, 320)], fill=(196, 210, 224, a_f))
        df.line([(639 - xx, 0), (639 - xx, 320)], fill=(196, 210, 224, a_f))
    for _ in range(9000):
        fx, fy = rng.randint(0, 639), rng.randint(0, 319)
        df.point((fx, fy), fill=(214, 226, 238, rng.randint(24, 115)))
    # Subtle twin wiper-arc sweep marks (slightly clearer glass inside wiper sweep!)
    for wx in (210, 430):
        df.pieslice([wx - 175, 110, wx + 175, 440], 205, 335, fill=(32, 46, 62, 70))
    frost_layer = frost_layer.filter(ImageFilter.GaussianBlur(radius=3.5))
    albedo.paste(Image.alpha_composite(albedo.crop((0, 0, 640, 320)).convert("RGBA"), frost_layer).convert("RGB"), (0, 0))
    dr.rectangle([60, 66, 580, 240], fill=34)
    dr.rectangle([0, 0, 639, 66], fill=208)
    dr.rectangle([0, 240, 639, 319], fill=218)
    da.rectangle([0, 0, 639, 319], outline=(18, 20, 24), width=14)
    dh.rectangle([0, 0, 639, 319], outline=185, width=14)

    # 2. (640..1280, 0..320): Dark glossy side/rear windows with frosty top/bottom rims & cold sky reflection
    da.rectangle([640, 0, 1280, 320], fill=(18, 26, 36))
    dr.rectangle([640, 0, 1280, 320], fill=32)
    da.polygon([(670, 24), (860, 24), (760, 290), (670, 290)], fill=(72, 96, 122, 34))
    for yy in range(0, 56):
        a = int(((1.0 - yy / 56.0) ** 1.3) * 190)
        da.line([(640, yy), (1280, yy)], fill=(198, 212, 226, a))
        dr.line([(640, yy), (1280, yy)], fill=192)
    for yy in range(252, 320):
        a = int((((yy - 252) / 68.0) ** 1.1) * 215)
        da.line([(640, yy), (1280, yy)], fill=(202, 214, 228, a))
        dr.line([(640, yy), (1280, yy)], fill=204)
    da.rectangle([640, 0, 1279, 319], outline=(20, 22, 26), width=10)

    # 3. Utility material swatches (1280..2048, 0..384)
    # (1280..1536, 0..256): Dark rubber tire sidewall
    da.rectangle([1280, 0, 1536, 256], fill=(24, 26, 30))
    dr.rectangle([1280, 0, 1536, 256], fill=228)
    for _ in range(1800):
        da.point((rng.randint(1280, 1535), rng.randint(0, 255)), fill=(38, 41, 46))

    # (1536..1792, 0..256): 1980s Polished Chrome (Lada bumpers, BMW kidneys, Mercedes grille, trim spears)
    for yy in range(0, 256):
        v = clamp_u8(204 + 22 * math.sin(yy * 0.045))
        da.line([(1536, yy), (1792, yy)], fill=(v, v + 3, v + 8))
    dr.rectangle([1536, 0, 1792, 256], fill=34)

    # (1792..2048, 0..256): Satin Sacco Cladding / Brushed Aluminum Bumper (W124 lower panels, Niva alloy bumper)
    da.rectangle([1792, 0, 2048, 256], fill=(116, 126, 138))
    dr.rectangle([1792, 0, 2048, 256], fill=112)
    for _ in range(1400):
        x0 = rng.randint(1792, 2047)
        y0 = rng.randint(0, 255)
        da.point((x0, y0), fill=(134, 144, 156))

    # (1280..1536, 256..384): Matte Black 1980s Polyurethane Bumpers, Rub Strips, Mudflaps & Mirrors
    da.rectangle([1280, 256, 1536, 384], fill=(28, 30, 34))
    dr.rectangle([1280, 256, 1536, 384], fill=208)
    for _ in range(1600):
        px, py = rng.randint(1280, 1535), rng.randint(256, 383)
        c = rng.randint(22, 46)
        da.point((px, py), fill=(c, c + 1, c + 3))
    # Faint lower road-salt dust near bottom edge
    for yy in range(350, 384):
        a = int(((yy - 350) / 34.0) * 62)
        da.line([(1280, yy), (1536, yy)], fill=(154, 158, 162, a))

    # (1536..1792, 256..384): Dark 1980s Cabin Interior Seats / Dash
    da.rectangle([1536, 256, 1792, 384], fill=(20, 22, 26))
    dr.rectangle([1536, 256, 1792, 384], fill=236)

    # (1792..2048, 256..384): Deep Dark Wheel-Well Liner with Faint Winter Slush Spray
    da.rectangle([1792, 256, 2048, 384], fill=(14, 15, 18))
    dr.rectangle([1792, 256, 2048, 384], fill=242)

    # 4. (0..640, 320..512): 4 Authentic Vintage Lithuanian License Plates (2x2 grid, 320x96 each)
    plates = [
        (4, 324, 316, 412, "HKL 482"),
        (324, 324, 636, 412, "JVN 914"),
        (4, 420, 316, 508, "VLA 307"),
        (324, 420, 636, 508, "BKP 615"),
    ]
    for px0, py0, px1, py1, txt in plates:
        da.rectangle([px0, py0, px1, py1], fill=(226, 228, 224), outline=(26, 28, 32), width=4)
        da.rectangle([px0 + 4, py0 + 4, px0 + 40, py1 - 4], fill=(24, 58, 146))
        da.text((px0 + 22, py1 - 18), "LT", font=get_font(FONT_SANS_BOLD, 18), fill=(255, 255, 255), anchor="mm")
        da.text(((px0 + 42 + px1) // 2, (py0 + py1) // 2 + 2), txt, font=get_font(FONT_SANS_BOLD, 46), fill=(20, 22, 26), anchor="mm")
        dr.rectangle([px0, py0, px1, py1], fill=135)
        dh.rectangle([px0, py0, px1, py1], outline=190, width=4)

    # 5. (640..1280, 320..512): Authentic 1980s Fluted Glass Headlights, Round Reflectors, Amber Blinkers & Taillights
    # (640..896, 320..416): Rectangular fluted 1980s glass headlight (Audi 80, Audi 100, Mercedes W124)
    da.rectangle([640, 320, 896, 416], fill=(182, 192, 200))
    da.ellipse([664, 328, 872, 408], fill=(216, 222, 226))
    da.ellipse([724, 344, 812, 392], fill=(236, 240, 242))
    for gx in range(648, 896, 10):
        da.line([(gx, 320), (gx, 416)], fill=(132, 142, 152, 145), width=2)
        dh.line([(gx, 320), (gx, 416)], fill=185, width=2)
    da.rectangle([640, 320, 895, 415], outline=(38, 42, 48), width=4)
    dr.rectangle([640, 320, 896, 416], fill=28)

    # (896..1024, 320..416): Ribbed 1980s Amber Corner Turn Signal Lens
    da.rectangle([896, 320, 1024, 416], fill=(202, 114, 24))
    for gy in range(324, 416, 8):
        da.line([(896, gy), (1024, gy)], fill=(154, 78, 12, 165), width=2)
        dh.line([(896, gy), (1024, gy)], fill=180, width=2)
    da.rectangle([896, 320, 1023, 415], outline=(58, 36, 18), width=3)
    dr.rectangle([896, 320, 1024, 416], fill=34)

    # (1024..1152, 320..448): Round 1980s Chrome-Ringed Glass Headlight (BMW E32, Lada 2106, Lada Niva!)
    da.rectangle([1024, 320, 1152, 448], fill=(26, 28, 32))
    da.ellipse([1028, 324, 1148, 444], fill=(212, 218, 224), outline=(145, 152, 160), width=4)
    da.ellipse([1038, 334, 1138, 434], fill=(192, 202, 210), outline=(56, 62, 70), width=3)
    da.ellipse([1056, 352, 1120, 416], fill=(228, 234, 238))
    da.ellipse([1076, 372, 1100, 396], fill=(168, 176, 184))
    for gx in range(1042, 1136, 8):
        da.line([(gx, 338), (gx, 430)], fill=(142, 150, 160, 125), width=2)
        dh.line([(gx, 338), (gx, 430)], fill=182, width=2)
    dr.ellipse([1028, 324, 1148, 444], fill=24)

    # (1152..1280, 320..448): Recessed Rectangular Lower Fog Lamp
    da.rectangle([1152, 320, 1280, 448], fill=(168, 176, 184), outline=(28, 30, 34), width=6)
    for gx in range(1162, 1270, 10):
        da.line([(gx, 326), (gx, 442)], fill=(120, 128, 136), width=2)
        dh.line([(gx, 326), (gx, 442)], fill=185, width=2)
    dr.rectangle([1152, 320, 1280, 448], fill=34)

    # (640..1024, 416..512): Classic 1980s Ribbed Horizontal Multi-Segment Taillight Cluster
    da.rectangle([640, 416, 1024, 512], fill=(136, 20, 18))
    da.rectangle([864, 416, 1024, 464], fill=(192, 106, 22))  # amber upper-outer turn signal
    da.rectangle([864, 464, 960, 512], fill=(208, 212, 210))  # white reverse lens
    for gy in range(422, 512, 8):
        da.line([(640, gy), (1024, gy)], fill=(48, 14, 14, 140), width=2)
        dh.line([(640, gy), (1024, gy)], fill=176, width=2)
    da.line([(864, 416), (864, 512)], fill=(22, 22, 24), width=5)
    da.line([(640, 464), (1024, 464)], fill=(22, 22, 24), width=4)
    da.rectangle([640, 416, 1023, 511], outline=(20, 20, 22), width=4)
    dr.rectangle([640, 416, 1024, 512], fill=38)

    # (1024..1280, 448..512): Audi 100 C3 Full-Width Red Center Reflector Band
    da.rectangle([1024, 448, 1280, 512], fill=(124, 18, 18))
    for gy in range(454, 510, 7):
        da.line([(1024, gy), (1280, gy)], fill=(78, 12, 12), width=2)
        dh.line([(1024, gy), (1280, gy)], fill=172, width=2)
    dr.rectangle([1024, 448, 1280, 512], fill=42)

    # 6. (0..2048, 512..768): 5 Iconic 1980s–1990s Front Grilles!
    # 6A. (0..512, 512..768): Audi 80 B2 / Audi 100 C3 Black Horizontal Slatted Grille + 4 Chrome Rings
    da.rectangle([0, 512, 512, 768], fill=(16, 18, 22))
    dr.rectangle([0, 512, 512, 768], fill=195)
    for gy in range(524, 760, 22):
        da.rectangle([8, gy, 504, gy + 8], fill=(42, 46, 52))
        dh.rectangle([8, gy, 504, gy + 8], fill=208)
    # 4 crisp overlapping chrome rings centered in the Audi grille
    for k in range(4):
        rx = 166 + k * 60
        ry = 640
        da.ellipse([rx - 44, ry - 44, rx + 44, ry + 44], outline=(228, 232, 238), width=9)
        dr.ellipse([rx - 44, ry - 44, rx + 44, ry + 44], outline=28, width=9)
        dh.ellipse([rx - 44, ry - 44, rx + 44, ry + 44], outline=245, width=9)

    # 6B. (512..1024, 512..768): BMW E32 / E34 Twin Chrome-Framed Vertical-Slat Kidney Grille
    da.rectangle([512, 512, 1024, 768], fill=(18, 20, 24))
    dr.rectangle([512, 512, 1024, 768], fill=190)
    for gx0, gx1 in ((544, 756), (780, 992)):
        da.rounded_rectangle([gx0, 530, gx1, 750], radius=22, fill=(14, 16, 20), outline=(222, 228, 234), width=16)
        dr.rounded_rectangle([gx0, 530, gx1, 750], radius=22, outline=28, width=16)
        dh.rounded_rectangle([gx0, 530, gx1, 750], radius=22, outline=245, width=16)
        for vx in range(gx0 + 24, gx1 - 18, 20):
            da.rectangle([vx, 548, vx + 7, 732], fill=(54, 58, 64))
            dh.rectangle([vx, 548, vx + 7, 732], fill=198)

    # 6C. (1024..1280, 512..768): Mercedes-Benz W124 Tall Chrome-Framed Slatted Radiator Grille
    da.rectangle([1024, 512, 1280, 768], fill=(34, 38, 44))
    da.rounded_rectangle([1032, 520, 1272, 760], radius=16, fill=(38, 42, 48), outline=(222, 228, 234), width=16)
    dr.rounded_rectangle([1032, 520, 1272, 760], radius=16, outline=26, width=16)
    dh.rounded_rectangle([1032, 520, 1272, 760], radius=16, outline=245, width=16)
    for gy in range(546, 744, 18):
        da.rectangle([1050, gy, 1254, gy + 5], fill=(188, 194, 202))
        dh.rectangle([1050, gy, 1254, gy + 5], fill=215)
    # Iconic central vertical chrome spine bar
    da.rectangle([1146, 534, 1158, 748], fill=(228, 234, 240))
    dr.rectangle([1146, 534, 1158, 748], fill=28)
    dh.rectangle([1146, 534, 1158, 748], fill=242)

    # 6D. (1280..1792, 512..768): Lada VAZ-2106 Bright Chrome Egg-Crate Mesh Grille + Central Crest Badge
    da.rectangle([1280, 512, 1792, 768], fill=(22, 25, 30))
    for gy in range(524, 760, 18):
        da.rectangle([1288, gy, 1784, gy + 5], fill=(210, 216, 224))
        dh.rectangle([1288, gy, 1784, gy + 5], fill=222)
    for gx in range(1292, 1784, 20):
        da.rectangle([gx, 522, gx + 4, 758], fill=(192, 198, 206))
        dh.rectangle([gx, 522, gx + 4, 758], fill=208)
    da.rectangle([1284, 516, 1788, 764], outline=(228, 234, 240), width=10)
    dr.rectangle([1280, 512, 1792, 768], fill=48)
    # Central vertical Lada Viking-ship shield emblem
    da.rounded_rectangle([1514, 574, 1558, 706], radius=8, fill=(148, 28, 28), outline=(232, 236, 240), width=5)
    da.polygon([(1524, 668), (1548, 668), (1542, 608), (1530, 628)], fill=(228, 232, 238))

    # 6E. (1792..2048, 512..768): Lada Niva Matte-Black Slatted Grille + Central Chrome Lada Badge
    da.rectangle([1792, 512, 2048, 768], fill=(16, 18, 20))
    dr.rectangle([1792, 512, 2048, 768], fill=204)
    for gy in range(528, 756, 20):
        da.rectangle([1802, gy, 2038, gy + 7], fill=(42, 45, 50))
        dh.rectangle([1802, gy, 2038, gy + 7], fill=202)
    da.rounded_rectangle([1906, 588, 1934, 692], radius=5, fill=(28, 30, 34), outline=(224, 228, 234), width=4)
    da.line([(1920, 608), (1920, 672)], fill=(224, 228, 234), width=4)

    # 7. (0..1536, 768..1024): 6 Distinct Square 256x256 Vintage 1980s–90s Wheel Faces!
    def draw_tire_ring(cx: int, cy: int) -> None:
        da.rectangle([cx - 128, cy - 128, cx + 128, cy + 128], fill=(22, 24, 28))
        dr.rectangle([cx - 128, cy - 128, cx + 128, cy + 128], fill=226)
        da.ellipse([cx - 122, cy - 122, cx + 122, cy + 122], fill=(26, 28, 32), outline=(14, 15, 18), width=6)
        # Subtle winter snow dust tucked into outer tire sidewall groove
        da.ellipse([cx - 110, cy - 110, cx + 110, cy + 110], outline=(168, 178, 188, 72), width=3)

    # 7A. (0..256, 768..1024): Audi 80 B2 Deep-Dish 5-Spoke Star Alloy (Photo 1)
    cx, cy = 128, 896
    draw_tire_ring(cx, cy)
    da.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], fill=(192, 198, 204), outline=(112, 118, 124), width=5)
    da.ellipse([cx - 72, cy - 72, cx + 72, cy + 72], fill=(32, 35, 40))
    dr.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], fill=68)
    for k in range(5):
        a = k * math.pi * 2 / 5 - math.pi / 2
        p1 = (cx + math.cos(a - 0.22) * 24, cy + math.sin(a - 0.22) * 24)
        p2 = (cx + math.cos(a + 0.22) * 24, cy + math.sin(a + 0.22) * 24)
        p3 = (cx + math.cos(a + 0.14) * 74, cy + math.sin(a + 0.14) * 74)
        p4 = (cx + math.cos(a - 0.14) * 74, cy + math.sin(a - 0.14) * 74)
        da.polygon([p1, p2, p3, p4], fill=(184, 190, 196))
        dh.polygon([p1, p2, p3, p4], fill=228)
    da.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], fill=(198, 204, 210), outline=(88, 92, 98), width=3)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        da.ellipse([cx + math.cos(a) * 14 - 3, cy + math.sin(a) * 14 - 3, cx + math.cos(a) * 14 + 3, cy + math.sin(a) * 14 + 3], fill=(42, 46, 52))

    # 7B. (256..512, 768..1024): BMW E32 Iconic BBS Cross-Spoke Basketweave Mesh Alloy (Photo 2)
    cx, cy = 384, 896
    draw_tire_ring(cx, cy)
    da.ellipse([cx - 88, cy - 88, cx + 88, cy + 88], fill=(208, 214, 220), outline=(128, 134, 142), width=6)
    da.ellipse([cx - 72, cy - 72, cx + 72, cy + 72], fill=(28, 32, 38))
    dr.ellipse([cx - 88, cy - 88, cx + 88, cy + 88], fill=54)
    for k in range(16):
        a0 = k * math.pi * 2 / 16
        a1 = a0 + 0.34
        a2 = a0 - 0.34
        da.line([(cx + math.cos(a0) * 26, cy + math.sin(a0) * 26), (cx + math.cos(a1) * 72, cy + math.sin(a1) * 72)], fill=(182, 188, 194), width=4)
        da.line([(cx + math.cos(a0) * 26, cy + math.sin(a0) * 26), (cx + math.cos(a2) * 72, cy + math.sin(a2) * 72)], fill=(182, 188, 194), width=4)
        dh.line([(cx + math.cos(a0) * 26, cy + math.sin(a0) * 26), (cx + math.cos(a1) * 72, cy + math.sin(a1) * 72)], fill=222, width=4)
    da.ellipse([cx - 28, cy - 28, cx + 28, cy + 28], fill=(198, 204, 210), outline=(92, 96, 102), width=3)
    da.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=(26, 30, 36), outline=(218, 224, 230), width=2)
    da.pieslice([cx - 9, cy - 9, cx + 9, cy + 9], 0, 90, fill=(44, 128, 212))
    da.pieslice([cx - 9, cy - 9, cx + 9, cy + 9], 180, 270, fill=(44, 128, 212))
    da.pieslice([cx - 9, cy - 9, cx + 9, cy + 9], 90, 180, fill=(238, 240, 242))
    da.pieslice([cx - 9, cy - 9, cx + 9, cy + 9], 270, 360, fill=(238, 240, 242))

    # 7C. (512..768, 768..1024): Mercedes-Benz W124 Iconic 15-Hole "Gullideckel" Silver Disc Alloy (Photo 3)
    cx, cy = 640, 896
    draw_tire_ring(cx, cy)
    da.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], fill=(196, 202, 208), outline=(118, 124, 130), width=5)
    da.ellipse([cx - 78, cy - 78, cx + 78, cy + 78], fill=(182, 188, 194), outline=(146, 152, 158), width=3)
    dr.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], fill=72)
    dh.ellipse([cx - 78, cy - 78, cx + 78, cy + 78], fill=216)
    for k in range(15):
        a = k * math.pi * 2 / 15
        hx = cx + math.cos(a) * 58
        hy = cy + math.sin(a) * 58
        da.ellipse([hx - 7, hy - 7, hx + 7, hy + 7], fill=(28, 32, 38), outline=(126, 132, 138), width=2)
        dh.ellipse([hx - 7, hy - 7, hx + 7, hy + 7], fill=55)
    for k in range(5):
        a = k * math.pi * 2 / 5
        lx = cx + math.cos(a) * 26
        ly = cy + math.sin(a) * 26
        da.ellipse([lx - 4, ly - 4, lx + 4, ly + 4], fill=(76, 80, 86))
    da.ellipse([cx - 15, cy - 15, cx + 15, cy + 15], fill=(210, 214, 218), outline=(114, 120, 126), width=2)

    # 7D. (768..1024, 768..1024): Lada VAZ-2106 Stamped Steel Wheel + Domed Chrome Hubcap (Photo 4)
    cx, cy = 896, 896
    draw_tire_ring(cx, cy)
    da.ellipse([cx - 82, cy - 82, cx + 82, cy + 82], fill=(154, 160, 166), outline=(88, 92, 98), width=5)
    dr.ellipse([cx - 82, cy - 82, cx + 82, cy + 82], fill=104)
    for k in range(8):
        a = k * math.pi * 2 / 8
        hx, hy = cx + math.cos(a) * 62, cy + math.sin(a) * 62
        da.ellipse([hx - 8, hy - 5, hx + 8, hy + 5], fill=(28, 30, 34))
        dh.ellipse([hx - 8, hy - 5, hx + 8, hy + 5], fill=62)
    # Shiny domed Soviet chrome center hubcap
    da.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(216, 222, 228), outline=(112, 118, 124), width=4)
    da.ellipse([cx - 32, cy - 32, cx + 32, cy + 32], fill=(232, 238, 244))
    dr.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=30)
    dh.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=242)

    # 7E. (1024..1280, 768..1024): Lada Niva Silver Stamped 4x4 Steelie with Circular Vent Holes (Photo 5)
    cx, cy = 1152, 896
    draw_tire_ring(cx, cy)
    da.ellipse([cx - 80, cy - 80, cx + 80, cy + 80], fill=(184, 190, 196), outline=(104, 110, 116), width=5)
    da.ellipse([cx - 64, cy - 64, cx + 64, cy + 64], fill=(168, 174, 180), outline=(126, 132, 138), width=3)
    dr.ellipse([cx - 80, cy - 80, cx + 80, cy + 80], fill=92)
    for k in range(12):
        a = k * math.pi * 2 / 12
        hx, hy = cx + math.cos(a) * 52, cy + math.sin(a) * 52
        da.ellipse([hx - 6, hy - 6, hx + 6, hy + 6], fill=(24, 26, 30))
        dh.ellipse([hx - 6, hy - 6, hx + 6, hy + 6], fill=52)
    for k in range(5):
        a = k * math.pi * 2 / 5
        lx, ly = cx + math.cos(a) * 28, cy + math.sin(a) * 28
        da.ellipse([lx - 4, ly - 4, lx + 4, ly + 4], fill=(74, 78, 84))
    da.ellipse([cx - 17, cy - 17, cx + 17, cy + 17], fill=(214, 220, 226), outline=(88, 92, 98), width=3)
    dr.ellipse([cx - 17, cy - 17, cx + 17, cy + 17], fill=36)

    # 7F. (1280..1536, 768..1024): Audi 100 C3 Multi-Spoke Mesh / Turbine Alloy (Photo 6)
    cx, cy = 1408, 896
    draw_tire_ring(cx, cy)
    da.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], fill=(198, 204, 210), outline=(112, 118, 124), width=5)
    da.ellipse([cx - 72, cy - 72, cx + 72, cy + 72], fill=(32, 36, 42))
    dr.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], fill=62)
    for k in range(20):
        a = k * math.pi * 2 / 20
        da.line([(cx + math.cos(a) * 24, cy + math.sin(a) * 24), (cx + math.cos(a) * 72, cy + math.sin(a) * 72)], fill=(184, 190, 196), width=5)
        dh.line([(cx + math.cos(a) * 24, cy + math.sin(a) * 24), (cx + math.cos(a) * 72, cy + math.sin(a) * 72)], fill=222, width=5)
    da.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], fill=(196, 202, 208), outline=(92, 96, 102), width=3)

    # 8. (1536..2048, 768..1024): Winter Tire Rubber Tread Packed with Real White Snow in the Grooves (like Photo 1!)
    da.rectangle([1536, 768, 2048, 1024], fill=(24, 26, 30))
    dr.rectangle([1536, 768, 2048, 1024], fill=228)
    for gy in range(772, 1024, 18):
        # Packed snow caught in horizontal winter tire sipes/grooves!
        da.rectangle([1540, gy, 2044, gy + 5], fill=(192, 202, 214))
        dh.rectangle([1540, gy, 2044, gy + 5], fill=72)
        for gx in range(1548, 2040, 32):
            off = 14 if (gy // 18) % 2 else 0
            da.rectangle([gx + off, gy + 6, gx + off + 22, gy + 15], fill=(30, 32, 36))
            dh.rectangle([gx + off, gy + 6, gx + off + 22, gy + 15], fill=212)
    for gx in (1660, 1790, 1920):
        da.rectangle([gx, 768, gx + 7, 1024], fill=(184, 194, 206))
        dh.rectangle([gx, 768, gx + 7, 1024], fill=64)

    save_tex(albedo, "car_trim_albedo.png")
    save_tex(rough, "car_trim_rough.png")
    save_tex(emissive, "car_trim_emissive.png")
    save_tex(height_to_normal(height, 2.2), "car_trim_normal.png")


# ---------------------------------------------------------------------------
# 9. Foliage & Bark Texture Atlas (Snowy Spruce Boughs + Frosted Twigs + Bark)
# ---------------------------------------------------------------------------
def build_foliage_textures() -> None:
    # A. 2-Species Conifer Bough Fronds Atlas (RGBA 1024x1024 + normal map)
    #    Top half (y: 0..512):   Norway Spruce (Eglė) radiating dark forest-green bough frond + snow
    #    Bottom half (y: 512..1024): Scots Pine (Pušis) russet shoots + blue-green pine needle tufts + snow
    w, h = 1024, 1024
    rng = random.Random(808)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    n_h = Image.new("L", (w, h), 120)
    d = ImageDraw.Draw(img, "RGBA")
    dh = ImageDraw.Draw(n_h)

    # --- Top half: Norway Spruce (Eglė) bough frond (stem at y=496 -> fans upward to y=28) ---
    cx = w * 0.5
    # Central woody stem + 7 lateral drooping twig pairs forming an authentic tapered frond silhouette
    lateral_specs = []
    for k in range(16):
        t = k / 15.0  # 0 at base (y=496), 1 at tip (y=42)
        sy = 492 - t * 442
        span = (430 * (1.0 - t * 0.80) ** 0.78 + 38) * rng.uniform(0.88, 1.08)
        for side in (-1, 1):
            ang = -math.pi * 0.5 + side * (1.16 - t * 0.42 + rng.uniform(-0.08, 0.08))
            lateral_specs.append((cx, sy, ang, span * rng.uniform(0.82, 1.06), t))

    # Draw dark woody ribs first
    d.line([(cx, 504), (cx, 46)], fill=(54, 38, 28, 255), width=18)
    dh.line([(cx, 504), (cx, 46)], fill=185, width=18)
    for ox, oy, ang, slen, t in lateral_specs:
        ex = ox + math.cos(ang) * slen
        ey = oy + math.sin(ang) * slen
        d.line([(ox, oy), (ex, ey)], fill=(56, 40, 30, 255), width=max(4, int(10 * (1 - t * 0.5))))
        dh.line([(ox, oy), (ex, ey)], fill=165, width=max(4, int(10 * (1 - t * 0.5))))

    # Radiating short dense spruce needles along central axis and every lateral rib
    for ox, oy, ang, slen, t in lateral_specs:
        n_steps = max(12, int(slen / 9))
        for j in range(n_steps):
            ft = j / max(1, n_steps - 1)
            px = ox + math.cos(ang) * slen * ft
            py = oy + math.sin(ang) * slen * ft
            if py < 12 or py > 502:
                continue
            n_len = (24 + rng.uniform(0, 14)) * (1.0 - ft * 0.35)
            for sgn in (-1, 1):
                n_ang = ang + sgn * rng.uniform(0.65, 1.05)
                nx = px + math.cos(n_ang) * n_len
                ny = py + math.sin(n_ang) * n_len
                if ny < 6 or ny > 506 or nx < 8 or nx > w - 8:
                    continue
                frost = rng.random() < 0.24
                if frost:
                    col = (158, 178, 186, 255)
                    hv = 200
                else:
                    g_base = rng.randint(36, 68)
                    col = (int(g_base * 0.48), g_base, int(g_base * 0.72), 255)
                    hv = rng.randint(135, 175)
                d.line([(px, py), (nx, ny)], fill=col, width=rng.randint(3, 5))
                dh.line([(px, py), (nx, ny)], fill=hv, width=4)

    # Organic powdery snow cushions clinging along upper spruce needle ribs
    for ox, oy, ang, slen, t in lateral_specs:
        if rng.random() < 0.85:
            for ft in (0.28, 0.56, 0.80):
                if rng.random() < 0.72:
                    sx = ox + math.cos(ang) * slen * ft
                    sy = oy + math.sin(ang) * slen * ft - 4
                    rx = rng.randint(18, 42) * (1.0 - t * 0.35)
                    ry = rng.randint(9, 20) * (1.0 - t * 0.25)
                    d.ellipse([sx - rx, sy - ry, sx + rx, sy + ry], fill=(214, 226, 238, 240))
                    dh.ellipse([sx - rx, sy - ry, sx + rx, sy + ry], fill=232)
    # Soft ridge of snow along central stem
    for sy in range(84, 460, 26):
        rx = rng.randint(24, 48)
        ry = rng.randint(12, 24)
        d.ellipse([cx - rx + rng.randint(-12, 12), sy - ry, cx + rx + rng.randint(-12, 12), sy + ry], fill=(218, 228, 240, 242))
        dh.ellipse([cx - rx, sy - ry, cx + rx, sy + ry], fill=240)

    # --- Bottom half: Scots Pine (Pušis) russet shoots + blue-green needle star-tufts + snow ---
    pine_y0 = 512
    # Branching gnarled russet-brown pine twigs radiating from bottom-center
    pine_centers = []
    for i in range(9):
        ang = -math.pi * 0.5 + (i - 4) * 0.25 + rng.uniform(-0.07, 0.07)
        plen = rng.uniform(220, 390)
        bx0, by0 = cx + rng.uniform(-36, 36), pine_y0 + 480
        bx1 = bx0 + math.cos(ang) * plen * 0.55
        by1 = by0 + math.sin(ang) * plen * 0.55
        bx2 = bx1 + math.cos(ang + rng.uniform(-0.22, 0.22)) * plen * 0.50
        by2 = by1 + math.sin(ang + rng.uniform(-0.22, 0.22)) * plen * 0.50
        d.line([(bx0, by0), (bx1, by1), (bx2, by2)], fill=(96, 60, 42, 255), width=12)
        dh.line([(bx0, by0), (bx1, by1), (bx2, by2)], fill=185, width=12)
        pine_centers.append((bx1, by1, ang))
        pine_centers.append((bx2, by2, ang))
        # Side sub-shoots
        for sgn in (-1, 1):
            sa = ang + sgn * rng.uniform(0.45, 0.72)
            sl = rng.uniform(75, 130)
            sx2 = bx1 + math.cos(sa) * sl
            sy2 = by1 + math.sin(sa) * sl
            if pine_y0 + 28 < sy2 < h - 24 and 28 < sx2 < w - 28:
                d.line([(bx1, by1), (sx2, sy2)], fill=(108, 66, 44, 255), width=8)
                pine_centers.append((sx2, sy2, sa))

    # Radiating fans of longer blue-green Scots pine needles around each shoot tip
    for px, py, base_a in pine_centers:
        if py < pine_y0 + 26 or py > h - 20:
            continue
        for _ in range(38):
            na = base_a + rng.uniform(-1.9, 1.9)
            nlen = rng.uniform(34, 72)
            nx = px + math.cos(na) * nlen
            ny = py + math.sin(na) * nlen
            if ny < pine_y0 + 8 or ny > h - 8 or nx < 8 or nx > w - 8:
                continue
            frost = rng.random() < 0.22
            if frost:
                col = (164, 184, 192, 255)
                hv = 205
            else:
                g_val = rng.randint(46, 82)
                col = (int(g_val * 0.50), g_val, int(g_val * 0.78), 255)
                hv = rng.randint(135, 178)
            d.line([(px, py), (nx, ny)], fill=col, width=rng.randint(3, 5))
            dh.line([(px, py), (nx, ny)], fill=hv, width=4)
        # Sculpted snow cap resting on top of each pine needle tuft
        if rng.random() < 0.9:
            rx = rng.randint(28, 56)
            ry = rng.randint(14, 26)
            d.ellipse([px - rx, py - ry - 10, px + rx, py + ry - 6], fill=(216, 226, 238, 240))
            dh.ellipse([px - rx, py - ry - 10, px + rx, py + ry - 6], fill=236)

    save_tex(img, "spruce_bough_rgba.png")
    save_tex(height_to_normal(n_h, 2.4), "spruce_bough_normal.png")

    # B. Localized Frosted Winter Twig Spray Atlas (RGBA 2048x1024 + normal map, rendered at 2x)
    #    Left half (0..1024):   Silver Birch (Beržas) pendulous weeping twig & catkin spray
    #    Right half (1024..2048): Linden / Maple (Liepa / Klevas) fine bare frosted winter twig spray
    S = 2
    half = 1024 * S
    big = Image.new("RGBA", (half * 2, half), (0, 0, 0, 0))
    big_h = Image.new("L", (half * 2, half), 120)
    dt = ImageDraw.Draw(big, "RGBA")
    dht = ImageDraw.Draw(big_h)
    rng2 = random.Random(809)

    def lerp_col(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
        return (int(a[0] + (b[0] - a[0]) * t), int(a[1] + (b[1] - a[1]) * t), int(a[2] + (b[2] - a[2]) * t))

    def grow(ox: float, x: float, y: float, ang: float, length: float, width: float, depth: int, birch: bool) -> None:
        steps = 5
        w0 = width
        w1 = max(1.2 * S, width * 0.62)
        if birch:
            thick_col = (94, 68, 56) if depth >= 3 else (74, 48, 42)
            fine_col = (64, 42, 38)
        else:
            thick_col = (52, 46, 44)
            fine_col = (82, 74, 70)
        frost_col = (206, 214, 224)
        bark = thick_col if depth >= 3 else lerp_col(fine_col, thick_col, depth / 3.0)
        pts = [(x, y)]
        a = ang
        for k in range(steps):
            if birch:
                # Iconic pendulous weeping birch twigs draping gracefully downward
                a += (math.pi / 2 - a) * 0.085
            else:
                a += (-math.pi / 2 - a) * 0.04
            a += rng2.gauss(0.0, 0.08)
            x += math.cos(a) * length / steps
            y += math.sin(a) * length / steps
            pts.append((x, y))
        for k in range(steps):
            t = k / steps
            wk = w0 + (w1 - w0) * t
            (xa, ya), (xb, yb) = pts[k], pts[k + 1]
            col = bark
            hv = 158
            if depth == 0:
                col = lerp_col(bark, frost_col, 0.52 + 0.34 * rng2.random())
                hv = 200
            elif depth == 1 and rng2.random() < 0.45:
                col = lerp_col(bark, frost_col, 0.30)
                hv = 182
            iw = max(1, int(round(wk)))
            dt.line([(ox + xa, ya), (ox + xb, yb)], fill=col + (255,), width=iw)
            dht.line([(ox + xa, ya), (ox + xb, yb)], fill=hv, width=iw)
            # Patchy snow resting on upper edge of near-horizontal twigs/forks
            seg_a = math.atan2(yb - ya, xb - xa)
            if depth >= 2 and abs(math.sin(seg_a)) < 0.68 and rng2.random() < 0.65:
                sw = max(2, int(round(wk * 0.72)))
                off = wk * 0.5
                dt.line([(ox + xa, ya - off), (ox + xb, yb - off)], fill=(222, 230, 240, 255), width=sw)
                dht.line([(ox + xa, ya - off), (ox + xb, yb - off)], fill=236, width=sw)
        if depth <= 0:
            # Tiny winter birch catkins hanging vertically at outer tips
            if birch and rng2.random() < 0.22:
                dt.line([(ox + x, y), (ox + x, y + 18 * S)], fill=(120, 88, 62, 255), width=3 * S)
            return
        n_side = 2 if depth >= 3 else (3 if rng2.random() < 0.45 else 2)
        for j in range(n_side):
            f = 0.32 + 0.62 * (j + rng2.random() * 0.5) / n_side
            idx = min(steps, max(1, int(round(f * steps))))
            bx, by = pts[idx]
            sgn = 1 if (j + depth) % 2 == 0 else -1
            child_a = ang + sgn * rng2.uniform(0.38, 0.88)
            grow(ox, bx, by, child_a, length * rng2.uniform(0.50, 0.68), max(1.2 * S, width * 0.58), depth - 1, birch)
        grow(ox, x, y, a + rng2.gauss(0.0, 0.18), length * rng2.uniform(0.58, 0.74), max(1.2 * S, w1 * 0.9), depth - 1, birch)

    # Left half: Silver Birch drooping twig spray anchored near top-center (cascading downward)
    for i in range(12):
        ox = 0
        bx = half * 0.5 + rng2.uniform(-90, 90) * S
        by = half * 0.10 + rng2.uniform(0, 60) * S
        ang = math.pi * 0.5 + (i - 5.5) * 0.18 + rng2.uniform(-0.08, 0.08)
        grow(ox, bx, by, ang, half * rng2.uniform(0.20, 0.30), S * rng2.uniform(4.2, 6.2), 4, True)

    # Right half: Linden / Maple radiating frosted twig spray anchored near bottom-center
    for i in range(13):
        ox = half
        bx = half * 0.5 + rng2.uniform(-80, 80) * S
        by = half * 0.90 - rng2.uniform(0, 50) * S
        ang = -math.pi * 0.5 + (i - 6.0) * 0.17 + rng2.uniform(-0.09, 0.09)
        grow(ox, bx, by, ang, half * rng2.uniform(0.20, 0.30), S * rng2.uniform(4.6, 6.8), 4, False)

    save_tex(big.resize((2048, 1024), Image.LANCZOS), "winter_twigs_rgba.png")
    save_tex(height_to_normal(big_h.resize((2048, 1024), Image.LANCZOS), 2.0), "winter_twigs_normal.png")

    # C. 4-Species Lithuanian Bark PBR Atlas (1024x1024, 4 vertical strips of 256x1024)
    #    Strip 0 (0..256):    Silver Birch (Beržas) — creamy-white peeling bark + black fissured base
    #    Strip 1 (256..512):  Scots Pine (Pušis) — upper flaking cinnamon-russet, lower dark fissured plates
    #    Strip 2 (512..768):  Norway Spruce (Eglė) — scaly dark reddish-brown/grey conifer bark
    #    Strip 3 (768..1024): Linden / Maple (Liepa / Klevas) — deep furrowed grey-brown ridges + frost
    bw, bh = 1024, 1024
    bark_n = value_noise_2d(bw, bh, 811, [(16, 16, 0.44), (48, 48, 0.30), (128, 128, 0.18), (256, 256, 0.08)])
    ba = bytearray(bw * bh * 3)
    bh_buf = bytearray(bw * bh)
    br_buf = bytearray(bw * bh)
    rng3 = random.Random(810)

    for y in range(bh):
        v = y / (bh - 1)  # 0 = top of trunk, 1 = bottom base in PIL
        row = y * bw
        for x in range(bw):
            i = row + x
            nv = bark_n[i] - 0.5
            grain = (rng3.random() - 0.5) * 14.0
            strip = x // 256
            lx = x % 256

            if strip == 0:
                # Silver Birch: papery creamy-white upper transitioning smoothly into rough black base (v > 0.78)
                base_t = max(0.0, min(1.0, (v - 0.70 + nv * 0.18) / 0.18))
                wr = 216 + nv * 30 + grain * 0.7
                wg = 214 + nv * 28 + grain * 0.7
                wb = 206 + nv * 26 + grain * 0.6
                dr = 44 + nv * 28 + grain
                dg = 42 + nv * 26 + grain
                db = 40 + nv * 24 + grain
                r_c = wr * (1 - base_t) + dr * base_t
                g_c = wg * (1 - base_t) + dg * base_t
                b_c = wb * (1 - base_t) + db * base_t
                hv = 148 + nv * 46 - base_t * 36 + grain
                rv = 220 + base_t * 20
            elif strip == 1:
                # Scots Pine: flaky cinnamon-orange upper (v < 0.45) -> dark grey-brown fissured lower plates
                lower_t = max(0.0, min(1.0, (v - 0.36 + nv * 0.16) / 0.24))
                ur = 146 + nv * 44 + grain
                ug = 88 + nv * 32 + grain * 0.7
                ub = 56 + nv * 24 + grain * 0.5
                lr = 60 + nv * 34 + grain
                lg = 50 + nv * 28 + grain
                lb = 44 + nv * 24 + grain
                ridge = math.sin(lx * 0.26 + nv * 5.0)
                r_c = ur * (1 - lower_t) + lr * lower_t + ridge * 10
                g_c = ug * (1 - lower_t) + lg * lower_t + ridge * 8
                b_c = ub * (1 - lower_t) + lb * lower_t + ridge * 6
                hv = 135 + ridge * 44 + nv * 38
                rv = 228 + nv * 16
            elif strip == 2:
                # Norway Spruce: scaly dark reddish-brown/grey conifer bark plates
                plate = math.sin(lx * 0.35 + nv * 6.0) * math.cos(y * 0.12 + nv * 4.0)
                r_c = 70 + nv * 34 + plate * 14 + grain
                g_c = 54 + nv * 28 + plate * 11 + grain
                b_c = 48 + nv * 24 + plate * 10 + grain
                hv = 132 + plate * 48 + nv * 34
                rv = 232 + nv * 12
            else:
                # Linden & Maple: deeply furrowed vertical grey-brown bark ridges
                furrow = math.sin(lx * 0.32 + nv * 4.5)
                r_c = 64 + nv * 30 + furrow * 18 + grain
                g_c = 60 + nv * 28 + furrow * 16 + grain
                b_c = 56 + nv * 26 + furrow * 15 + grain
                hv = 130 + furrow * 58 + nv * 32
                rv = 230 + nv * 14

            idx3 = i * 3
            ba[idx3] = clamp_u8(r_c)
            ba[idx3 + 1] = clamp_u8(g_c)
            ba[idx3 + 2] = clamp_u8(b_c)
            bh_buf[i] = clamp_u8(hv)
            br_buf[i] = clamp_u8(max(216.0, min(244.0, rv)))

    bark_img = Image.frombytes("RGB", (bw, bh), bytes(ba))
    bark_h = Image.frombytes("L", (bw, bh), bytes(bh_buf))
    bark_r = Image.frombytes("L", (bw, bh), bytes(br_buf))
    db = ImageDraw.Draw(bark_img, "RGBA")
    dhb = ImageDraw.Draw(bark_h)

    # Birch dark horizontal lenticels + subtle peeling papery edge flecks
    for _ in range(340):
        lx = rng3.randint(6, 232)
        ly = rng3.randint(0, 760)
        lw = rng3.randint(12, 54)
        lh = rng3.randint(2, 6)
        db.rectangle([lx, ly, min(252, lx + lw), ly + lh], fill=(34, 32, 32, rng3.randint(190, 245)))
        dhb.rectangle([lx, ly, min(252, lx + lw), ly + lh], fill=82)
    # Pine & Spruce & Linden subtle vertical frost streaks tucked into bark fissures
    for sx_min, sx_max, count in ((262, 506, 90), (518, 762, 110), (774, 1018, 150)):
        for _ in range(count):
            fx = rng3.randint(sx_min, sx_max)
            fy = rng3.randint(0, 920)
            fh = rng3.randint(18, 72)
            db.rectangle([fx, fy, fx + rng3.randint(2, 5), min(1023, fy + fh)], fill=(198, 210, 222, rng3.randint(90, 175)))

    save_tex(bark_img, "bark_albedo.png")
    save_tex(height_to_normal(bark_h, 3.0), "bark_normal.png")
    save_tex(bark_r, "bark_rough.png")


# ---------------------------------------------------------------------------
# 10. Urban Props & Lithuanian Road Signs Atlas (1024x1024)
# ---------------------------------------------------------------------------
def build_urban_props() -> None:
    w, h = 1024, 1024
    rng = random.Random(909)
    albedo = Image.new("RGB", (w, h), (110, 114, 118))
    emissive = Image.new("RGB", (w, h), (0, 0, 0))
    rough = Image.new("L", (w, h), 188)
    height = Image.new("L", (w, h), 128)

    da = ImageDraw.Draw(albedo, "RGBA")
    de = ImageDraw.Draw(emissive, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # Quadrant TL (0..256, 0..256): Lithuanian Blue Pedestrian Crossing Sign (Ref Image 9!)
    da.rectangle([8, 8, 248, 248], fill=(24, 86, 168), outline=(238, 242, 246), width=8)
    de.rectangle([8, 8, 248, 248], fill=(8, 24, 48))
    da.polygon([(128, 34), (222, 218), (34, 218)], fill=(242, 244, 246))
    de.polygon([(128, 34), (222, 218), (34, 218)], fill=(48, 52, 58))
    # Zebra bars + walking pedestrian icon
    for zx in (68, 100, 134, 166):
        da.rectangle([zx, 194, zx + 20, 210], fill=(26, 28, 32))
    da.ellipse([118, 92, 140, 114], fill=(24, 26, 30))
    da.line([(128, 116), (124, 158)], fill=(24, 26, 30), width=12)
    da.line([(124, 158), (104, 192)], fill=(24, 26, 30), width=10)
    da.line([(124, 158), (148, 190)], fill=(24, 26, 30), width=10)
    da.line([(126, 126), (102, 152)], fill=(24, 26, 30), width=8)
    da.line([(126, 126), (152, 148)], fill=(24, 26, 30), width=8)

    # Quadrant (256..512, 0..256): Lithuanian Blue No-Stopping Road Sign (Ref Image 6!)
    da.rectangle([256, 0, 512, 256], fill=(38, 42, 48))
    da.ellipse([272, 16, 496, 240], fill=(208, 34, 34))
    da.ellipse([296, 40, 472, 216], fill=(24, 86, 168))
    da.line([(312, 56), (456, 200)], fill=(208, 34, 34), width=22)
    da.line([(456, 56), (312, 200)], fill=(208, 34, 34), width=22)
    de.ellipse([272, 16, 496, 240], fill=(36, 14, 14))
    de.ellipse([296, 40, 472, 216], fill=(10, 26, 52))

    # Quadrant (512..1024, 0..256): Weathered Soviet Concrete / Metal Garage Door
    da.rectangle([512, 0, 1024, 256], fill=(78, 86, 84))
    for x in range(524, 1024, 18):
        da.line([(x, 0), (x, 256)], fill=(54, 60, 58), width=4)
        dh.line([(x, 0), (x, 256)], fill=82, width=4)
    # Center door seam + rust patches + hinges
    da.rectangle([764, 0, 772, 256], fill=(28, 28, 30))
    for _ in range(90):
        rx = rng.randint(520, 1010)
        ry = rng.randint(120, 248)
        da.ellipse([rx - 14, ry - 8, rx + 14, ry + 8], fill=(104, 58, 34, 90))
    dr.rectangle([512, 0, 1024, 256], fill=195)

    # Quadrant (0..512, 256..512): Utility Electrical Box Front (weathered grey steel + yellow warning triangle)
    da.rectangle([0, 256, 512, 512], fill=(124, 130, 132))
    da.rectangle([18, 274, 494, 494], outline=(76, 80, 82), width=6)
    da.line([(256, 274), (256, 494)], fill=(64, 68, 70), width=5)
    # Ventilation louvers
    for ly in range(410, 478, 10):
        da.rectangle([48, ly, 216, ly + 4], fill=(42, 46, 48))
        da.rectangle([296, ly, 464, ly + 4], fill=(42, 46, 48))
        dh.rectangle([48, ly, 216, ly + 4], fill=70)
    # Yellow lightning bolt warning triangle
    da.polygon([(132, 306), (176, 382), (88, 382)], fill=(224, 182, 34), outline=(24, 24, 24), width=4)
    da.line([(134, 326), (124, 352), (138, 352), (128, 372)], fill=(24, 24, 24), width=4)
    # Subtle stencil numbers
    da.text((380, 344), "TP-14", font=get_font(FONT_MONO_BOLD, 34), fill=(52, 56, 58), anchor="mm")

    # Quadrant (512..1024, 256..512): Cast-Iron Manhole Cover & Drain Grate
    # Left: Round manhole cover (512..768)
    da.rectangle([512, 256, 768, 512], fill=(56, 58, 62))
    da.ellipse([528, 272, 752, 496], fill=(64, 66, 70), outline=(38, 40, 44), width=8)
    for r_ring in (92, 68, 42):
        da.ellipse([640 - r_ring, 384 - r_ring, 640 + r_ring, 384 + r_ring], outline=(42, 44, 48), width=4)
        dh.ellipse([640 - r_ring, 384 - r_ring, 640 + r_ring, 384 + r_ring], outline=210, width=4)
    # Right: Storm drain grate (768..1024)
    da.rectangle([768, 256, 1024, 512], fill=(48, 50, 54))
    for gy in range(274, 496, 22):
        da.rectangle([786, gy, 1006, gy + 11], fill=(16, 18, 22))
        dh.rectangle([786, gy, 1006, gy + 11], fill=40)

    # Bottom half (0..512, 512..1024): Weathered Bench Wood Slats & Concrete + Road Pothole/SaltBin textures
    for y in range(512, 768, 24):
        tone = rng.randint(102, 134)
        da.rectangle([0, y, 512, y + 21], fill=(tone, int(tone * 0.72), int(tone * 0.48)))
        da.rectangle([0, y + 21, 512, y + 24], fill=(44, 34, 26))
        dh.rectangle([0, y, 512, y + 21], fill=170)
    # Concrete pole/bollard (0..256, 768..1024) + Yellow Lithuanian winter grit/salt box "SMĖLIS" (256..512, 768..1024)
    for y in range(768, 1024, 4):
        for x in range(0, 256, 4):
            v = 128 + rng.randint(-16, 16)
            da.rectangle([x, y, x + 3, y + 3], fill=(v, v, v - 2))
    # Yellow municipal grit/salt bin ("SMĖLIS") with grime near bottom
    da.rectangle([256, 768, 512, 1024], fill=(208, 162, 34))
    da.rectangle([266, 780, 502, 1012], outline=(146, 110, 20), width=5)
    for ry in range(810, 990, 32):
        dh.rectangle([274, ry, 494, ry + 8], fill=175)
    da.text((384, 888), "SMĖLIS", font=get_font(FONT_SANS_BOLD, 48), fill=(36, 32, 24), anchor="mm")
    for yy in range(964, 1024):
        ag = int(((yy - 964) / 60.0) * 145)
        da.line([(256, yy), (512, yy)], fill=(54, 48, 42, ag))
    dr.rectangle([256, 768, 512, 1024], fill=160)

    # Bottom-right (512..1024, 512..1024): Glowing Sodium-Vapor Lamp Lens + Dark Green Dumpster Plastic
    # Lamp lens (512..768, 512..768)
    da.rectangle([512, 512, 768, 768], fill=(255, 198, 114))
    de.rectangle([512, 512, 768, 768], fill=(255, 174, 68))
    da.ellipse([544, 544, 736, 736], fill=(255, 244, 210))
    de.ellipse([544, 544, 736, 736], fill=(255, 232, 168))
    # Dark green municipal dumpster ribs (768..1024, 512..1024)
    da.rectangle([768, 512, 1024, 1024], fill=(42, 78, 56))
    for x in range(782, 1020, 26):
        da.rectangle([x, 524, x + 9, 1012], fill=(32, 62, 44))
        dh.rectangle([x, 524, x + 9, 1012], fill=190)
    # Dark iron/steel (512..768, 768..1024)
    da.rectangle([512, 768, 768, 1024], fill=(48, 52, 56))
    dr.rectangle([512, 768, 768, 1024], fill=150)

    save_tex(albedo, "urban_props_albedo.png")
    save_tex(emissive, "urban_props_emissive.png")
    save_tex(rough, "urban_props_rough.png")
    save_tex(height_to_normal(height, 2.2), "urban_props_normal.png")


# ---------------------------------------------------------------------------
# 11. Concrete Curbs (Intact + Exposed Broken Aggregate) & Courtyard Props PBR
# ---------------------------------------------------------------------------
def build_curb_and_courtyard_textures() -> None:
    # A. Precast Concrete Curb + Broken Fracture Interior Atlas (1024x1024)
    w, h = 1024, 1024
    rng = random.Random(1111)
    albedo = Image.new("RGB", (w, h), (138, 136, 132))
    rough = Image.new("L", (w, h), 222)
    height = Image.new("L", (w, h), 148)
    da = ImageDraw.Draw(albedo, "RGBA")
    dr = ImageDraw.Draw(rough)
    dh = ImageDraw.Draw(height)

    # Top half (0..1024, 0..512): Weathered precast curb exterior (matches attached curb photos!)
    for y in range(0, 512, 3):
        for x in range(0, 1024, 3):
            v = 136 + rng.randint(-18, 18)
            warm = rng.randint(-4, 5)
            da.rectangle([x, y, x + 2, y + 2], fill=(clamp_u8(v + warm), clamp_u8(v + 1), clamp_u8(v - 2)))
            dh.rectangle([x, y, x + 2, y + 2], fill=clamp_u8(146 + rng.randint(-26, 26)))
    # Gutter grime, road salt & damp dirt staining along lower band (y = 350..512)
    for y in range(340, 512):
        t = (y - 340) / 172.0
        da.line([(0, y), (1024, y)], fill=(58, 54, 48, int(145 * t)))
        dr.line([(0, y), (1024, y)], fill=clamp_u8(218 - 42 * t))
    # Subtle pale winter salt efflorescence & weathered concrete blotches on top/front lip
    for _ in range(180):
        bx, by = rng.randint(0, 1024), rng.randint(0, 420)
        rx, ry = rng.randint(12, 62), rng.randint(8, 36)
        pale = rng.random() < 0.45
        c = (176, 178, 180, 46) if pale else (86, 82, 76, 52)
        da.ellipse([bx - rx, by - ry, bx + rx, by + ry], fill=c)
    # Fine concrete pores & hairline weathering cracks
    for _ in range(38):
        cx, cy = rng.randint(20, 1004), rng.randint(10, 470)
        pts = [(cx, cy)]
        for _ in range(6):
            cx += rng.randint(-24, 24)
            cy += rng.randint(-14, 24)
            pts.append((cx, cy))
        da.line(pts, fill=(48, 46, 44, 155), width=2)
        dh.line(pts, fill=54, width=3)

    # Bottom half (0..1024, 512..1024): Jagged broken/spalled concrete aggregate fracture interior (Ref Image 3!)
    da.rectangle([0, 512, 1024, 1024], fill=(116, 114, 110))
    dr.rectangle([0, 512, 1024, 1024], fill=244)
    for y in range(512, 1024, 3):
        for x in range(0, 1024, 3):
            v = 114 + rng.randint(-34, 34)
            da.rectangle([x, y, x + 2, y + 2], fill=(clamp_u8(v), clamp_u8(v - 1), clamp_u8(v - 3)))
            dh.rectangle([x, y, x + 2, y + 2], fill=clamp_u8(128 + rng.randint(-64, 64)))
    # Coarse exposed gravel pebbles & pale crushed mortar chips inside broken concrete
    for _ in range(950):
        px, py = rng.randint(6, 1018), rng.randint(518, 1018)
        rad = rng.randint(3, 11)
        tone = rng.choice([(78, 76, 72), (164, 160, 154), (104, 98, 92), (186, 184, 180), (62, 60, 58)])
        da.ellipse([px - rad, py - rad, px + rad, py + rad], fill=tone, outline=(42, 40, 38), width=1)
        dh.ellipse([px - rad, py - rad, px + rad, py + rad], fill=clamp_u8(170 + rng.randint(-50, 75)))
    # Deep fracture shadow crevices
    for _ in range(42):
        cx, cy = rng.randint(20, 1004), rng.randint(524, 1010)
        pts = [(cx, cy)]
        for _ in range(5):
            cx += rng.randint(-36, 36)
            cy += rng.randint(-28, 28)
            pts.append((cx, cy))
        da.line(pts, fill=(32, 30, 28, 185), width=3)
        dh.line(pts, fill=28, width=4)

    save_tex(albedo, "curb_concrete_albedo.png")
    save_tex(rough, "curb_concrete_rough.png")
    save_tex(height_to_normal(height, 3.6), "curb_concrete_normal.png")

    # B. Courtyard Props PBR Atlas (1024x1024): Soviet painted steel, timber slats, cast iron, wheel stops
    rng2 = random.Random(2222)
    ca = Image.new("RGB", (w, h), (110, 114, 118))
    cr = Image.new("L", (w, h), 185)
    ch = Image.new("L", (w, h), 140)
    dca = ImageDraw.Draw(ca, "RGBA")
    dcr = ImageDraw.Draw(cr)
    dch = ImageDraw.Draw(ch)

    # TL (0..512, 0..512): 3 Soviet weathered painted steel strips (teal-blue, faded red, ochre-yellow)
    strips = [
        (0, 170, (48, 104, 118)),     # Classic Soviet playground / carpet-rack teal-blue
        (170, 340, (146, 56, 46)),    # Faded brick-red playground steel
        (340, 512, (168, 130, 50)),   # Weathered ochre yellow sandbox/climber paint
    ]
    for x0, x1, base in strips:
        dca.rectangle([x0, 0, x1, 512], fill=base)
        dcr.rectangle([x0, 0, x1, 512], fill=142)
        # Chipped paint revealing pale primer & dark orange-brown winter rust spots
        for _ in range(210):
            rx, ry = rng2.randint(x0 + 4, x1 - 4), rng2.randint(4, 508)
            rw, rh = rng2.randint(3, 18), rng2.randint(3, 24)
            rust = rng2.random() < 0.65
            col = (94, 52, 32, 165) if rust else (178, 182, 184, 115)
            dca.ellipse([rx - rw, ry - rh, rx + rw, ry + rh], fill=col)
            dcr.ellipse([rx - rw, ry - rh, rx + rw, ry + rh], fill=232 if rust else 175)
            dch.ellipse([rx - rw, ry - rh, rx + rw, ry + rh], fill=104 if rust else 128)

    # TR (512..1024, 0..512): Rich weathered timber planks for courtyard benches & sandboxes
    for y in range(0, 512, 32):
        tone = rng2.randint(108, 142)
        dca.rectangle([512, y, 1024, y + 29], fill=(tone, int(tone * 0.72), int(tone * 0.46)))
        dca.rectangle([512, y + 29, 1024, y + 32], fill=(42, 30, 22))
        dch.rectangle([512, y, 1024, y + 29], fill=172)
        dch.rectangle([512, y + 29, 1024, y + 32], fill=72)
        for _ in range(22):
            gy = y + rng2.randint(2, 26)
            dca.line([(512, gy), (1024, gy)], fill=(66, 46, 30, 68), width=1)
        # Subtle peeling winter varnish & snow dampness
        for _ in range(12):
            wx = rng2.randint(520, 1010)
            dca.ellipse([wx - 16, y + 4, wx + 16, y + 24], fill=(168, 174, 178, 42))
    dcr.rectangle([512, 0, 1024, 512], fill=215)

    # BL (0..512, 512..1024): Dark weathered cast iron & galvanized chain/rail metal
    dca.rectangle([0, 512, 512, 1024], fill=(44, 48, 52))
    dcr.rectangle([0, 512, 512, 1024], fill=148)
    for _ in range(420):
        px, py = rng2.randint(0, 512), rng2.randint(512, 1024)
        rad = rng2.randint(2, 10)
        dca.ellipse([px - rad, py - rad, px + rad, py + rad], fill=(74, 56, 44, 85))
        dch.ellipse([px - rad, py - rad, px + rad, py + rad], fill=rng2.randint(115, 170))

    # BR (512..1024, 512..1024): Precast concrete for wheel-stops & courtyard steps
    for y in range(512, 1024, 4):
        for x in range(512, 1024, 4):
            v = 132 + rng2.randint(-18, 18)
            dca.rectangle([x, y, x + 3, y + 3], fill=(v, v, v - 2))
            dch.rectangle([x, y, x + 3, y + 3], fill=clamp_u8(144 + rng2.randint(-24, 24)))
    dcr.rectangle([512, 512, 1024, 1024], fill=226)

    save_tex(ca, "courtyard_props_albedo.png")
    save_tex(cr, "courtyard_props_rough.png")
    save_tex(height_to_normal(ch, 2.8), "courtyard_props_normal.png")


def main() -> None:
    print("Generating PBR texture atlases in", OUT_DIR)
    build_panel_concrete()
    build_panel_windows()
    build_panel_balcony()
    build_panel_numbers()
    build_kiosk_spauda()
    build_kiosk_kebabai()
    build_snow_surface()
    build_car_trim()
    build_foliage_textures()
    build_urban_props()
    build_curb_and_courtyard_textures()
    print("Generated", len(list(OUT_DIR.glob("*.png"))), "PNG textures.")


if __name__ == "__main__":
    main()
