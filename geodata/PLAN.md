# Baltupiai reconstruction record

Restore point `before-baltupiai-20261220` at `2eab077`. Source reference checksums are kept locally outside the web root. No public game instance is needed to run the acceptance checks.

## Project audit

The current alpha is a Vite desktop browser client using Three.js r187 with a PCF directional shadow, local point lights, screen-space bloom, ACES, instanced scenery and DRACO / meshopt assets. The cameras, mirror passes and weather run in scene.ts, play.ts and winter.ts. UI is bilingual HTML above WebGL. Shared game logic advances at 30 Hz under server/main.ts. Browser prediction shares movement and vehicle equations. Room tokens, reconnect, chat and optional WebRTC must keep their current trust boundary. The original line functions, terrain profile and collision boxes are tied to a single longitudinal axis. They cannot represent east-west streets, a junction graph or free walks in the district. Existing Blender vehicles, foliage, street furniture, worker rig, onboard systems, survival rules, icon pack, lighting, procedural materials and snow shaders can be reused.

## Sequence and gates

1. Anchor a metric LKS-94 scene, compare the municipal neighbourhoods with the gazetteer and check the five named corridors in a pinned OpenStreetMap extract. Keep administrative boundaries, colloquial use and the rendering extent distinct.
2. Build the first block at the Baltupio / Didlaukio crossing around E581683 N6066599. Compare with the municipal site survey. Check footprint scale, elevations, curb alignment, housing, light, snow, signage and browser frame cost before expanding.
3. Build the surrounding district from the same spatial data and renderer. Use the same coordinates on the server for building, obstacle and surface contacts. Preserve the legacy circuit for prior sessions. The default trip must use actual streets, supports and stops. Keep fictional mission objectives separate from surveyed geography. Never add unsupported overhead wire alignments.
4. Verify the district on foot and in 1615, including crew, steering, shelters, mail, navigation, reconnect and the original trip. Sample street cameras and document differences for each reference area. Run asset rebuild, inspection, simulation, independent-client, network, browser and graphics checks. Leave the normal CLI port free.

## Pilot checkpoint

At the second restore tag `before-baltupiai-career-20261220` (2ac314b), the new payphone, passenger and career systems are in scope. The 775 × 730 m pilot plus margins has 225 buildings, 599 road and path ways, 565 parked vehicles and the official height grid. Compared six in-engine eye-level views against references.json and municipal survey photos 1, 4 and 5, plus the 2024 ortho. The slab end, corner commercial louvres and school identify the right blocks. The first run missed the western refuge signal, cycle link, parallel parked row and conifer cluster. Corrected these, the paved junction mouth, sign, school and tower levels, cut lamp halo and repeated the same six shots. The cycle turn and signal are now visible with the slab on the right, with the asphalt crossing in the foreground. The snowy open median and coarse edges still need refinement. Camera poses are estimates. Window-level matches remain uncertain.

Two short 960 × 540 High runs on Intel HD 630 varied sharply. First run 12 frames per camera, 41–54 fps. Revised run 20 frames per camera, 8.7–12.5 fps, including a change from 200k to 319k triangles at the signals. Do not extrapolate these short diagnostic samples to play. Use longer Low and driving runs for acceptance. Expand the map and test the full stream now that the comparison works.

## District release

The [district comparison](VALIDATION.md), [performance measurements](../PERFORMANCE.md) and [progress log](../PROGRESS.md) record the expansion, later corrections and playthroughs. The two local restore tags remain available. The career-compatible revision is the parent of the district release.
