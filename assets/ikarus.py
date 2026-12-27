"""Vilnius Ikarus 260.37. Metres, +X kerbside, -Z forward, +Y up.
The 1986 factory drawing sets the axle, door and window stations.
"""

import math
import os
import random
import sys
from math import cos, sin, pi
import bpy
from mathutils import Vector as V

sys.path.insert(0, os.path.dirname(__file__))
sys.dont_write_bytecode = True
from coachwork import (
    S,
    color,
    mats,
    part,
    finish,
    geom,
    bridge,
    solid,
    poly,
    box,
    circle,
    rect,
    ring,
    rod,
    path,
    pipe,
    disc,
    trim,
    wheels,
)
from occlusion import bake

bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(617)
axles = [-3.03, 2.37]
doors = [-4.34, -0.25, 4.35]
# The three paint slots share the runtime road film and salt shaders.
yellow, blue, band = "Ivory", "Skirt", "Scarlet"
for spec in [
    (yellow, "f0a817"),
    (blue, "175597"),
    (band, "286bb0"),
    ("Rubber", "252326"),
    ("Black", "101114"),
    ("Steel", "97938b", 0.4, 0.62),
    ("Bright", "ddd9cf", 0.26, 0.68),
    ("Glass", "3c4848", 0.19, 0.12),
    ("Rust", "864326"),
    ("Salt", "bda58b"),
    ("Amber", "cc4c0d", 0.29),
    ("Lens", "f6edda", 0.23, 0.38),
    ("Vinyl", "635854", 0.48),
    ("Floor", "4c4845"),
    ("Tube", "fff7df"),
    ("Stop", "991a19", 0.33),
    ("Dash", "3d3936"),
    ("Rim", "625e58", 0.53, 0.39),
    ("Mirror", "97a5ab", 0.18, 0.74),
    ("Console", "222324", 0.32, 0.16),
    ("Leather", "19191c", 0.49),
    ("Liner", "e6ddc9", 0.44),
    ("Tire", "242222", 0.75),
    ("Bakelite", "995936"),
    ("Cloth", "773034", 0.8),
    ("Leaf", "365032"),
    ("Petal", "c5254e"),
    ("Green", "237955"),
    ("Reflector", "c3b9a2", 0.3, 0.14),
]:
    color(*spec)


def side(k, s, a, b, low, high, x=1.221, depth=0.054):
    trim((a + b) / 2, (low + high) / 2, s * x, b - a, high - low, depth, k)


def cap(k, y, z, w, h, d, radius, x=0):
    """Horizontal extrusion with rounded corners in plan."""
    solid(
        k, *[[(u, y + i * h / 2, v) for u, v in circle(x, z, w, d, radius)] for i in S]
    )


def panel(k, x, y, z, width, height, depth, slope):
    solid(
        k,
        *[
            [
                (x + a, y + b, z + t * depth / 2 + slope * b)
                for a, b in circle(0, 0, width, height, 0.012, 3)
            ]
            for t in S
        ],
    )


part("Chassis", bevel=0)
# The longitudinal engine and silencers are below the high passenger floor.
for s in S:
    box("Black", s * 0.59, 0.54, 0, 0.135, 0.26, 10.58)
for z in (-4.78, -3.94, -2.14, -1.03, 0.82, 1.56, 3.37, 4.96):
    box("Dash", 0, 0.56, z, 1.72, 0.126, 0.074)
box("Dash", -0.08, 0.48, -0.68, 1.02, 0.37, 1.86)
rod("Steel", (-0.53, 0.36, 1.1), (-0.53, 0.36, 2.1), 0.101, 16)
path("Dash", [(-0.53, 0.36, 2), (-0.54, 0.375, 3.9), (-0.72, 0.285, 5.405)], 0.053, 14)
disc("Black", -0.72, 0.285, 5.41, 0.039, 0.013)
# Central deck and side extensions. Leave the wheel wells open so neither
# the tyre nor the recessed centre of the hub intersects the saloon floor.
box("Floor", 0, 0.737, 0, 1.36, 0.068, 10.72)
for a, b in [
    (-5.36, -4.99),
    (-3.69, -3.58),
    (-2.48, -0.90),
    (0.40, 1.82),
    (2.92, 3.70),
    (5, 5.36),
]:
    side("Floor", 1, a, b, 0.699, 0.771, 0.938, 0.516)
for a, b in [(-5.36, -3.58), (-2.48, 1.82), (2.92, 5.36)]:
    side("Floor", -1, a, b, 0.699, 0.771, 0.938, 0.516)
for z in axles:
    rod("Black", (-1, 0.52, z), (1, 0.52, z), 0.136, 20)
    for s in S:
        for i in range(20):

            def lip(x, r, t):
                return (s * x, 0.52 + r * sin(t * pi / 20), z + r * cos(t * pi / 20))

            profile = [(0.563, i), (0.563, i + 1), (0.591, i + 1), (0.591, i)]
            solid(
                "Rubber", *[[lip(x, r, t) for r, t in profile] for x in [0.68, 1.247]]
            )
        box("Rubber", s * 0.996, 0.318, z + 0.596, 0.456, 0.378, 0.02)
        # Inboard panel and the shallow cap above the arch support the seats.
        rect("Dash", z, 0.903, s * 0.684, 1.145, 0.424, 0.039, 0.20, True)
        rect("Bakelite", z, 0.924, s * 0.662, 1.081, 0.372, 0.014, 0.18, True)
        box("Dash", s * 0.938, 1.111, z, 0.516, 0.027, 1.067)
        for t in S:
            box("Dash", s * 0.938, 0.859, z + t * 0.559, 0.516, 0.333, 0.031)
