"""Generate context only in mapped land cover and usable surface polygons."""

import math
import shapely as sh
from shapely.geometry import Point, Polygon, box


def pairs(a):
    return list(zip(a[::2], a[1::2]))


def vertices(r):
    return [round(v, 2) for pt in list(r.coords)[:-1] for v in pt]


def infill(areas, points, extent, obstacles):
    # Do not let a large pond or car park disappear when its centroid tile unloads.
    result = []
    planted = set()
    for kind, r, fid, name, holes in areas:
        if kind not in ("water", "parking", "pitch", "wood", "forest", "playground"):
            result.append([kind, r, fid, name, holes])
            continue
        p = Polygon(pairs(r), [pairs(h) for h in holes]).buffer(0).intersection(extent)
        if p.is_empty:
            continue
        x, z, u, v = p.bounds
        if fid == "r4543071":
            # The 2024 orthophoto shows a wooded western bank, with more
            # open ground at the north end. Exclude buildings and footways.
            shore = p.exterior
            for i in range(0, int(shore.length), 5):
                a, b = shore.interpolate(i).coords[0]
                if (b < 670 or a > 265) and i % 3:
                    continue
                q = shore.interpolate(i + 1)
                dx, dz = q.x - a, q.y - b
                for sign in (-1, 1):
                    edge = 2.7 + 1.6 * math.sin(i * 3.1)
                    x0, z0 = (
                        round(a + sign * edge * dz, 2),
                        round(b - sign * edge * dx, 2),
                    )
                    pt = Point(x0, z0)
                    if p.distance(pt) < 1 or len(
                        obstacles.query(pt, predicate="dwithin", distance=0.9)
                    ):
                        continue
                    points.append(["willow", x0, z0, -50000 - i, ""])
                    break
        if kind in ("wood", "forest", "playground"):
            result.append([kind, r, fid, name, holes])
            if kind == "playground":
                c = sh.maximum_inscribed_circle(p, tolerance=0.1)
                if c.length > 2.7:
                    a, b = c.coords[0]
                    points.append(
                        ["play_equipment", round(a, 2), round(b, 2), int(fid[1:]), ""]
                    )
                continue
            # Deterministic thinning and jitter of a regular forestry grid.
            # No claims are made about stem positions within forest polygons.
            sh.prepare(p)
            step = 9
            for i in range(math.floor(x / step), math.ceil(u / step)):
                for j in range(math.floor(z / step), math.ceil(v / step)):
                    seed = ((i * 73856093) ^ (j * 19349663)) & 0x7FFFFFFF
                    if (i, j) in planted or seed % 8 == 0:
                        continue
                    a = round((i + 0.15 + 0.7 * ((seed >> 3) % 99) / 99) * step, 2)
                    b = round((j + 0.15 + 0.7 * ((seed >> 11) % 99) / 99) * step, 2)
                    if not sh.contains_xy(p, a, b):
                        continue
                    if len(
                        obstacles.query(Point(a, b), predicate="dwithin", distance=0.85)
                    ):
                        continue
                    points.append(
                        ["fir" if seed % 9 == 0 else "grove", a, b, -seed, ""]
                    )
                    planted.add((i, j))
            continue
        for i in range(math.floor(x / 96), math.ceil(u / 96)):
            for j in range(math.floor(z / 96), math.ceil(v / 96)):
                crop = box(i * 96, j * 96, (i + 1) * 96, (j + 1) * 96)
                for q in sh.get_parts(p.intersection(crop)):
                    if q.geom_type != "Polygon" or q.area < 0.1:
                        continue
                    result.append(
                        [
                            kind,
                            vertices(q.exterior),
                            fid,
                            name,
                            [vertices(h) for h in q.interiors],
                        ]
                    )
    return result
