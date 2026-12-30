# Performance

## 2026-12-30 · Bulb lighting and worn stairwell surfaces

Compared with `fa45fd7`, mean screenshot brightness fell on every landing in both time settings. Across the 18 paired landing views it fell 79.5% by day and 66.2% by night. The separate view looking up towards flat 7 fell from 60.7 to 23.0 at night. These readings use 8-bit sRGB luma and the paired method below, in Brave WebGPU on Intel Gen 9 at Medium and 870 × 580. Exposure and post-processing can change the displayed result.

Each interior now uses two shadowed spotlights and the optional player flashlight. The shader estimates reflected light locally. The two 1024² shadow slots are reused. The stairwell module is 8.51 kB gzip. The 2048 × 3072 colour and packed normal/roughness WebPs are 2,427,350 and 5,504,398 bytes. Repeating the bake with the same source archives reproduced both files byte for byte.

Each storey remains one indexed batch of 2,908–8,902 triangles including the small props. Cached index and attribute arrays for all nine floors total 5,648,060 bytes in the west core and 5,703,280 in the east. Leaving the entrance area releases them. Only one core is cached at a time. The two-client Low browser check completed in 84 seconds, with a combined systemd service memory peak of 5.5 GiB and 659 MiB of swap.

## 2026-12-30 · Entrance wear and landing light levels

Compared the previous build (`2fcca25`) and the retuned stairwells from the same 18 landing cameras, with both time settings, in Brave WebGPU on Intel Gen 9. On Medium at 870 × 580, mean image brightness decreased on every landing. The average change across those cameras was −40% in daylight and −32% at night. The measurement uses each screenshot’s mean sRGB luma (0.2126 R + 0.7152 G + 0.0722 B), then averages the paired ratios. These describe displayed brightness at the chosen viewpoints. They are unrelated to physical lux.

The 2048 × 3072 colour and normal/roughness sheets are now 1,679,986 and 5,203,408 bytes. The six separate painted strips fit the same atlas slot and the same vertex and index counts. The lighting adjustment reuses the existing environment map and shadow slots. The independent Low client test took 126 seconds and peaked at 5.6 GiB of system memory and 497 MiB of swap while Blender was also running.

## 2026-12-30 · Walkable Didlaukio g. 27 stairwells

The district loads 1,672,068 bytes of sRGB colour and 5,164,320 bytes of linear normal and roughness data. The two 2048 × 3072 textures occupy about 64 MiB if uploaded as RGBA8 with full mip chains. The district-only stairwell module is 7.64 kB gzip in the production build. Classic loads neither sheet.

Each storey is a single indexed mesh of 2,240–7,090 triangles. A visit can cache all nine storeys of one core, 4,201,780 bytes west or 4,232,360 bytes east in index and attribute arrays. Leaving the entrance area releases the geometries. The camera normally sees two to four batches. Dust uses one instanced draw. Two spotlights reuse static 1024² shadow maps, with separate movable window and bounce lights.

The comparison below uses the same stairs before and after hiding exterior chunks when the upper floors completely block the view. The courtyard stays loaded. Brave WebGPU on Intel Gen 9 captured 20 daylight cameras at Medium, 1350 × 900, and 12 night cameras at Ultra, 1218 × 812. Counts include auxiliary passes and vary with the frames on which shadows update.

| Camera | Draw calls before → after | Triangles before → after |
|---|---:|---:|
| [Third floor, day](screenshots/didlaukio27/landing.jpg) | 107 → 20 | 440,718 → 19,060 |
| [Third floor, night](screenshots/didlaukio27/return.jpg) | 325 → 35 | 1,551,220 → 19,075 |
| [Ninth floor, day](screenshots/didlaukio27/flats-9.jpg) | 110 → 19 | 421,402 → 11,250 |
| [Upper guard, night](screenshots/didlaukio27/top-return-night.jpg) | 315 → 34 | 1,491,729 → 11,265 |
| [West entrance, day](screenshots/didlaukio27/entrance.jpg) | 100 → 100 | 428,973 → 428,973 |

The 20 daylight capture pairs differed by at most 0.04 per channel on average after resizing to 340 pixels wide, on a 0–255 scale. Moving dust, nighttime grain and lighting history differ between captures. The three timed frames per position serve as rendering checks. Ultra remained slow on this integrated adapter, especially with outdoor lighting and postprocessing enabled.

The independent-client check on Low with the Baltupiai district took 93.6 seconds in its isolated group. The browser and service together peaked at 5.5 GiB of system memory and 607 MiB of swap.

## 2026-12-30 · Winter frontage at Didlaukio g. 27

Compared with `57cc5d6` at 12 identical cameras in Brave WebGPU on Intel Gen 9 at 1260 × 840, Medium quality and fixed resolution. The loaded section count stayed at 14 or 15 per camera. Eleven views added 12 draws and 56,337 triangles. The street view added 11 draws and 56,323 triangles. These short captures measure submitted geometry and draw counts. They do not establish sustained frame rates.

| Camera | Draw calls before → after | Triangles before → after |
|---|---:|---:|
| West shutter at (−97.1, 351.1) | 83 → 95 | 344,659 → 400,996 |
| Courtyard at (−75.2, 325.8) | 85 → 97 | 356,219 → 412,556 |
| Planting strip at (−77.2, 349.9) | 97 → 109 | 471,740 → 528,077 |
| West steps at (−86.68, 347.5) | 86 → 98 | 361,950 → 418,287 |
| East steps at (−63.9, 347.2) | 83 → 95 | 318,305 → 374,642 |

Replacing the dense grids on the small foliage sprays and curled scraps and simplifying loose snow fragments saved 39,096 triangles in the courtyard view. The shovel banks share a mesh and use the district snow maps. Spacing changes from 114 mm near the player to 210 and 390 mm further away. Vegetation and litter use instanced meshes. Their small maps are generated once on demand. The game downloads no additional textures or models for this frontage.

The independent-client check used the Low preset. The server and browser test unit peaked at 5.5 GiB of memory and 962.5 MiB of swap, including the reconnect. The separate 1296 × 864 Ultra night captures used 31–33 loaded sections on the same adapter.

## 2026-12-30 · Recessed entrances and paved walk at Didlaukio g. 27

The two 2048 × 4096 WebP atlases total 7,235,416 bytes, up 1,776,558 bytes from `ea8309e`. Estimated GPU storage with RGBA8 and mipmaps is 85.3 MiB for both, up from 64 MiB. The mesh contains 17,673, 28,717 and 49,231 triangles at the three detail levels. The original three material groups carry the masonry, paving, spray lettering and glass. Two short-range lights supplement the downward entrance lamps.

Matched views in Chromium WebGPU on Intel Gen 9 at 1260 × 840, Medium quality and fixed resolution showed 1,866 additional scene triangles. Draw counts and loaded section counts were unchanged. The captures measure individual inspection frames.

| Camera | Draw calls | Triangles before → after |
|---|---:|---:|
| East entry at (−63.7, 348.6) | 81 | 302,139 → 304,005 |
| West entry at (−86.8, 348.9) | 85 | 360,074 → 361,940 |
| Gable at (−104, 370) | 90 | 481,369 → 483,235 |
| Courtyard at (−75.2, 325.8) | 85 | 354,353 → 356,219 |

Two independent WebGPU clients completed the Low Baltupiai run in 1 min 54 s. The browser test service peaked at 5.6 GiB of memory with a separate swap peak of about 930 MiB.

## 2026-12-30 · Raised basement and period glazing at Didlaukio g. 27

The revised pair of WebPs totals 5,458,858 bytes, up 1,572,332 bytes. The two 2048 × 3072 RGBA8 atlases need approximately 64 MiB with mipmaps, up from 42.7 MiB. The building still uses the same three material groups, including the district material. New sash geometry, recessed cellar windows, light well guards and more glazed balconies raise the isolated mesh from 10,021 to 14,237 triangles at distance, 17,983 to 25,541 at intermediate detail and 33,771 to 48,589 up close.