for c in doors:
    for s in S:
        box("Dash", 0.944, 0.565, c + s * 0.657, 0.541, 0.415, 0.04)
    for j in range(3):
        x = 1.156 - j * 0.189
        y = 0.377 + j * 0.188
        box(
            yellow,
            x,
            y - (0.055 if j == 0 else 0.102),
            c,
            0.201,
            0.09 if j == 0 else 0.18,
            1.291,
        )
        box("Rubber", x, y, c, 0.207, 0.027, 1.29)
        box("Bright", x + 0.099, y - 0.007, c, 0.011, 0.036, 1.30)
        for p in range(7):
            box("Dash", x - 0.082 + p * 0.026, y + 0.014, c, 0.009, 0.006, 1.276)
    for s in S:
        path(
            "Black",
            [
                (0.79, 0.776, c + 0.594 * s),
                (0.84, 1.657, c + 0.594 * s),
                (1.117, 1.712, c + 0.628 * s),
            ],
            0.021,
        )
        rod("Steel", (0.84, 0.775, c + 0.594 * s), (0.84, 1.12, c + 0.594 * s), 0.024)
wheels(axles)

part("Shell", bevel=0)
# Real gaps for the three stairwells, glass, wheel arches and door openings.
for s in S:
    bays = (
        [(-5.295, -4.995), (-3.685, -0.905), (0.405, 3.695), (5.005, 5.295)]
        if s > 0
        else [(-5.295, 5.295)]
    )
    for a, b in bays:
        for k, lo, hi in [(yellow, 1.125, 1.598), (band, 1.598, 1.805)]:
            side(k, s, a, b, lo, hi)
        side("Bakelite", s, a, b, 1.125, 1.778, 1.18, 0.031)
        if b - a > 0.4:
            side("Rubber", s, a, b, 1.139, 1.205, 1.259, 0.026)
            side("Steel", s, a, b, 1.196, 1.202, 1.276, 0.005)
            side("Dash", s, a, b, 1.141, 1.153, 1.275, 0.006)
            side("Bright", s, a, b, 1.785, 1.811, 1.25, 0.019)
            side("Steel", s, a, b, 1.727, 1.748, 1.176, 0.031)
        # Upper and lower side sheets have a circular cutout above each tyre.
        spans = [(a, b)]
        for z in axles:
            if not a < z < b:
                continue
            spans = [
                p
                for l, r in spans
                for p in ([(l, z - 0.605), (z + 0.605, r)] if l < z < r else [(l, r)])
            ]
            for t in S:

                def cut(h):
                    return z + t * math.sqrt(max(0, 0.605**2 - (h - 0.52) ** 2))

                for k, lo, hi in [(blue, 0.342, 0.82), (yellow, 0.82, 1.125)]:
                    arc = [
                        (cut(h), h)
                        for h in [
                            max(0.52, lo) + (hi - max(0.52, lo)) * i / 12
                            for i in range(13)
                        ]
                    ]
                    pts = [(z + t * 0.605, hi)] + list(reversed(arc))
                    if lo > 0.52:
                        pts.append((z + t * 0.605, lo))
                    poly(k, pts, s * 1.221, 0.054, True)
            path(
                "Dash",
                [
                    (
                        s * 1.249,
                        0.52 + 0.603 * sin(i * pi / 30),
                        z + 0.603 * cos(i * pi / 30),
                    )
                    for i in range(31)
                ],
                0.009,
                6,
            )
        for u, v in spans:
            if v - u < 0.003:
                continue
            side("Bakelite", s, u, v, 0.768, 1.125, 1.18, 0.031)
            side(blue, s, u, v, 0.342, 0.82)
            side(yellow, s, u, v, 0.82, 1.125)
            side("Rubber", s, u, v, 0.336, 0.35, 1.225, 0.057)
    # Access lids, key slots, hinges, louvers, side repeaters.
    for a, b in [(-2.39, -1.012), (0.483, 1.702), (3.027, 3.621)] + (
        [(-4.946, -3.71), (-0.96, 0.437), (3.711, 5.043)] if s < 0 else []
    ):
        c = (a + b) / 2
        ring("Dash", c, 0.585, s * 1.249, b - a, 0.438, 0.005, 0.028, 0.007, True)
        trim(c, 0.723, s * 1.259, 0.095, 0.044, 0.022, "Rim")
        trim(c, 0.718, s * 1.273, 0.069, 0.011, 0.008, "Black")
        for d in S:
            trim(c + (b - a) * 0.31 * d, 0.806, s * 1.256, 0.08, 0.019, 0.016, "Steel")
        if a == 0.483 or (a < 0 and b > 0):
            for d in S:
                for i in range(12):
                    trim(
                        c + 0.375 * d,
                        0.405 + i * 0.029,
                        s * 1.253,
                        0.318,
                        0.012,
                        0.008,
                        "Black",
                    )
                    trim(
                        c + 0.375 * d,
                        0.415 + i * 0.029,
                        s * 1.258,
                        0.321,
                        0.011,
                        0.015,
                        band,
                    )
    for z in (-3.55, 3.52):
        rect("Rubber", z, 1.391, 1.251 * s, 0.087, 0.13, 0.021, 0.022, True)
        rect("Amber", z, 1.391, 1.266 * s, 0.076, 0.114, 0.021, 0.019, True)
    for z in (-3.53, -2.329, 1.63, 3.46):
        rod("Amber", (s * 1.244, 0.961, z), (s * 1.257, 0.961, z), 0.036, 14)
    side(band, s, -5.24, 5.24, 2.868, 2.963, 1.202, 0.082)
    side("Steel", s, -5.29, 5.29, 2.918, 2.935, 1.244, 0.022)
    side("Liner", s, -5.26, 5.26, 2.844, 2.905, 1.17, 0.03)
