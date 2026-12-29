# Baltupiai comparison record

21 December 2026 · [Source index](FIELDWORK.md) · [Camera positions](references.json) · [Playthrough and benchmark log](../tests/results/baltupiai.log)

## Repeating the checks

After a [full map build](README.md), run the following from the project root using the authoring environment. For a visual check alone the shipped data and the browser setup in the [main README](../README.md#verification-and-authoring) suffice.

```sh
python geodata/check.py
python geodata/terrain.py --check
npm run build
OUT=.tools/balt/check/day DAY=1 sh tests/server-run.sh node tests/baltViews.mjs
OUT=.tools/balt/check/night WIDTH=1440 HEIGHT=810 sh tests/server-run.sh node tests/baltViews.mjs
OUT=.tools/balt/check/top OVERHEAD=1 sh tests/server-run.sh node tests/baltViews.mjs
```

Append camera IDs to limit a run. For example, append `cycle signals` for the two sides of the refuge. The browser test checks WebGPU errors and active section counts. Each comparison with the source is visual. To repeat a view manually, open [the northbound signal view](http://127.0.0.1:1615/?day&balt=-323,417,2,1.65,4,84). The fields are X, Z, grid bearing clockwise from north, eye height, pitch and horizontal field of view. Remove `day&` for winter night. For orthophotos, the tool extracts the source bounds and matches the centre and square extent of the 780 px reference. Compare the road axes and wall bases first. Roof displacement in aerial photography and unknown street-camera lenses preclude a pixel registration claim.

## Geographical layout

The [inverse projection audit](check.py) compared every shipped road and path vertex with its original way from the pinned PBF. It also checked the street and stop names, wire flags, outer walls and inner court rings. All 5,400 ways (455 named records with 99 distinct names), 3,202 footprints and 77 stops matched. Maximum round-trip discrepancies were 7.032 mm across 28,429 road vertices, 7.062 mm across 29,468 building vertices and 6.070 mm at the stops. These measure export rounding only. A mapping error, missing street or recent rebuilding can still be present. The rendered width, smoothed driving line and intersection fills are separate estimates.

Both trips start at the [westbound Didlaukio platform](https://www.openstreetmap.org/node/3349788850) and share 999 m to the split. Along the guidance line the terminal distances are 1,657 m to Mykolas Romeris University and 1,926 m to Kalvarijos. The three relief points on Baltupio are game additions and excluded from the survey counts above. [Simulation tests](../tests/baltRoute.test.ts) check both lines at 25 cm intervals, including door side and clearance at the platforms. Both endings were reached with steering assistance, normal control inputs, walking to and from the six collections, two heat puzzles, both rescues and passengers. The [browser checks](../tests/browser.mjs) cover an actual co-op departure, map, route selection and reconnect. Off-route roads and arbitrary walking paths have not all been traversed.

## Area comparisons

Ground heights below are game samples in metres at the camera, before adding eye height. The last five views have corresponding north-up checks against Vilnius 2024 aerials. The camera IDs index the individual links and headings in [references.json](references.json). Confidence in street details is lower where the aerial is the only clear evidence.

| Camera · ground | Street layout and terrain | Building geometry and appearance | Street detail and remaining differences |
| --- | --- | --- | --- |
| [signals](../screenshots/baltupiai/signals.jpg) · 160.0 | Baltupio rises ahead of the crossing. Parallel carriageway beyond the west verge. | The long slab stands to the right with its red end towards the crossing. | Restored the refuge signal, paved flare and kerbside parking after the pilot. Island profile and low planting are simplified. |
| cycle · 160.2 | The red path bends north past the slab. | Entrances and balcony stacks articulate the long elevation. Individual repairs are unknown. | Added the blue blade sign, trees and path split. The approach uses 2.50 m cycle and 2.25 m footway estimates. The crossing has separate width evidence. |
| slabs · 164.4 | Grassy setback between residential road and blocks. | Five storeys at 51 step up to nine at 49. Enclosed balcony stacks have varied glazing. | Parking row visible along the street. Tree crown spacing differs from the planning photos. |
| [gables](../screenshots/baltupiai/day-gables.jpg) · 163.1 | View back along the east verge. | Blank terracotta end wall, grey joint lines and pale base repairs. | The tree belt is thinner and more regular than in photo 2. |
| [iki](../screenshots/baltupiai/iki.jpg) · 160.0 | Storefront facing the cycle strip across Didlaukio. | Dark louvres, glazing, raised green and yellow sign. Interior shelving and rear elevations inferred. | Rechecked the corner from across the road. Sign size and bus-window viewpoint are estimates. |
| [school](../screenshots/baltupiai/school.jpg) · 156.2 | Approach across the path to Didlaukio 23. | Corrected the entrance to a single-storey projection below three classroom floors. Cream and green frontage. | Added flags, rail, spruce and posts. Reduced entrance light after it obscured the name at night. Wing levels uncertain. |
| tower · 149.0 | The approach falls east towards Kalvarijų. | Didlaukio 17 has red brick, pale loggia bands and a stepped plan. Used 13 floors from the local directory in place of the conflicting 20. | Roof equipment and full silhouette are difficult to judge at street level. |
| jomantas · 170.0 | Wooded bend near the crest with paths to the east. | Park frontage dominates. No individual façade check here. | Added trees inside the woodland boundary. Understorey and hedges are sparse compared with the summer survey. |
| ateities · 161.4 | Descent to the divided road and [viaduct](../screenshots/baltupiai/viaduct.jpg). | Bridge carried above the lower road. Deck thickness and clearance modelled. | Grass verge, lamp alignment and service approach visible. Petrol station fit-out and hedge unverified. |
| [kalvariju](../screenshots/baltupiai/kalvariju.jpg) · 123.5 | Divided approach, median break, turning flare and grass wedge. | Didlaukio 1 follows the later mapped works area w19782728. Older aerials show a built volume. | Junction markings and signal heads modelled. Redevelopment status uncertain. |
| kazlausko · 119.3 | East arm and southern service loop line up with the commercial block. | Stepped Kalvarijų 206 commercial footprint. Tenants and wall finishes uncertain. | Added a yellow hatched box. Parking occupancy is illustrative. |
| cedronas · 130.0 | Curved pond edge and bank path. Flattened the ice and nearby samples to the median shore. | Distant buildings checked in plan only. | Added shoreline trees. Water level, bare banks, footpath finish and ice properties are estimates. |
| eastern · 152.3 | Kalvarijų divides the housing groups. | Detached plots contrast with larger western slabs. Outbuilding heights and roofs largely inferred. | Woodland extent follows mapped cover. Individual yards, planting and fences have weaker evidence. |
| northwest · 175.3 | Angled western wings, parking court and eastern woodland. | The footprint angles and court openings are retained. Materials inferred where street views are absent. | Parking bays follow the mapped lot. Vehicle types and exact parking arrangement vary from the aerial. |

## Confidence by subject

- **Layout** has the strongest evidence along the five main corridors. Centre lines and building rings are reproducible. Median ends, lane offsets and kerbs are approximated.
- **Building geometry** uses verified plan shapes. Storey counts are available for 673 outlines after corrections. The 346 additional height-class estimates and other inferred heights carry less confidence. See [massing](README.md#massing).
- **Architecture** has the best street evidence at the Baltupio blocks, IKI and school. Unseen elevations use repeated architectural modules. Individual windows and renovations remain uncertain.
- **Street objects** combine mapped features with documented placements. Platform locations have stronger evidence than shelter styles, lamp spacing, small signs and bins.
- **Terrain** reproduces the overall climb and descent. The Baltupio path crest is roughly 2.2 m below the maximum in the older survey. See the [independent street check and raster comparison](TERRAIN.md#checks-and-confidence).
- **Winter atmosphere** was checked for visible footing, legible signs, lamp glare, window variation, snow on sheltered and cleared surfaces and wet road response. Lighting, snowfall and window occupancy are artistic choices. The sources do not contain a matching winter night survey.

Street View returned no usable panoramas. The street evidence comes from municipal photographs and architectural records. No resident navigation study has been conducted. The [field notes](FIELDWORK.md) list the blocked viewpoints and alternative sources. No third-party photographs or map imagery are in the district captures.
