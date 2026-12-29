"""Shared metre-scale Blender mesh tools. X right, Y up, Z aft."""

import bpy, bmesh
from math import sin, cos, pi
from mathutils import Vector as V

S = (-1, 1)
mats = {}


def color(name, h, rough=0.6, metal=0):
    m = mats[name] = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF").inputs
    c = [(int(h[i : i + 2], 16) / 255) ** 2.2 for i in [0, 2, 4]] + [1]
    m.diffuse_color = c
    p["Base Color"].default_value = c
    p["Metallic"].default_value = metal
    p["Roughness"].default_value = rough
    if name == "Glass":
        p["Alpha"].default_value = 0.31
        m.surface_render_method = "BLENDED"


def xyz(v):
    return (v[0], -v[2], v[1])


def part(name, p=(0, 0, 0), bevel=0.004):
    global verts, faces, indices, origin, label, edge
    if "verts" in globals() and verts:
        finish()
    origin = V(p)
    label = name
    edge = bevel
    verts = []
    faces = []
    indices = []


def finish():
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(verts, [], faces)
    used = list(dict.fromkeys(indices))
    for k in used:
        mesh.materials.append(mats[k])
    for f, k in zip(mesh.polygons, indices):
        f.material_index = used.index(k)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    # Adjacent sections of one rigid part often share a whole cap. Remove
    # both internal caps, or keep just one skin if their normals agree.
    # Do this after orienting each closed solid and before unwrapping it.
    if not edge:
        skins = {}
        hidden = set()
        for face in bm.faces:
            key = tuple(sorted(tuple(v.co) for v in face.verts))
            other = skins.setdefault(key, face)
            if other is not face:
                hidden.add(face)
                if face.normal.dot(other.normal) < 0:
                    hidden.add(other)
        if hidden:
            bmesh.ops.delete(bm, geom=list(hidden), context="FACES")
    bm.to_mesh(mesh)
    bm.free()
    uv = mesh.uv_layers.new()
    for f in mesh.polygons:
        n = max(range(3), key=lambda i: abs(f.normal[i]))
        for i in f.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = (p[1 if n == 0 else 0] / 2, p[1 if n == 2 else 2] / 2)
    obj = bpy.data.objects.new(label, mesh)
    obj.location = xyz(origin)
    bpy.context.collection.objects.link(obj)
    if edge:
        b = obj.modifiers.new("Rolled edge", "BEVEL")
        # Keep a flat centre even on the smallest stamped parts. Blender’s
        # overlap clamp alone can collapse that centre to a line.
        shortest = min((mesh.vertices[e.vertices[0]].co - mesh.vertices[e.vertices[1]].co).length
                       for e in mesh.edges)
        b.width = min(edge, 0.4 * shortest)
        b.segments = 1 if label in ("Cab", "Roof", "Fascia") else 2
        # Thin lenses, screw heads and grille slats can be narrower than
        # two bevel widths. Clamping keeps their edge loops from folding.
        b.use_clamp_overlap = True
        b.harden_normals = True


def geom(k, vs, fs):
    i = len(verts)
    verts.extend(xyz(V(p) - origin) for p in vs)
    for f in fs:
        faces.append(tuple(i + j for j in f))
        indices.append(k)


def bridge(n, a, b):
    return [(a + j, a + (j + 1) % n, b + (j + 1) % n, b + j) for j in range(n)]


def solid(k, a, b):
    n = len(a)
    geom(k, a + b, [tuple(range(n)), tuple(range(n, n * 2))] + bridge(n, 0, n))


def poly(k, pts, z, d, side=False):
    def layer(t):
        return [(t, y, x) if side else (x, y, t) for x, y in pts]

    solid(k, layer(z - d / 2), layer(z + d / 2))


def box(k, x, y, z, w, h, d):
    poly(
        k,
        [
            (x + i * w / 2, y + j * h / 2)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ],
        z,
        d,
    )


def circle(x, y, w, h, r, n=5):
    # Leave a short straight between the quadrants even on narrow lamps.
    r = min(r, min(w, h) * 0.49)
    return [
        (
            x + sx * (w / 2 - r) + r * cos((j + t / n) * pi / 2),
            y + sy * (h / 2 - r) + r * sin((j + t / n) * pi / 2),
        )
        for j, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)])
        for t in range(n + 1)
    ]


def rect(k, x, y, z, w, h, d, r, side=False):
    poly(k, circle(x, y, w, h, r), z, d, side)


def ring(k, x, y, z, w, h, d, r, t, side=False, rake=0):
    def loop(i, j):
        return [
            (a, b, z + j * d / 2 + rake * (b - y))
            if not side
            else (z + j * d / 2, b, a)
            for a, b in circle(x, y, w - 2 * i, h - 2 * i, max(0.002, r - i))
        ]

    n = len(loop(0, 0))
    geom(
        k,
        loop(0, -1) + loop(0, 1) + loop(t, 1) + loop(t, -1),
        sum([bridge(n, i * n, (i + 1) % 4 * n) for i in range(4)], []),
    )