# The front and rear panels wrap round onto the side sheets.
for end in S:
    strips = [(blue, 0.338, 0.551), (yellow, 0.551, 1.598)]
    if end == 1:
        strips += [(band, 1.598, 1.819)]
    for k, lo, hi in strips:
        cap(k, (lo + hi) / 2, end * 5.303, 2.494, hi - lo, 0.268, 0.126)
    cap(blue, 0.548, end * 5.39, 2.5, 0.219, 0.22, 0.102)
    cap("Rubber", 0.659, end * 5.378, 2.473, 0.014, 0.194, 0.087)
    cap(blue, 0.398, end * 5.344, 2.449, 0.081, 0.217, 0.078)
    for s in S:
        rect("Rubber", s * 0.433, 0.548, end * 5.5, 0.192, 0.191, 0.019, 0.018)
        rect("Rim", s * 0.433, 0.548, end * 5.515, 0.15, 0.163, 0.02, 0.018)
        disc("Black", s * 0.433, 0.554, end * 5.527, 0.036, 0.006)
        for x in S:
            disc("Steel", s * 0.433 + x * 0.052, 0.607, end * 5.528, 0.011, 0.012, 6)
        for x in [0.098, 0.671, 0.89, 1.088]:
            disc("Rim", x * s, 0.564, end * 5.505, 0.009, 0.01, 8)

part("Windows", bevel=0)
for s in S:
    bays = (
        [(-3.685, -2.27), (-2.27, -0.905), (0.405, 2.027), (2.027, 3.695)]
        if s > 0
        else [
            (-5.146, -4.062),
            (-4.062, -2.56),
            (-2.56, -1.013),
            (-1.013, 0.522),
            (0.522, 2.045),
            (2.045, 3.594),
            (3.594, 5.177),
        ]
    )
    for i, (a, b) in enumerate(bays):
        z = (a + b) * 0.5
        w = b - a
        side(blue, s, a, a + 0.036, 1.805, 2.876)
        side(blue, s, b - 0.036, b, 1.805, 2.876)
        # Infill under the rounded gasket corners.
        for t in S:
            trim(z + t * (w / 2 - 0.063), 1.838, s * 1.216, 0.1, 0.091, 0.053, blue)
            trim(z + t * (w / 2 - 0.063), 2.849, s * 1.216, 0.1, 0.091, 0.053, blue)
        ring("Rubber", z, 2.341, s * 1.225, w - 0.024, 1.117, 0.067, 0.095, 0.047, True)
        ring("Rim", z, 2.341, s * 1.263, w - 0.069, 1.072, 0.005, 0.073, 0.008, True)
        rect("Glass", z, 2.341, s * 1.222, w - 0.10, 1.036, 0.009, 0.061, True)
        side("Rubber", s, a + 0.058, b - 0.058, 2.201, 2.256, 1.228, 0.038)
        side("Bright", s, a + 0.055, b - 0.055, 2.212, 2.249, 1.234, 0.043)
        side("Steel", s, a + 0.062, b - 0.062, 2.236, 2.247, 1.258, 0.006)
        trim(z, 2.535, s * 1.226, 0.022, 0.569, 0.024, "Steel")
        trim(z - 0.033, 2.315, s * 1.207, 0.065, 0.037, 0.023, "Rubber")
        for t in S:
            trim(z + t * (w / 2 - 0.025), 2.337, s * 1.182, 0.049, 1.097, 0.03, "Dash")
    if s > 0:
        for c in doors:
            side(band, s, c - 0.655, c + 0.655, 2.638, 2.892)
            side("Rubber", s, c - 0.652, c + 0.652, 2.625, 2.661, 1.235, 0.055)
            side(blue, s, c - 0.683, c + 0.683, 2.675, 2.714, 1.263, 0.059)
            side("Steel", s, c - 0.672, c + 0.672, 2.701, 2.709, 1.293, 0.009)
            for t in S:
                trim(c + t * 0.654, 1.503, 1.218, 0.023, 2.33, 0.066, "Rubber")
    side(band, s, 5.16 if s < 0 else 5.005, 5.246, 1.77, 2.913)
    side(band, s, -5.246, -5.141 if s < 0 else -4.995, 1.585, 2.913)
    side(yellow, s, -5.242, -5.144 if s < 0 else -4.995, 1.587, 1.731, 1.247, 0.01)
    # Raked A-post and radiused rear pillar.
    solid(
        blue,
        *[
            [
                (s * x, y, z + off)
                for x, z in [
                    (1.15, -5.376),
                    (1.24, -5.254),
                    (1.235, -5.159),
                    (1.131, -5.277),
                ]
            ]
            for y, off in [(1.575, 0), (2.942, 0.054)]
        ],
    )
    cap(blue, 2.336, 5.289, 0.174, 1.167, 0.292, 0.08, s * 1.155)
    box("Bright", 1.208 * s, 1.25, 5.408, 0.024, 1.125, 0.037)


# Laminated split windscreen. The outside edges curve around the A-pillars.
def wind(x, y, d=0):
    corner = max(0, (abs(x) - 1.015) / 0.202)
    return (x, y, -5.449 + 0.067 * (y - 1.6) + 0.026 * x * x + 0.134 * corner**2 + d)


def windshape(k, w, h, r, front, back):
    # Subdivide the long edges and curve the broad faces too.
    rows = 30
    vs = []
    for d in [front, back]:
        for j in range(rows + 1):
            y = (j / rows - 0.5) * h
            span = (
                w / 2 - r + math.sqrt(max(0, r * r - max(abs(y) - h / 2 + r, 0) ** 2))
            )
            for u in [
                -1,
                -0.986,
                -0.967,
                -0.94,
                -0.904,
                -0.873,
                -0.833,
                -0.65,
                -0.35,
                0,
                0.35,
                0.65,
                0.833,
                0.873,
                0.904,
                0.94,
                0.967,
                0.986,
                1,
            ]:
                vs.append(wind(u * span, 2.268 + y, d))
    n = 19
    size = (rows + 1) * n
    faces = []
    for j in range(rows):
        for i in range(n - 1):
            k0 = j * n + i
            faces += [
                (t + k0, t + k0 + 1, t + k0 + 1 + n, t + k0 + n) for t in [0, size]
            ]
    edge = (
        list(range(n))
        + [j * n + n - 1 for j in range(1, rows + 1)]
        + [rows * n + i for i in range(n - 2, -1, -1)]
        + [j * n for j in range(rows - 1, 0, -1)]
    )
    for a, b in zip(edge, edge[1:] + edge[:1]):
        faces.append((a, b, b + size, a + size))
    geom(k, vs, faces)