Matched 1296 × 864 Medium WebGPU captures on Intel Gen 9 used the same field of view, position and active sections before and after the change. These are whole-scene counts from individual frames. The brief checks do not measure sustained frame rate.

| Camera | Draws before → after | Triangles before → after |
|---|---:|---:|
| Courtyard at (−94, 346.2) | 104 → 104 | 403,270 → 418,088 |
| Street at (−43, 402) | 87 → 87 | 368,862 → 383,680 |
| West entrance at (−89, 350.9) | 89 → 89 | 430,955 → 445,773 |

## 2026-12-30 · Didlaukio g. 27, first version

The two 2048 × 2048 WebP atlases add 3,886,526 bytes to a cold Baltupiai departure. At RGBA8 the two textures take about 42.7 MiB including mipmaps, excluding upload buffers. The model uses a single indexed building mesh with two extra material groups on its tile. Counting only this address, the generator emits 10,021 triangles at distance, 17,983 at intermediate detail and 33,771 up close.

Two Medium WebGPU camera pairs on Intel Gen 9 kept the same field of view, aspect ratio and 14 active sections. The before frames are 1200 × 800 and the after frames are 1320 × 880. These are whole-scene draw and triangle counts. The short captures do not establish a frame-rate change.

| Camera | Draws before → after | Triangles before → after |
|---|---:|---:|
| Street at (−43, 402) | 85 → 87 | 343,410 → 368,862 |
| West entrance at (−86.73, 348.8) | 84 → 86 | 319,814 → 345,266 |

Five Ultra night views at 1248 × 832 also rendered with the WebGPU lighting and shadow passes enabled. Their three-frame samples on the integrated GPU are suitable only for inspecting the image.

## 2026-12-29 · Dry winter streets

The five local WebPs total 9,407,188 bytes. The browser test saw zero ground requests at the title screen and one successful response per map during departure. Four 2048 × 2048 RGBA layers share a texture array. The 768 × 4096 traffic map uses a second binding. Their combined RGBA8 allocation is approximately 101 MiB with mipmaps, excluding staging buffers, terrain masks and other scene assets. These replace the old canvas-generated ground maps. The scan bake reproduced all five files byte for byte.

Matched 1088 × 644 Medium WebGPU views on Intel Gen 9 used the same camera and retained sections. Counts are for individual frames. The short camera runs serve as visual checks only.

| View | Sections | Draws before → after | Triangles before → after |
|---|---:|---:|---:|
| [Road](screenshots/ground/road.jpg) | 16 | 144 → 140 | 609,850 → 645,558 |
| [Snowbank](screenshots/ground/bank.jpg) | 14 | 85 → 83 | 391,711 → 411,707 |

The new pavement mesh subdivides near the plough profile and stitches tile boundaries at 25 cm intervals. The 96 m square at cell (−2, 4) has 86,952 triangles near the camera, 24,396 at intermediate distance and 5,746 at the far setting. The topology test checks upward winding, 9,216 m² of horizontal coverage, matching border samples and 1,536 perimeter edges at each level.

The first two-client run was interrupted. The isolated Low WebGPU rerun passed in 4 min 46 s on the 15 GiB host. Its service reported a peak of 5.3 GiB resident memory and 2 GiB swap. Those figures cover the test service, which may exclude browser subprocesses in separate scopes.

## 2026-12-29 · Ikarus menu artwork

The 1672 × 941 [WebP](public/night-shift.webp) shrank from 279,764 to 242,208 bytes. The browser fetched it once across the title and loading screens. The ten initial resources totalled 370,282 bytes on disk. Menu navigation opened no room and requested no WebGPU adapter.

## 2026-12-29 · Technical and architectural pass

Implemented Track D while leaving gameplay rules, scoring, and progression untouched:

- **Decoupled `WorldAdapter` & `shared/sim/` boundary** (`shared/worldAdapter.ts`, `shared/sim/index.ts`, `shared/gameplay/index.ts`, `shared/busPhysicsConfig.ts`, `shared/winterRoad.ts`, `shared/catenary.ts`, `shared/guidance.ts`, `shared/suspension.ts`, `shared/busDynamics.ts`, `shared/vehicle.ts`, `shared/route.ts`, `shared/obstacles.ts`): Isolated world/physics code behind `WorldAdapter` with zero transitive imports into gameplay modules (`game.ts`, `career.ts`, `expedition.ts`, `tickets.ts`, `payload.ts`).
- **Binary survey loading on Node** (`server/main.ts`): Production server now decodes `dist/baltupiai/survey.bin` directly via `shared/baltBin.ts` instead of parsing 5.45 MB of JSON at startup.
- **Fast snapshot encoder & opt-in delta protocol** (`shared/snapshot.ts`, `server/inbox.ts`, `server/main.ts`, `client/net.ts`): Replaced `JSON.stringify` per-property replacer callbacks with `packFast` (byte-identical 4-decimal rounding). Added opt-in recursive delta snapshots (`delta: true` / `?delta=1`) preserving legacy full `m.state` JSON for existing test harnesses and tools.

Verification (`npm run build` `1.13 s`, `npm test` `113/113` passing):

- `tests/snapshot.test.ts`: steady-state active driving delta averaged `1,299 B` vs `3,377 B` full (`61.6%` smaller; `38,866 B` vs `101,743 B` total over 30 ticks with chat and disconnect tombstone).
- `tests/network.mjs` (Classic): `Snapshot 4,714 B` JSON (`8.5 kB/s`); live delta client baseline `3,068 B`, avg delta `1,110 B` (`63.8%` smaller).
- `SNOW=1 DISTRICT=1 tests/network.mjs` (Baltupiai): `3,236` snow cells matched on reconnect (`18.6 kB/s` while driving); live delta client baseline `4,182 B`, avg delta `1,421 B` (`66.0%` smaller).
- `tests/snow.mjs`: `19,711 ms`, `maxSink: 0.14`, `updates: 431`, `body: 100`, `5,808` snow cells restored.
- `DISTRICT=1 node tests/browser.mjs` (Škoda Baltupiai multiplayer) and `LOW=1 node tests/browser.mjs` (Classic two-client + solo Continue): both passed cleanly.

## 2026-12-29 · Mechanical and audio realism pass

Implemented Track C while preserving 30/60/144 Hz simulation determinism and leaving gameplay objectives unchanged:

