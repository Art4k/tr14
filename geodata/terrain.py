"""Rebuild Baltupiai's ground grid from Lithuania's INSPIRE elevation service.

Run from the repository root. See TERRAIN.md for attribution and limits.
"""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates


CACHE = Path(".tools/balt/relief")
OUTPUT = Path("public/baltupiai/height.json")
WFS = "https://www.inspire-geoportal.lt/geoserver/el/wfs"
BBOX = 579700, 6063800, 584500, 6069200
ORIGIN_E, ORIGIN_N = 582000, 6067000
X_MIN, Z_MIN, X_MAX, Z_MAX = -1900, -1800, 2100, 2800
STEP, PAD = 8, 20  # metres per sample, extra samples for filtering
# WFS timestamps vary between requests. Pin only the numeric inputs.
SAMPLE_SHA256 = "74e3b5fc46c0d3b9eec067265a9e98230d96eb90de63c2507f0356606149b21f"


def features(layer, filename, refresh):
    cache = CACHE / filename
    if refresh or not cache.exists():
        bbox = ",".join(map(str, BBOX))
        url = (
            f"{WFS}?service=WFS&version=2.0.0&request=GetFeature"
            f"&typeNames=el:EL.{layer}&srsName=EPSG:3346"
            f"&bbox={bbox},EPSG:3346&outputFormat=application%2Fjson"
        )
        with urlopen(url, timeout=90) as response:
            data = response.read()
    else:
        data = cache.read_bytes()
    response = json.loads(data)
    if response["crs"]["properties"]["name"] != "urn:ogc:def:crs:EPSG::3346":
        raise ValueError(f"{layer} has an unexpected coordinate system")
    if not (
        len(response["features"])
        == response["numberReturned"]
        == response["numberMatched"]
    ):
        raise ValueError(f"Incomplete WFS response for {layer}")
    if refresh or not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(data)
    return response["features"]


def samples(refresh):
    west, south, east, north = BBOX
    lines = []
    for feature in features("ContourLine", "contours.json", refresh):
        # WFS returns complete intersecting lines, sometimes many km long.
        xy = np.asarray(feature["geometry"]["coordinates"])[:, :2]
        e, n = xy.T
        inside = xy[(west < e) & (e < east) & (south < n) & (n < north)]
        height = feature["properties"]["propertyvalue"]
        lines.append(np.column_stack((inside, np.full(len(inside), height))))
    contours = np.unique(np.concatenate(lines), axis=0)

    # Elevation is an attribute. The geometry's third coordinate can be zero.
    points = features("SpotElevation", "spots.json", refresh)
    spots = []
    for feature in sorted(points, key=lambda f: f["properties"]["ogc_fid"]):
        height = feature["properties"]["propertyvalue"]
        if height > 0:
            spots.append([*feature["geometry"]["coordinates"][:2], height])
    controls = np.vstack((contours, spots)).astype("<f8")
    digest = hashlib.sha256(controls.tobytes()).hexdigest()
    if digest != SAMPLE_SHA256:
        raise ValueError(
            f"Elevation data changed ({digest}). Review source updates before rebuilding."
        )
    print(f"{len(contours)} contour vertices and {len(spots)} spot heights")
    return controls


def terrain(controls):
    margin = PAD * STEP
    z, x = np.mgrid[
        Z_MIN - margin : Z_MAX + margin + 1 : STEP,
        X_MIN - margin : X_MAX + margin + 1 : STEP,
    ]
    surface = LinearNDInterpolator(controls[:, :2], controls[:, 2])
    heights = surface(ORIGIN_E + x, ORIGIN_N - z)
    if not np.isfinite(heights).all():
        raise ValueError("Elevation samples do not enclose the padded world")
    smooth = gaussian_filter(heights, sigma=1.15)[PAD:-PAD, PAD:-PAD]
    return np.rint(smooth * 100).astype(int)


def report(cm, controls):
    e, n, y = controls.T
    row = (ORIGIN_N - n - Z_MIN) / STEP
    col = (e - ORIGIN_E - X_MIN) / STEP
    h, w = cm.shape
    inside = (0 <= row) & (row <= h - 1) & (0 <= col) & (col <= w - 1)
    sampled = map_coordinates(cm / 100, [row[inside], col[inside]], order=1)
    median, p95 = np.quantile(abs(sampled - y[inside]), [0.5, 0.95])
    print(f"{w} × {h}, {cm.min() / 100:.2f} to {cm.max() / 100:.2f} m")
    print(
        f"Absolute residuals at {len(sampled)} controls, median {median:.2f} m, p95 {p95:.2f} m"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--refresh", action="store_true", help="Download both WFS layers again"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Compare with the shipped grid without writing it",
    )
    args = parser.parse_args()
    controls = samples(args.refresh)
    cm = terrain(controls)
    report(cm, controls)
    h, w = cm.shape
    payload = dict(x=X_MIN, z=Z_MIN, w=w, h=h, step=STEP, cm=cm.ravel().tolist())
    encoded = (json.dumps(payload, separators=(",", ":")) + "\n").encode()
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != encoded:
            raise SystemExit(f"{OUTPUT} missing or different")
        print(f"{OUTPUT} verified")
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        temporary = OUTPUT.with_suffix(".tmp")
        temporary.write_bytes(encoded)
        temporary.replace(OUTPUT)
        print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    main()
