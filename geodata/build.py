"""Compile OSM centre lines, structures and street objects into metre coordinates.
Run from the project root. See geodata/README.md for the source and licences.
"""

import argparse, collections, hashlib, json, math, os, re, subprocess
from pathlib import Path
import osmium
import pyproj
import requests
import shapely as sh
from shapely.geometry import LineString, Point, Polygon, box

cache = Path(".tools/balt")
cache.mkdir(parents=True, exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument("--pilot", action="store_true")
args = parser.parse_args()
out = cache / "pilot-data" if args.pilot else Path("public/baltupiai")
out.mkdir(parents=True, exist_ok=True)
source = "https://download.geofabrik.de/europe/lithuania/lithuania-261219.osm.pbf"
digest = "9974160c713c3e8f20fabe497aedf0edd29849604ec1bf9186f9e2e6c68bf6ac"
raw = cache / "lt.osm.pbf"
if not raw.exists():
    with requests.get(source, stream=True, timeout=120) as r:
        r.raise_for_status()
        with raw.open("wb") as f:
            for buf in r.iter_content(2**20):
                f.write(buf)
with raw.open("rb") as f:
    if hashlib.file_digest(f, "sha256").hexdigest() != digest:
        raise ValueError(f"Check the pinned Lithuania extract at {raw}")
local = cache / "vil.osm.pbf"
subprocess.run(
    [
        os.environ.get("OSMIUM", "osmium"),
        "extract",
        "-O",
        "-s",
        "complete_ways",
        "-b",
        "25.24,54.707,25.309,54.75",
        "-o",
        str(local),
        str(raw),
    ],
    check=True,
)
projection = pyproj.Transformer.from_crs(4326, 3346, always_xy=True).transform


def loc(p):
    e, n = projection(p.lon, p.lat)
    return (round(e - 582000, 2), round(6067000 - n, 2))


def flat(points):
    return [round(n, 2) for pt in points for n in pt]


def numeric(d, k, fallback=0):
    m = re.match(r"(\d+(?:[.,]\d+)?)", d.get(k, ""))
    return float(m[1].replace(",", ".")) if m else fallback


def write(p, d):
    p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n")


def ring(r):
    return list(dict.fromkeys(loc(p) for p in r))


bounds = (-680, 45, 95, 775) if args.pilot else (-1270, -1240, 1260, 2250)
extent = box(bounds[0] - 180, bounds[1] - 180, bounds[2] + 180, bounds[3] + 180)
houses = []
roads = []
points = []
areas = []
fences = []
entrances = []
shops = []
rail = []
access = []
# All coordinates are recorded in the source grid before any clipping.
ways = {}
for f in osmium.FileProcessor(str(local)).with_locations().with_areas():
    d = f.tags
    if not len(d):
        continue
    name = d.get("name", "")
    if f.is_node():
        feat = (
            d.get("highway")
            or d.get("natural")
            or d.get("amenity")
            or d.get("barrier")
            or d.get("power")
            or d.get("leisure")
        )
        if feat or "entrance" in d or "shop" in d:
            x, z = loc(f.location)
            if not extent.contains(Point(x, z)):
                continue
            if "entrance" in d:
                entrances.append(Point(x, z))
            if name and (
                d.get("shop") in ("supermarket", "convenience", "mall")
                or feat in ("pharmacy", "school", "kindergarten")
            ):
                shops.append((Point(x, z), name, d.get("shop") or feat))
            if feat in [
                "tree",
                "bench",
                "lift_gate",
                "gate",
                "bollard",
                "bus_stop",
                "traffic_signals",
                "street_lamp",
                "crossing",
                "bicycle_parking",
                "waste_disposal",
                "waste_basket",
                "recycling",
                "parking_entrance",
                "parcel_locker",
                "playground",
                "post_box",
                "tower",
                "substation",
                "stop",
                "give_way",
            ]:
                if feat == "tree" and d.get("leaf_type") == "needleleaved":
                    feat = "spruce"
                if feat == "tree" and -320 < x < -303 and 327 < z < 345:
                    feat = "spruce"
                if feat == "crossing" and d.get("crossing") == "traffic_signals":
                    feat = "signal_crossing"
                points.append([feat, x, z, f.id, name])
                if feat in ("give_way", "stop") and d.get("direction") == "backward":
                    points[-1].append("backward")
                if feat == "bus_stop":
                    if d.get("shelter") == "no":
                        points[-1].append("open")
                    elif d.get("tactile_paving") == "yes":
                        points[-1].append("tactile")
        continue
    if f.is_way():
        kind = d.get("highway", "")
        if not (kind or "power" in d or "barrier" in d or "waterway" in d):
            continue
        if (
            kind in ("construction", "proposed", "raceway", "abandoned", "planned")
            or d.get("area") == "yes"
        ):
            continue
        p = [loc(n) for n in f.nodes if n.location.valid()]
        if len(p) < 2:
            continue
        line = LineString(p)
        if not line.intersects(extent):
            continue
        if kind:
            ways[f.id] = p
            path = kind in (
                "path",
                "footway",
                "steps",
                "cycleway",
                "pedestrian",
                "bridleway",
            )
            oneway = (
                d.get("oneway") in ("yes", "1", "-1")
                or d.get("junction") == "roundabout"
            )
            lanes = int(
                numeric(
                    d,
                    "lanes",
                    1
                    if path or kind in ("track", "service", "living_street") or oneway
                    else 2,
                )
            )
            lanes = max(1, min(lanes, 7))
            w = numeric(d, "width")
            tagged = bool(w)
            if not w:
                w = {
                    "path": 1.32,
                    "pedestrian": 3.5,
                    "steps": 1.9,
                    "cycleway": 2.5,
                    "footway": 1.95,
                    "service": 3.6 if d.get("service") == "driveway" else 4.65,
                    "track": 3.2,
                    "living_street": 4.7,
                }.get(
                    kind,
                    3.35 * lanes
                    if kind in ("trunk", "primary", "secondary")
                    else 3.15 * lanes,
                )
            if kind == "footway" and d.get("bicycle") == "designated":
                kind = "shared"
                w = max(3, w)
            w = min(27, max(0.6, w))
            roads.append(
                [
                    f.id,
                    kind,
                    name,
                    flat(p),
                    round(w, 2),
                    lanes,
                    int(oneway),
                    int(d.get("trolley_wire") == "yes"),
                    int(tagged),
                    int(d.get("bridge", "no") != "no")
                    - int(d.get("tunnel", "no") != "no"),
                    d.get("footway", ""),
                ]
            )
        elif (
            d.get("barrier")
            in (
                "fence",
                "retaining_wall",
                "wall",
                "hedge",
                "guard_rail",
                "handrail",
                "city_wall",
            )
            or d.get("power") in ("line", "minor_line")
            or d.get("waterway") in ("river", "stream", "ditch")
        ):
            fences.append(
                [
                    d.get("barrier") or d.get("power") or d.get("waterway"),
                    flat(p),
                    f.id,
                    numeric(d, "height"),
                ]
            )
        continue
    if not f.is_area():
        continue
    bid = d.get("building")
    area = d.get("natural") or d.get("landuse") or d.get("leisure") or d.get("amenity")
    if (
        bid in ("no", "roof", "bridge", "carport", "ruins", "construction")
        or d.get("location") == "underground"
    ):
        continue
    if area == "construction" and f.from_way() and f.orig_id() == 19782728:
        area = "works"
    if not bid and area not in (
        "works",
        "wood",
        "forest",
        "water",
        "parking",
        "playground",
        "pitch",
        "grass",
        "scrub",
        "meadow",
        "garden",
        "park",
        "allotments",
        "school",
        "kindergarten",
    ):
        continue
    for shell in f.outer_rings():
        pts = ring(shell)
        if len(pts) < 3:
            continue
        holes = [r for r in (ring(h) for h in f.inner_rings(shell)) if len(r) > 2]
        poly = Polygon(pts, holes)
        if not poly.intersects(extent) or poly.area < 2:
            continue
        fid = ("w" if f.from_way() else "r") + str(f.orig_id())
        if bid:
            label = (
                d.get("addr:street", "") + " " + d.get("addr:housenumber", "")
            ).strip()
            kind = (
                bid
                if bid != "yes"
                else d.get("amenity")
                or d.get("shop")
                or ("service" if "power" in d else bid)
            )
            floors = int(numeric(d, "building:levels"))
            # Field checks, see FIELDWORK.md and ARCHITECTURE.md.
            if label == "Didlaukio g. 17":
                floors = 13
            if label == "Didlaukio g. 23":
                floors = 3
            if kind == "yes" and floors >= 4:
                kind = "apartments"
            h = dict(
                id=fid,
                ring=flat(pts),
                kind=kind,
                name=name,
                address=label,
                levels=floors,
                height=numeric(d, "height"),
                year=int(numeric(d, "start_date")),
                material=d.get("building:material", ""),
                color=d.get("building:colour", ""),
                roof=d.get("roof:shape", ""),
            )
            if holes:
                h["holes"] = [flat(r) for r in holes]
            houses.append(h)
        else:
            areas.append([area, flat(pts), fid, name, [flat(r) for r in holes]])


def pairs(a):
    return list(zip(a[::2], a[1::2]))


def polygon(h):
    return Polygon(pairs(h["ring"]), [pairs(v) for v in h.get("holes", [])]).buffer(0)


polys = [polygon(h) for h in houses]
tree = sh.STRtree(polys)
for pt in entrances:
    i = tree.nearest(pt)
    if polys[i].distance(pt) < 0.5:
        houses[i].setdefault("entrances", []).extend(flat(pt.coords))
for pt, name, k in shops:
    i = tree.nearest(pt)
    if polys[i].distance(pt) < 2 and k != "pharmacy":
        h = houses[i]
        h["name"] = h["name"] or name
        if h["kind"] in ("yes", "retail", "commercial"):
            h["kind"] = k
# Derived queue of parked cars. Candidate bays stay inside surveyed surface parking.
# Reject a bay if it occupies an aisle, footpath, tree, building or another bay.
drives = [LineString(pairs(d[3])).buffer(d[4] / 2 + 0.2, quad_segs=2) for d in roads]
obstacles = sh.STRtree(
    polys
    + drives
    + [
        Point(x, z).buffer(0.35, quad_segs=2)
        for k, x, z, *_ in points
        if k in ("tree", "spruce", "street_lamp", "bench", "parking_entrance")
    ]
)
cars = []
blocks = {}
for k, ring0, fid, _, holes in areas:
    if k != "parking":
        continue
    p = Polygon(pairs(ring0), [pairs(h) for h in holes]).buffer(0)
    if p.area < 11 or p.area > 30000:
        continue
    r = list(p.minimum_rotated_rectangle.exterior.coords)
    if len(r) < 4:
        continue
    if math.dist(r[0], r[1]) < math.dist(r[1], r[2]):
        r = r[1:] + [r[1]]
    a, b, c = r[:3]
    w, h = math.dist(a, b), math.dist(b, c)
    if h < 2.1:
        continue
    ux, uz = (b[0] - a[0]) / w, (b[1] - a[1]) / w
    vx, vz = (c[0] - b[0]) / h, (c[1] - b[1]) / h
    parallel = h < 4.6
    cols = max(1, int(w / (5.3 if parallel else 2.64)))
    rows = max(1, int(h / (2.65 if parallel else 5.2)))
    pad = p.buffer(0.24)
    for i in range(cols):
        for j in range(rows):
            seed = int(fid[1:]) + i * 103 + j * 53
            if seed % 10 in (0, 3, 7):
                continue
            x = a[0] + ux * w * (i + 0.5) / cols + vx * h * (j + 0.5) / rows
            z = a[1] + uz * w * (i + 0.5) / cols + vz * h * (j + 0.5) / rows
            cell = (math.floor(x / 6), math.floor(z / 6))
            along, across = (2.3, 1) if parallel else (1, 2.3)
            bay = Polygon(
                [
                    (
                        x + u * along * ux + v * across * vx,
                        z + u * along * uz + v * across * vz,
                    )
                    for u, v in ((1, 1), (1, -1), (-1, -1), (-1, 1))
                ]
            )
            if not pad.contains(bay) or len(
                obstacles.query(bay, predicate="intersects")
            ):
                continue
            if any(
                bay.intersects(c)
                for dx in (-1, 0, 1)
                for dz in (-1, 0, 1)
                for c in blocks.get((cell[0] + dx, cell[1] + dz), [])
            ):
                continue
            blocks.setdefault(cell, []).append(bay)
            yaw = math.atan2(ux, uz) if parallel else math.atan2(vx, vz)
            cars.append(
                [
                    round(x, 2),
                    round(z, 2),
                    round(yaw + math.pi * (seed % 2), 4),
                    seed % 97,
                ]
            )
# Where point mapping is sparse, model alternating luminaires along the
# surveyed kerb. Keep these positions explicitly distinct from recorded ones.
lamps = [Point(x, z) for k, x, z, *_ in points if k == "street_lamp"]
lights = {}
for pt in lamps:
    lights.setdefault((int(pt.x // 30), int(pt.y // 30)), []).append(pt)
for id, k, n, path, w, lanes, oneway, wire, *_ in roads:
    if k not in (
        "primary",
        "secondary",
        "trunk",
        "residential",
        "tertiary",
        "unclassified",
    ):
        continue
    line = LineString(pairs(path))
    for j in range(13, round(line.length), 31 if k != "residential" else 36):
        a, b = line.interpolate(j - 1), line.interpolate(j + 1)
        dx, dz = b.x - a.x, b.y - a.y
        t = line.interpolate(j)
        for side in [1] if oneway else [1, -1] if (j // 31) % 2 else [-1, 1]:
            # Allow for bus rear overhang on the curved, divided west leg.
            if id == 328156912 and j in (13, 230):
                continue
            r = (
                side
                * (w * 0.5 + (2.1 if id == 328156912 else 0.92))
                / (a.distance(b) or 1)
            )
            p = Point(t.x - r * dz, t.y + r * dx)
            if not extent.contains(p):
                continue
            if id == 4926514 and -358 < p.x < -321 and 315 < p.y < 387:
                continue
            u, v = int(p.x // 30), int(p.y // 30)
            if any(
                pt.distance(p) < 23
                for i in (-1, 0, 1)
                for h in (-1, 0, 1)
                for pt in lights.get((u + i, v + h), ())
            ):
                continue
            if len(obstacles.query(p, predicate="intersects")):
                continue
            lights.setdefault((u, v), []).append(p)
            points.append(["model_lamp", round(p.x, 2), round(p.y, 2), id, n])
            break
from context import infill

areas = infill(areas, points, extent, obstacles)
from junction import detail

detail(roads, points, areas, cars)
from block_heights import infer

infer(houses, polys)
product = dict(
    bounds=bounds,
    ways=roads,
    houses=houses,
    points=points,
    areas=areas,
    linear=fences,
    cars=cars,
)
write(out / "map.json", product)
print({k: len(v) for k, v in product.items()})
print(
    collections.Counter(r[1] for r in roads), collections.Counter(r[0] for r in points)
)
