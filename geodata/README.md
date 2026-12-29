# Baltupiai world survey

The game uses a continuous metre grid in Vilnius. It ships the compiled district so development, hosting and play require no map service, API key, Python or Blender. See the [audit and pilot](PLAN.md), [camera database](references.json), [field notes](FIELDWORK.md), [terrain](TERRAIN.md), [architecture](ARCHITECTURE.md) and [validation record](VALIDATION.md).

## Extent and datum

Project WGS84 longitude and latitude to LKS-94 / Lithuania TM (EPSG:3346), using easting and northing order. Subtract 582000 from easting for X and subtract northing from 6067000 for Z. Y is elevation in metres. North is −Z and the vehicle faces local −Z. The playable rectangle is X −1270…1260 and Z −1240…2250, 2.53 by 3.49 km. The map query adds a 180 m context margin. Source ways intersecting this extent retain their full coordinates. Crossing a world edge stops movement.

[Visuotinė lietuvių enciklopedija](https://www.vle.lt/straipsnis/baltupiai/) places Baltupiai by Jeruzalė, Šeškinė and Fabijoniškės. The [municipal seniūnaitijos layer](https://opencity.idvilnius.lt/gis/rest/services/Miesto_valdymas/Seniunijos_public/MapServer/2) separates several local areas in Verkiai. The city polygon named Baltupių (112) measures about 0.617 km² and spans roughly X −346…740, Z 398…1260. Jamonto (111) extends north to about Z −741. Gerviškių (113) extends south to about Z 2206. The game includes the entire Baltupių administrative polygon, adjoining residential streets, the northbound approach, the Ateities junction and approaches to both termini. The play boundary is a crop and makes no claim to define the colloquial neighbourhood boundary.

## How to reproduce it

From the repository root, install the **osmium-tool** executable on the authoring machine. The Python osmium package is also required. The recorded environment used Python 3.14 and the versions in [requirements.txt](requirements.txt).

```sh
python3 -m venv .tools/balt/venv
. .tools/balt/venv/bin/activate
python -m pip install -r geodata/requirements.txt
python geodata/terrain.py --check
python geodata/build.py --pilot
python geodata/build.py
python geodata/check.py
npm run build
npm test
```

Set `OSMIUM=/absolute/path/to/osmium` if needed. Use `python geodata/terrain.py` to replace the shipped terrain. The pilot command writes a small diagnostic extract for the Didlaukio / Baltupio crossing in `.tools/balt/pilot-data/`. Only the full product contains both complete routes. Keep several GB of RAM available during national extraction. Run browser benchmarks separately.

The compiler downloads [Geofabrik's Lithuania extract](https://download.geofabrik.de/europe/lithuania.html) dated 19 December 2026 into `.tools/balt/lt.osm.pbf`. The specific URL and SHA-256 are in [build.py](build.py). Dated extracts can expire. Preserve the matching file to rebuild offline. Do the same for the height class raster `.tools/balt/raw.tif` and the [elevation responses](TERRAIN.md). If a source changes, review the data, signed way IDs, platforms, collision tests and comparison cameras before changing the pins. Vite precompresses the two JSON files in dist. The production server negotiates Brotli, with a plain JSON fallback.

## Geometry and confidence

The December build contains 5,400 road and path ways, 3,202 above-ground building outlines, 1,204 area records after clipping, 402 linear features, 39,933 point records including inferred vegetation, and 6,750 candidate parked cars. These counts include the margins. They are counts of game records, not a census. The files retain OSM IDs. Prefixes w and r denote ways and relations, and positive node IDs are used for surveyed point features. Generated features carry kinds such as `model_lamp`, `grove`, `fir`, `willow` and `play_equipment`. Their identifiers can refer to their parent feature or to a local negative ID. The [pilot corrections](junction.py) are listed separately.

| Street | Named ways in the crop | Example source | Use |
| --- | ---: | --- | --- |
| Kalvarijų g. | 57 | [5720052](https://www.openstreetmap.org/way/5720052) | Northbound service, divided carriageways and eastern connections |
| J. Kazlausko g. | 3 | [1137214054](https://www.openstreetmap.org/way/1137214054) | West arm at the lower commercial block |
| Didlaukio g. | 9 | [151276966](https://www.openstreetmap.org/way/151276966) | Departure on the hill above the school, west towards IKI |
| Baltupio g. | 11 | [4926514](https://www.openstreetmap.org/way/4926514) | North along the slabs and Jamonto park |
| Ateities g. | 21 | [328156912](https://www.openstreetmap.org/way/328156912) | Turn west to MRU or east to Kalvarijos |

Each road tuple stores ID, highway kind, name, X/Z polyline, width, lanes, one-way flag, trolley wire flag, presence of a width tag, bridge/tunnel flag and footway subtype. Only 42 ways carry an explicit width tag. Widths otherwise use the lane count or a highway-type estimate. Local overrides account for cycle lanes and footways at the pilot. The [route compiler](../shared/baltRoute.ts) follows signed way IDs and selects right-side platforms. Lane offsets, smoothing and turn clearance are models. The mesh approximates kerbs and approaches. Contact wire pairs are drawn only on the 33 ways tagged for them. Suspension, switches and supports are simplified. Route 2, the auxiliary drive, emergency stops and night service are fictional.

The [city stop service](https://opencity.idvilnius.lt/gis/rest/services/Transportas/Transportas_public/MapServer/7) provided a comparison for 77 OSM bus stop points. A matching name within 25 m confirmed 55 sheltered and one unsheltered stop. For Ozo žiedas node 13541751118, city and OSM shelter records disagree. The game follows OSM. Six explicitly open stops have signs alone. Five untagged platforms assume shelters. Ochre strips appear at the 14 stops with positive tactile paving tags. Shelter style, lighting and exact stopping offsets are estimates.

### Massing

673 outlines have floor counts after reference corrections. Didlaukio 17 uses 13 floors, and 23 has three classroom levels and a single-storey entrance. 194 footprints have matched entrances. Only four have building material metadata. The [municipal building records](https://opencity.idvilnius.lt/gis/rest/services/Pastatai/Pastatu_administravimas/MapServer/1) corroborate 1978 at Baltupio 49, 51 and 57, 1981 at Didlaukio 9 and 1982 at 17. These were visual cross-checks. The [public register release](https://data.gov.lt/datasets/1812/) did not supply a reliable address join in the reviewed data.

[Urban Atlas Building Block Height 2012](https://land.copernicus.eu/en/products/urban-atlas/building-height-2012) provides another check on massing. [block_heights.py](block_heights.py) requests a 300 × 400 nearest-neighbour export over E580500…583500, N6064500…6068500 and verifies the pixel grid and values. The exported classes cannot be read as metres or floors. Comparing cell classes with local tagged outlines gave a rough progression from class 3 for single-storey stock to class 6 around five floors and higher classes for towers. For 346 untagged structures, the compiler takes the nearest observed class at the 80th percentile of interior cells, then applies a conservative lookup and area caps. It requires two valid cells, at least 180 m², and excludes known newer buildings and structures with levels or height. Results use `estimatedLevels` separately. Nearby structures, building changes since 2012 and the 10 m pixels can all bias these estimates. Remaining outlines use their footprint, function and architectural family.

### Modelling details

The [context pass](context.py) restricts woodland stems to mapped cover and the pond planting to its surveyed shore. Play equipment uses the interior of mapped playgrounds. Parked cars use bays fitted in surface parking with exclusions for aisles, buildings and other obstacles. The pilot also has a kerbside parking row. 42 streetlights come from individual nodes. Another 1,762 follow kerbs with spacing and intersection exclusions. Lamp colour, trees within woods, vehicle occupancy, signs, street furniture, window lighting, snow clearance and footprints are visual estimates.

The source DEM is unchanged on disk. At runtime the pond and neighbouring grid samples use the median bank elevation of 130 m. The Geležinio Vilko and Ozo decks use estimated 6.84 m clearance profiles above terrain, with the lower roads kept separately traversable. These values have no engineering use.

## Blender and rights

[build_balt.py](../blender_scripts/build_balt.py) models the compartment seams, screen and label strip of the parcel locker, glass, paper and plastic recycling containers and a bent-tube bicycle stand. It uses [the shared Blender helpers](../blender_scripts/common.py). The Draco pack is under 30 KiB. Rebuild only this pack with the first command below. The second rebuilds all world packs. The third rebuilds the vehicle and its baked shadow. See the [vehicle inspection steps](../README.md#verification-and-authoring).

```sh
blender -b -t 2 --python-exit-code 1 -P blender_scripts/build_balt.py
BLENDER=/path/to/blender sh blender_scripts/build_world.sh
BLENDER=/path/to/blender sh assets/build.sh
```

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The compiled map database is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Contains modified Copernicus Land Monitoring Service information 2012, European Environment Agency. See the [data policy](https://land.copernicus.eu/en/data-policy). Terrain adapted from Lithuanian SSVA / NŽT under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the [shipped notice](../public/baltupiai/NOTICE.txt) with the data. The [photo index](FIELDWORK.md) links to third-party material for manual comparison only.