def rod(k, a, b, r, n=9, r2=None):
    a = V(a)
    b = V(b)
    v = (b - a).normalized()
    u = v.orthogonal().normalized()
    w = u.cross(v)

    def loop(p, r):
        return [
            p + r * (cos(i * 2 * pi / n) * u + sin(i * 2 * pi / n) * w)
            for i in range(n)
        ]

    solid(k, loop(a, r), loop(b, r2 or r))


def path(k, pts, r, n=8):
    for a, b in zip(pts, pts[1:]):
        rod(k, a, b, r, n)


def pipe(k, pts, r, n=8):
    # Continuous tubing around closed planar curves, with no end caps at bends.
    points = list(map(V, pts))
    axis = (
        (points[1] - points[0]).cross(points[len(points) // 2] - points[0]).normalized()
    )
    loops = []
    fs = []
    for i, p in enumerate(points):
        tangent = (points[(i + 1) % len(points)] - points[i - 1]).normalized()
        side = tangent.cross(axis)
        loops.extend(
            p + r * (axis * cos(j * 2 * pi / n) + side * sin(j * 2 * pi / n))
            for j in range(n)
        )
        fs.extend(bridge(n, i * n, ((i + 1) % len(points)) * n))
    geom(k, loops, fs)


def disc(k, x, y, z, r, d, n=16):
    rod(k, (x, y, z - d / 2), (x, y, z + d / 2), r, n)


def trim(z, y, x, w, h, d=0.05, k="Ivory"):
    box(k, x, y, z, d, h, w)


def arch(x, z, r):
    return [
        (x, 0.52 + r * sin(i * pi / 26), z + r * cos(i * pi / 26)) for i in range(27)
    ]


def wheels(axles):
    for s in S:
        for j, z in enumerate(axles):
            part("Wheel%d_%d" % (j, s), (1.05 * s, 0.52, z), 0)

            def axle(k, a, b, r, n=32):
                rod(k, (s * a, 0.52, z), (s * b, 0.52, z), r, n)

            profile = [
                (0.896, 0.305),
                (0.889, 0.45),
                (0.923, 0.504),
                (0.955, 0.52),
                (1.146, 0.52),
                (1.18, 0.509),
                (1.202, 0.479),
                (1.214, 0.38),
                (1.2, 0.313),
                (1.205, 0.287),
                (1.22, 0.301),
                (1.224, 0.311),
                (1.231, 0.306),
                (1.231, 0.281),
                (1.188, 0.264),
                (1.139, 0.246),
                (1.14, 0.209),
                (1.186, 0.184),
            ]
            for idx, ((a, r), (b, t)) in enumerate(zip(profile, profile[1:])):
                geom(
                    "Tire" if idx < 9 else "Rim",
                    [
                        (s * x, 0.52 + d * sin(i * pi / 24), z + d * cos(i * pi / 24))
                        for x, d in [(a, r), (b, t)]
                        for i in range(48)
                    ],
                    bridge(48, 0, 48),
                )
            if j:
                axle("Tire", 0.579, 0.902, 0.507)
            axle("Rim", 1.112, 1.19, 0.191)
            axle("Steel", 1.19, 1.235, 0.123)
            axle("Rim", 1.23, 1.25, 0.098)
            for i in range(10):
                a = i * pi / 5
                for k, x, r, t in [
                    ("Black", 1.164, 0.237, 0.035),
                    ("Rust", 1.196, 0.157, 0.023),
                    ("Steel", 1.222, 0.157, 0.016),
                    ("Rust", 1.251, 0.079, 0.009),
                ]:
                    y = 0.52 + r * sin(a)
                    l = z + r * cos(a)
                    rod(
                        k,
                        (s * (x - 0.02), y, l),
                        (s * x, y, l),
                        t,
                        6 if t < 0.02 else 10,
                    )
            for r, x in [(0.355, 1.213), (0.431, 1.208), (0.487, 1.195)]:
                pipe(
                    "Black",
                    [
                        (s * x, 0.52 + r * sin(i * pi / 24), z + r * cos(i * pi / 24))
                        for i in range(48)
                    ],
                    0.0035,
                    4,
                )
            for i in range(54):
                a = i * pi / 27
                path(
                    "Black",
                    [
                        (s * x, 0.52 + 0.519 * cos(a + t), z + 0.519 * sin(a + t))
                        for x, t in [(0.94, 0), (1.05, 0.047), (1.16, 0)]
                    ],
                    0.006,
                    4,
                )
