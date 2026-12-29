"""Winter crew, in metres. Model in game coordinates facing -Z.
Parts are batched by joint. The client shares limbs and poses the two sides.
"""

import os
from math import cos, exp, pi, sin, sqrt
from random import Random

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(260)
tau = 2 * pi
vertices, faces, colors = [], [], []
mat = bpy.data.materials.new("Wool")
mat.use_nodes = True
nodes = mat.node_tree.nodes
vc = nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Tints"
shader = nodes.get("Principled BSDF")
mat.node_tree.links.new(vc.outputs["Color"], shader.inputs["Base Color"])
shader.inputs["Roughness"].default_value = 0.88


def tint(c, gain=1):
    if isinstance(c, int):
        c = [((c >> s & 255) / 255) ** 2.2 for s in (16, 8, 0)]
    return [min(1, v * gain) for v in c]


def part(name, x=0, y=0, z=0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    data = mesh.color_attributes.new(name="Tints", type="BYTE_COLOR", domain="POINT")
    # Short contact rays catch recessed eyes, overlaps in the scarf, and glove seams.
    tree = BVHTree.FromPolygons(vertices, faces)
    samples = 24
    shaded = []
    for vertex, c in zip(mesh.vertices, colors):
        normal = vertex.normal
        origin = vertex.co + normal * 0.00045
        basis = normal.orthogonal().normalized()
        other = normal.cross(basis)
        total = 0
        for j in range(samples):
            t = (j + 0.5) / samples
            angle = j * 2.39996
            direction = normal * sqrt(1 - t) + (
                basis * cos(angle) + other * sin(angle)
            ) * sqrt(t)
            hit = tree.ray_cast(origin, direction, 0.057)[3]
            if hit is not None:
                total += 1 - hit / 0.057
        shaded.extend([*tint(c, max(0.2, 1 - 1.3 * total / samples)), 1])
    data.data.foreach_set("color", shaded)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (x, -z, y)
    bpy.context.collection.objects.link(obj)
    vertices.clear()
    faces.clear()
    colors.clear()


def rings(rows, n):
    start = len(vertices)
    for j, row in enumerate(rows):
        for i, (pt, color) in enumerate(row):
            a = start + n * j + i
            b = start + n * j + (i + 1) % n
            x, y, z = pt
            vertices.append((x, -z, y))
            colors.append(color)
            if j:
                faces.append((a - n, a, b, b - n))
    end = len(vertices) - n
    faces.extend((tuple(range(start, start + n)), tuple(reversed(range(end, end + n)))))


def loft(col, rows, n=16, x=0, z=0, rough=0, square=1):
    base = tint(col)

    def row(j, h, w, d, off=0, light=1):
        for i in range(n):
            a = i * tau / n
            r = 1 + rough * (0.5 * sin(a * 7 + j * 0.55) + rng.uniform(-0.42, 0.42))

            def arc(v):
                return (-1 if v < 0 else 1) * abs(v) ** square

            pt = (x + arc(sin(a)) * w * r, h, z + off - arc(cos(a)) * d * r)
            yield (
                pt,
                tint(base, light * (0.74 if j == 0 else 1) * rng.uniform(0.91, 1.05)),
            )

    rings([row(j, *p) for j, p in enumerate(rows)], n)


def oval(c, x, y, z, w, h, d, n=10):
    k = max(4, n // 2)
    loft(
        c,
        [
            (
                y - h * cos(pi * i / k),
                w * max(0.025, sin(pi * i / k)),
                d * max(0.025, sin(pi * i / k)),
            )
            for i in range(k + 1)
        ],
        n,
        x,
        z,
    )


def tube(c, r, points, n=7):
    points = list(map(Vector, points))
    a = Vector((0, 0, -1))
    rows = []
    for i, p in enumerate(points):
        tangent = (
            points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]
        ).normalized()
        if abs(a.dot(tangent)) > 0.97:
            a = Vector((0, 1, 0)) if abs(tangent.y) < 0.8 else Vector((1, 0, 0))
        b = a.cross(tangent).normalized()
        a = tangent.cross(b)
        size = r[i] if isinstance(r, list) else r
        rows.append(
            [
                (
                    p + size * (a * cos(tau * j / n) + b * sin(tau * j / n)),
                    tint(c, rng.uniform(0.89, 1.04)),
                )
                for j in range(n)
            ]
        )
    rings(rows, n)


def arc(c, x, y, z, w, h, r):
    tube(
        c,
        r,
        [(x + w * cos(tau * j / 24), y + h * sin(tau * j / 24), z) for j in range(25)],
        5,
    )


black = 0x201E1C
brass = 0xC29A56
leather = 0x48342C
# Width, jaw, skin, hair, cloth, wool.
people = [
    (1.04, 1.04, 0xC99477, 0xAAA090, 0x41494B, 0x925332),
    (0.95, 0.85, 0xD3A088, 0x4D3025, 0x752F36, 0xC8A987),
    (1, 1.12, 0xB78064, 0x55443C, 0x666046, 0x383435),
    (0.97, 0.91, 0xDFAE91, 0xC6B4A1, 0x2D515E, 0x8E3833),
]


def face(k):
    wide, jaw, skin, hair, _, _ = people[k]
    H = 1.644
    # Brow, orbital and cheek planes are part of the continuous face surface.
    profile = [
        (-0.119, 0.013, 0.028, -0.050),
        (-0.114, 0.035, 0.048, -0.043),
        (-0.105, 0.050, 0.066, -0.03),
        (-0.093, 0.059, 0.079, -0.016),
        (-0.082, 0.065, 0.09, -0.004),
        (-0.072, 0.068, 0.098, 0.002),
        (-0.063, 0.07, 0.1, 0.004),
        (-0.051, 0.072, 0.104, 0.007),
        (-0.04, 0.074, 0.105, 0.009),
        (-0.027, 0.077, 0.107, 0.01),
        (-0.014, 0.078, 0.107, 0.011),
        (-0.005, 0.077, 0.106, 0.011),
        (0.004, 0.076, 0.106, 0.011),
        (0.016, 0.076, 0.109, 0.011),
        (0.026, 0.078, 0.11, 0.011),
        (0.044, 0.079, 0.107, 0.008),
        (0.066, 0.077, 0.103, 0.009),
        (0.086, 0.069, 0.096, 0.011),
        (0.104, 0.050, 0.071, 0.011),
        (0.119, 0.01, 0.025, 0.009),
    ]

    def gauss(x, c, w):
        return exp(-(((x - c) / w) ** 2))

    def row(y, w, d, z):
        for j in range(44):
            a = tau * j / 44
            x = w * wide * sin(a) * (jaw if y < -0.065 else 1)
            u = abs(x)
            eye = gauss(u, 0.033, 0.021) * gauss(y, 0.001, 0.012)
            cheek = gauss(u, 0.044, 0.025) * gauss(y, -0.029, 0.025)
            brow = gauss(u, 0.03, 0.027) * gauss(y, 0.016, 0.009)
            nose = gauss(u, 0.003, 0.014) * gauss(y, -0.023, 0.031)
            front = max(0, cos(a))
            depth = (
                z
                - d * cos(a)
                + front * (eye * 0.007 - cheek * 0.008 - brow * 0.006 - nose * 0.017)
            )
            color = tint(
                skin,
                (
                    0.68
                    + 0.28 * front
                    + front
                    * (0.09 * cheek - 0.42 * eye - 0.23 * gauss(y, -0.052, 0.008))
                )
                * rng.uniform(0.96, 1.04),
            )
            color[1] *= 1 - 0.14 * cheek * front
            yield (x, H + y, depth), color

    rings([row(*v) for v in profile], 44)
    shadow = 0x794736
    # Bridge, tip and alae, recessed nostrils, lips, eyelids and folds.
    loft(
        tint(skin, 0.94),
        [
            (H + y, w, d, z)
            for y, w, d, z in [
                (-0.05, 0.006, 0.007, -0.112),
                (-0.044, 0.013, 0.013, -0.113),
                (-0.037, 0.014, 0.017, -0.114),
                (-0.028, 0.011, 0.014, -0.111),
                (0.009, 0.009, 0.009, -0.097),
                (0.017, 0.012, 0.008, -0.093),
            ]
        ],
        16,
    )
    oval(0xA06250, 0, H - 0.075, -0.095, 0.024, 0.004, 0.004, 12)
    tube(
        0x633F36,
        0.0018,
        [
            (-0.028, H - 0.074, -0.089),
            (-0.014, H - 0.069, -0.096),
            (0, H - 0.07, -0.098),
            (0.013, H - 0.069, -0.096),
            (0.028, H - 0.074, -0.089),
        ],
    )
    for s in (-1, 1):
        u = s * 0.032 * wide
        oval(skin, 0.012 * s, H - 0.041, -0.108, 0.008, 0.007, 0.011)
        oval(0x522F26, 0.009 * s, H - 0.046, -0.117, 0.005, 0.002, 0.003)
        oval(tint(skin, 0.84), 0.076 * s * wide, H - 0.019, 0.004, 0.016, 0.033, 0.018)
        oval(shadow, 0.082 * s * wide, H - 0.015, -0.009, 0.008, 0.018, 0.006)
        oval(skin, 0.08 * s * wide, H - 0.032, -0.01, 0.006, 0.01, 0.007)
        oval(shadow, u, H, -0.087, 0.018, 0.008, 0.006, 12)
        oval(0xCFBDAC, u, H, -0.089, 0.015, 0.0056, 0.006, 12)
        oval(0x38423E, u, H, -0.095, 0.0059, 0.0057, 0.0026)
        oval(0x151619, u, H, -0.097, 0.0035, 0.0039, 0.0014, 8)
        oval(0xFAF5E3, u - 0.0013, H + 0.002, -0.098, 0.0013, 0.0012, 0.0007, 6)
        for side in (-1, 1):
            tube(
                tint(skin, 0.79 if side > 0 else 0.97),
                [0.001, 0.002, 0.0028, 0.002, 0.001],
                [
                    (u + s * x, H + side * dy, -0.094 + dx)
                    for x, dy, dx in [
                        (-0.017, 0.0004, -0.002),
                        (-0.01, 0.004, -0.001),
                        (0, 0.0056, 0),
                        (0.01, 0.004, 0.002),
                        (0.016, 0.001, 0.007),
                    ]
                ],
            )
        tube(
            tint(hair, 0.41),
            [0.002, 0.005, 0.005, 0.003, 0.0007],
            [
                (s * x, H + y, z)
                for x, y, z in [
                    (0.012, 0.012, -0.107),
                    (0.021, 0.014, -0.106),
                    (0.035, 0.017, -0.101),
                    (0.046, 0.018, -0.09),
                    (0.058, 0.013, -0.08),
                ]
            ],
        )
        tube(
            tint(skin, 0.58),
            0.001,
            [
                (s * 0.017, H - 0.044, -0.101),
                (s * 0.028, H - 0.056, -0.092),
                (s * 0.035, H - 0.076, -0.084),
            ],
        )
        if k in (0, 3):
            tube(
                tint(skin, 0.64),
                0.0013,
                [
                    (s * 0.015, H - 0.011, -0.096),
                    (s * 0.03, H - 0.014, -0.096),
                    (s * 0.045, H - 0.011, -0.089),
                ],
            )
            for j in range(3):
                tube(
                    tint(skin, 0.57),
                    0.0008,
                    [
                        (s * 0.048, H - 0.004, -0.088),
                        (s * 0.059, H - 0.012 + j * 0.006, -0.074),
                    ],
                )
        # Long locks, grey sideburns or a cropped beard.
        length = [0.039, 0.111, 0.044, 0.066][k]
        oval(
            hair,
            s * 0.071 * wide,
            H + 0.025 - length * 0.35,
            0.011,
            0.015,
            length,
            0.065,
            12,
        )
        for i in range(6):
            tube(
                tint(hair, rng.uniform(0.63, 1.25)),
                0.0023,
                [
                    (s * (0.07 + i * 0.002), H + 0.038, -0.049 + i * 0.005),
                    (s * (0.073 + i * 0.002), H + 0.02 - length, -0.036 + i * 0.004),
                ],
                5,
            )
        if k in (0, 2):
            for i in range(14):
                f = i / 14
                tube(
                    tint(hair, rng.uniform(0.42, 1.18)),
                    [0.002, 0.004, 0.0013],
                    [
                        (
                            s * (0.002 + 0.021 * f),
                            H - 0.051 - 0.006 * f,
                            -0.105 + 0.01 * f,
                        ),
                        (
                            s * (0.007 + 0.026 * f),
                            H - 0.059 - 0.008 * f,
                            -0.106 + 0.014 * f,
                        ),
                        (
                            s * (0.013 + 0.025 * f),
                            H - 0.067 - 0.012 * f,
                            -0.102 + 0.016 * f,
                        ),
                    ],
                    5,
                )
        if k == 3:
            arc(0x483127, u, H - 0.004, -0.115, 0.027, 0.02, 0.0024)
            tube(
                0x483127, 0.002, [(s * 0.059, H + 0.001, -0.115), (s * 0.08, H, -0.003)]
            )
    if k == 3:
        tube(
            0x483127,
            0.002,
            [(-0.007, H, -0.115), (0, H + 0.005, -0.118), (0.007, H, -0.115)],
        )
    if k == 2:
        loft(
            hair,
            [
                (1.481, 0.018, 0.026, -0.058),
                (1.501, 0.044, 0.058, -0.044),
                (1.539, 0.066, 0.074, -0.028),
                (1.56, 0.071, 0.07, -0.016),
                (1.60, 0.073, 0.06, -0.003),
            ],
            24,
            rough=0.08,
        )
    if k == 0:
        for i in range(2):
            tube(
                tint(skin, 0.67),
                0.00095,
                [
                    (x, H + 0.031 + i * 0.006, -0.099 + 0.0007 * i + 8 * x * x)
                    for x in [-0.042, -0.03, -0.018, 0, 0.018, 0.03, 0.042]
                ],
                5,
            )


def hat(k):
    if k == 0:
        cloth = 0x262B31
        loft(
            cloth,
            [
                (1.679, 0.085, 0.109),
                (1.708, 0.093, 0.119),
                (1.727, 0.111, 0.135, -0.004),
                (1.75, 0.108, 0.13, -0.007),
                (1.767, 0.066, 0.094, -0.006),
            ],
            30,
            rough=0.019,
        )
        loft(0x15181B, [(1.679, 0.089, 0.111), (1.704, 0.094, 0.12)], 30)
        loft(leather, [(1.684, 0.091, 0.114), (1.691, 0.094, 0.118)], 30)
        # Curved patent visor and the depot cockade.
        for j in range(2):
            tube(
                0x181818 if j == 0 else 0x4E4540,
                0.0036 if j == 0 else 0.0013,
                [
                    (
                        0.085 * sin(i * pi / 28),
                        1.658 + 0.026 * (i / 14) ** 2,
                        -0.057 - (0.122 - j * 0.006) * cos(i * pi / 28),
                    )
                    for i in range(-14, 15)
                ],
                6,
            )
        for i in range(15):
            f = i / 14
            tube(
                0x262322,
                0.0042,
                [
                    (
                        0.085 * sin(v * pi / 28),
                        1.656 + 0.025 * (v / 14) ** 2 + 0.02 * f,
                        -0.055 - (0.12 - 0.071 * f) * cos(v * pi / 28),
                    )
                    for v in range(-14, 15, 2)
                ],
                5,
            )
        oval(brass, 0, 1.719, -0.138, 0.014, 0.017, 0.005)
        oval(0x5C3122, 0, 1.719, -0.141, 0.01, 0.012, 0.004)
        for s in [-1, 1]:
            tube(
                brass,
                [0.003, 0.003, 0.001],
                [
                    (s * 0.004, 1.717, -0.144),
                    (s * 0.019, 1.718, -0.139),
                    (s * 0.034, 1.726, -0.135),
                ],
            )
            oval(brass, s * 0.087, 1.69, -0.042, 0.006, 0.007, 0.006)
    elif k == 2:
        fur = 0x3E322B
        loft(
            fur,
            [(1.674, 0.097, 0.113), (1.777, 0.105, 0.122), (1.795, 0.071, 0.089)],
            22,
            rough=0.06,
            square=0.79,
        )
        oval(0x66544A, 0, 1.721, -0.105, 0.097, 0.056, 0.034, 14)
        for s in [-1, 1]:
            oval(0x544336, s * 0.092, 1.654, 0.014, 0.028, 0.102, 0.074, 12)
            tube(black, 0.003, [(s * 0.092, 1.58, 0.001), (s * 0.093, 1.484, -0.02)])
    else:
        color = 0xBC9866 if k == 1 else 0x843335
        loft(
            color,
            [
                (1.669, 0.091, 0.108),
                (1.702, 0.103, 0.119),
                (1.713, 0.098, 0.116),
                (1.773, 0.096, 0.095, 0.006),
                (1.819, 0.055, 0.05, 0.024),
                (1.827, 0.01, 0.01, 0.025),
            ],
            22,
            rough=0.032,
        )
        if k == 1:
            oval(0xDAC6A0, 0, 1.836, 0.036, 0.048, 0.045, 0.045)
        for i in range(36):
            a = i * tau / 36
            tube(
                tint(color, 0.73),
                0.003,
                [
                    (0.091 * sin(a), 1.669, -0.108 * cos(a)),
                    (0.104 * sin(a), 1.705, -0.12 * cos(a)),
                ],
                5,
            )


def body(k):
    _, _, skin, _, c, wool = people[k]
    w = [0.99, 0.84, 1.035, 0.89][k]
    hem = [0.818, 0.732, 0.865, 0.776][k]
    loft(
        c,
        [
            (hem, 0.225 * w, 0.155),
            (hem + 0.024, 0.236 * w, 0.165),
            (0.927, 0.227 * w, 0.16),
            (0.957, 0.215 * w, 0.15, 0, 0.7),
            (0.99, 0.232 * w, 0.155),
            (1.055, 0.217 * w, 0.151),
            (1.097, 0.21 * w, 0.147, 0, 0.72),
            (1.135, 0.22 * w, 0.156),
            (1.235, 0.219 * w, 0.15),
            (1.329, 0.239 * w, 0.148),
            (1.389, 0.232 * w, 0.133),
            (1.439, 0.19 * w, 0.112),
            (1.463, 0.133, 0.097),
        ],
        28,
        rough=0.034,
        square=0.9,
    )
    # Concealed placket, brass fastenings, pocket welts, lapels.
    path = [
        (0, y, z)
        for y, z in [
            (hem, -0.16),
            (0.928, -0.161),
            (1.11, -0.155),
            (1.28, -0.152),
            (1.422, -0.127),
        ]
    ]
    tube(tint(c, 0.6), 0.012, path)
    tube(
        0xB1A78C if k else leather,
        0.003,
        [(x + 0.002, y, z - 0.012) for x, y, z in path],
    )
    for s in (-1, 1):
        a = s * w
        # Structured pocket flaps, pocket buttons and edge stitching.
        for j in range(2):
            x = s * (0.038 + j * 0.008)
            tube(tint(c, 1.37), 0.0014, [(x, y, z + 0.001) for _, y, z in path], 5)
        for y in (1.207, 1.314):
            tube(
                tint(c, 0.87),
                0.003,
                [
                    (0.052 * a, y, -0.149),
                    (0.113 * a, y + 0.003, -0.137),
                    (0.18 * a, y + 0.012, -0.101),
                ],
            )
        # The placket and badge only occur once, unlike the pocket welts.
        if s == 1 and k not in (0, 1):
            for i in range(7):
                y = 1.27 - i * 0.059
                oval(0x161B1F, 0.021, y, -0.159, 0.006, 0.007, 0.004)
        if s == 1 and k == 0:
            oval(brass, 0.128, 1.255, -0.137, 0.006, 0.006, 0.004)
            tube(leather, 0.011, [(0.08, 1.323, -0.145), (0.15, 1.33, -0.125)])
            tube(brass, 0.005, [(0.08, 1.326, -0.156), (0.15, 1.332, -0.136)])
        tube(
            tint(c, 0.54), 0.018, [(0.15 * a, 0.925, -0.129), (0.19 * a, 1.062, -0.094)]
        )
        tube(
            tint(c, 1.35), 0.014, [(0.15 * a, 0.929, -0.139), (0.19 * a, 1.065, -0.104)]
        )
        if k == 0:
            tube(
                leather, 0.015, [(s * 0.193, 1.445, -0.022), (s * 0.114, 1.466, -0.044)]
            )
            oval(brass, s * 0.13, 1.478, -0.045, 0.007, 0.004, 0.007)
            tube(
                tint(c, 0.71),
                0.012,
                [(s * 0.067, 1.266, -0.15), (s * 0.164, 1.272, -0.123)],
            )
            for j in range(5):
                oval(0xB1976C, s * 0.062, 1.308 - 0.089 * j, -0.16, 0.009, 0.009, 0.005)
            tube(
                0x9A886A,
                [0.032, 0.04, 0.031, 0.018],
                [
                    (s * 0.089, 1.493, 0.03),
                    (s * 0.144, 1.465, -0.064),
                    (s * 0.108, 1.409, -0.137),
                    (s * 0.043, 1.33, -0.148),
                ],
                12,
            )
        if k == 1:
            tube(
                0x422A22,
                0.021,
                [
                    (0.162 * a, 1.458, -0.06),
                    (0.115 * a, 1.414, -0.139),
                    (0.103 * a, 1.236, -0.14),
                    (0.145 * a, 1.034, -0.125),
                ],
            )
        if k == 3:
            tube(
                0xB0AFAC,
                0.004,
                [(s * 0.092, 1.444, -0.126), (s * 0.068, 1.326, -0.149)],
            )
    if k == 1:
        loft(
            0x56372B,
            [
                (0.945, 0.146, 0.069),
                (1.05, 0.157, 0.091),
                (1.31, 0.154, 0.09),
                (1.36, 0.117, 0.072),
            ],
            14,
            z=0.191,
            square=0.68,
        )
    if k in (2, 3):
        oval(tint(c, 0.9), 0, 1.426, 0.116, 0.184, 0.131, 0.105)
    loft(skin, [(1.422, 0.068, 0.07), (1.59, 0.052, 0.059)], 16)
    for i in range(3):
        y = 1.437 + 0.028 * i
        loft(
            tint(wool, 1 - 0.19 * i),
            [
                (y - 0.013, 0.132 - i * 0.008, 0.139, -0.004, 0.57),
                (y, 0.14 - i * 0.008, 0.147, -0.009),
                (y + 0.023, 0.131 - i * 0.008, 0.14, -0.01),
            ],
            20,
            rough=0.051,
        )
    if k in (1, 3):
        tube(
            wool,
            [0.048, 0.043, 0.039],
            [(0.073, 1.477, -0.124), (0.045, 1.379, -0.135), (0.011, 1.253, -0.171)],
            10,
        )
    start = len(vertices)
    face(k)
    hat(k)
    for j in range(start, len(vertices)):
        x, z, y = vertices[j]
        vertices[j] = (x * 1.092, z * 1.055, (y - 1.644) * 1.046 + 1.642)
    part("Coat" + str(k), k - 1.5)


for i in range(4):
    body(i)

# The shared limb meshes are tinted with each coat in the client.
loft(
    0xFAFAFA,
    [
        (-0.35, 0.052, 0.056),
        (-0.316, 0.088, 0.088),
        (-0.287, 0.073, 0.081, 0, 0.67),
        (-0.243, 0.086, 0.093),
        (-0.21, 0.083, 0.086),
        (-0.15, 0.087, 0.094),
        (-0.086, 0.082, 0.093),
        (-0.018, 0.078, 0.092),
        (0.029, 0.053, 0.077),
        (0.056, 0.016, 0.034),
    ],
    16,
    rough=0.06,
)
tube(
    0x9C9B9A,
    0.003,
    [(0.048, -0.29, -0.056), (0.059, -0.18, -0.063), (0.053, -0.02, -0.061)],
)
part("Sleeve", 0.24, 1.39)
loft(
    0xF8F8F8,
    [
        (-0.285, 0.057, 0.058),
        (-0.253, 0.063, 0.065),
        (-0.248, 0.064, 0.067, 0, 0.67),
        (-0.24, 0.076, 0.08),
        (-0.216, 0.066, 0.067, 0, 0.72),
        (-0.194, 0.076, 0.081),
        (-0.126, 0.077, 0.079),
        (-0.089, 0.075, 0.075, 0, 0.7),
        (-0.053, 0.085, 0.085),
        (-0.024, 0.072, 0.077),
        (0.015, 0.072, 0.074),
        (0.047, 0.051, 0.056),
    ],
    16,
    rough=0.055,
)
loft(
    0xB9B6B1,
    [
        (
            -0.281 + i * 0.003,
            0.059 + i * 0.001,
            0.061 + i * 0.001,
            0,
            0.7 if i % 2 else 1,
        )
        for i in range(10)
    ],
    18,
)
part("Cuff", 0.24, 1.08)
loft(
    0x36393E,
    [
        (-0.476, 0.05, 0.058),
        (-0.45, 0.082, 0.084),
        (-0.417, 0.092, 0.096),
        (-0.38, 0.085, 0.089),
        (-0.32, 0.091, 0.094),
        (-0.204, 0.098, 0.109),
        (-0.045, 0.105, 0.124),
        (0.06, 0.099, 0.098),
    ],
    16,
    rough=0.043,
)
part("Thigh", 0.102, 0.914)
loft(
    0x333539,
    [
        (-0.35, 0.082, 0.08),
        (-0.32, 0.089, 0.092),
        (-0.294, 0.078, 0.073),
        (-0.28, 0.081, 0.088),
        (-0.21, 0.076, 0.079),
        (-0.115, 0.086, 0.093),
        (-0.07, 0.08, 0.08),
        (-0.035, 0.089, 0.082),
        (0.018, 0.074, 0.08),
    ],
    14,
    rough=0.052,
)
loft(
    0x302725,
    [
        (-0.454, 0.083, 0.15, -0.043),
        (-0.424, 0.084, 0.144, -0.042),
        (-0.39, 0.078, 0.134, -0.036),
        (-0.353, 0.072, 0.095, -0.014),
        (-0.307, 0.073, 0.082),
    ],
    18,
    square=0.76,
)
loft(
    0x1D1B19,
    [
        (-0.481, 0.082, 0.151, -0.042),
        (-0.459, 0.088, 0.155, -0.042),
        (-0.449, 0.081, 0.15, -0.042),
    ],
    18,
    square=0.76,
)
for i in range(4):
    tube(
        0x715B46,
        0.003,
        [
            (-0.045, -0.384 + i * 0.011, -0.14 + 0.012 * i),
            (0, -0.377 + i * 0.011, -0.148 + 0.012 * i),
            (0.045, -0.384 + i * 0.011, -0.14 + 0.012 * i),
        ],
    )
part("Boot", 0.102, 0.497)

# Lined brown driving gloves. Grip is centred on the wheel rim. Palm hangs free.
hide = 0x76513A
stitch = 0xB08A62


def gauntlet():
    loft(
        0x372721,
        [
            (-0.035, 0.051, 0.041),
            (-0.012, 0.059, 0.046),
            (-0.005, 0.057, 0.044),
            (0.018, 0.056, 0.042),
        ],
        16,
        rough=0.022,
    )
    loft(
        0x97795D,
        [(0.014, 0.055, 0.042), (0.019, 0.059, 0.047), (0.026, 0.058, 0.044)],
        16,
        rough=0.042,
    )
    arc(brass, 0.031, -0.018, 0.039, 0.004, 0.004, 0.0013)


gauntlet()
loft(
    hide,
    [
        (-0.115, 0.037, 0.023),
        (-0.092, 0.054, 0.03),
        (-0.061, 0.051, 0.028),
        (-0.038, 0.046, 0.026),
        (-0.02, 0.04, 0.027),
    ],
    18,
    square=0.79,
)
for i, length in enumerate([0.078, 0.085, 0.081, 0.066]):
    x = (i - 1.5) * 0.025
    tube(
        tint(hide, 0.98 - i * 0.023),
        [0.013, 0.014, 0.013, 0.012, 0.012, 0.008, 0.003],
        [
            (x, -0.09, 0.002),
            (x, -0.111, 0.002),
            (x, -0.121, -0.003),
            (x, -0.13, -0.008),
            (x, -0.091 - length, -0.023),
            (x, -0.096 - length, -0.028),
            (x, -0.097 - length, -0.032),
        ],
        10,
    )
    if i < 3:
        tube(
            stitch,
            0.0009,
            [
                (x + 0.012, -0.048, 0.027),
                (x + 0.012, -0.082, 0.031),
                (x + 0.012, -0.102, 0.027),
            ],
            5,
        )
tube(
    hide,
    [0.021, 0.02, 0.018, 0.016, 0.009, 0.002],
    [
        (-0.028, -0.047, -0.004),
        (-0.052, -0.066, -0.012),
        (-0.063, -0.087, -0.025),
        (-0.068, -0.11, -0.048),
        (-0.064, -0.12, -0.057),
        (-0.062, -0.122, -0.059),
    ],
    12,
)
part("Palm", 0.24, 0.806)
loft(
    hide,
    [
        (-0.102, 0.042, 0.034, 0.035),
        (-0.075, 0.048, 0.03, 0.037),
        (-0.044, 0.053, 0.031, 0.042),
        (0.003, 0.048, 0.028, 0.044),
        (0.03, 0.047, 0.024, 0.044),
        (0.048, 0.038, 0.019, 0.042),
    ],
    18,
    x=-0.009,
    square=0.86,
)
for i in range(4):
    y = 0.039 - i * 0.025
    d = 0.045 - i * 0.002
    tube(
        tint(hide, 1.05 - 0.04 * i),
        [0.016, 0.016, 0.015, 0.013, 0.013, 0.011, 0.005],
        [
            (0.01, y, 0.048),
            (0.036, y, 0.038),
            (d, y, 0.018),
            (d - 0.004, y, -0.008),
            (0.024, y, -0.029),
            (0.006, y, -0.032),
            (-0.005, y, -0.029),
        ],
        12,
    )
    tube(
        tint(leather, 0.8),
        0.0013,
        [
            (0.018, y, 0.061),
            (0.039, y, 0.052),
            (d + 0.014, y, 0.026),
            (d + 0.009, y, -0.006),
        ],
        5,
    )
    if i < 3:
        tube(
            stitch,
            0.00095,
            [
                (-0.033, -0.036 + i * 0.017, 0.068),
                (-0.015, y - 0.013, 0.073),
                (0.015, y - 0.013, 0.066),
            ],
            5,
        )
tube(
    tint(hide, 1.18),
    [0.024, 0.02, 0.018, 0.016, 0.014, 0.006],
    [
        (-0.035, -0.028, 0.04),
        (-0.051, 0.002, 0.025),
        (-0.044, 0.035, 0.01),
        (-0.025, 0.057, 0.003),
        (-0.007, 0.065, 0.01),
        (-0.001, 0.066, 0.015),
    ],
    12,
)
loft(
    0x372820,
    [
        (-0.116, 0.056, 0.043, 0.039),
        (-0.087, 0.053, 0.04, 0.038),
        (-0.076, 0.05, 0.038, 0.036),
    ],
    16,
)
loft(
    0xAF9671,
    [(-0.119, 0.055, 0.041, 0.039), (-0.112, 0.058, 0.045, 0.039)],
    18,
    rough=0.06,
)
oval(brass, 0.027, -0.094, 0.071, 0.005, 0.005, 0.003)
part("Grip", -0.25, 1.08)

# Close-up right glove. Fingers point along -Z, dorsum is +Y, thumb is -X.
# Use the same wrist and back in the walking and ticket-pinching poses.
oxhide = 0x806B52
piping = 0x79644D
thread = 0xB49A72


def glove_back():
    sections = [
        # Distance down hand, half width, half height, crease depth, brightness
        (-32, 52, 39, 0, 0.50),
        (-26, 54, 41, 0, 1.09),
        (-23, 54, 41, 0, 0.87),
        (-20, 51, 38, 0, 0.53),
        (-17, 51, 37, 1, 0.86),
        (-7, 48, 34, 1, 0.74),
        (-4, 46, 32, 1, 0.54),
        (0, 47, 33, 1, 0.84),
        (4, 46, 31, 2, 0.66),
        (7, 44, 30, 2, 0.59),
        (10, 46, 32, 2, 1.03),
        (14, 44, 31, 2, 0.85),
        (17, 43, 29, 2, 0.55),
        (20, 44, 31, 2, 0.94),
        (28, 44, 30, 3, 0.78),
        (31, 44, 29, 3, 0.65),
        (35, 45, 30, 3, 1.0),
        (44, 46, 28, 3, 0.88),
        (51, 47, 27, 3, 0.79),
        (60, 49, 26, 2, 0.97),
        (71, 51, 26, 1, 1.03),
        (82, 52, 25, 1, 0.92),
        (89, 52, 24, 1, 1.06),
        (96, 51, 21, 1, 1.04),
        (102, 47, 17, 1, 0.87),
        (107, 40, 13, 1, 0.73),
        (110, 31, 9, 0, 0.63),
    ]

    def section(l, w, h, crease, light):
        for i in range(32):
            a = tau * i / 32
            s, c = sin(a), -cos(a)
            x = w * s * (1.42 - 0.42 * s * s)
            knuckles = max(0, c) * max(0, 1 - abs(l - 91) / 24)
            y = h * c * (1.27 - 0.27 * c * c) + 2.4 * knuckles * sin(4.5 + x * 0.244)
            ripple = sin(a * 6 + l * 0.12) + 0.45 * cos(a * 9 - l * 0.04)
            distance = l + crease * (sin(a * 3 - l * 0.06) + 0.45 * sin(7 * a))
            distance -= max(0, (l - 65) / 45) * (x * 0.12 + x * x * 0.003)
            y += 0.53 * crease * ripple - max(0, l - 80) * 0.15
            patina = 0.92 + 0.055 * ripple + 0.14 * max(0, c)
            yield (x / 1000, y / 1000, -distance / 1000), tint(oxhide, light * patina)

    rings([section(*row) for row in sections], 32)
    # Three raised darts, with a lighter line along the welt.
    for side in (-1, 0, 1):
        path = [
            (side * w / 1000, (y - side * side * 0.9) / 1000, -l / 1000)
            for l, w, y in [
                (33, 15, 29),
                (45, 17, 27.5),
                (53, 18, 26.4),
                (63, 20, 25.9),
                (74, 22, 25.5),
                (83, 24, 24.7),
                (93, 25, 22.8),
            ]
        ]
        tube(piping, [0.0007, 0.0016, 0.0019, 0.0019, 0.0019, 0.0015, 0.0006], path)
        tube(thread, 0.00055, [(x + 0.0006, y + 0.0015, z) for x, y, z in path])
    tube(
        piping,
        0.0013,
        [
            (0.052 * sin(tau * i / 32), 0.039 * cos(tau * i / 32), 0.021)
            for i in range(33)
        ],
    )


def digit(path, radius, value=1, seam=True):
    # Taper the pads and gather the leather at each bend. Dimensions in mm.
    sizes = [r / 1000 for r in radius]
    points = [Vector(p) / 1000 for p in path]
    tube(tint(oxhide, value), sizes, points, 14)
    if not seam:
        return
    # The walking glove has a welt on the thumb side of each finger.
    welt = []
    for i, p in enumerate(points):
        direction = (
            points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        ).normalized()
        edge = Vector((-1, 0.33, 0))
        edge = (edge - direction * direction.dot(edge)).normalized()
        welt.append(p + edge * sizes[i] * 0.98)
    tube(piping, 0.00059, welt, 5)


glove_back()
for i, (x, length, curl) in enumerate(
    [(-37, 77, 0.87), (-12, 82, 0.97), (13, 76, 1.03), (37, 64, 1.06)]
):
    # Each fingertip hooks towards the palm at a different height.
    base = 100 - [1, 0, 3, 10][i]
    path = []
    for t, bend in [
        (-0.2, 0),
        (0, 0),
        (0.12, -0.035),
        (0.27, -0.10),
        (0.39, -0.17),
        (0.42, -0.19),
        (0.48, -0.25),
        (0.57, -0.4),
        (0.59, -0.46),
        (0.61, -0.49),
        (0.62, -0.56),
        (0.615, -0.62),
        (0.59, -0.665),
        (0.56, -0.69),
    ]:
        path.append((x + x * 0.19 * t, 3 + bend * length * curl, -base - t * length))
    radii = [16, 15.8, 14, 13.7, 14.2, 13.25, 13.7, 12.5, 12.6, 11.6, 12, 11, 8, 3]
    digit(path, [r * (0.87 if i == 3 else 1) for r in radii], 1.0 - 0.025 * i)
digit(
    [
        (-23, -5, -33),
        (-35, -7, -47),
        (-47, -16, -58),
        (-60, -26, -68),
        (-72, -32, -78),
        (-76, -34, -83),
        (-78, -36, -88),
        (-79, -37, -96),
        (-78, -37, -103),
        (-76, -36, -109),
        (-74, -35, -112),
    ],
    [23, 24, 22, 19, 17, 16, 16.8, 16, 14, 10, 4],
    1.05,
)
part("Walk", 0.47, 1.08)

# Pinch is registered to the ticket centre. The index pad stays behind the
# upper corner, the thumb in front. The other fingers clear the right edge.
glove_back()
for j, (x, nz, y) in enumerate(vertices):
    vertices[j] = (0.148 + (y - nz) / sqrt(2), -0.095 + (y + nz) / sqrt(2), 0.011 - x)
digit(
    [
        (86, 47, 33),
        (73, 48, 17),
        (64, 48, 3),
        (59, 49, -7),
        (54, 49, -12),
        (46, 49, -14),
        (36, 49, -13.6),
        (27, 49, -12),
        (21, 49, -11.4),
        (16, 49, -11),
        (13, 49, -11),
    ],
    [16, 15, 14, 13, 13.7, 13, 13.1, 11.7, 10.1, 7.5, 3],
    seam=False,
)
for i in range(3):
    y = 22 - 24 * i
    tuck = 3 + 3 * i
    digit(
        [
            (88, y, 35),
            (77 + tuck, y, 24),
            (70 + tuck, y, 9),
            # Keep the curl radius wider than the glove padding so the
            # inside of the finger cannot fold through the previous ring.
            (64 + tuck, y, -4),
            (64 + tuck, y, -13),
            (69 + tuck, y, -22),
            (78 + tuck, y, -26),
            (88 + tuck, y, -26),
            (96 + tuck, y, -22),
            (102 + tuck, y, -15),
        ],
        [16, 15, 13.3, 13.4, 13, 12.6, 12, 11.4, 8, 3],
        0.96 - i * 0.05,
        seam=False,
    )
digit(
    [
        (118, 34, 74),
        (106, 52, 67),
        (92, 63, 55),
        (73, 64, 44),
        (60, 60, 36),
        (55, 59, 31),
        (48, 57, 26),
        (39, 54, 19),
        (30, 50, 15.5),
        (23, 49, 14),
        (18, 49, 14),
        (15, 49, 14),
    ],
    [22, 23, 20, 18, 16, 16.3, 15.3, 15.2, 14.6, 12.5, 9, 4],
    1.06,
    seam=False,
)
part("Pinch", 0.48, 0.79)

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath("public/crew.glb"),
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_vertex_color="ACTIVE",
)
