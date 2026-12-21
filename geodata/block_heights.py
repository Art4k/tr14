"""Estimate untagged massing from Urban Atlas class codes, never use as survey levels."""

from pathlib import Path
import hashlib
import numpy as np
import rasterio
import requests
import shapely as sh


def layer():
    cache = Path(".tools/balt/raw.tif")
    if not cache.exists():
        r = requests.get(
            "https://copernicus.discomap.eea.europa.eu/arcgis/rest/services/UrbanAtlas/UA_BuildingHeights_2012_10m/ImageServer/exportImage",
            params=dict(
                bbox="580500,6064500,583500,6068500",
                bboxSR=3346,
                imageSR=3346,
                size="300,400",
                format="tiff",
                pixelType="F32",
                interpolation="RSP_NearestNeighbor",
                renderingRule='{"rasterFunction":"None"}',
                f="image",
            ),
            timeout=90,
        )
        r.raise_for_status()
        cache.write_bytes(r.content)
    with rasterio.open(cache) as tile:
        data = tile.read(1).astype("<u2")
        if (
            tile.shape != (400, 300)
            or tile.transform.to_gdal() != (580500, 10, 0, 6068500, 0, -10)
            or hashlib.sha256(data.tobytes()).hexdigest()
            != "208fa957ae1d8308b3de89a2d4705c1b1d297aa0aaeb052be88159b89cad610a"
        ):
            raise ValueError(
                "Check the Urban Atlas raster against the reference before rebuilding."
            )
    return data


def infer(houses, polys):
    data = layer()
    added = 0
    for h, p in zip(houses, polys):
        if (
            h["levels"]
            or h["height"]
            or h["year"] > 2012
            or h["kind"] not in ("yes", "apartments")
            or p.area < 180
        ):
            continue
        x, z, u, v = p.bounds
        j, i = np.mgrid[
            max(0, int((z + 1495) // 10)) : min(400, int((v + 1495) // 10) + 1),
            max(0, int((x + 1495) // 10)) : min(300, int((u + 1495) // 10) + 1),
        ]
        mask = sh.contains_xy(p, i * 10 - 1495, j * 10 - 1495)
        cells = data[j[mask], i[mask]]
        cells = cells[(cells > 0) & (cells <= 8)]
        if len(cells) < 2:
            continue
        # The upper quintile is less sensitive to lower wings and edge pixels.
        # Calibrated against the locally tagged low, mid and high-rise stock.
        code = int(np.percentile(cells, 80, method="nearest"))
        estimate = [0, 1, 1, 1, 2, 3, 5, 6, 9][code]
        if p.area < 300 and np.count_nonzero(cells >= 7) < 3:
            estimate = min(2 if p.area < 200 else 3, estimate)
        if p.area > 2400 and code < 7:
            estimate = min(3, estimate)
        h["estimatedLevels"] = estimate
        added += 1
    print("Urban Atlas massing estimates", added)