windshape("Glass", 2.409, 1.348, 0.146, -0.003, 0.005)
outline = []
corners = circle(0, 2.268, 2.403, 1.345, 0.147, 10)
for (x, y), (u, v) in zip(corners, corners[1:] + corners[:1]):
    n = max(1, math.ceil(math.hypot(u - x, v - y) / 0.072))
    for j in range(n):
        outline.append(wind(x + (u - x) * j / n, y + (v - y) * j / n))
pipe("Rubber", outline, 0.034, 12)
pipe("Dash", [V(p) + V((0, 0, -0.031)) for p in outline], 0.005, 6)
for s in S:
    # Painted shoulders visible under the rounded ends of the gasket.
    cap(yellow, 1.63, -5.28, 0.227, 0.108, 0.249, 0.106, s * 1.126)
    rod("Rubber", wind(0.025 * s, 1.604), wind(0.025 * s, 2.943), 0.01)
rod("Bright", wind(0, 1.589, -0.01), wind(0, 2.947, -0.01), 0.026, 12)
for i in range(9):
    disc("Rim", *wind(0, 1.65 + i * 0.157, -0.037), 0.006, 0.008, 6)
rect("Glass", 0, 2.339, 5.395, 2.27, 1.068, 0.011, 0.107)
ring("Rubber", 0, 2.339, 5.395, 2.328, 1.141, 0.089, 0.129, 0.048)
ring("Rim", 0, 2.339, 5.441, 2.291, 1.102, 0.008, 0.113, 0.008)
box("Bright", 0, 1.772, 5.445, 2.41, 0.027, 0.02)
box("Liner", 0, 1.258, 5.165, 2.336, 1.093, 0.027)

part("Fascia", bevel=0)
# Black recessed grille, paired seven-inch sealed beams and stamped surrounds.
rect("Rubber", 0, 0.856, -5.443, 2.38, 0.383, 0.037, 0.061)
rect("Black", 0, 0.858, -5.464, 1.654, 0.341, 0.015, 0.031)
ring("Dash", 0, 0.86, -5.477, 1.658, 0.341, 0.016, 0.028, 0.017)
for i in range(7):
    box("Console", 0, 0.719 + 0.046 * i, -5.484, 1.608, 0.012, 0.02)
for i in range(-9, 10):
    box("Rubber", 0.083 * i, 0.853, -5.479, 0.011, 0.293, 0.015)
for s in S:
    x = s * 0.975
    rect("Black", x, 0.856, -5.462, 0.335, 0.329, 0.057, 0.043)
    for k, r, d in [
        ("Rubber", 0.136, 0.487),
        ("Bright", 0.113, 0.495),
        ("Steel", 0.103, 0.503),
        ("Lens", 0.092, 0.511),
    ]:
        disc(k, x, 0.851, -5 - d, r, 0.017, 36)
    for k, r in [("Dash", 0.049), ("Amber", 0.038)]:
        rect(
            k,
            x,
            1.191,
            -5.446 - (k == "Amber") * 0.016,
            0.235,
            0.097 if k == "Dash" else 0.083,
            0.025,
            r,
        )
    for i in range(9):
        box("Rust", x + 0.019 * (i - 4), 1.191, -5.476, 0.005, 0.071, 0.003)
    for t in S:
        disc("Rim", x + t * 0.102, 1.191, -5.477, 0.005, 0.009, 6)
    box("Dash", s * 0.865, 1.322, -5.439, 0.007, 0.534, 0.004)
    disc("Bright", s * 1.065, 1.365, -5.444, 0.016, 0.014)
    # Rear clusters, from the reversing lamp to the indicator.
    rect("Black", s * 0.959, 0.824, 5.441, 0.425, 0.234, 0.016, 0.024)
    for i, k in enumerate(["Reflector", "Stop", "Amber"]):
        x = s * (0.818 + i * 0.141)
        rect(k, x, 0.825, 5.458, 0.13, 0.224, 0.03, 0.021)
        ring("Rim", x, 0.825, 5.472, 0.132, 0.224, 0.008, 0.021, 0.005)
        for t in S:
            disc("Steel", x, 0.825 + t * 0.089, 5.478, 0.006, 0.008, 6)
        for t in range(9):
            box(k, x + 0.012 * (t - 4), 0.825, 5.477, 0.005, 0.161, 0.006)
    disc("Stop", s * 0.895, 0.386, 5.454, 0.031, 0.013)
# Tool flap and front emblem rivets.
ring("Dash", 0.973, 1.396, -5.441, 0.161, 0.212, 0.007, 0.033, 0.007)
rect(yellow, 0.973, 1.396, -5.444, 0.147, 0.194, 0.008, 0.029)
for y in [1.357, 1.431]:
    box("Rim", 1.056, y, -5.45, 0.015, 0.043, 0.009)
disc("Rim", 0, 1.472, -5.445, 0.019, 0.016, 8)
box("Black", 0, 0.866, 5.446, 0.509, 0.25, 0.028)
box(yellow, 0, 1.014, 5.47, 0.537, 0.044, 0.086)
box("Bright", 0, 0.993, 5.487, 0.452, 0.012, 0.046)
box("Black", 0, 0.541, -5.515, 0.58, 0.187, 0.041)
# The linkage below each blade is carried on its own spindle.
for s in S:
    disc("Black", 0.672 * s, 1.493, -5.476, 0.033, 0.043)
for s in S:
    x = 0.672 * s
    part("Wiper" + str(s), (x, 1.493, -5.497), 0)
    for t in S:
        rod(
            "Black",
            (x + t * 0.012, 1.493, -5.497),
            (x - 0.388 * s + t * 0.012, 2.079, -5.47),
            0.008,
            7,
        )
    disc("Steel", x, 1.493, -5.514, 0.012, 0.012, 6)
    part("Blade" + str(s), (x - 0.388 * s, 2.079, -5.467), 0)
    a = x - 0.388 * s
    rod("Rubber", (a, 1.685, -5.49), (a, 2.473, -5.44), 0.011)
    path("Black", [(a, 1.85, -5.482), (a, 2.079, -5.499), (a, 2.317, -5.455)], 0.008)
    disc("Steel", a, 2.079, -5.501, 0.011, 0.012, 8)

