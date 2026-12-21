"""Audit the shipped centre lines, buildings and platforms against build.py's PBF.

Uses an inverse projection and original lon/lat vertices, independent of the
compiler's forward transform and flattened geometry. Run from the repo root.
"""

import json
from collections import Counter, defaultdict
from pathlib import Path

import osmium
from pyproj import Geod, Transformer

data = json.loads(Path("public/baltupiai/map.json").read_text())
extract = Path(".tools/balt/vil.osm.pbf")
inverse = Transformer.from_crs(3346, 4326, always_xy=True)
earth = Geod(ellps="WGS84")
ways = {w[0]: w for w in data["ways"]}
if len(ways) != len(data["ways"]):
    raise ValueError("Duplicate road ID")
platforms = {m[3]: m for m in data["points"] if m[0] == "bus_stop"}
shells = defaultdict(list)
for h in data["houses"]:
    shells[h["id"]].append([h["ring"], *h.get("holes", [])])
worst = Counter()
vertices = Counter()


def check(kind, fid, line, source):
    coords = [(v.lon, v.lat) for v in source]
    if len(line) != 2 * len(coords):
        raise ValueError(f"{fid} has a different number of vertices")
    for x, z, (lon, lat) in zip(line[::2], line[1::2], coords):
        dx, dz = inverse.transform(x + 582000, 6067000 - z)
        distance = earth.inv(lon, lat, dx, dz)[2]
        if not 0 <= distance < 0.008:
            raise ValueError(f"{fid} at {lon}, {lat} moved {distance} metres")
        worst[kind] = max(worst[kind], distance)
        vertices[kind] += 1


def unique(ring):
    # OSM repeats the closing node, and some rings touch at a shared node.
    return list({n.ref: n for n in ring}.values())


for obj in osmium.FileProcessor(str(extract)).with_locations().with_areas():
    if obj.is_way() and obj.id in ways:
        road = ways.pop(obj.id)
        if road[2] != obj.tags.get("name", "") or not obj.tags.get("highway"):
            raise ValueError(f"Street mismatch at w{obj.id}")
        if road[7] != int(obj.tags.get("trolley_wire") == "yes"):
            raise ValueError(f"Wire mismatch at w{obj.id}")
        check("road/path", obj.id, road[3], obj.nodes)
    elif obj.is_node() and obj.id in platforms:
        marker = platforms.pop(obj.id)
        if obj.tags.get("highway") != "bus_stop" or marker[4] != obj.tags.get("name", ""):
            raise ValueError(f"Platform mismatch at n{obj.id}")
        check("stop", obj.id, marker[1:3], [obj.location])
    elif obj.is_area():
        key = ("w" if obj.from_way() else "r") + str(obj.orig_id())
        if key not in shells:
            continue
        for outer in obj.outer_rings():
            rings = [unique(outer), *(unique(r) for r in obj.inner_rings(outer))]
            # Only some outer shells of a multipolygon may be in the crop.
            for house in shells[key]:
                if len(house[0]) != 2 * len(rings[0]):
                    continue
                x, z = house[0][:2]
                lon, lat = inverse.transform(x + 582000, 6067000 - z)
                start = rings[0][0]
                if earth.inv(start.lon, start.lat, lon, lat)[2] > 0.008:
                    continue
                for line, ring in zip(house, rings, strict=True):
                    check("building", key, line, ring)
                shells[key].remove(house)
                break
        if not shells[key]:
            del shells[key]

if ways or platforms or shells:
    raise ValueError(f"Unmatched IDs {list(ways)[:5]} {list(platforms)[:5]} {list(shells)[:5]}")
for group in sorted(vertices):
    print(f"{group} {vertices[group]} vertices, max round-trip error {worst[group]*1000:.3f} mm")
print("Checked road and platform names, wire flags, outer walls and courtyards")