- **Sliding collisions & kerb lips** (`shared/vehicle.ts`, `shared/winterRoad.ts`): Glancing obstacle contacts slide along the clearest axis with scrape friction and yaw damping instead of dead-stopping; head-on impacts still revert, damage and halt. Added physical kerb lip profiles (`0.11 m` Baltupiai, `0.09 m` Classic) driving real wheel bump compression and roll.
- **ABS air venting, pneumatic door speed, diesel coolant & engine braking** (`shared/busDynamics.ts`, `shared/vehicle.ts`, `client/vehicleSample.ts`): Active ABS vents reservoir air (`0.055 bar/s` per cycling wheel); low air pressure (`< 6 bar`) slows pneumatic doors proportionally. Ikarus 260 scales coasting engine braking in lower gears and simulates coolant warm-up/cool-down tied to cabin heating.
- **Turn indicators, hazards, voltage sag & spring-seat cab camera** (`shared/game.ts`, `client/main.ts`, `client/instruments.ts`, `client/ikarus.ts`, `client/vehicle.ts`, `client/scene.ts`, `client/play.ts`): Added driver-only `[` / `]` / `\` turn signals and hazards (auto-cancelling after completing a turn), exterior amber blinkers, green dash LEDs, Škoda voltage sag + live ammeter draw + saloon tube dimming under launch load, progressive analog gamepad steering curve, and a damped spring-seat cab camera reflecting heave, pitch, roll, rut buzz and diesel idle.
- **Web Audio realism overhaul** (`client/audio.ts`): Added synthesized cabin metallic-saloon impulse reverb (`ConvolverNode`), Škoda 14Tr thyristor chopper whine + contactor click, ABS solenoid chatter, pressure-scaled brake release hiss, turn-signal relay tick-tock, telemetry-driven slush sizzle + snow-drag tyre depth + suspension thumps, subtle overhead wire wind and indoor sleet patter.

Verification (`npm run build` `1.32 s`, `npm test` `108/108` passing): `tests/handling.mjs`, `tests/snow.mjs` (`16,166 ms`, `maxSink: 0.1327`, `6,120` cells restored), `DISTRICT=1 node tests/browser.mjs` (Škoda), `DISTRICT=1 IKARUS=1 node tests/browser.mjs` (Ikarus), and `LOW=1 node tests/browser.mjs` (Classic two-client end-to-end) all passed cleanly.

## 2026-12-29 · Visual and lighting realism pass

Implemented Track B while staying within the test adapter's 16 sampled texture limit and leaving gameplay objectives unchanged:

- **2D building heightmap occlusion** (`client/heightfield.ts`, `client/froxel.ts`, `client/probeVolume.ts`, `client/scene.ts`): Added a `256 × 256` `R8Unorm` (`64 KiB`) roof heightfield snapped in `24 m` steps around the camera (`1 m/texel`), rasterized from Baltupiai building footprints or Classic obstacle boxes. Adds 1 sampled texture/sampler to the volumetric fog and L2 probe compute kernels to attenuate light leakage behind solid blocks (3-step march for fog lights > `4 m`, 2-step march for bounce patches > `5 m`).
- **Reactive windscreen & side-window frost** (`client/windscreen.ts`, `client/surfaces.ts`, `client/vehicle.ts`): Droplet dome normals perturb environment reflections and warm amber rim glints; dark clear areas pick up a subtle interior reflection when cabin lamps are on. Side windows now respond dynamically to `bus.frost`, `bus.glassHeat`, and `bus.cabin`.
- **Roughness-aware wet SSR streaks & right-side mirror** (`client/screenLight.ts`, `client/play.ts`): Samples `SSRNode`'s prefiltered blur mips (`rough^2 * 4`) with a broadened roughness envelope (`0.14–0.72`) so damp asphalt catches smeared amber streaks. Added the passenger-side exterior mirror aligned to decoded GLB housing bounds (Škoda `(+1.430, 2.464, -5.579)`, Ikarus `(+1.532, 2.316, -5.374)`), staggered across the existing 1-mirror-per-frame cycle and warmed up pre-shift.
- **Two-layer slush spray, diesel exhaust & icing sparks** (`client/slush.ts`, `client/vehicleEffects.ts`, `client/play.ts`): Replaced faceted icosahedra with smooth wet clumps plus soft camera-facing mist billboards tinted by local slurry. Added cold diesel condensation puffs at the Ikarus tailpipe and brief blue-white catenary icing arcs/sparks at Škoda collector shoes under throttle.
- **Shift sky progression & squall rut refill** (`client/scene.ts`, `shared/snowpack.ts`, `shared/vehicle.ts`): Late-shift nights (`t > 600 s`, disabled for `?sun=`/`?lightTime=`) drift gently toward pre-dawn blue ambient fill. Heavy squalls (`storm > 0.55`) gradually refill wheel ruts back toward zero in bounded deterministic batches with sub-millimetre carry inside the fixed `60 Hz` step.

Verification on the production build (`npm run build` in `1.15 s`, `npm test` `106/106` passing):

- `tests/lighting.mjs`: `mrt: 7`, `csm: true`, `probe: true`, `grid: true`, `volumes: 3`, `lights: 352`, peak `386`, `froxels: 128,72,64,48`, `shadowMaps: 1,1,1,1`, all 9 buffer tiles populated.
- `tests/apartments.mjs`: Baltupiai `{ on: 32, off: 42, stable: 84, restored: 74 }`; Classic `{ on: 13, off: 8, stable: 49, restored: 21 }`.
- `tests/skyline.mjs`: `snow { sky: 43, wall: 45, lit: 122, road: 61 }`, `whiteout { sky: 83, wall: 80, lit: 110, road: 138 }`.
- `tests/snow.mjs`: `16,059 ms`, `maxSink: 0.1102`, `updates: 445`, `6,378` snow cells restored.
- `DISTRICT=1 node tests/browser.mjs` (Škoda) and `DISTRICT=1 IKARUS=1 node tests/browser.mjs` (Ikarus): both passed end-to-end.

## 2026-12-29 · Performance and memory pass

Implemented the Track A performance and memory pass with zero changes to gameplay simulation:

- **Binary Baltupiai survey & worker decoding** (`shared/baltBin.ts`, `client/surveyWorker.ts`, `vite.config.ts`): Lossless `BLT1` format encodes `map.json` + `height.json` from `5,454,505` bytes JSON (`1,438,051` B Brotli) down to `4,427,032` bytes raw (`1,432,839` B Brotli) and packs the elevation grid as `Uint16Array` (`577 KB`). Decoded off the main thread in a Web Worker with zero-copy transfer of the DEM buffer; Classic mode skips fetching and parsing the Baltupiai survey entirely.
- **Lazy active-map loading & zero title preloads** (`client/worldCommon.ts`, `client/scene.ts`, `client/main.ts`, `vite.config.ts`): Extracted shared world primitives (`WorldHost`, `Batch`, `glow`, `asphalt`, `frostGlass`) so Classic and Baltupiai dynamically import independently (`baltCity` `41.39 kB` + `baltRoads` `15.75 kB` vs `city` `59.36 kB`). Keeping only the three `three-*` chunk groups leaves zero `modulepreload` tags in `dist/index.html` and eliminates Vite's chunk warning (`chunkSizeWarningLimit: 600` for upstream `566.50 kB` `three.webgpu.js`).
- **Scoped GLB loading & texture deduplication/disposal** (`client/worldAssets.ts`, `client/baltWinter.ts`): `loadWorldAssets(scope)` loads only active packs — Baltupiai skips `panel_buildings.glb`, `kiosk_kebabai.glb`, and `kiosk_spauda.glb` (`~5.2 MB` / 36 embedded textures), Classic skips `balt_props.glb` (`31 KB`), and `UrbanPropMat` is deduplicated alongside `SharedWinterSnow`. After packing the five ground surfaces into two `DataArrayTexture`s, duplicate source textures/canvases (`parkingAsphalt`, `sidewalkSnowMat`, `trodden` albedo/normal) are disposed immediately; Baltupiai-only sessions also release standalone `trinkeles*` maps via `releaseBaltGroundSources()`.
- **Amortized double-buffered reflection probe** (`client/reflectionProbe.ts`): Cold starts and teleports (`>= 90 m`) capture all six faces immediately; driving (`>= 22 m`) and periodic refreshes (`1.2 s`) render one face per frame into a back cubemap, then swap without a single-frame six-face stall while reusing one `CubeTextureNode` binding.
- **GPU compute `WinterProbes`** (`client/probeVolume.ts`): Replaced CPU L2 SH integration, `toHalfFloat()` conversion, and `Data3DTexture` uploads with a WebGPU compute shader writing directly into the `17 × 7 × 133` `rgba16float` `Storage3DTexture`.
- **Temporal froxel fog & half-res temporal screen lighting** (`client/froxel.ts`, `client/screenLight.ts`): Fused density injection and scattering into two compute dispatches across three `128 × 72 × 64` volumes (`13.5 MiB`) with Halton depth jitter and view-projected temporal reprojection (`0.78` weight when valid). Enabled temporal slice rotation on SSGI, GTAO, and SSS at half resolution (`0.5` High / `0.65` Ultra) with a 5-tap depth-aware bilateral filter and neighborhood-clamped temporal history (`0.76` weight), staying within the test adapter's 16 sampled texture limit.
- **Pre-shift `compileAsync` + cab/mirror warmup** (`client/play.ts`, `client/main.ts`): Interactive sessions compile the street scene asynchronously and warm up the cab view plus both mirrors (`side` and `mirror`) behind the loading screen before releasing control.

Verification on the production build (`npm run build` in `1.34 s`, `npm test` `105/105` passing):

- `tests/lighting.mjs`: `mrt: 7`, `csm: true`, `probe: true`, `grid: true`, `volumes: 3`, `lights: 348`, peak `386`, `froxels: 128,72,64,48`, `shadowMaps: 1,1,1,1`, all 9 buffer tiles populated.
- `tests/apartments.mjs`: Baltupiai `{ on: 31, off: 41, stable: 83, restored: 72 }`; Classic `{ on: 13, off: 8, stable: 50, restored: 21 }`.
- `tests/skyline.mjs`: `snow { sky: 43, wall: 45, lit: 120, road: 60 }`, `whiteout { sky: 83, wall: 81, lit: 110, road: 138 }`.
- `tests/webgpu.mjs`: all 5 blocked startup cases skip renderer/world/survey requests; live device-loss retry passed on Intel Gen-9.
- `tests/snow.mjs`: `16,101 ms` New game to HUD, stages `3% 12% 25% 38% 51% 64% 72% 84% 91% 95% 98%`, `maxSink: 0.0898`, `updates: 419`, `5,895` cells restored.
- `DISTRICT=1 node tests/browser.mjs`: Škoda Baltupiai independent multiplayer, routes, boarding, driving, reconnect and restart passed.
- `LOW=1 node tests/browser.mjs`: Classic independent two-client run passed end-to-end without hitting the prior Linux OOM kill (delivery, meal, handover, reconnect, restart, solo Continue).

## 2026-12-29 · Winter ground

At Didlaukio 27, a fixed 970 × 568 WebGPU view at quality 1 retained 16 sections in both builds. Draw calls fell from 110 to 91 after merging the paths, stop paving and yards into the terrain. Triangles increased from 323,983 to 479,763 with the finer 0.5 m grid near the camera. The two-frame capture is useful for comparing geometry counts only. No sustained frame rate was measured.

Each 96 m terrain cell uses a 385 × 385 RGBA8 mask (592,900 bytes). The extra row and column align samples at cell boundaries. Streaming releases the mask with its material. Five 1024² surfaces share two mipmapped texture arrays, one for colour and one for normal RGB with roughness in alpha. Together the base levels use 40 MiB, about 53.3 MiB including mipmaps. Packing the maps this way kept the ground shader within the 16 sampled textures per stage available on the test adapter.

The production build passed with the existing Vite chunk advisory for the 566.49 kB deferred Three renderer. A long Classic camera sequence stopped after nine views on the test machine. Shorter runs covered the affected junctions, approaches, courtyard and bridge.

The first Low two-browser Classic run completed through delivery, driver handover and restart. After the last Classic changes, two repeats reached the local test group's memory limit during boarding and map capture (6,000 MiB and 5,850 MiB respectively). Linux reported an out-of-memory kill in each group. The second run used Chromium's low-memory mode. The four-client network test passed on the final build. It checks room state and reconnects without rendering four scenes.

## 2026-12-29 · Title before world loading

A fresh production browser session made ten requests through navigation of the title, settings, vehicle selection, both lobby forms and credits. The HTML, entry CSS, entry script, six local WOFF2 subsets and [night scene](public/night-shift.webp) totalled 407,681 bytes on disk. The shared illustration accounts for 279,764 bytes. The entry script was 19.21 kB before compression and 8.49 kB gzipped. The title requested no WebGPU adapter, room, survey, audio, vehicle or 3D engine. The Vite chunk warning still applies to the deferred 566.47 kB Three renderer.

The [loading test](tests/snow.mjs) deliberately stalled the selected vehicle to verify the loading screen and input lock. That run took 16.15 seconds from New game to the first interactive HUD, including the artificial delay. This is a functional check. Cold launch time depends on the device, graphics settings, asset cache and shader compilation. The title stays usable before this work begins.

The same run measured 8.29 cm peak wheel sinkage and recovered 6,222 snow cells on resume. A separate four-client Baltupiai run matched 3,242 cells after reconnect. The host received about 18.2 kB/s while driving in that local test.

## 2026-12-29 · Live apartment lighting

The renderer shares a 128 × 128 RGBA8 room table across both maps. Each update uploads 64 KiB, at most 15 times per second while the shift advances. Paused frames reuse the table. The Baltupiai shader fetches one state per aperture vertex. Classic reuses the roughness texture for the glass mask and reads bay spacing per batch. These changes resolved an initial 17-texture pipeline and a 17th vertex input on the 16-slot test device.

In the 16,384-room table, 4,867 rooms were above 18/255 peak radiance at the Baltupiai start and 2,348 at the Classic start. Ten seconds later, 323 had crossed that threshold upwards in Baltupiai and 362 downwards. The table covers the whole schedule library. Only visible buildings and nearby light sources participate in rendering.

The [Ultra window test](tests/apartments.mjs) compared 8 × 8 pixel regions in 1,152 × 648 captures at 0, 120 and 0 shift seconds. A change required at least 45 display luma levels and a peak above 100. Counts refer to sample regions. A single apartment may cover several regions.

| View | Brightened | Darkened | Lit in both captures | Returned within 18 levels on rewind |
|---|---:|---:|---:|---:|
| Baltupiai courtyard | 25 | 34 | 78 | 59/59 |
| Classic panel block | 11 | 7 | 45 | 18/18 |

The [three-position survey](tests/lighting.mjs) used 362 clustered city spotlights at the bend, 251 at IKI and 384 among the northern apartments. The peak upload including the vehicle was 386 nonzero records. Each view supplied 48 lights to the fog. The counts change with shift time. The [skyline check](tests/skyline.mjs) measured sky, upper wall, lit windows and roadway at 46, 47, 106 and 69 in light snow and 79, 84, 109 and 130 during a whiteout.

The city now uses directional spill within the existing 40, 110, 240 and 384 light budgets. On a stationary block, changes to apartment light alone update the diffuse probe grid up to four times per second. High and Ultra refresh one reflection face every 0.6 shift seconds when frames permit. Moving 22 m or jumping through time can still require all six faces in one frame.

## 2026-12-29 · WebGPU winter lighting before dynamic windows

The production [lighting test](tests/lighting.mjs) observed three RGBA16F attachments and hardware depth together on the main pass. They occupy 24 bytes per pixel before depth. The SSR reflection history adds eight bytes per pixel. The GPU also created the 4,096 × 2,048 cascade atlas, six 128 px faces for the local HDR probe, the padded 17 × 7 × 133 irradiance texture and three 128 × 72 × 64 RGBA16F fog textures. The fog textures total 13.5 MiB at mip zero. The game ran within the test adapter's limit of 16 sampled textures and 16 samplers per stage.

| Ultra survey | Clustered point lights | Street IES | Entrance IES | Car IES | Rectangular lights | Fog lights |
|---|---:|---:|---:|---:|---:|---:|
| Didlaukio bend | 176 | 2 | 1 | 2 | 0 | 48 |
| IKI | 140 | 2 | 1 | 2 | 2 | 48 |
| Classic depot road | 45 | 2 | 2 | 2 | 2 | 48 |
| Northern apartments | 384 | 0 | 2 | 2 | 0 | 48 |

The table counts city fixtures. At the northern survey position (−13.36, −987.79) the [WebGPU test](tests/lighting.mjs) counted **386** nonzero records in the cluster texture upload, including the two vehicle point lights. The Didlaukio view reached **178** including the vehicle. These counts verify GPU input, with no minimum frame rate implied.

The earlier city light pool used 40, 110, 240 and 384 point lights from Low to Ultra. The renderer reserves space for 512 clustered lights including vehicle and gameplay sources. Rectangular and IES lights use separate shader nodes. The fog list draws from both pools. High traces SSR at 65% linear resolution and Ultra at full resolution.

The screen-space passes reuse the main view. The extra planar road redraw was removed. Shadow maps, staggered driver mirrors and the occasional six-face local probe are separate draws. No fixed draw-call or frame-rate improvement was measured. Shader compilation and switching cameras remained expensive on Intel HD 630.

At 1,152 × 648 the [skyline check](tests/skyline.mjs) sampled sky, upper wall, lit windows and roadway at 55, 61, 95 and 65 in [light snow](screenshots/webgpu/lighting.jpg) and 91, 99, 120 and 129 in a [whiteout](screenshots/webgpu/lighting-whiteout.jpg). The production entry bundle was 12.10 kB minified, 5.10 kB gzip. The three-render bundle was 566.47 kB, 157.92 kB gzip. Vite retained its chunk-size advisory.

## 2026-12-28 · WebGPU startup and guide

The production entry script is 11.92 kB minified and 5.05 kB gzip. The first page also loads the existing departure photograph, local fonts and styles. In the five blocked startup cases the browser requested no renderer chunks, city survey or vehicle models and opened no room socket. A successful startup loads the WebGPU renderer chunk on demand. It is 557.66 kB minified and 155.60 kB gzip, down from about 653 kB and 182 kB. Vite still reports its large chunk advisory.

The Ultra Didlaukio Street regression sampled sky, wall, lit windows and street at 44, 47, 123 and 69 in snow and 86, 81, 121 and 143 in a whiteout. These are image checks. No new frame-rate measurements were taken.

## 2026-12-28 · Earlier dual-backend verification

The production build includes one Three.js renderer module for both backends, about 653 kB minified and 182 kB gzip. Vite reports its standard large-chunk advisory. The previous renderer measurements below are historical. This migration was checked for visual correctness without a new frame-rate benchmark.

WebGPU uses a compute dispatch for the active portion of a 62,000-flake pool. Two aligned four-component output buffers feed the cameras with no CPU readback. The WebGL 2 path computes the same wind and velocity in the vertex stage. Both sample a 384 × 768 RGBA8 displacement map, uploaded only when the visible snow data changes. Low uses the shorter neighbourhood radius and static moon shadows in Classic as well as a reduced lighting setup in Baltupiai.

On High and Ultra, native SSGI uses 3 × 8 and 4 × 12 steps per side respectively. The compatibility renderer uses 12 and 24 ambient occlusion samples. The skyline regression samples the same 48 × 38 pixel areas for both backends. Values below are 8-bit luma medians except for the lit windows, which use the 95th percentile.

Ultra · Didlaukio Street | Sky | Wall | Lit windows | Street
---|---:|---:|---:|---:
WebGPU · snow | 47 | 50 | 125 | 70
WebGPU · whiteout | 79 | 78 | 133 | 145
WebGL 2 · snow | 43 | 49 | 135 | 77
WebGL 2 · whiteout | 82 | 81 | 119 | 145

## 2026-12-28 · Passenger load and pneumatic brakes

Run `node_modules/.bin/tsx tests/handlingBench.ts` for the simulation comparisons. The driver occupies the cab in every row. The second run fills all passenger seats. The chassis settles for three seconds on level cleared pavement before full throttle. At 30 km/h the test matches chassis and wheel speeds and applies the service brake. Both tests start with a full air tank, no upgrades, no gusts and steering assist off. Each stop leaves 8.16 bar in the tank.

Vehicle | Seated passengers | Total kg | 0–30 km/h | Service stop from 30 km/h
---|---:|---:|---:|---:
Škoda | 0 | 11,678 | 4.90 s | 10.53 m
Škoda | 16 | 12,926 | 5.42 s | 11.57 m
Ikarus | 0 | 10,978 | 6.47 s | 10.56 m
Ikarus | 22 | 12,694 | 7.50 s | 12.07 m

The [vehicle system tests](tests/vehicleSystems.test.ts) compare axle loads against static equilibrium, check load transfer across the aisle, and compare the rear tracks on a fresh 24 cm snow bed. Replaying a six-second drive at 30, 60 and 144 Hz gives matching vehicle, reservoir, glass and wiper states after 360 simulation ticks.

The previous WebGL renderer used two moon shadow cascades, two projected headlight shadows, linear SMAA and a local lighting pass with 12 and 24 samples respectively. The wet road reflects a half-float scene with filtered mip levels. The target follows the viewport up to 1024 pixels wide on High or 1920 on Ultra. Medium retains the slower refresh, Low omits this view. The earlier frame timings below describe older builds. This update was checked for image quality and control behaviour without a GPU benchmark.

## 2026-12-28 · Skyline visibility

The existing winter post-processing pass uses the scene depth and camera orientation to shade the mist. It requires no additional render target, geometry or texture lookup. With the Ikarus on Didlaukio g. at 1152 × 648 on Medium, both builds drew 15 sections in 340 calls. The triangle counts matched at 388,788 during ordinary snowfall and 404,274 in the gust.

The table compares median brightness on the upper floors of Didlaukio g. 19 and in the adjacent sky. The samples use two 48 × 38 pixel areas at the same elevation. Values are on a 0–255 scale. Moving flakes and clouds cause small variations between captures.

Weather | Previous wall | Previous sky | Updated wall | Updated sky
---|---:|---:|---:|---:
Ordinary snow | 86 | 62 | 43 | 43
Whiteout | 176 | 134 | 83 | 84

Run `sh tests/server-run.sh node tests/skyline.mjs` after a production build to repeat the two views. The test also checks window contrast during ordinary snow and stronger haze at street level in a gust.

## 2026-12-28 · Deformable snow and departure

Run `node_modules/.bin/tsx tests/snowBench.ts` to repeat these eight-second launches. Each test starts from rest on a flat bed at full throttle with steering assist off. The second launch follows the first pass on the same bed. Distances are in metres. The last column measures rear wheel sinkage at the end of the second pass.

Vehicle | Snow depth | TCS | First pass | Second pass | Rear sinkage
---|---:|---|---:|---:|---:
Škoda | 2.5 cm | On | 47.64 | 48.03 | 1.1 cm
Škoda | 9.5 cm | On | 41.20 | 45.36 | 4.2 cm
Škoda | 24.5 cm | On | 14.43 | 26.93 | 11.4 cm
Škoda | 24.5 cm | Off | 12.02 | 8.66 | 16.0 cm
Ikarus | 2.5 cm | On | 35.94 | 36.00 | 1.1 cm
Ikarus | 9.5 cm | On | 31.38 | 32.90 | 4.8 cm
Ikarus | 24.5 cm | On | 12.06 | 14.97 | 14.4 cm
Ikarus | 24.5 cm | Off | 14.63 | 15.00 | 14.4 cm

The Škoda with TCS off churned the deepest tracks into slurry. The second pass ended with a rear slurry fraction of 46% compared with 1% with TCS on. These values describe the model and serve as reproducible tuning checks.

In the four-client Baltupiai run, the first socket received 9.0 kB/s while stationary and the returning driver received 23.1 kB/s while moving through the first 30 m. All four clients and a reconnected passenger agreed on 3,137 changed samples.

A fresh 1366 × 768 Brave session on the Intel HD 630 used the default Baltupiai Škoda with adaptive scale and a local production server. The first content painted after 564 ms. The menu became interactive 21.1 s after navigation. Clicking New Game took another 486 ms to reach the interactive HUD. The first load includes the cost of drawing the departure stop. Changing vehicle, joining a different map or continuing a distant save can still load additional scenery.

The [startup and save test](tests/snow.mjs) deliberately delayed the vehicle download to check the loading screen. At quality 1 and 90% scale, the click to HUD took 586 ms on the production server and 818 ms in development. These timings exclude the delay and initial load. Each number is one local observation.

During a 13.08 s cab drive in the production build, Low with adaptive resolution averaged 25.6 FPS over 335 frames. The 95th percentile frame time was 66.6 ms. The final internal resolution was 844 × 475 in a 1920 × 1080 viewport. A Blender bake was running on the CPU during the drive and fresh launch. To repeat the drive, run `DYNAMIC=1 DRIVE=1 ONLY=0 MS=13000 sh tests/server-run.sh node tests/perf.mjs`.

## 2026-12-27 · Winter braking and simulation cost

The figures below predate the air supply model. Run `node_modules/.bin/tsx tests/handlingBench.ts` for current simulated emergency stops. Each run begins at 12 m/s (43.2 km/h) with rolling wheels and full braking on a flat, uniform surface. Distances are in metres, including brake pressure build-up. Steering assist, upgrades and gusts are off. No player reaction or network delay is included.

Surface | Base μ | Škoda ABS on | Škoda ABS off | Ikarus ABS on | Ikarus ABS off
---|---:|---:|---:|---:|---:
Cleared tracks | 0.76 | 11.03 | 13.35 | 10.84 | 13.29
Slush | 0.51 | 17.19 | 19.59 | 17.53 | 19.56
Packed snow | 0.40 | 22.09 | 23.98 | 21.95 | 23.95
Black ice | 0.14 | 54.90 | 70.41 | 55.03 | 70.29

One local Node run averaged **25.8 µs per chassis step** over 60,000 steps on a flat test surface, including suspension and tyre solves. This excludes real map lookups, guidance, collision, networking and rendering. The final dynamics block in that run occupied 1,073 bytes after snapshot rounding and before compression. Actual packet sizes vary with motion.

A separate regression replayed the same six seconds of acceleration, steering, coasting and braking at 30, 60 and 144 Hz. All three produced identical vehicle and wheel state after 360 physics ticks, with less than 10⁻¹⁰ s of accumulator residue.

The four-client Baltupiai test (`DISTRICT=1 sh tests/server-run.sh node tests/network.mjs`) reported a 4,352-byte JSON snapshot, 8.2 kB/s on the first socket and a smoothed server tick time of 0.234 ms. This measures a stationary bus during crew interaction. Wheel data changes more frequently in motion.

## 2026-12-27 · Winter squall and Screen print

The following samples used the production build in headless Brave with hardware ANGLE on Mesa Intel HD Graphics 630. Each run started in the Škoda driver's seat in Baltupiai with the default Snowfall setting, lights, heat, wipers and defrost. The viewport was 1920 × 1080. The game drove about 141 m in 20 seconds per run. These are individual samples on a desktop with other applications open.

Style and setting | Final render size | Frames | Mean FPS | Frame time p95 | Draws | Triangles
---|---:|---:|---:|---:|---:|---:
Winter squall · Low, fixed 56% | 1075 × 604 | 299 | 14.9 | 99.9 ms | 228 | 265,749
Screen print · Low, fixed 56% | 1075 × 604 | 310 | 15.5 | 99.9 ms | 258 | 261,104
Winter squall · Low, adaptive | 537 × 302 | 473 | 23.6 | 83.3 ms | 232 | 271,871

**Use Low with Adaptive scale on this GPU.** The third run finished at 28% scale. That helped frame rate but softened signs and distant details. The HUD stays at native resolution. Draws and triangles are single overlay readings. The High street comparison and driving captures in the README use fixed full resolution for visual review.

Winter squall uses a single instanced flake batch. At default snowfall in a lull it submits 17,500 flakes on Low and 49,750 on High. The cap is 62,000. The vertex shader skips per-lamp shading for flakes outside the camera view. Low omits bloom and the drifting powder samples. Screen print uses one output pass with four neighbouring samples for outlines, and bypasses bloom and FXAA.

```sh
ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs
PRINT=1 ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs
DYNAMIC=1 ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs
```

## 2026-12-27 · First-person hand poses

The updated `crew.glb` is 551,652 bytes with 58,238 triangles across 12 nodes. The two new poses add 92,296 bytes. Walking draws two instances of the 5,252-triangle right glove, with the left mirrored. During a punch the pair is hidden and the 4,210-triangle pinch pose holds the paper. Both poses share a generated 256 × 256 leather texture. The third-person models, crowd geometry and steering gloves retain their original meshes.

## 2026-12-27 · Winter crew and tickets

Asset | Packed GLB | Triangles | Nodes | Materials
---|---:|---:|---:|---:
Four crew members and six shared limb and hand meshes | 459,356 bytes | 48,776 | 10 | 1
Škoda 14Tr | 4,335,948 bytes | 123,889 | 25 | 25
Ikarus 260 | 4,227,560 bytes | 124,076 | 32 | 29

The vehicle counts exclude the moving punches, which the renderer adds at the rail positions. The crew count covers the whole file. For crowds, the renderer prepares seated and standing variants of three passengers, targets 3,400 triangles per pose using meshoptimizer, then draws instances. Crew and first-person gloves retain the original geometry. Scenery meshes with identity transforms reuse their original buffers.

An isolated Node 26.15.0 benchmark made four passes of 12,000 point and vehicle collision queries along 2,140 m of Classic. All eight passes returned 833 hits each. Median time fell from 435.4 ms on `f162216` to 54.2 ms with cached neighbourhoods and a conservative bounds check before rotation. The benchmark measures collision queries alone. Baltupiai uses different collision data.

With hardware ANGLE in Brave on the Intel HD 630, a first-person Ikarus drive covered 156.7 m in 20.03 s on Baltupiai. Fixed Low rendered 1,075 × 604 pixels at 56% of the 1,920 × 1,080 viewport. The 484 frames averaged 24.2 FPS with an 83.2 ms frame time at the 95th percentile. The overlay sampled 215 draws, 209,263 triangles and 112 textures. This is one run of `IKARUS=1 ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs`. Frame times still vary on this GPU. Adaptive resolution is recommended.

A four-client Ikarus run in Baltupiai with `OUTAGE=1` sampled 3,332 bytes per JSON snapshot, 5.3 kB/s on the host connection and a 0.28 ms server tick moving average. Each player carries a 20-character string of punch marks, the most recent ticket index and time, and an appearance number. Ticket artwork is drawn on the client.

## 2026-12-27 · Ikarus 260

Vehicle | Packed GLB | Triangles | Nodes | Materials
---|---:|---:|---:|---:
Škoda 14Tr | 4,337,732 bytes | 123,913 | 25 | 25
Ikarus 260 | 4,228,804 bytes | 124,248 | 32 | 29

Counts come from the decoded mesh primitives before the renderer batches rigid parts and adds controls, lettering and effects. Each GLB includes a 2048 × 2048 contact atlas. The browser requests the selected model first and caches the other after a switch. Both models share one lighting rig, shadow footprint and mirror setup.

On the Intel HD 630 in Brave with hardware ANGLE, the Ikarus covered 157 m in 20.03 s from the driver's seat in Baltupiai. At fixed Low, 56% of a 1920 × 1080 viewport (1075 × 604 render size), 356 frames averaged 17.8 FPS with an 83.4 ms frame time at the 95th percentile. The overlay sampled 212 draws, 206,433 triangles and 110 textures. This single run used `IKARUS=1 ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs`. For this GPU, enable adaptive scale in normal play.

The four-client Baltupiai test with `IKARUS=1 DISTRICT=1 OUTAGE=1` sampled a 3,090-byte JSON snapshot and 5.7 kB/s on the wire at the host. The server sends the vehicle identifier with the existing bus state. Clients derive gear and engine speed from velocity.

## 2026-12-22 · Baltupiai snow cover

The terrain uses 1 m spacing near the viewer on Medium and above, 2 m on Low and in the middle distance, and 4 m farther out. All sections share 4 m edge samples. The browser builds the cover from the existing map and holds it only for loaded sections. Snow adds no network messages or map downloads.

The following samples use `ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs` on the Intel HD 630, hardware ANGLE in Brave, 1920 × 1080 viewport, fixed Low at 1075 × 604. Each run drove 141 m in 20 seconds. Draw and triangle counts are single overlay readings.

Build | Mean FPS | Frame time p95 | Draws | Triangles | Textures
---|---:|---:|---:|---:|---:
Before snow changes | 32.4 | 50.0 ms | 231 | 222,307 | 104
Snow and terraces, tests running | 23.6 | 66.7 ms | 254 | 254,961 | 111
Snow and terraces, tests idle | 25.2 | 66.6 ms | 242 | 242,521 | 108

The two snow runs drew about 9–15% more triangles at the sample point. The earlier baseline was recorded the previous day, so desktop load may account for some of the difference in frame rate. Low with adaptive resolution remains the recommended setting on this GPU.

## 2026-12-21 · Baltupiai

**On the Intel HD 630, use Low with Adaptive scale enabled.** The 20 s moving run averaged 28.7 FPS, ending at 787 × 442 internal pixels. At fixed Low it averaged 22.2 FPS. The lower resolution softens distant lettering. Use M for the full map or raise the resolution on a faster GPU.

The [raw samples](tests/results/baltupiai.log) were collected in headless Brave with hardware ANGLE on Mesa Intel HD Graphics 630 (KBL GT2), a 1920 × 1080 viewport, one local player and the production server. The first four rows are roughly six seconds each, stationary beside the yellow dispatch case. The last two start at the wheel, with lights, heat, wipers and defrost enabled. Both covered about 141 m up Kalvarijų. Mean FPS uses elapsed animation-frame time. The frame-time column is the 95th percentile. The overlay gives a single draw and triangle sample.

Preset | Internal pixels at end | Mean FPS | Frame time p95 | Draws | Triangles
---|---:|---:|---:|---:|---:
Low | 1075 × 604 | 25.3 | 66.6 ms | 275 | 183,843
Medium | 1440 × 810 | 13.1 | 100.0 ms | 347 | 285,244
High | 1920 × 1080 | 8.4 | 150.1 ms | 360 | 318,863
Ultra | 2342 × 1317 | 5.7 | 233.4 ms | 456 | 475,852
Low driving, fixed | 1075 × 604 | 22.2 | 83.4 ms | 238 | 224,637
Low driving, adaptive | 787 × 442 | 28.7 | 66.7 ms | 241 | 223,915

Repeats varied substantially. An earlier four-preset pass on the same desktop measured 12.8, 6.4, 4.1 and 3.1 FPS, and fixed Low driving measured 11.2 FPS. An early drive before reducing mesh cost showed 891,001 triangles on the overlay. The later samples show around 225,000. Background load and intervening game changes make a direct FPS speedup estimate unreliable. This is a short test near departure. The first shader compilation, dense housing, sharp turns and longer multiplayer drives may cost more.

The renderer builds and discards 96 m scene cells around the current camera. Default view radii are 110, 148, 193 and 248 m, adjustable from 75% to 130%. Three distance bands reduce geometry with a margin on transitions. Instancing, indexed architecture, frustum culling, Meshopt index reduction, shared PBR atlases and cached shadow maps keep work local. Low reduces close façades, uses a cached moon shadow and skips local shadow passes, bloom, wet planar reflections and distant snow curtains. Higher presets progressively restore these effects. Snow starts at 9,500, 24,000, 34,000 or 44,000 instances before applying weather intensity and the storm multiplier. ACES and FXAA stay on. All presets use identical navigation and collision geometry.

Map and elevation JSON total 5,454,505 bytes. Vite produces two Brotli files totalling 1,438,051 bytes. The browser fetches both datasets once and streams the meshes locally. The new Draco street pack is 28,760 bytes. Four independent sockets on localhost measured a 3,061-byte JSON snapshot and 5.4 kB/s compressed for one receiving client. The reported simulation tick moving average in that sample was 0.085 ms.

Reproduce after building, one run at a time.

```sh
sh tests/server-run.sh node tests/perf.mjs
ONLY=0 DRIVE=1 sh tests/server-run.sh node tests/perf.mjs
ONLY=0 DRIVE=1 DYNAMIC=1 sh tests/server-run.sh node tests/perf.mjs
DISTRICT=1 OUTAGE=1 sh tests/server-run.sh node tests/network.mjs
```

## 2026-12-20 · Night mail

Measured [the previous depot](tests/results/winter-depot.log) and [this build](tests/results/night-mail.log) on Intel HD 630 in Brave. Each sample covers approximately six seconds at the kit in a 1920 × 1080 viewport. Adaptive resolution was off. The last two columns come from the overlay.

Preset | Internal pixels | Previous FPS | Current FPS | 95th percentile frame time | Draws | Triangles
---|---|---:|---:|---:|---:|---:
Low | 1075 × 604 | 25.1 | 23.0 | 50.1 ms | 332 | 312,098
Medium | 1440 × 810 | 16.7 | 15.9 | 83.3 ms | 373 | 369,448
High | 1920 × 1080 | 10.2 | 9.5 | 149.9 ms | 373 | 369,448
Ultra | 2342 × 1317 | 7.1 | 7.3 | 150.1 ms | 373 | 369,448

The finer, indexed terrain and kiosks add triangles. Rendering limits the terrain to a moving band of rows. The client also drops sections beyond the quality radius plus two, keeping the shared Blender meshes and materials. The [19-camera test](tests/results/world.log) visited the two alignments, returned to the depot and reached Saulėtekis in a single session. It retained between 7 and 17 section groups. The absolute bound at High is 22 including both sides of the fork. Draco decoding uses up to two workers.

Two early browser runs were interrupted on a machine with substantial swap use. The cause was not established. The [full solo run](tests/results/solo.log) completed in 412.27 seconds at Low with a 1120 × 630 viewport, including three side trips. That run checked playability and console errors. The frame timings above are stationary samples only. Desktop activity can shift results across runs. Low with adaptive resolution is recommended on this GPU.

The [four-client test](tests/results/multiplayer.log) observed a 2,576-byte JSON snapshot and 4.6 kB/s of compressed inbound data for one client on localhost. All four clients acknowledged input 100. The separate two-browser run exercised the shared inventory, a scout leaving and returning to the bus, and a synthetic audio track. Internet, relay and sustained load measurements remain open.

## 2026-12-20 · Stop lighting and the Neris

Measured the [starting build](tests/results/winter-baseline.log) at revision `42d0a3b` and the [updated build](tests/results/winter-depot.log) on the same Intel HD 630 in Brave. Each production run used `tests/perf.mjs`, a 1920 × 1080 viewport, adaptive resolution off and the player standing still by the kit. The overlay records a single frame, and the FPS column averages about six seconds per preset.

Preset | Internal pixels | Original FPS | Updated FPS | Updated 95th percentile | Draws before / after | Triangles before / after
---|---|---:|---:|---:|---:|---:
Low | 1075 × 604 | 19.9 | 25.1 | 50.1 ms | 2,033 / 330 | 2,505,627 / 263,902
Medium | 1440 × 810 | 11.3 | 16.7 | 83.3 ms | 2,190 / 370 | 2,725,612 / 321,158
High | 1920 × 1080 | 6.4 | 10.2 | 116.7 ms | 2,225 / 370 | 2,770,500 / 321,158
Ultra | 2342 × 1317 | 4.1 | 7.1 | 166.6 ms | 2,225 / 370 | 2,770,500 / 321,158

The parked trolleybus reuses its directional and local shadow maps. Seven local lights remain active, with up to two casting shadows on High and Ultra, one on Medium and none on Low. Low retains directional shadows. Medium uses bloom without multisampling while playing. High uses two samples, Ultra four. The stop shelter adds 23 KiB of compressed geometry. The city culls distant sections in dense fog.

A first switch from Medium to Low caused the initial revision of this update to exceed the browser test’s 7.5 s timeout. All presets now share the same shadow sampler count and final colour pass. Each inactive local shadow has zero intensity and stops refreshing after its first render. Low skips both blur passes. In a separate 1280 × 720 Brave check, the time from choosing Low to completing the volume change and Back click fell from about 8 s to 0.25 s. A cold start still took about 12 s on this machine.

These short runs exclude driving, where the moving bus invalidates shadows and the mirrors add extra work. Desktop load varies between samples. Low with adaptive resolution is the best starting point on this machine. Higher presets are primarily useful here for inspection and screenshots.

## 2026-12-19 · Winter depot

Playwright ran the production build on an Intel Core i3-7100, Intel HD Graphics 630 (KBL GT2), 16 GB of RAM and Arch Linux. Headless Brave reported hardware ANGLE over Mesa OpenGL ES 3.2. The player stood at the depot facing 1615 at a 1920 × 1080 viewport, with the performance overlay on and adaptive resolution off. The test samples animation frame timestamps for about six seconds per preset following a 2.1 s settling period.

The control run used the original e799adf client, model and server on the same machine. The remaining columns describe the revised build. See the [control log](tests/results/performance-before.log) and [updated measurements](tests/results/performance.log).

Preset | Internal pixels | Original FPS | Frames / seconds | Updated FPS | 95th percentile frame | Calls | Triangles
---|---|---:|---|---:|---:|---:|---:
Low | 1075 × 604 | 41.1 | 262 / 6.017 | 43.5 | 33.4 ms | 211 | 168983
Medium | 1440 × 810 | 30.7 | 211 / 6.017 | 35.1 | 49.9 ms | 222 | 178911
High | 1920 × 1080 | 18.8 | 123 / 6.033 | 20.4 | 66.7 ms | 242 | 186654
Ultra | 2342 × 1317 | 12.5 | 90 / 6.017 | 15.0 | 83.4 ms | 242 | 186654

The numbers are individual samples. Desktop load varied, so the differences do not establish a repeatable speedup. An earlier pass before the draw order and face culling changes fell to 18.5 FPS on Low and 16.3 on Medium. The original measurements from December 18 were 41.4 and 31.4 respectively. These depot runs exclude the mirror updates while driving, co-op and the full trip. The Low preset still falls short of 60 FPS.

Start on Low with adaptive resolution on this GPU. Use F3 to see FPS, smoothed frame time, scale, calls, triangles, texture count, crew count, socket round-trip and server loop work time. Settings can adjust scale independently. High and Ultra add multisampling, lens scatter and greater visibility distance. The menu also uses the multisample pass at Medium. The adaptive controller operates during gameplay.

## Rendering costs

- The Meshopt GLB grew from 1,765,512 to 4,337,732 bytes. It includes 123,913 triangles, repeating paint UVs and a second UV set for the 2048 × 2048 occlusion atlas. The packed PNG uses 747,110 bytes. The browser batches rigid primitives by material and culls the hidden sides of closed pieces. The shell draws early so it can occlude later work.
- The city uses instanced trees and facades in cached 64 m sections. The wet road and snow ground draw late in the opaque pass. One 768 × 1024 texture packs the road normal and roughness. The menu projects a 640 × 360 reflection onto wet areas and refreshes it at most about three times per second. There is no planar reflection pass during play.
- The driver-side mirror uses a 128 × 256 target and the cabin monitor uses 240 × 128. Their updates are staggered, once each per 12 driving frames on Low and Medium or per six on High and Ultra. The main view alone sees the mirror faces.
- Snow is a single GPU point draw. A ring of meshes limits footprint cost. A textured chassis shadow remains level during suspension motion. The inspection scene also uses a directional shadow map.

Reproduce with `npm run build` then `sh tests/server-run.sh node tests/perf.mjs`. Prefix with ONLY=0, 1, 2 or 3 for one preset. Run one browser benchmark at a time.

## City districts, 2026-12-19

Twelve fixed views along the route, High, 1280 × 720, in Chrome on a Windows desktop. Frame rate stayed at the 75 Hz display cap in every view, before and after, so these runs do not show the headroom left. The HD 630 was not retested.

View | Draws before | Draws after | Triangles before | Triangles after
---|---:|---:|---:|---:
Estate, 235 m | 258 | 274 | 182,194 | 192,600
Old town entry, 610 m | 295 | 331 | 205,746 | 199,268
Old town, 1120 m | 284 | 318 | 204,114 | 178,600
Bridge approach, 1775 m | 252 | 266 | 164,814 | 170,084
All twelve views | 2,771 | 3,011 | 1,829,119 | 1,833,077

## Roadside models and surroundings, 2026-12-19

Frame cost with the display cap removed: the chase view is rendered and one pixel is read back so the GPU must finish. Median of 200 frames, averaged over four places (235, 610, 1120 and 1512 m) and two rounds, 1280 × 720, same Windows desktop. Before is commit b46527c, ahead of the city districts.

Preset | Before | After
---|---:|---:
Low | 2.7 ms | 3.2 ms
High | 3.5 ms | 3.8 ms

Over the twelve route views on High, triangles rose by about 24 % and draws by about 7 % compared with the city districts alone. The HD 630 was not retested.

## Winter microdistrict overhaul, 2026-12-20

Re-measured the production build on the same Intel Core i3-7100 / Intel HD Graphics 630 (KBL GT2) Arch Linux machine using `sh tests/server-run.sh node tests/perf.mjs` (1920 × 1080 viewport, depot view, adaptive resolution off). World assets are Draco-compressed GLBs with embedded WebP textures (1.96 MB total across six packs), rendered with GPU `InstancedMesh`, deduplicated snow materials, lean `Panel9Far` background LOD, lightweight Lambert/Phong matte shaders, a 4-light priority pool, and quarter-resolution separable bloom on High/Ultra.

Preset | Internal pixels | Mean FPS | 95th percentile frame | Calls | Triangles | Textures
---|---|---:|---:|---:|---:|---:
Low | 1075 × 604 | 36.6 | 33.4 ms | 307 | 234,097 | 72
Medium | 1440 × 810 | 25.9 | 50.1 ms | 353 | 283,419 | 72
High | 1920 × 1080 | 15.0 | 83.4 ms | 394 | 324,008 | 76
Ultra | 2342 × 1317 | 10.6 | 116.7 ms | 394 | 324,008 | 76

Low p95 frame time (33.4 ms) matches the pre-overhaul baseline on HD 630 despite dense 3D panel blocks, kiosks, courtyard parking, snowbanks, and winter foliage. This run covered the HD 630 only.

## Snowfall, road wear and sculpted snow verges polish, 2026-12-20

Re-measured on the same Intel Core i3-7100 / Intel HD Graphics 630 (KBL GT2) Arch Linux machine using `sh tests/server-run.sh node tests/perf.mjs` (1920 × 1080 viewport, depot view, adaptive resolution off) after adding the upward-shifted 3-layer lamp-lit snowfall shader (early vertex culling), continuous 3D sculpted snow verges, separate normal-mapped ploughed curb snowbanks, and 3D road potholes/slush/salt bins. Switching distant terrain, foliage snow, and courtyard asphalt to lightweight `MeshLambertMaterial` while retaining normal-mapped relief on roadside snowbanks and `trinkelės` walkways recovered ~3× FPS over an intermediate all-Phong pass:

Preset | Internal pixels | Mean FPS | 95th percentile frame | Calls | Triangles | Textures
---|---|---:|---:|---:|---:|---:
Low | 1075 × 604 | 32.2 | 50.0 ms | 311 | 246,051 | 74
Medium | 1440 × 810 | 25.9 | 50.1 ms | 357 | 298,777 | 74
High | 1920 × 1080 | 13.8 | 100.0 ms | 398 | 341,570 | 78
Ultra | 2342 × 1317 | 10.8 | 116.7 ms | 398 | 341,570 | 78

Medium (25.9 FPS, 50.1 ms p95) matches the pre-polish overhaul baseline and Ultra improved slightly (10.6 -> 10.8 FPS) with flicker-free `UnsignedByteType` MSAA + bloom targets.

## Network smoothness

tests/wan.ts runs the real client link, command queue and simulation on a virtual clock with latency, jitter and stalls. The table compares the 2026-12-18 client with the 2026-12-19 rewrite. Stutter is the 99th percentile change of the drawn bus speed between consecutive 60 Hz frames. The bus travels at roughly 10 m/s. Response is the time from pressing forward to visible movement.

Link, each way | Client | Driver stutter | Passenger stutter | Peak drawn bus speed | Walk response
---|---|---:|---:|---:|---:
1 ms, 2 ms jitter | old | 8.1 m/s | 8.3 m/s | 15 m/s | 20 ms
1 ms, 2 ms jitter | new | 0.6 m/s | 0.4 m/s | 12 m/s | 20 ms
25 ms, 15 ms jitter | old | 11.2 m/s | 10.4 m/s | 24 m/s | 120 ms
25 ms, 15 ms jitter | new | 0.8 m/s | 0.3 m/s | 12 m/s | 20 ms
50 ms, 40 ms jitter, 200 ms stalls | old | 32.4 m/s | 23.9 m/s | 128 m/s | 203 ms
50 ms, 40 ms jitter, 200 ms stalls | new | 0.9 m/s | 0.8 m/s | 12 m/s | 20 ms

With four idle players in the localhost protocol test a 2.2 kB snapshot costs 3.1 kB/s per client on the wire. Movement raises this figure. F3 shows the round trip and the interpolation buffer.