part("Mirrors", bevel=0)
for s in S:
    for y in [2.675, 2.741]:
        disc("Rubber", 1.093 * s, y, -5.362, 0.031, 0.067)
        path(
            "Black",
            [
                (1.093 * s, y, -5.352),
                (1.205 * s, y, -5.458),
                (1.517 * s, 2.612, -5.456),
                (1.535 * s, 2.504, -5.43),
            ],
            0.009,
        )
    rect("Black", s * 1.532, 2.316, -5.425, 0.212, 0.429, 0.073, 0.054)
    rect("Mirror", s * 1.532, 2.316, -5.386, 0.179, 0.394, 0.012, 0.042)
    ring("Dash", s * 1.532, 2.316, -5.373, 0.193, 0.405, 0.018, 0.041, 0.013)
    disc("Rubber", s * 1.53, 2.357, -5.465, 0.041, 0.035)
    box("Dash", s * 1.517, 2.499, -5.455, 0.029, 0.274, 0.026)
    for y in [2.247, 2.369]:
        disc("Rim", s * 1.52, y, -5.48, 0.008, 0.009, 6)

part("Roof", bevel=0)
# Shallow crown, rolled eaves, gutter and three emergency hatches.
levels = [
    (2.897, 2.487, 10.721),
    (2.943, 2.472, 10.717),
    (2.978, 2.398, 10.694),
    (3.002, 2.265, 10.522),
    (3.027, 1.68, 10.385),
    (3.04, 0.98, 10.26),
]
for (lo, w, d), (hi, a, b) in zip(levels, levels[1:]):
    solid(
        band,
        [(x, lo, z) for x, z in circle(0, 0, w, d, 0.19, 9)],
        [(x, hi, z) for x, z in circle(0, 0, a, b, 0.19, 9)],
    )
for x in [-0.84, -0.63, -0.42, -0.21, 0.21, 0.42, 0.63, 0.84]:
    for a, b in [(-5, -3.324), (-2.39, -0.616), (0.47, 2.601), (3.723, 5)]:
        rod(
            blue,
            (x, 3.043 - 0.024 * abs(x), a),
            (x, 3.043 - 0.024 * abs(x), b),
            0.013,
            7,
        )
for z in [-2.885, -0.086, 3.174]:
    cap("Rubber", 3.042, z, 0.99, 0.043, 0.87, 0.086)
    cap(blue, 3.071, z, 0.944, 0.057, 0.831, 0.071)
    cap("Steel", 3.107, z, 0.906, 0.026, 0.792, 0.064)
    cap(band, 3.125, z, 0.876, 0.021, 0.778, 0.064)
    for x in S:
        box("Dash", x * 0.307, 3.12, z + 0.393, 0.115, 0.049, 0.043)
cap(blue, 3.035, -4.692, 0.886, 0.064, 0.416, 0.042, -0.438)
for j in range(19):
    box("Rubber", -0.765 + 0.037 * j, 3.067, -4.692, 0.012, 0.015, 0.308)
for s in S:
    for z in [-5.056, 5.056]:
        rect("Steel", z, 2.966, 1.216 * s, 0.123, 0.051, 0.035, 0.024, True)
        rect(
            "Reflector" if z < 0 else "Stop",
            z,
            2.968,
            1.236 * s,
            0.102,
            0.049,
            0.022,
            0.023,
            True,
        )

# Three independent four-leaf folding door sets. Two local pivots per half.
for j, c in enumerate(doors):
    for s in S:
        for i in range(2):
            pivot = c + s * (0.644 - 0.322 * i)
            a = pivot - s * 0.161
            part(
                ("Fold" if i else "Door") + str(j) + "_" + str(s),
                (1.215, 1.48, pivot),
                0,
            )
            for t in S:
                trim(a + t * 0.145, 1.494, 1.214, 0.027, 2.271, 0.048)
                trim(a + t * 0.158, 1.487, 1.214, 0.012, 2.299, 0.056, "Rubber")
            trim(a, 2.594, 1.214, 0.272, 0.076, 0.048)
            trim(a, 1.529, 1.214, 0.272, 0.51, 0.048)
            trim(a, 0.386, 1.214, 0.271, 0.069, 0.048)
            trim(a, 0.345, 1.214, 0.307, 0.034, 0.057, "Rim")
            for upper in [True, False]:
                y, h = (2.169, 0.778) if upper else (0.845, 0.863)
                # The shallow stamped recess is glazed only on the front lower panels.
                glazed = upper or j == 0
                ring(yellow, a, y, 1.214, 0.275, h + 0.011, 0.048, 0.036, 0.049, True)
                if glazed:
                    ring(
                        "Rubber",
                        a,
                        y,
                        1.215,
                        0.201,
                        h - 0.04,
                        0.058,
                        0.099,
                        0.022,
                        True,
                    )
                    rect("Glass", a, y, 1.216, 0.164, h - 0.075, 0.009, 0.08, True)
                else:
                    rect(yellow, a, y, 1.21, 0.196, h - 0.04, 0.038, 0.094, True)
                    ring(
                        "Salt", a, y, 1.232, 0.189, h - 0.048, 0.003, 0.092, 0.004, True
                    )
            for y in [0.529, 1.397, 2.465]:
                rod(
                    "Rim",
                    (1.239, y - 0.038, pivot),
                    (1.239, y + 0.038, pivot),
                    0.008,
                    7,
                )
            if i:
                trim(a - s * 0.139, 1.493, 1.213, 0.038, 2.252, 0.063, "Black")
            else:
                p = pivot - s * 0.308
                path(
                    yellow,
                    [(1.237, 1.523, p), (1.271, 1.452, p), (1.234, 1.421, p)],
                    0.013,
                )

part("Saloon", bevel=0)
# Cream hardboard roof lining, removable ceiling hatches, incandescent casings.
box("Liner", 0, 2.88, 0, 2.354, 0.047, 10.64)
for j in range(13):
    box("Steel", 0, 2.853, -4.92 + j * 0.819, 2.35, 0.007, 0.011)
for z in [-2.885, -0.086, 3.174]:
    cap("Rim", 2.843, z, 0.923, 0.032, 0.8, 0.099)
    cap("Liner", 2.829, z, 0.867, 0.021, 0.742, 0.088)
    for x in S:
        path(
            "Dash",
            [
                (x * 0.194, 2.83, z - 0.21),
                (x * 0.194, 2.782, z - 0.21),
                (x * 0.194, 2.782, z + 0.21),
                (x * 0.194, 2.83, z + 0.21),
            ],
            0.014,
        )
for z in [-4.26, -1.69, 1.46, 4.633]:
    for s in S:
        cap("Rim", 2.827, z, 0.184, 0.058, 0.69, 0.031, 0.61 * s)
        cap("Tube", 2.788, z, 0.139, 0.043, 0.614, 0.026, 0.61 * s)
        for t in S:
            box("Dash", 0.61 * s, 2.789, z + 0.302 * t, 0.134, 0.043, 0.019)
for x in [-0.49, 0.304]:
    rod("Leather", (x, 2.62, -3.792), (x, 2.62, 5.079), 0.019, 9)
    for z in [-3.61, -2.262, -0.987, 0.551, 2.023, 3.591, 4.974]:
        rod("Rim", (x, 2.867, z), (x, 2.587, z), 0.015)
        rod("Black", (x, 2.64, z), (x, 2.594, z), 0.027)
for x, zs in [
    (-0.548, [-3.61, -0.87, 0.437, 3.593, 5.026]),
    (0.264, [-3.616, -1.01, 0.537, 3.597, 5.026]),
]:
    for z in zs:
        rod("Black", (x, 0.77, z), (x, 2.874, z), 0.018, 10)
        for y in [0.789, 2.844]:
            rod("Rubber", (x, y - 0.017, z), (x, y + 0.018, z), 0.043)
        for y in [0.819, 2.79, 1.524]:
            rod("Rim", (x, y - 0.034, z), (x, y + 0.034, z), 0.023)
for z in doors:
    # Drive boxes, emergency releases and entrance screen.
    box("Dash", 1.081, 2.707, z, 0.206, 0.205, 1.387)
    box("Console", 0.962, 2.702, z, 0.037, 0.157, 1.259)
    for a in [-0.51, 0.51]:
        disc("Rim", 1.064, 2.709, z + a, 0.042, 0.053)
    rod("Stop", (0.936, 2.714, z + 0.451), (0.912, 2.714, z + 0.451), 0.038)
for z in [-1.019, 0.518, 3.608]:
    rect("Liner", 0.73, 1.294, z, 0.827, 0.786, 0.031, 0.075)
    pipe(
        "Black",
        [(x, y, z) for x, y in circle(0.73, 1.295, 0.845, 0.803, 0.081, 5)],
        0.018,
    )
    rod("Black", (0.32, 1.718, z), (0.32, 2.62, z), 0.017)
    for x in [0.351, 1.094]:
        box("Steel", x, 1.681, z, 0.034, 0.054, 0.045)
for z in [-4.892, -3.452, -2.236, -1.01, 0.491, 1.301, 2.73, 3.868, 4.98]:
    box("Dash", 0, 0.774, z, 1.374, 0.006, 0.013)
for z in [-1.841, -0.092, 1.318, 3.836]:
    cap("Steel", 0.775, z, 0.523, 0.012, 0.807, 0.041, -0.128)
    cap("Dash", 0.783, z, 0.495, 0.008, 0.781, 0.029, -0.128)
    for s in S:
        box("Black", -0.128, 0.789, z + 0.302 * s, 0.12, 0.007, 0.05)
        box("Rim", -0.128, 0.794, z + 0.302 * s, 0.104, 0.007, 0.014)
for a, b in [(-2.44, 1.78), (2.96, 5.089)]:
    side("Rubber", -1, a, b, 0.926, 0.989, 1.164, 0.036)
for s in S:
    for z in [-2.236, 2.04]:
        box("Stop", s * 1.155, 2.008, z, 0.044, 0.138, 0.059)
        box("Liner", s * 1.129, 2.018, z, 0.023, 0.056, 0.031)
# The left-hand locker occupies the missing bay opposite the centre door.
box("Dash", -0.926, 1.146, -0.265, 0.431, 0.735, 0.978)
box("Green", -0.696, 1.165, -0.265, 0.033, 0.64, 0.911)
ring("Rim", -0.265, 1.162, -0.667, 0.871, 0.616, 0.012, 0.026, 0.01, True)
for z in [-0.505, -0.016]:
    trim(z, 1.256, -0.654, 0.123, 0.039, 0.037, "Steel")
# Rear platform barriers and the printed notice on the cab door.
box("Bakelite", 0, 1.239, 5.141, 2.291, 0.893, 0.018)
rod("Black", (-1.152, 1.68, 5.097), (1.152, 1.68, 5.097), 0.023)
box("Dash", -0.571, 1.417, -3.807, 1.231, 1.339, 0.048)
for x, w in [(-0.806, 0.732), (-0.231, 0.392), (0.176, 0.358)]:
    ring("Dash", x, 2.224, -3.807, w, 1.259, 0.041, 0.045, 0.047)
    rect("Glass", x, 2.224, -3.814, w - 0.079, 1.178, 0.009, 0.033)
    ring("Rubber", x, 2.224, -3.782, w - 0.041, 1.221, 0.023, 0.046, 0.017)
box("Dash", 0.174, 1.204, -3.807, 0.371, 0.884, 0.036)
box("Rim", 0.346, 1.578, -3.774, 0.041, 0.984, 0.019)
box("Bright", 0.301, 1.546, -3.759, 0.119, 0.022, 0.028)
for i in range(15):
    box("Black", -0.251, 0.906 + i * 0.019, -3.778, 0.207, 0.008, 0.014)
box("Console", 0.31, 2.646, -5.17, 0.368, 0.165, 0.045)
box("Mirror", 0.31, 2.646, -5.145, 0.32, 0.13, 0.005)
path("Dash", [(0.31, 2.714, -5.179), (0.31, 2.85, -5.095)], 0.013)
# Small mechanical ticket punch at the left window.
box("Green", -1.071, 1.973, -1.048, 0.115, 0.324, 0.178)
box("Black", -0.999, 2.055, -1.048, 0.041, 0.14, 0.121)
rod("Steel", (-1.071, 1.816, -1.048), (-1.071, 1.673, -1.048), 0.018)

part("Seats", bevel=0)


def seat(x, z):
    # Bent tubular frames and handles, rounded vinyl pads with welt seams.
    for s in S:
        a = x + 0.175 * s
        path(
            "Rim",
            [(a, 0.778, z + 0.089), (a, 1.101, z + 0.093), (a, 1.129, z - 0.177)],
            0.018,
            7,
        )
        path(
            "Black",
            [(a, 1.122, z + 0.089), (a, 1.159, z + 0.224), (a, 1.646, z + 0.281)],
            0.013,
            7,
        )
        rod("Steel", (a, 0.78, z + 0.09), (a, 0.805, z + 0.09), 0.041)
    cap("Vinyl", 1.146, z, 0.414, 0.109, 0.432, 0.062, x)
    cap("Leather", 1.121, z, 0.419, 0.01, 0.432, 0.065, x)

    def back(k, w, h, d, offset):
        solid(
            k,
            *[
                [
                    (u, v, z + 0.242 + offset + (v - 1.429) * 0.127 + t * d)
                    for u, v in circle(x, 1.429, w, h, 0.066, 4)
                ]
                for t in S
            ],
        )

    back("Vinyl", 0.418, 0.52, 0.039, 0)
    back("Leather", 0.422, 0.521, 0.004, 0.02)
    pipe(
        "Black",
        [(u, v, z + 0.272) for u, v in circle(x, 1.679, 0.316, 0.145, 0.05, 4)],
        0.014,
        7,
    )
    for s in S:
        box("Rim", x + 0.134 * s, 1.692, z + 0.275, 0.024, 0.038, 0.039)


for z in [-2.965, -2.191, -1.416, 0.718, 1.49, 2.275, 3.046, 3.825, 4.638]:
    seat(-0.914, z)
for z in [-2.931, -2.147, -1.372, 0.93, 1.701, 2.468, 3.23]:
    seat(0.898, z)
    if z < 3:
        seat(0.465, z)

part("Cab", bevel=0)
# Driver's sprung seat with ribbed red slipcover, pedals, linkage and gear lever.
cap("Black", 0.92, -4.32, 0.42, 0.29, 0.514, 0.041, -0.65)
for i in range(5):
    cap("Rubber", 1.018 + 0.035 * i, -4.32, 0.437, 0.027, 0.529, 0.042, -0.65)
cap("Cloth", 1.207, -4.332, 0.574, 0.143, 0.594, 0.101, -0.652)
rect("Cloth", -0.652, 1.636, -4.004, 0.564, 0.866, 0.119, 0.127)
rect("Cloth", -0.652, 2.068, -3.997, 0.39, 0.219, 0.132, 0.068)
for i in range(-8, 9):
    rod(
        "Vinyl",
        (-0.651 + i * 0.027, 1.278, -4.113),
        (-0.651 + i * 0.027, 1.278, -4.577),
        0.0025,
        5,
    )
    rod(
        "Vinyl",
        (-0.651 + i * 0.027, 1.306, -4.065),
        (-0.651 + i * 0.027, 1.991, -4.065),
        0.0025,
        5,
    )
for i in S:
    rod(
        "Leather",
        (-0.652 + i * 0.282, 1.38, -4.261),
        (-0.652 + i * 0.282, 1.38, -4.072),
        0.026,
    )
for x in [-0.855, -0.676, -0.504]:
    rod("Steel", (x, 0.78, -5.185), (x, 0.943, -5.111), 0.017)
    panel("Black", x, 0.942, -5.092, 0.089, 0.147, 0.024, -0.61)
    for j in range(5):
        box("Dash", x, 0.898 + j * 0.021, -5.05 - j * 0.013, 0.076, 0.008, 0.012)
rod("Rubber", (-0.223, 0.775, -4.538), (-0.223, 0.921, -4.538), 0.111, 16, 0.049)
for i in range(4):
    rod(
        "Black",
        (-0.223, 0.8 + i * 0.031, -4.538),
        (-0.223, 0.815 + i * 0.031, -4.538),
        0.119 - 0.014 * i,
        14,
    )
# Console with sloping, hooded binnacle and two banks of piano switches.
box("Console", -0.356, 1.139, -5.237, 1.629, 0.71, 0.263)
cap("Leather", 1.488, -5.216, 1.621, 0.107, 0.416, 0.049, -0.369)
box("Console", -0.655, 1.52, -5.173, 0.58, 0.128, 0.31)
panel("Console", -0.65, 1.626, -5.119, 0.542, 0.213, 0.077, -0.625)
panel("Dash", -0.65, 1.626, -5.075, 0.507, 0.193, 0.011, -0.625)
for x in [-0.993, -0.252]:
    panel("Console", x, 1.577, -5.119, 0.211, 0.204, 0.097, -0.625)
    for i in range(4):
        for j in range(3):
            y = 1.521 + j * 0.055
            panel(
                "Rim",
                x + (i - 1.5) * 0.045,
                y,
                -5.058 - (y - 1.576) * 0.625,
                0.039,
                0.049,
                0.008,
                -0.625,
            )
            panel(
                "Black",
                x + (i - 1.5) * 0.045,
                y,
                -5.047 - (y - 1.576) * 0.625,
                0.031,
                0.04,
                0.021,
                -0.45,
            )
for x in [-1.147, -0.366, -0.072]:
    disc("Stop", x, 1.619, -5.044, 0.023, 0.013)
for x in [-1.08, -0.176]:
    for j in range(6):
        box("Rubber", x, 1.543, -5.365 + j * 0.019, 0.114, 0.008, 0.01)
# Right wing, folded timetable tray and worn side shelf.
box("Dash", 0.178, 1.484, -5.074, 0.503, 0.133, 0.434)
box("Leather", 0.158, 1.559, -4.999, 0.392, 0.028, 0.204)
panel("Leather", 0.102, 1.654, -5.167, 0.381, 0.264, 0.039, -0.81)
panel("Floor", 0.102, 1.663, -5.14, 0.36, 0.226, 0.007, -0.81)
box("Dash", -0.989, 1.293, -4.647, 0.242, 0.11, 0.668)
rod("Rubber", (-1.017, 1.35, -4.57), (-1.017, 1.361, -4.57), 0.085, 20)
rod("Liner", (-1.017, 1.36, -4.57), (-1.017, 1.47, -4.57), 0.043, 20, 0.051)
rod("Dash", (-1.017, 1.47, -4.57), (-1.017, 1.475, -4.57), 0.043, 20)
# A bouquet on the dash as seen in the supplied cab photograph.
rod("Green", (0.371, 1.543, -5.134), (0.371, 1.696, -5.134), 0.061, 15, 0.054)
for i in range(11):
    a = 2 * pi * i / 11
    r = random.uniform(0.037, 0.135)
    tip = V(
        (0.371 + r * cos(a), 1.858 + random.uniform(-0.041, 0.066), -5.134 + r * sin(a))
    )
    rod("Leaf", (0.371, 1.656, -5.134), tip, 0.004, 5)
    rod(
        "Leaf",
        (0.371, 1.73, -5.134),
        tip + V((0.056 * cos(a), -0.063, 0.066 * sin(a))),
        0.029,
        6,
        0.001,
    )
    for k in range(7):
        t = a + k * 2 * pi / 7
        rod(
            "Cloth" if k % 3 == 0 else "Petal",
            tip,
            tip + V((0.033 * cos(t), 0.037, 0.033 * sin(t))),
            0.012,
            6,
            0.021,
        )
    rod("Amber", tip, tip + V((0, 0.042, 0)), 0.01, 7)
# Axle, stalks and broad two-spoke wheel.
center = V((-0.651, 1.517, -4.833))
axis = V((0, 0.826, 0.564)).normalized()
rod("Console", center - axis * 0.691, center, 0.049, 16)
for s in S:
    path(
        "Black",
        [
            center - axis * 0.166,
            center - axis * 0.142 + V((0.258 * s, 0.028, 0)),
            center - axis * 0.142 + V((0.323 * s, 0.061, 0.039)),
        ],
        0.011,
    )
part("Steering", center, 0)


def wheel(x, z):
    return center + V((x, -axis.z * z, axis.y * z))


pipe(
    "Leather",
    [wheel(0.259 * cos(i * pi / 40), 0.259 * sin(i * pi / 40)) for i in range(80)],
    0.017,
    12,
)
for s in S:
    rod("Leather", wheel(0.059 * s, 0.001), wheel(0.246 * s, -0.072), 0.046, 12, 0.017)
solid(
    "Console",
    *[
        [wheel(x, z) + axis * d for x, z in circle(0, 0.01, 0.197, 0.153, 0.045)]
        for d in [-0.042, 0.035]
    ],
)
rod("Dash", center + axis * 0.034, center + axis * 0.044, 0.042, 18)
rod("Rim", center + axis * 0.044, center + axis * 0.046, 0.026, 18)

# The shift aid moves the stalk about the top of the rubber boot.
part("GearLever", (-0.223, 0.895, -4.538), 0)
rod("Rim", (-0.223, 0.895, -4.538), (-0.208, 1.375, -4.568), 0.014)
rod("Bakelite", (-0.209, 1.164, -4.556), (-0.208, 1.38, -4.568), 0.019)
rod("Bright", (-0.208, 1.365, -4.568), (-0.208, 1.428, -4.568), 0.038, 20)
rod("Black", (-0.208, 1.413, -4.568), (-0.208, 1.435, -4.568), 0.031)

part("Wear", bevel=0)
# Local corrosion follows the lower edges of panels, gutter, grab points and towing eyes.
materials = ["Salt", "Rim", "Rust", "Rust", "Dash"]
for s in S:
    for _ in range(1290):
        z = random.uniform(-5.189, 5.189)
        if s > 0 and min(abs(z - c) for c in doors) < 0.68:
            continue
        y = random.choice(
            [0.356, 0.383, 0.809, 0.821, 1.121, 1.76, 2.911]
        ) + random.gauss(0, 0.012)
        if y < 1.135 and min(abs(z - a) for a in axles) < 0.64:
            continue
        x = (1.252 if y > 0.836 else 1.257) * s
        w = 0.002 + 0.039 * random.random() ** 3
        h = 0.001 + 0.032 * random.random() ** 4
        geom(
            random.choice(materials),
            [(x, y, z - w), (x, y + 0.004, z + w), (x, y - h, z + w * 0.33)],
            [(0, 1, 2)],
        )
    for _ in range(541):
        x = random.uniform(-1.126, 1.126)
        y, z = random.choice(
            [(0.37, 5.454), (0.479, 5.502), (0.645, 5.501), (1.593, 5.44)]
        )
        y += random.gauss(0, 0.012)
        if 0.305 < abs(x) < 0.542 and z > 5.47:
            z = 5.53
        w = 0.002 + random.random() ** 3 * 0.018
        h = 0.002 + random.random() ** 4 * 0.016
        geom(
            random.choice(materials),
            [(x - w, y, z * s), (x + w, y + 0.004, z * s), (x + 0.002, y - h, z * s)],
            [(0, 1, 2)],
        )
finish()
bake(list(bpy.context.scene.objects), mats, "Ikarus 260")
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(
    filepath=os.path.abspath("assets/ikarus.blend"), compress=True
)
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath("public/ikarus.glb"),
    export_apply=True,
    export_yup=True,
    export_format="GLB",
)
