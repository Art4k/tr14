# Development log

## 2026-12-30 · A single caged bulb on each landing

Both nine-storey stairwells at Didlaukio g. 27 now rely on a [warm ceiling lamp](screenshots/didlaukio27/bulb.jpg). Removed the indoor sky reflections, window and doorway lights, glowing sills and backlit lift controls. The new fixture has a spun shade, rounded opal diffuser and wire guard. The two nearest lamps cast shadows. A local estimate of the light reflected off concrete helps distinguish the edges of the steps. First-person gloves and sleeves use the same timed lamps.

[Dust and litter](screenshots/didlaukio27/dust.jpg) collect beside the rails. [Boot prints](screenshots/didlaukio27/bootprints.jpg) cross the concrete. The walls have water streaks and layers of peeling oil paint. Rust has eaten into the rails and lift doors. Folded bills, bottles, cigarette ends and loose plaster vary by floor. These details stay in the rendered floor batches and leave the server’s walking surfaces unchanged.

WebGPU checks covered all 18 landings plus the entrance steps, window bay, flat 7 and return flight by day and at night. See the [brightness measurements](PERFORMANCE.md#2026-12-30--bulb-lighting-and-worn-stairwell-surfaces). Additional checks covered 17 Ultra night views and 21 Medium daylight views. In a [solo game](screenshots/didlaukio27/walk.jpg) the player resumed between floors 8 and 9, climbed the last flight and switched the flashlight on and off. The stair lights went out after 48 seconds at rest and came back on with movement.

`npm run build` and all 130 tests passed. New tests check that only the opal diffusers carry an emissive finish and that each floor’s litter remains in bounds, varies between floors and survives a reload in the same positions. Two independent Škoda clients passed `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs` on WebGPU, including both routes, boarding, driving, reconnect and restart.

Blender 5.3.1 rebuilt both vehicles and the crew in an isolated copy. The daylight inspection angles and comparison completed. Ikarus and crew binaries matched. Škoda nodes, positions, indices and normals matched, with UV differences below 2.39 × 10⁻⁷. The game retains the original fleet files.

## 2026-12-30 · Worn entrance steps and dimmer stairwells

The [six west entrance risers](screenshots/didlaukio27/risers.jpg) now have separate bands of worn paint, with grey concrete showing through along the walking line. The colour, tangent normal and roughness maps share the same scuff mask. Reversing the full width of each alternating tread keeps the grain continuous across its six sections. The regression test checks the texture joins, six occupied atlas rows and the colour balance of the paint.

Both stairwells use a narrower warm pool below each caged bulb, less reflected skylight, lower indirect fill and dimmer window panes. Light from adjacent landings falls off earlier on the way up. The timing, flashlight strength and exterior lighting settings are unchanged. Compare the [daylight stair](screenshots/didlaukio27/stair-7.jpg), [same stair at night](screenshots/didlaukio27/stair-7-night.jpg) and [ninth-floor return](screenshots/didlaukio27/top-return-night.jpg).

WebGPU checks used 18 fixed cameras on the apartment landings plus four more at the entrance, stair and window. Each camera was captured in daylight and at night before and after the change. The [brightness comparison](PERFORMANCE.md#2026-12-30--entrance-wear-and-landing-light-levels) covers both cores. A separate set of 13 Ultra night views checked the effect of post-processing.

`npm run build` and all 128 tests passed. A [solo player](screenshots/didlaukio27/walk.jpg) resumed on the last half-landing, walked to floor 9 and toggled the flashlight. The lamp went dark after 48 seconds at rest and came back on when the player moved. Two independent Low clients passed `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs`, including driving, reconnect and restart.

After the tread UV correction, Blender 5.3.1 rebuilt the fleet in an isolated copy. The daylight inspection angles and comparison completed. Ikarus and crew binaries matched. Škoda nodes, positions, indices and normals matched, with UV differences below 2.39 × 10⁻⁷. The original fleet assets remain in the game.

To inspect the entrance and number 7 on a production build, run the following command. Omit `DAY=1` for night.

```sh
mkdir -p .tools/d27/light
DAY=1 QUALITY=1 WIDTH=1350 HEIGHT=900 OUT=.tools/d27/light \
  sh tests/server-run.sh node tests/baltViews.mjs \
  -87.96,356.84,180,2.016,-28,91 -87.97,358.01,180,4.8201,9,81
```

## 2026-12-30 · Two walkable stairwells at Didlaukio g. 27

Enter the right leaf of either pair of courtyard doors. The [west lobby](screenshots/didlaukio27/lobby.jpg) leads to flats 1–36 and the [east entrance](screenshots/didlaukio27/east-entrance.jpg) to 37–72. Both connect to nine full landings, eight intermediate landings and a [guarded top floor](screenshots/didlaukio27/top-return.jpg). The [plan notes](geodata/ARCHITECTURE.md#interior-plan-and-winter-lighting) distinguish the municipal series drawing and building inventory from choices based on the three supplied interior images.

The [oak door in daylight](screenshots/didlaukio27/stair-7.jpg) and [under the timer light](screenshots/didlaukio27/stair-7-night.jpg), [flats on the ninth floor](screenshots/didlaukio27/flats-9.jpg), [bicycle beside the refuse chute](screenshots/didlaukio27/bicycle.jpg) and [lift notices](screenshots/didlaukio27/lift.jpg) share two [locally baked PBR atlases](ASSET_LICENSES.md#stairwell-materials). The cabinet, boxes, mail slots, stair rails and utility fittings have their own geometry. The [daytime landing](screenshots/didlaukio27/landing.jpg) and [same landing at night](screenshots/didlaukio27/return.jpg) show the balance between the caged bulb and the frosted windows. A few occupied flats have light at the sill and a quiet cooking cue nearby.

The server resolves each movement against the current flight, landing or exterior surface and keeps co-op exchanges and rescues on the same level. Peer interpolation and local movement prediction include height. Snow stops indoors, footsteps change to concrete, outdoor sounds soften and the first three radiators give a little warmth. The status panel identifies the floor or half-flight in Lithuanian and English.

`npm test` passed 127 tests, including street-to-ninth-floor round trips in both cores at 30, 60 and 144 Hz. Centre-line rays verified the depth of wear on all 271 treads. The suite also checks the guard rails, lift shafts, lower radiators, cross-floor separation, finite vertex attributes, texture dimensions and roughness. Repeating `node assets/stairwell.mjs` produced byte-identical sheets. `npm run build` passed.

In an isolated solo save, a WebGPU client [resumed on the last half-landing](screenshots/didlaukio27/walk.jpg), climbed to the ninth floor using W and switched the torch on and off with F. After 49 seconds at rest the light was out. Moving back onto the stair switched it on again. The server reported 181.594 m at the landing. A second keyboard run on the production build checked the change from floors 8–9 to floor 9 on the HUD and confirmed that the torch still worked.

Two independent Škoda clients passed `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs` on WebGPU, including the shared marker, both routes, boarding, driving, reconnect and restart. The stairwell movement tests and solo save covered the interior separately.

Blender 5.3.1 rebuilt the fleet in an isolated copy using the existing generators. The daylight inspection angles and comparison completed for the fleet. Crew and Ikarus files matched byte for byte. The Škoda had identical nodes, positions, indices and normals, with UV differences up to 2.39 × 10⁻⁷. The game retains the existing vehicle files.

After a production build, reproduce the west doorway, number 7 and top landing from the project root.

```sh
mkdir -p .tools/d27/check
DAY=1 QUALITY=1 WIDTH=1350 HEIGHT=900 OUT=.tools/d27/check \
  sh tests/server-run.sh node tests/baltViews.mjs \
  -87.97,356.32,180,2.0112,4,79 -87.97,358.01,180,4.8201,9,81 -64.29,361.41,353,25.4885,-17,105
```

## 2026-12-30 · Balcony alignment and winter planting at Didlaukio g. 27

Compare the [previous corner](screenshots/didlaukio27/shutter-before.jpg) with the [same camera after the changes](screenshots/didlaukio27/shutter.jpg). The west shutter is clear of the balcony, and the bottom and top edges of the enclosure follow the apartment windows. The height checks cover 60 glazed fronts and 120 side panes at all three detail levels. Open bays retain their guards. The nine floors, 72 households and 144 room-light channels remain intact.

The [planting strip](screenshots/didlaukio27/garden.jpg) follows the tree group between the stairwells in the supplied views. Five trunks share positions with the collision grid. Short evergreen sprays, bare branches and dried grasses emerge from uneven, continuous [snowbanks](screenshots/didlaukio27/pavement.jpg). The doorway approaches cut through the kerb piles. Near the [west steps](screenshots/didlaukio27/footsteps.jpg), alternating boot marks cross the older scuffed path. Curled receipts, dented cans and leaves follow the slopes of individual flags.

A 5 cm sampling grid found local peaks of 0.87 m in the beds and 0.61 m along the kerb. The tests check clear approaches, the unobstructed central walk and the height of the flagstones. Replaying walking input at 30, 60 and 144 updates per second reached both main and refuse doors, the open lobby and the return to the street. A separate trace crossed 47.92 m of the pavement in both directions at all three input rates without a collision or change in walking height.

Captured 24 daylight views at Medium and 12 night views at Ultra on Intel Gen 9 WebGPU. The first night capture stopped after five images and a second run saved the remaining seven. See the [shutter under snowfall](screenshots/didlaukio27/shutter-night.jpg) and [night planting](screenshots/didlaukio27/garden-night.jpg).

All 123 tests and the production build passed. Two independent Škoda clients passed `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs` on WebGPU. The run covered the shared marker, both routes, boarding, driving, reconnect and restart.

Rebuilt the fleet with Blender 5.3.1 in an isolated copy using identical generator inputs. The Škoda and Ikarus inspection views and comparison completed. The Ikarus and crew binaries matched the checked-in assets. Škoda node transforms, positions, normals and indices matched. The largest texture-coordinate difference was below 2.39 × 10⁻⁷. The shipping models are unchanged.

To reproduce the shutter, planting and boot marks after a production build, run the following from the project root.

```sh
mkdir -p .tools/d27/yard/check
DAY=1 QUALITY=1 WIDTH=1260 HEIGHT=840 OUT=.tools/d27/yard/check \
  sh tests/server-run.sh node tests/baltViews.mjs \
  -97.1,351.1,145,1.58,10,75 -78.3,346.7,171,1.62,13,85 -89.8,352.19,134,1.27,-33,81
```

## 2026-12-30 · Didlaukio g. 27 courtyard and west wall

Rebuilt both entrances from the nine new references. The [east entrance](screenshots/didlaukio27/east-entrance.jpg) has a pale refuse-room door to the left of the green double doors, a chipped four-step stair and a single handrail. The [west entrance](screenshots/didlaukio27/entrance.jpg) has a ribbed refuse door, a lower two-step landing and an open maroon leaf revealing the [stair flight](screenshots/didlaukio27/lobby.jpg). Each bay is recessed beneath the slotted tower. The [east](screenshots/didlaukio27/east-entrance-night.jpg) and [west](screenshots/didlaukio27/entrance-night.jpg) lamps light the steps and spill onto the door faces.

The [courtyard](screenshots/didlaukio27/courtyard.jpg) now has missing mosaic tiles, mixed timber and PVC frames, lowered shutters, small rail markings, patched concrete and winter shrubs. Added an original [west gable piece](screenshots/didlaukio27/gable.jpg) across the plinth and red precast panels. The [pavement](screenshots/didlaukio27/pavement.jpg) follows the grade around that corner. Its 650 flags share a snow layer with crossing footprints, cracked joints and broken kerbs. See the [photograph analysis and sources](geodata/ARCHITECTURE.md#courtyard-photographs-and-winter-treatment) for the estimates.

The shared collision outline admits walkers to both bays and the west lobby. The original survey ring still drives the roof. An input trace through `walk()` at 30, 60 and 144 updates per second climbed each stair, approached the main door, crossed to the refuse room and returned to the street. The east trace reached 0.95 m into the recess. The west trace passed the open door and stopped 1.77–1.80 m behind the facade.

All 121 tests and the production build passed. Both atlases reproduced byte for byte in a separate bake. The final WebGPU run covered 22 Medium daylight cameras and 9 Ultra night cameras, including the [courtyard lights](screenshots/didlaukio27/courtyard-night.jpg), with no browser or GPU validation errors. The isolated Blender 5.3.1 rebuild, both fleet inspection sets and the daylight comparison completed. The Ikarus and crew binaries matched. The Škoda matched node names, geometry and indices with a maximum UV difference of 2.4 × 10⁻⁷. The shipped vehicles remain unchanged.

The two independent WebGPU clients passed `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs`, including the shared map marker, both routes, boarding, driving, reconnect and restart.

## 2026-12-30 · Didlaukio g. 27 reference corrections

The [before](screenshots/didlaukio27/plinth-before.jpg) and [after](screenshots/didlaukio27/plinth.jpg) captures use the same eye height and camera. The first apartment floor rose 1.543 m from elevation 158.451 to 159.994. It now sits 0.953 m above the west entrance and 1.660 m above the east entrance. Both four-step approaches still start at the original terrain. The 2.70 m storey spacing raises the roof by 0.423 m while keeping all nine floors level. See the [section and sources](geodata/ARCHITECTURE.md#didlaukio-g-27) for the survey and the estimated dimensions.

Compared the generated meshes at commit `530c956` and after the change against the same 0.5 m snow grid. The minimum sill clearance at the two ends of each ordinary apartment window rose from 0.48 to 1.92 m. Sampling eleven points along each balcony front found the lowest underside 1.21 m above the snow. It previously sank 0.33 m into it.

The [courtyard](screenshots/didlaukio27/courtyard.jpg) and [street](screenshots/didlaukio27/street.jpg) now mix painted wood, stained pine, brown timber, metal sliders and white replacement frames. The [balconies](screenshots/didlaukio27/balconies.jpg) include eight open bays and 64 full or partial enclosures. The [gable](screenshots/didlaukio27/gable.jpg) and rail panels have exposed aggregate, chipped paint and runoff. Two original spray marks fade into the damp plinth. The [older west entry](screenshots/didlaukio27/entrance.jpg) and [replacement east entry](screenshots/didlaukio27/east-entrance.jpg) retain the original locations.

All 120 tests and the production build passed. The new checks compare the widths, colours and counts of full-height front jambs at all three detail levels. They also verify that the two landings remain below the flats and that the uphill windows and balconies stay clear of the snow. The two exterior maps reproduced byte for byte in a separate bake. Seventeen Medium daylight and seven Ultra night views completed without browser or WebGPU validation errors. The [same corner at night](screenshots/didlaukio27/plinth-night.jpg) and [lit window detail](screenshots/didlaukio27/windows-night.jpg) show the shared room lighting behind the new frames.

The isolated Blender 5.3.1 fleet rebuild, Škoda and Ikarus inspection sets and comparison completed. Crew and Ikarus matched the shipped models byte for byte. The Škoda model had matching nodes, positions, normals and indices with a maximum UV difference of 2.4 × 10⁻⁷. The shipped models remain unchanged.

The two-client Baltupiai run initially timed out on the shared marker during heavy memory pressure. With more memory available, the unchanged `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs` passed the marker, both routes, boarding, driving, reconnect and restart. The successful run took 2 min 50 s and peaked at 5.5 GiB across the test service.

## 2026-12-30 · Didlaukio g. 27, first version

Rebuilt the 1978 nine-storey block at its surveyed Baltupiai location. The [previous street view](screenshots/didlaukio27/street-before.jpg) and [new street view](screenshots/didlaukio27/street.jpg) use the same camera. The two slotted [courtyard stairwells](screenshots/didlaukio27/courtyard.jpg) flank stacks of [open and glazed balconies](screenshots/didlaukio27/balconies.jpg). The adjoining five-storey wing at no. 25 now uses the pale panel finish visible in the street photo.

Each of the 72 flats has two lighting channels. The [west](screenshots/didlaukio27/entrance.jpg) and [east](screenshots/didlaukio27/east-entrance.jpg) entrances have their own ground heights, four walkable steps, timber doors, grilles, intercoms and weathered canopies. The shared layout drives the balcony collision boundaries and the cleared approaches. The new concrete maps include roughness and normal detail. [Street lighting](screenshots/didlaukio27/street-night.jpg), [apartment windows](screenshots/didlaukio27/windows-night.jpg) and [entry lighting](screenshots/didlaukio27/entrance-night.jpg) were checked at Ultra in falling snow.

The production build and all 119 tests passed. The geometry checks cover the painted balcony faces on all nine storeys, household IDs at all three detail levels, the two snowy approaches, stair heights, collision and the texture channels. Sixteen daylight captures and five Ultra night captures completed without WebGPU validation errors.

The independent WebGPU clients passed the Baltupiai run with `DISTRICT=1 LOW=1 sh tests/server-run.sh node tests/browser.mjs`, including a shared marker, both routes, boarding, driving, reconnect and restart. A separate bake reproduced both exterior WebPs byte for byte.

The isolated Blender 5.3.1 rebuild and both vehicle inspection sets completed, including the daylight comparison. Ikarus and crew output matched byte for byte. Škoda nodes, positions, normals and indices matched, with a maximum UV difference of 1.2 × 10⁻⁷. The checked-in vehicle files are unchanged.

## 2026-12-29 · Dry winter streets

Baltupiai and Classic now share matte asphalt, broken patches of powder and dried salt along the wheel paths. Car chevrons, twin tyres and an older offset track each have their own tread pitch. Crossing traffic clears both directions at junctions. The [four ambientCG materials](ASSET_LICENSES.md#winter-ground-surfaces) load during departure and share a single WebGPU texture array.

The Baltupiai snowbanks and pavement now use one continuous surface. A rounded join preserves the raised crest and the sandy face toward the road. Fine snow detail comes from the material normals. Removing the bright square pattern leaves airborne flakes visible against the snow.

| Didlaukio Street | Previous | Current |
|---|---|---|
| Carriageway | [Glossy ruts](screenshots/ground/road-before.jpg) | [Dry salt and tyre tracks](screenshots/ground/road.jpg) |
| Pavement | [Separate ridge and bright squares](screenshots/ground/bank-before.jpg) | [Blended snowbank](screenshots/ground/bank.jpg) and [reverse angle](screenshots/ground/pavement.jpg) |

Daylight views show [tread patterns](screenshots/ground/treads.jpg) and [footprints over paving](screenshots/ground/footpath.jpg). Night checks covered [Ultra reflections](screenshots/ground/ultra.jpg), five Classic views and [driving in Baltupiai](screenshots/ground/driving.jpg). The production build and all 116 tests passed. The WebGPU snow test saw 417 terrain updates, restored 6,013 cells after reconnecting and confirmed a clean restart.

The independent Classic clients passed delivery, driver handover, reconnect, synchronized restart and solo continue on Low. A separate Blender 5.3.1 build produced both daylight inspection sets, the Škoda comparison and the overlay. The Ikarus and crew binaries matched the checked-in assets exactly. The Škoda had identical positions, indices, normals and nodes with a maximum UV difference below 0.00000024. The shipped models and six reference photos are unchanged.

## 2026-12-29 · Ikarus menu artwork

The [title screen](screenshots/dispatch/title.jpg) now shows a blue and yellow Ikarus 260 on a snowy Vilnius street without overhead wires or trolley poles. The [phone layout](screenshots/dispatch/phone.jpg), [settings](screenshots/dispatch/settings.jpg), [loading screen](screenshots/dispatch/loading.jpg) and [WebGPU guide](screenshots/dispatch/setup.jpg) reuse the same illustration. Vehicle selection, saved shifts and the in-game overhead network are unchanged.

The production build and all 113 tests passed. Browser checks covered the menu, both lobby forms, vehicle selection, cancellation during loading and five WebGPU setup cases. The artwork was checked at 390 × 844, 1280 × 720 and 1680 × 720.

## 2026-12-29 · Technical and architectural pass

Completed Track D (world decoupling, module boundaries, binary survey loading on Node, and compact/delta snapshot sync) without changing gameplay rules or objectives:

- Added `shared/worldAdapter.ts` (`WorldAdapter` interface, `classicWorld`, `baltupiaiWorld`, `worldFor`, `resolveWorld`, `worldHeight`) and moved map-specific queries (`groundHeight`, `roadHit`, `restAttitude`, `isWired`, `gridLive`, `courseAt`, `routeS`, `progressS`, `resolveMove`) out of `shared/vehicle.ts`, `shared/guidance.ts`, `shared/suspension.ts`, and `shared/busDynamics.ts`.
- Split pure simulation types (`VehicleUpgrades`, `defaultVehicleUpgrades`, `emptyPayload`, `Payload` in `shared/busPhysicsConfig.ts`), moved `sideStreetKeepouts` into `shared/route.ts`, extracted `roofPivot` into `shared/catenary.ts`, and added explicit boundary barrels `shared/sim/index.ts` and `shared/gameplay/index.ts`. Verified via `tests/worldAdapter.test.ts` that `shared/sim/index.ts` has zero transitive imports from gameplay modules (`game.ts`, `career.ts`, `expedition.ts`, `tickets.ts`, `payload.ts`).
- Switched production Node startup (`server/main.ts`) to decode `dist/baltupiai/survey.bin` directly via `shared/baltBin.ts` (keeping JSON fallback in development).
- Added `shared/snapshot.ts` (`packFast`, `quantizeValue`, `diffSnapshot`, `applySnapshotDelta`) wired into `server/inbox.ts`, `server/main.ts`, and `client/net.ts`. Legacy full `m.state` snapshots remain default for compatibility while clients opting in via `delta: true` (or `?delta=1` in the browser) receive recursive structural deltas with `$del` tombstones.
- Updated `ARCHITECTURE.md` and added `tests/worldAdapter.test.ts`, `tests/snapshot.test.ts`, and a live `verifyDeltaClient()` check in `tests/network.mjs`.

Verified with `npm run build` (`1.13 s`, 0 errors, 0 warnings), `npm test` (`113/113`), `tests/network.mjs` (Classic delta `63.8%` smaller), `SNOW=1 DISTRICT=1 tests/network.mjs` (Baltupiai delta `66.0%` smaller), `tests/snow.mjs`, `DISTRICT=1 tests/browser.mjs`, and `LOW=1 tests/browser.mjs` (Classic two-client + solo Continue). See [PERFORMANCE.md](PERFORMANCE.md) for measurements.

## 2026-12-29 · Mechanical and audio realism pass

Completed Track C (mechanical, cab, and Web Audio realism):

- Added axis-slide grazing collision resolution (`shared/vehicle.ts`) and physical kerb lips (`shared/winterRoad.ts`).
- Added ABS reservoir venting and gear-dependent Ikarus engine braking (`shared/busDynamics.ts`), low-air pneumatic door speed scaling, Ikarus coolant warm-up/cool-down coupled to cabin heat, and auto-cancelling turn signals + hazards (`shared/vehicle.ts`, `shared/game.ts`, `client/vehicleSample.ts`).
- Wired driver-only `[` / `]` / `\` indicator bindings and progressive analog gamepad steering (`client/main.ts`), live Škoda voltage sag / ammeter / saloon dimming, Ikarus coolant gauge, green dash LEDs (`client/instruments.ts`, `client/ikarus.ts`, `client/vehicle.ts`), exterior amber blinkers (`client/scene.ts`), and damped spring-seat cab camera (`client/play.ts`).
- Upgraded `client/audio.ts` with synthesized cabin reverb (`ConvolverNode`), Škoda thyristor whine and contactor clicks, ABS chatter, pressure-scaled brake hiss, turn-signal relay clicks, telemetry-driven slush sizzle / snow drag / suspension thumps, wire wind, and sleet patter.

Verified with `npm run build` (`1.32 s`), `npm test` (`108/108`), `tests/handling.mjs`, `tests/snow.mjs`, `DISTRICT=1 node tests/browser.mjs` (Škoda), `DISTRICT=1 IKARUS=1 node tests/browser.mjs` (Ikarus), and `LOW=1 node tests/browser.mjs` (Classic two-client). Both cab captures (`.tools/c-balt/balt-cab.jpg`, `.tools/c-ikarus/balt-cab.jpg`) inspected cleanly.

## 2026-12-29 · Visual and lighting realism pass

Completed Track B (visual and lighting realism):

- Added `client/heightfield.ts` (`256 × 256` `R8Unorm` roof heightfield) wired into `froxel.ts` and `probeVolume.ts` to block fog and bounce-light leakage through buildings.
- Upgraded `client/windscreen.ts` with droplet-normal environment reflections, warm amber rim glints, and interior cabin reflections when lights are on; extended dynamic frost and interior reflection to side windows in `client/surfaces.ts` and `client/vehicle.ts`.
- Switched `client/screenLight.ts` SSR lookups to roughness-scaled blur mips (`0.14–0.72` cutoff) for soft wet tarmac streaks, and added the passenger-side (right) exterior mirror in `client/play.ts` staggered into the 1-mirror-per-frame cycle using exact decoded GLB bounds.
- Upgraded `client/slush.ts` to smooth damp clumps plus soft translucent mist billboards, and added `client/vehicleEffects.ts` (Ikarus 260 cold diesel exhaust plume and Škoda 14Tr catenary icing arcs/sparks).
- Added subtle late-shift pre-dawn sky progression (`t > 600 s`) in `client/scene.ts` and deterministic squall rut refill (`storm > 0.55`) with sub-millimetre carry in `shared/snowpack.ts` + `tests/snowpack.test.ts`.

Verified with `npm run build` (`1.15 s`), `npm test` (`106/106`), `tests/lighting.mjs`, `tests/apartments.mjs` (Baltupiai & Classic), `tests/skyline.mjs`, `tests/snow.mjs`, `DISTRICT=1 node tests/browser.mjs` (Škoda), and `DISTRICT=1 IKARUS=1 node tests/browser.mjs` (Ikarus). Visual inspection confirmed exhaust puffs, wheel slush mist, wet amber SSR streaks, windscreen/side-window reflections, and clean MRT/froxel buffers.

## 2026-12-29 · Performance and memory pass

Completed Track A (performance and memory) without altering gameplay simulation:

- Added lossless binary Baltupiai survey encoding (`shared/baltBin.ts`, `tests/baltBin.test.ts`), Vite dev/build emission of `survey.bin` and `survey.bin.br`, and off-thread worker decoding (`client/surveyWorker.ts`). Classic mode skips downloading and parsing the Baltupiai survey altogether.
- Decoupled Classic and Baltupiai via `client/worldCommon.ts` so `scene.ts` dynamically imports only the active map (`baltCity` `41.39 kB` + `baltRoads` `15.75 kB` vs `city` `59.36 kB`). Scoped GLB loading in `client/worldAssets.ts` skips unused packs per mode (`~5.2 MB` / 36 embedded textures skipped in Baltupiai; `balt_props.glb` skipped in Classic) and deduplicates `UrbanPropMat`. Released redundant procedural ground textures/canvases in `client/baltWinter.ts` after packing the `DataArrayTexture`s.
- Kept `dist/index.html` free of `modulepreload` tags for Three.js or map chunks (verified by `tests/webgpu.mjs`), with zero Vite chunk warnings (`chunkSizeWarningLimit: 600` for upstream `three.webgpu.js`).
- Replaced the single-frame six-face probe refresh with a double-buffered amortized 1-face/frame reflection probe (`client/reflectionProbe.ts`).
- Moved `WinterProbes` L2 SH integration to a WebGPU compute shader writing directly to `Storage3DTexture` (`client/probeVolume.ts`), updating `tests/lighting.test.ts` and `tests/apartments.test.ts` for the compute-only interface.
- Fused density injection and scattering in `client/froxel.ts` with temporal reprojection (2 compute dispatches over 3 volumes), enabled half-res temporal SSGI/GTAO/SSS with clamped bilateral reprojection in `client/screenLight.ts`, and added pre-shift `compileAsync` + cab/mirror warmup (`client/play.ts`, `client/main.ts`).

Verified with `npm run build` (`1.34 s`, 0 errors, 0 warnings), `npm test` (`105/105`), `tests/lighting.mjs`, `tests/apartments.mjs` (Baltupiai & Classic), `tests/skyline.mjs`, `tests/webgpu.mjs`, `tests/snow.mjs`, `DISTRICT=1 node tests/browser.mjs`, and `LOW=1 node tests/browser.mjs` (full two-client Classic trip, delivery, handover, reconnect, restart, solo Continue — completed cleanly without OOM). Visual inspection of `.tools/lighting/buffers.png`, `.tools/apartments/start.jpg`, `.tools/skyline/snow.jpg`, `.tools/ruts/driving.jpg`, and `.tools/ruts/tracks.jpg` showed clean lighting, indirect bounce, fog shafts, and reflections. See [PERFORMANCE.md](PERFORMANCE.md) for measurements.

## 2026-12-29 · Winter paths, road junctions and mesh repairs

The [original Didlaukio path](screenshots/terrain/didlaukio-before.jpg) used a rectangular surface over the snow. The [same camera in daylight](screenshots/terrain/didlaukio-after.jpg) and [at night](screenshots/terrain/didlaukio-night.jpg) shows paving exposed through compacted footprints, with wetter patches and irregular edges. A shared mask blends colour, surface normals and roughness across path, stop, cycleway and yard boundaries. Live [wheel ruts](screenshots/terrain/tracks.jpg) add their slope to the blended normals.

At the [Baltupio crossing](screenshots/terrain/baltupio-crossing.jpg), only one road draws the asphalt where two streets meet at grade. The shader carries the transverse tracks through the junction and keeps the upper and lower decks of an overpass separate. Classic now joins the [courtyard sidewalk](screenshots/terrain/classic-courtyard.jpg) and snowbank at shared vertices. The second road at the fork and merge meets the edge of the first. The external camera retracts near obstructions and rises above the roof when crowded against the bus.

Rebuilt the [Škoda](screenshots/reference.jpg), [Ikarus](screenshots/ikarus/reference.jpg), crew, parked cars and district props with Blender 5.3.1. All five exports retained their node hierarchies, transforms and mesh names. Recaptured the daylight inspection angles and regenerated the private reference comparison locally. The original GLBs had 2,136 duplicate and 416 collapsed triangles, 2,028 faces opposing their vertex normals and 40 inward-facing closed components. The same checks passed on 400,973 triangles across all 12 GLBs.

Running `FULL_DISTRICT=1 node_modules/.bin/tsx --test tests/geometry.test.ts` checked 3,202 buildings at three levels of detail. All 10,413,145 building triangles passed after removing shared wall faces and checking winding at GPU precision. A separate grid check found no reversed or collapsed triangles across 23,771,270 road and ploughed bank triangles at two detail levels.

All 104 tests and the production build passed. WebGPU checks covered seven Classic cameras, four Baltupiai daylight views and three Ultra night views. The driving check reached 0.1117 m peak sinkage and restored 6,552 snow cells on reconnect. The Škoda ticket run covered 20 tickets and all three validators. Two independent browsers completed a delivery, driver handover, reconnect and restart before the final Classic sidewalk and junction changes. See [performance notes](PERFORMANCE.md) for the limits on repeat runs.

On the final build, a Classic cab drive passed with steering, wipers, beam changes, retarder and brake checks. A Baltupiai WebGPU guest rejoined an independent host and recovered position and inventory while the vehicle asset was still loading. Four independent network clients passed the authority and reconnect checks.

## 2026-12-29 · Didlaukio night shift

The [title screen](screenshots/dispatch/title.jpg) uses a winter illustration, enamel line number, a perforated ticket cursor and two vehicle profiles. The [settings](screenshots/dispatch/settings.jpg), [lobby and loading flow](screenshots/dispatch/loading.jpg), map, pack, tickets, pause menu, depot and driving displays share the same lettering and colours. The title and lobby forms work before WebGPU starts. Only a request to create, join or resume a shift begins preparing the world. The server still chooses the vehicle and route for a returning crew.

The game now uses English across menus, street captions, historical tickets, cab switches and the departure announcement. The payphone keeps the dial and ring sounds. The former alternate rendering path, language controls, tyre panel and performance display are gone. Only the dedicated inspection views and programmatic vehicle telemetry remain for testing. A binary comparison of the four relabelled GLBs found seven changed image buffers across 113 buffer views. Geometry, materials, animation and pivots were unchanged. All six reference photographs remain outside the build.

A [new district shift](screenshots/dispatch/street.jpg) starts westbound at Didlaukio, elevation 158.18 m, about 27.5 m above the road 480 m back. Three temporary platforms and two courier cases keep all six collections and both rescues ahead of the departure point. The [route map](screenshots/dispatch/map.jpg) draws badge numbers after the connecting lines. Existing saves keep their positions and any unopened dispatch kit stays beside the front door.

- `npm test` passed 99 tests, including both vehicles through both district endings, the new spawn, a pre-departure save on the old approach, workshop and payphone. `npm run build` passed.
- `tests/dispatch.mjs` covered desktop and phone layouts, settings migration, delayed startup, the map, inventory, [cab](screenshots/dispatch/cab.jpg), driving and Continue. The High run waits for the driver view and traction power before accelerating. `tests/webgpu.mjs` covered five setup cases and device loss with manual retry.
- `LOW=1 sh tests/server-run.sh node tests/browser.mjs` exercised two independent Classic players, a handoff, deliveries, meals, chat, disconnection, restart and solo resume. `tests/reconnect.mjs` held the district vehicle download while the returning player reclaimed the same position and inventory.
- `tests/tickets.mjs` exercised all 20 tickets and all three machines in the Škoda. `tests/handling.mjs` checked lamps, wipers, brake lights, driver aids, retarder and the absence of the old F3 panels. `tests/snow.mjs` verified terrain persistence and restart. Four independent district clients matched after driving and reconnecting.

## 2026-12-29 · Apartments after dark

Two minutes pass between the [first courtyard view](screenshots/webgpu/courtyard.jpg) and the [second](screenshots/webgpu/courtyard-later.jpg). The room color behind the glass, nearby spill, snow bounce and light scattered in the air use the same shift time. Window placement comes from the surveyed wall and floor in Baltupiai or the instance and bay in Classic. No room state travels over the network.

The lighting model draws on [Richardson et al. on household activity and available daylight](https://www.sciencedirect.com/science/article/abs/pii/S0378778809000449). Pairs of rooms share a bedtime but switch separately. Warm lamps shift towards amber as they dim, following [US Department of Energy guidance on dim-to-warm lighting](https://www.energy.gov/cmei/ssl/understanding-led-color-tunable-products). A minority of rooms receive dim, cooler screen light. These are authored colors and timings for the game.

[Joost van Dongen’s interior mapping technique](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf) informed the view-dependent wall and lamp pool behind each pane. Glass roughness distinguishes Classic window glass from the frames, and Baltupiai reuses its atlas masks for blinds and curtains. The game samples the same moving cloud decks for the sky, direct light and diffuse fill. The treatment of low cloud over the city draws on [Kyba et al. on urban skyglow](https://www.nature.com/articles/srep08409).

The production build and 99 automated tests passed. The two-client Classic check on Low covered delivery, moving passengers, driver handover, disconnection, recovery, synchronized restart and solo Continue. The [lighting tests](tests/apartments.test.ts) exercise shift timing, gradual changes, indirect bounce and cloud attenuation. The [browser checks](tests/apartments.mjs) compare rendered windows at the start, two minutes later and after returning to the start.

A four-client district run matched 3,129 snow cells after driving and reconnecting. The first Medium style check timed out at the cab controls. A repeat with input and state logging completed both drives, continued both saves independently and checked the Lithuanian menu at phone width. The unmodified Medium check also passed on the final run. The original timeout had no GPU validation error and its cause is unconfirmed.

## 2026-12-29 · First cab render and co-op

The production build and all 94 tests passed. The WebGPU lighting run visited three survey positions, reaching 386 nonzero clustered lights in the apartment district. The test read the light records on their way to the GPU and checked that every region of the nine-view diagnostic contained image detail.

In two simultaneous WebGPU clients, the second client requested a socket close 10,057 ms after its last processed message. The first cab view stalled long enough for the input pump to time out before queued snapshots were handled. The client now suspends inputs and confirms silence on the same connection after 500 ms. A [regression test](tests/renderStall.test.ts) reproduces the observed pump timing and checks that an unresponsive connection still closes.

The two-window Classic run passed on Low with socket-close tracing. It covered a moving passenger, the Klinikos delivery, a shared meal, driver handover, disconnection, recovery, synchronized restart and solo Continue. A separate district guest regained the same position and inventory while the vehicle model was still loading.

## 2026-12-28 · Snow, ice and WebGPU city lighting

The [Baltupiai bend](screenshots/webgpu/lighting.jpg), [cab](screenshots/webgpu/lighting-cab.jpg) and [Classic street](screenshots/webgpu/lighting-classic.jpg) use the same TSL surface and lighting code. Loose crystals respond to grazing angles, tyre ruts lose the powder response and frozen patches write their own roughness and normal into the scene pass. The [lighting architecture](ARCHITECTURE.md#browser) covers clustered local lights, [BEGA photometry](ASSET_LICENSES.md#lighting-data), area lighting, the HDR sky, L2 probe volume, cascades and short-range contact shadows.

High and Ultra combine the indirect and occlusion passes with rough dielectric reflections, motion-reprojected radiance history, a local box-projected cube and three compute passes for fog. The [diagnostic view](screenshots/webgpu/buffers.png) exposed a problem at wires and branches where depth changes sampled unwritten fog mip levels. The volume now samples only the integrated level. The [GPU test](tests/lighting.mjs) checked the native attachments, all nine image regions, light counts and a jump to the IKI storefront. The [skyline check](tests/skyline.mjs) passed in both weather states.

The production build and all 93 unit and simulation tests passed. The High preset drove and resumed separate winter and print saves and checked the Lithuanian mobile menu. The first scripted cab entry had raced the server. The test now waits for dispatch pickup, boarding and the driver seat separately. Four independent district clients agreed on 3,041 snow cells after a drive and reconnect.

The same courtyard was rendered with the sun [four degrees below the horizon](screenshots/webgpu/lighting-twilight.jpg) and [five degrees above it](screenshots/webgpu/lighting-sun.jpg). A separate startup run checked the blocked states, simulated device loss and recovered the WebGPU inspector after retry. The three bundled photometric files match the r188 originals after whitespace normalization.

## 2026-12-28 · WebGPU-only startup

Both maps, both visual styles and the fleet inspector now require WebGPU. The startup check requests one adapter and one device, then hands that device to Three's WebGPU backend. The old query switch and automatic renderer fallback have been removed. Snow uses the compute pass on every quality setting. High and Ultra retain screen-space indirect lighting.

The [one-page guide](screenshots/webgpu/setup.jpg) uses the existing departure artwork. It distinguishes an insecure origin, missing API, inaccessible adapter, device startup failure and a lost graphics device. It offers English and Lithuanian instructions, a browser settings address where applicable and a retry that preserves the URL. Guidance follows [Chrome troubleshooting](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips), [Firefox performance settings](https://support.mozilla.org/en-US/kb/performance-settings), [Microsoft Edge settings](https://learn.microsoft.com/en-us/troubleshoot/microsoft-edge/performance/edge-crashes-fails-to-launch) and [WebKit's Safari release notes](https://webkit.org/blog/17333/).

The production build and all 91 tests passed. The [browser checks](tests/webgpu.mjs) exercised five blocked startup cases at widths from 320 to 1366 pixels, both languages, copying the settings address, retry and simulated device loss with a live Intel WebGPU inspector. A separate clean headless Brave session returned no adapter and opened the guide. The Vulkan test session drove and resumed both visual styles independently. The Ultra skyline check passed in snow and a whiteout.

The four-client district check matched 3,163 snow samples after reconnect. A rendered guest recovered its room, inventory and position while the vehicle model was delayed. The separate two-window Classic run under a memory limit ended with SIGTERM while the second client was loading. Its full co-op trip remains unverified.

## 2026-12-28 · WebGPU renderer and winter effects

Both maps and the vehicle inspector now start through [WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) in Three.js r188. Vite resolves the core imports used by the GLTF loaders to the same module. The city, vehicle surfaces, windows, windscreen, atmosphere, river, snow relief and [Screen print](screenshots/webgpu/print-drive.jpg) use Three.js Shading Language. The old GLSL patches and EffectComposer passes have been removed.

A [RenderPipeline](https://threejs.org/docs/pages/RenderPipeline.html) combines HDR colour, scene depth, soft bloom, anti-aliasing, headlight scattering and the film curve. High and Ultra use [SSGI](https://threejs.org/docs/pages/SSGINode.html) on WebGPU and ground-truth ambient occlusion on WebGL 2. Compare [Didlaukio Street](screenshots/webgpu/snow.jpg) with the [same view in a whiteout](screenshots/webgpu/whiteout.jpg).

WebGPU computes particle motion into instanced buffers once per weather update. The fallback evaluates the same analytic motion in its vertex shader. Both project the velocity for each camera. The server still owns the snowpack, tyres, vehicle and multiplayer state. The browser reads the two decks of the snowpack separately to shade displaced berms, wet channels and [ruts](screenshots/webgpu/tracks.jpg).

On reload, the client initializes its renderer and fetches the survey before importing the scene and driving modules. Interrupted crews can open Continue while assets load. A new shift still renders the starting camera and menu before releasing the loading screen.

All 91 simulation and data tests passed, as did the production build. The WebGPU snow run observed 606 terrain updates, 14.32 cm peak tyre sinkage and 5,599 restored cells. Reset left only the initial tyre contacts. The High preset driving test verified the [beams and windscreen](screenshots/webgpu/winter-cab.jpg), live tyre telemetry, driver aids, brake lights and rear retarder. Winter squall and Screen print drove and resumed independently on WebGPU. The two Ultra skyline checks passed on WebGPU and WebGL 2.

The [reconnection test](tests/reconnect.mjs) uses a WebGPU browser and an independent WebSocket host. With the Škoda model deliberately held back, the host observed the same player return aboard with their inventory before vehicle loading finished. Once the model was released, the browser rendered the HUD. The four-client Baltupiai run matched 3,022 snow cells after driving and reconnecting.

The full two-window Classic run remains unverified. WebGPU runs timed out on the walk back or overshot the stop under memory pressure. A WebGL 2 run completed the delivery, handover and meal before timing out on reload. This prompted the earlier Continue screen and the separate reconnect check. Later two-window retries terminated, including a WebGL 2 run with a 4,300 MiB memory limit. The original driving inputs and time limits remain in the full test.

## 2026-12-28 · Three.js r188, visibility and loaded vehicles

Upgraded Three.js and its types to [r188](https://github.com/mrdoob/three.js/releases/tag/r188). Before the WebGPU migration, the winter renderer stayed on WebGL2 to keep the custom road, snow, glass and post-processing shaders. [Three's WebGPU migration notes](https://threejs.org/manual/pages/webgpurenderer) describe the material changes that a backend switch would require.

High and Ultra use [SunLight shadows](https://threejs.org/docs/pages/SunLightShadow.html) for two ranges of parallel moonlight, two [projected headlamps](https://threejs.org/docs/pages/SpotLight.html), and [SMAA](https://threejs.org/docs/pages/SMAAPass.html) in linear colour before film output. A custom shader reconstructs nearby surfaces from depth and estimates contact shading and reflected colour. Salt, splash and rime vary the paint's clear coat. Wet tracks use the displaced road position and local roughness to reflect a filtered HDR view. The side and cabin mirrors have higher resolution. Cab motion follows acceleration and respects reduced-motion preferences.

Compare the Škoda under [dipped lights](screenshots/realism/dipped.jpg) and [high beams](screenshots/realism/main-beam.jpg). The blade animation and the area cleared on the glass follow the same crank. The server advances frost, heater response, meltwater and wiper phase. The [Ikarus in snow](screenshots/realism/snow.jpg) and [whiteout](screenshots/realism/whiteout.jpg) show the same Didlaukio bend. The upper wall stayed within three brightness levels of the sky in both cases. The road haze brightened from 76 to 146 on a 0–255 scale.

The [passenger load study](https://pmc.ncbi.nlm.nih.gov/articles/PMC9411194/) informed the combined vehicle and rider mass. The game places each occupant at their seat or standing position, shifts the centre of mass and inertia, and solves the suspension with the original spring preload. The [air supply overview](https://www.ontario.ca/document/official-air-brake-handbook/air-supply-subsystem) informed compressor cycling. Both buses now have a finite air supply, working pressure gauges, service pressure build-up, low-air warning and brake lights. See [the load comparisons](PERFORMANCE.md) and [model limits](KNOWN_ISSUES.md).

All 91 automated tests passed, including simulated trips on both routes in each vehicle. The production build and the Ultra handling and skyline checks passed. The independent-client Classic run covered delivery, driver handover, reconnect, restart, localisation and solo Continue. Two Baltupiai clients with different visual styles drove the Ikarus, reconnected and restarted. Both browser multiplayer tests ran on Low.

The four-client Baltupiai network test checked high beams, glass heating, wipers, passenger load, brake lights and reservoir pressure. A returning player recovered the same load, pressure and 3,075 modified snow cells as the driver. Older saves acquire defaults for the new fields when the server loads the bus.

## 2026-12-28 · Distant buildings in snowfall

Reproduced the white blocks on the bend at Didlaukio g. with the Ikarus about 220 m from its objective. The old fog blended every distant surface into the same pale colour while the sky above it stayed dark. The renderer now fades distant objects towards the night horizon and adds light scattered by snow along the viewing direction. The haze stays strongest near street level when the camera pitches.

Compare the [old whiteout](screenshots/skyline/before.jpg) with the same view in [ordinary snow](screenshots/skyline/snow.jpg) and [the new whiteout](screenshots/skyline/whiteout.jpg). The window lights remain visible in ordinary snow. A strong gust can still hide the block. The change leaves the flake count, server weather, road grip and Screen print palette alone.

The [skyline check](tests/skyline.mjs) passed on Low, Medium, High and Ultra. The upper wall and adjacent sky were within three brightness levels in all eight captures. All 84 automated tests, the production build and the independent-client Classic run passed, including delivery, driver handover, reconnect and restart.

## 2026-12-28 · Wet snow and loading

The four suspension contacts now compact a shared snow surface. Load and tyre area determine how far each wheel sinks. A spinning wheel digs through the packed layer and leaves wet slush. Raised edges catch a tyre crossing a rut. The [in-game F3 view](screenshots/snow/ruts.jpg) shows individual sinkage and snow drag. In the [repeat-pass test](PERFORMANCE.md) the Škoda with traction control made more progress in its own ruts. With the wheels spinning, the churned surface slowed the next pass.

The [loading screen](screenshots/snow/loading.jpg) uses an existing in-game view of Baltupio Street. The browser prepares the first playable street view before exposing the menu, using a local preview outside the shift clock. The cover returns when entering a game. Connecting can still be cancelled. A waiting lobby holds the rendered backdrop while room information continues to update.

All 84 tests and the production build passed. The added tests cover load-dependent settling, displaced snow, spin, a soft shoulder, deck isolation, prediction, save round-tripping, removal of old tracks on long drives and identical ruts at 30, 60 and 144 Hz. A production drive reached 14.3 cm of sinkage. Continue restored 9,782 samples. After a restart only fresh impressions under the parked tyres were present. Four WebSocket clients agreed on the displaced surface after driving and reconnecting.

A first Classic test missed the reconnect deadline while warming the starting street. An interrupted crew member can now select Continue over the still artwork and render the crew’s actual location. Two independent clients completed the delivery, handover, reconnect and restart. The browser test waits for both players to see both boarding actions and for the returning HUD before issuing restart. It retains the 35-second menu deadline and checks player identity and inventory on rejoin.

The independent Ikarus clients in Baltupiai completed boarding, both route selections, driving, reconnect and restart in Screen print. The driver controls test checked the expanded tyre panel, rear retarder, braking and aid toggles. The development server also passed the delayed vehicle download, drive, save, Continue and restart test.

The runtime road meshes gained additional vertices for snow displacement. A separate Blender 5.3.1 rebuild and daylight inspection covered both vehicles, the crew and the Škoda reference comparison. The Ikarus and crew exports matched the shipped files byte for byte. The regenerated Škoda kept all 25 node names and transforms. Its mesh data varied only in texture coordinates, by at most 0.00000024. The shipped models were retained.

## 2026-12-27 · Winter road physics

The 11.6 t Škoda and 10.9 t Ikarus share a 60 Hz simulation. Four suspension rays read height and surface independently. Changing wheel loads affect how hard the bus can turn or brake. Rear drive, wheel lock, electric retardation, split-surface braking and slides feed back into the body pose and existing wheel pivots. On Classic the Škoda can lose a pole in a slide and coast to a stop. Baltupiai keeps the auxiliary drive.

The driver can change [ABS and traction control](screenshots/handling/aids.jpg) independently. The [F3 display](screenshots/handling/telemetry.jpg) captures the Škoda turning across slush, clear tracks and packed snow. The front axle carries 11.2 kN on the inside and 36.4 kN on the outside in this frame. Holding U applies the rear electric retarder. [Stopping distances and timing](PERFORMANCE.md) include all four surfaces and both vehicles.

The production build and all 78 automated tests passed, including both endings on both maps for each bus. The same inputs gave identical motion at 30, 60 and 144 Hz. A 60,000-step mixed-surface stress test across both vehicles stayed within the load and speed limits with finite wheel slip and body motion. Two tests now account for a bus parked at an angle. The walking planner checks along each step for corner crossings. The parked-car test checks reverse displacement along the bus axis and increased clearance from the car.

The production browser test drove from the Baltupiai cab, toggled each aid, checked the telemetry layout, applied the retarder and stopped. Two separate clients completed the Classic delivery, handover, disconnection, reconnect and restart checks. The Ikarus passed the two-client Baltupiai test in Screen print, including both route selections, driving, reconnect and restart. Four WebSocket clients passed the Baltupiai authority, movement replay, host succession and resume tests.

## 2026-12-27 · Winter squall and Screen print

The default [Winter squall](screenshots/winter/squall.jpg) combines the night lighting of concept 1 with the heavier crosswind and [whiteout](screenshots/winter/whiteout.jpg) of concept 4. Flakes pick up lamp and headlight colours, gusts drive loose snow along the ground and the wet wheel paths break through a lighter layer of slush. A limit on bloom from bright reflections keeps the vehicle visible from [across the crossing](screenshots/winter/crossing.jpg).

The [Screen print playtest](screenshots/winter/screen-print.jpg) recreates concept 9 with a navy and teal sky, ivory snow, vermilion paint, amber windows and a rotated halftone screen. The style selector changes the live preview, vehicle and world materials, HUD contrast and output shader. It also picks a separate local resume slot and host career. Original saves continue in Winter squall. No changes to the fleet meshes, maps, server or simulation were needed.

The two street views use the same parked vehicle and camera. To repeat them, run the following after a production build. The last four numbers specify vehicle X and Z in metres, compass heading in degrees and storm strength. Falling snow continues to move between captures.

```sh
camera='-326.4,389.5,26,1.67,9,80,-325.8,377.6,164,.42'
WIDTH=1344 HEIGHT=756 OUT=.tools/winter sh tests/server-run.sh node tests/baltViews.mjs "$camera"
PRINT=1 WIDTH=1344 HEIGHT=756 OUT=.tools/print sh tests/server-run.sh node tests/baltViews.mjs "$camera"
```

Independent browser clients completed a Classic delivery at Klinikos, shared a meal, swapped drivers and resumed after a simulated disconnect. An initial run exceeded the 35-second reload limit. A repeat with the same limit passed, including inventory recovery and synchronized restart. Two clients also drove the Ikarus in Screen print on Baltupiai, selected both routes and checked crew markers, passenger reconnect and restart. These runs preceded the last adjustment to reflection bloom and flake culling.

All 67 tests and the production build passed. On that build, `QUALITY=2 sh tests/server-run.sh node tests/styles.mjs` drove the Škoda in [Winter squall](screenshots/winter/winter-drive.jpg) and [Screen print](screenshots/winter/print-drive.jpg) at 1280 × 720, checked distinct career and resume keys, reloaded and returned to each original room with driving progress intact. The Lithuanian menu at 390 × 844 kept the language, style, vehicle and footer controls apart. Browser checks reported no script or WebGL errors.

The final mixed-style run used a Winter squall host and a Screen print passenger in the same Škoda. Both clients shared their route and marker, drove together and retained their chosen style through passenger reconnect and synchronized restart. The [driving measurements](PERFORMANCE.md) cover both styles on Low and an additional adaptive run in Winter squall.

## 2026-12-27 · First-person gloves and ticket clearance

The [walking view](screenshots/crew/walk.jpg) now uses a dedicated curled right glove and its mirrored left counterpart. The thumbs face each other and the glove backs face the player. A separate [pinch pose](screenshots/crew/skoda-punch.jpg) holds the top corner between finger and thumb. The camera shows the side of the slot while the ticket aligns overhead, descends behind the steel lever and lifts clear before turning away. Shortening the lever tip and shifting its pivot gives both [ticket orientations](screenshots/crew/validate.jpg) room through the stroke.

The new geometry test checks the housing, each pin position and the rotating lever against the paper at 120 samples per second. It also checks the packed pinching glove for intersections with the ticket. A separate check found no contact between the fingers and the housing, rail or lever envelopes. Reviewed the walking pose at 56°, 78° and 105° at rest and at both ends of a stride. Browser runs covered all three punches on the Škoda and Ikarus, driving and saved marks. The production build and all 64 automated tests passed. Independent clients verified the moving aisle, driver handover, reconnect and restart. The final cuff adjustment was checked in a separate first-person walking run.

Rebuilt all models with Blender 5.3.1 and retained the new crew file. The Ikarus export matched the shipped model byte for byte. The Škoda export varied in texture coordinates only, so the existing vehicle assets remain in place. Recaptured 12 Škoda and 13 Ikarus views and the local photo comparison and overlay. Verified all six original reference photos.

## 2026-12-27 · Winter crew and ticket punches

Blender 5.3.1 produced [four crew members](screenshots/crew/crew.jpg). The [older driver](screenshots/crew/portrait.jpg) wears a peaked cap and a lined, double-breasted coat. The first player takes that appearance. Other players keep their own faces and clothing when the driver changes. The first-person arms use the player's coat and switch between [walking](screenshots/crew/walk.jpg), gripping the [Škoda wheel](screenshots/crew/skoda-wheel.jpg) or [Ikarus wheel](screenshots/crew/ikarus-wheel.jpg), and [holding a ticket](screenshots/crew/skoda-punch.jpg).

Replaced the saloons' placeholder boxes with three working [red ticket punches](screenshots/crew/punch.jpg) per vehicle. The lever, moving paper and click follow the server's acceptance of a ticket. Players can use **Z** to choose any of the [20 tickets](screenshots/crew/wallet.jpg) and **X** to [punch it](screenshots/crew/validate.jpg) at a nearby machine. The front, middle and rear punches leave different [holes](screenshots/crew/collection.jpg). Each ticket works once per shift. The wallet is separate from supplies, passenger fares and depot credits.

The cleanup removed the retired ghost and tension fields, unused exports, redundant model parts and a stale failed-test capture. The TypeScript build now checks unused locals and parameters. The client shares scenery geometry and crowd poses. The simulation reuses stop distances and collision neighbourhoods. See [measurements](PERFORMANCE.md).

Rebuilt both vehicles and the crew. Recaptured 12 Škoda and 13 Ikarus inspection views, including daylight and night, and regenerated the local Škoda comparison and overlay. Verified all six original reference hashes. The production build and all 63 tests passed. Browser checks exercised every design, all six machines, driving and saved punch marks. Two independent clients tested Baltupiai with the Ikarus and Classic with the Škoda, including driver handover and rejoining. Four clients tested appearance assignment, rejection of a second stroke, reconnect and the 45-second supply transfer. Simulation tests also checked two players competing for the same lever. A separate process restart retained the driver's appearance and punched ticket. Loading a legacy save restored an unused wallet.

## 2026-12-27 · Ikarus 260 in Vilnius colours

The Ikarus 260 joins the Škoda 14Tr as a second drivable vehicle. The host chooses before creating a room. Both vehicles work in Baltupiai and Classic. The server keeps the selection through restart, reconnect and solo saves. A save from before vehicle selection still loads with the Škoda. The [reference study](IKARUS_REFERENCE.md) records the seven supplied views, additional fleet photos, dimensions and uncertainties.

Blender 5.3.1 produced the [body](screenshots/ikarus/reference.jpg), [folding entrances](screenshots/ikarus/open.jpg), [saloon](screenshots/ikarus/saloon.jpg) and [driver’s station](screenshots/ikarus/driver.jpg). The final contact bake split the work across four local Blender processes using the same 24 rays per texel and 2048 × 2048 atlas as the single-process generator. The browser animates the linked door pairs, steering, wheels, wiper linkages, instruments, switches and floor lever. A six-cylinder sound follows the simulated revs. The Ikarus has no collectors or wire dependency.

The daylight comparison exposed interior panels obscuring 16 of 28 sample points on the wheel hubs. Cutting back the floor and wheel boxes cleared all 28. The packed-model tests also check the door, wiper, wheel, steering and lever pivots, panel dimensions and both UV sets. Recaptured twelve Ikarus views and nine Škoda views, including night lighting, and assembled local comparisons. All six Škoda reference hashes matched. The shipped Škoda binary is unchanged.

Two independent browser clients selected routes, boarded, drove, reconnected and restarted in Baltupiai with each vehicle. The Classic regression covered delivery, driver handover and the Škoda collectors. A separate four-client Ikarus run checked the host’s selection against conflicting join requests, host succession, reconnect and transfer of supplies after 45 seconds offline. A solo save survived a full server restart. Removing the vehicle field from a disposable save verified the legacy fallback.

A solo drive revealed that the camera could fall behind the moving bus and clip into the seat. The renderer now updates the vehicle transform before placing the camera and testing dashboard controls. The [driver’s view](screenshots/ikarus/onboard.jpg) stayed clear at 19 and 28 km/h. The same run exercised [vehicle selection](screenshots/ikarus/menu.jpg), lights, wipers, [chase view](screenshots/ikarus/driving.jpg), braking to a stop and reverse. The production build and all 58 tests passed, including simulated trips for both vehicles on both branches of each map.

## 2026-12-22 · Winter terrain and career checks in Baltupiai

The Baltupiai revision `2c8bf5e` builds directly on Robertas’s career revision `2ac314b`. Baltupiai remains the default. The street survey, elevation data, save format and Classic route are unchanged. The new departure test exercises a workshop purchase, the kit pickup and the payphone. Both district trip tests now check the fare line on the pay slip and the next career night after evacuation.

The fare calculation used Classic stop distances even when boarding followed the Baltupiai timetable. A neutral passenger travelling from Naujakiemio to MRU paid 25 tickets. The server now uses the selected route’s stop distances, giving 60 tickets to MRU and 65 to Kalvarijos. A regression test covers both destinations.

The renderer adds shoulder drifts and terraced yards to the mapped slopes. Crosswinds shape the snow around trees and lamp posts. Plows expose chipped kerbs and leave dirty banks cut back at junctions, grates and stops. Concrete walls step down on the low side of sloping plots. Entrance rails, grit bins, slush and low bushes use the existing material and object libraries. The footpaths expose paving through the compacted snow. Thaw darkens the edges of buildings and drains, and rough ice surrounds smoother frozen puddles.

During inspection, a bank crossed the guided line on two turns, a parcel case sat in the snow and gaps appeared on the outside of curves. The plow leaves space at the turns, the case follows local snow height and adjacent bank sections share an angled joint. New tests sample both guided lines every half metre, all 77 stop markers, a grate, two terrain borders at different detail levels and a bend on Didlaukio.

The visual checks covered eleven daylight cameras and six night cameras at 1440 × 810 on High. The captures show [drifting snow between blocks](screenshots/baltupiai/drifts.jpg), [a terraced yard and footprints](screenshots/baltupiai/terraces.jpg), [refrozen patches on Baltupio](screenshots/baltupiai/ice.jpg), [plowed banks on Didlaukio](screenshots/baltupiai/snowbanks.jpg) and [thaw around a drain](screenshots/baltupiai/gutter.jpg).

All 48 tests and the production TypeScript and Vite build passed. Separate browser clients exercised dispatch, route selection, boarding, driving, reconnect and restart in Baltupiai. The Classic browser run covered shared delivery, driver handover and solo resume. See the [performance samples](PERFORMANCE.md) and [limitations](KNOWN_ISSUES.md).

Rebuilt 1615 in a temporary copy with Blender 5.3.1, checked the packed vehicle and recaptured the reference, front, rear, left, right, roof, saloon, cab, night, comparison and overlay views locally. The six source photo hashes matched. The vehicle source and shipped binary are unchanged.

## 2026-12-21 · Baltupiai winter shift

The [project audit and pilot](geodata/PLAN.md) preceded expansion from the Baltupio / Didlaukio crossing. Local restore tags preserve the starting revision and the subsequent career work. The default shift now starts by Jono Kazlausko st. and ends at Mykolo Romerio universitetas or Kalvarijos. The saved world follows the room. The original route, crew, upgrades, payphone and passenger systems remain available.

Built the [district](geodata/README.md) from a pinned Lithuania extract, contour lines and spot elevations. A second compilation reproduced both data files. The [source audit](geodata/check.py) passed for 5,400 road and path ways, 3,202 footprints with their courtyards and 77 stops. The [comparison pass](geodata/VALIDATION.md) used 14 daylight and 14 night cameras, five overhead extents and additional Ultra angles. Revisions included the refuge and parking row, the cycle link, the tower and school, the IKI corner, the overpass, the pond and its trees. Street View did not yield panoramas. Municipal photos, public building records and aerials provided the other comparisons.

The new street pack was generated from [Blender source](blender_scripts/build_balt.py). Rebuilt 1615 with Blender 5.3.1 in an isolated copy, verified the packed pivots, UVs and contact atlas and recaptured the reference, front, rear, left, right, roof, saloon, cab, night, comparison and overlay views locally. The vehicle source was unchanged so the existing vehicle binary stays in use. The six supplied reference hashes matched. No research photographs or test saves were added.

**Checks.** Production TypeScript and Vite build passed. All 42 tests passed. Both district shifts reached evacuation with passengers, all bags, both heat puzzles and both rescues in the fixed-step simulation. Separate browser contexts verified a shared dispatch, [map and route changes](screenshots/baltupiai/map.jpg), [driving](screenshots/baltupiai/driving.jpg), language selection, reconnect and restart. Four socket clients exercised the 45-second absence and late resume. Classic checks included independent clients, synthetic WebRTC voice with mute and a real-time solo browser trip. Early runs exposed a slow reload, a restart timing race and an offline page with no storage access. The browser harness now allows load time and checks storage availability. See the [run record](tests/results/baltupiai.log), [HD 630 timings](PERFORMANCE.md) and [remaining inaccuracies](KNOWN_ISSUES.md).

## Initial development

The workspace initially contained six photographs. The requested 1615 image is present under a different name. Local Three.js, Vite, TypeScript, ws and Playwright installed. Building a new metric Blender mesh with named moving parts. See ROADMAP.md for verification order.

Vehicle milestone. Blender 4.3.2 and Meshopt export succeeded. In Brave the first pass revealed tire clipping, wrong crop and short rear glass. Revised wheel wells, floor and window spacing. The current comparison and overlay use the supplied 1615 photo. Screenshots include both sides, roof, driver, saloon, rear, front and night. Fine weathering, depth of glass, cable curves and precise trim still differ. The local Blender executable lives under .tools, excluded from source.

Playable shift. Server simulation, power, collector patterns, storage, rescue, threat, heating, maps, driver handover and private rooms integrated. First production QA run passed in two separate Brave contexts, including chat, ping, offline/rejoin, solo continue and restart. The depot capture showed spawn yaw being reset by idle inputs. Adjusted yaw, kit location, chase camera and occupied-seat handling. Four simulation tests passed after these revisions. Next verify actual traversal to every destination and expand roadside detail.

## 2026-12-18 · Local release candidate

**December 18 handoff.** The client, authoritative room server, compressed vehicle, editable Blender file and ten project documents are in the workspace. Run npm run dev on port 1615. The production build in dist/ was generated with npm run build. Nothing was deployed externally.

**Vehicle.** The six supplied files determined livery, body and cabin layout. The [final comparison](screenshots/comparison.jpg) and [alignment overlay](screenshots/overlay.jpg) use a camera fitted to 18 points. The last asset pass added narrower asymmetric mirror arms, hatch seams, localized chips, dark arch liners, upright pantograph blades and bowed collector geometry. The GLB is 1,765,512 bytes. The paired collectors, labels, weathering maps and instrument overlays come from editable browser code. Re-run the inspection pass after any vehicle change.

**Gameplay.** The 2240 m chainage has two selectable wire alignments, a depot, two relays, a pharmacy, optional shop and evacuation shelter. The browser test drove the direct line, solved both initial collector patterns and relays, entered both rescue sites, repaired the breakdown and reached the end with 2/2 survivors in 280.17 simulation seconds. See [the final screen](screenshots/evacuation.jpg) and [trip log](tests/results/solo.log). The first attempt exposed a corner trap at the repair hatch. The controller now slides in bus coordinates, and the test walks around the bumper with intermediate waypoints. The complete trip preceded the final mesh, glass and menu refinements. Both lines are also covered by fixed-step tests with direct repositioning between some interactions.

**Co-op.** The final [network and browser run](tests/results/multiplayer.log) passed. Two independent Playwright contexts on Brave created and joined a private room, readied and started, approached 1615, boarded together, competed for one seat, transferred inventory, drove, walked and sat in motion, handed over the wheel, exchanged text and a ping, disconnected, continued and restarted. A generated audio track verified WebRTC peer connection, receiving audio tracks and mute. The offline-page test hook initially assumed a mediaDevices API. It now checks availability before installing the synthetic source. No page or console errors were captured on the passing run. The same run verified solo continue, item use, localization and settings. Four independent WebSocket clients exercised capacity, host controls, invalid state rejection and slot resumption. A fifth client was rejected. Full-route evacuation was tested solo. Four simultaneous rendered browsers and WAN play were not tested.

**Checks.** All seven [simulation tests](tests/results/simulation.log) passed, including a defeat, revival, braking at a dead section, collector loss, inventory limits and rotated collision regression. The [production build](tests/results/build.log) passed with a size warning. Brave used hardware ANGLE on the HD 630 for [the four-preset benchmark](PERFORMANCE.md). See [current limitations](KNOWN_ISSUES.md) for what still needs field testing and refinement.

## 2026-12-19 · Vehicle and winter lighting

**Model.** Rebuilt [1615](assets/1615.blend) in Blender 5.3.1 using the six supplied studies. The driver now has a two-spoke wheel, a lacquered desk, recessed gauges, separate controls and a fare terminal. The passenger cabin has shaped cushions, seat frames, lined window sills, curved ceiling edges and stepped entrances. The exterior gained detailed lenses, mirror fittings, wheel housings and roof hardware. [The comparison](screenshots/comparison.jpg) and [overlay](screenshots/overlay.jpg) use the existing calibrated camera. All six source photo checksums matched after the build.

**Surface detail.** The old compression step discarded the repeating paint UVs because the browser attaches those textures after loading. The packer now preserves and checks both UV sets. The second holds a 2048 × 2048 contact shadow bake across 4,484 charts at 48 texels per metre. Reopening the saved scene confirmed 25 meshes with both sets, metre units and an embedded atlas. The 123,913-triangle GLB grew from 1.77 to 4.34 MB. A new asset test decodes it and verifies the named moving pivots, UVs and packed texture.

**On the route.** The [depot](screenshots/apron.jpg) and [driver's view](screenshots/driver.jpg) show the revised glass, wet wheel tracks, roadside buildings and sodium-coloured street lighting. The menu projects a reflection of the parked scene onto wet pavement. The driver-side and saloon mirrors render on alternating frames at reduced frequency. Excluding mirror faces from the extra cameras fixed a WebGL feedback loop. The crew now walk and sit with articulated limbs, and the kit has a molded shell, clasps and handle. The server and shared simulation are unchanged.

**Checks.** All eight [tests](tests/results/simulation.log) and the [production build](tests/results/build.log) passed. The [multiplayer run](tests/results/multiplayer.log) covered four socket clients and two independent browser contexts, including handover, reconnect and synthetic voice. Captured all nine inspection views and checked the Lithuanian controls at widths from 320 to 1280 pixels. See [measurements on the same GPU](PERFORMANCE.md) and [remaining limitations](KNOWN_ISSUES.md), including the illustrative instruments, static passenger-side mirror and the cost of High and Ultra.

**Full trip.** The [solo browser run](tests/results/solo.log) drove the direct line, completed both relays and the breakdown puzzle, and [evacuated both survivors](screenshots/evacuation.jpg) in 279.83 simulation seconds. The odometer read 2,287 m. The final stop was at 2,231 m along the route.

## 2026-12-19 · Network smoothing

A two-player session showed heavy stutter. The client drew snapshots by arrival time with no buffer and did not predict its own movement. It now predicts walking and driving, interpolates on game time behind an adaptive delay and blends corrections. The server queues and acknowledges walking commands. All ten unit tests passed, including three new ones in tests/net.test.ts, as did the production build and the four-client protocol test. The VOICE=1 co-op browser run passed in Chrome on Windows with GPU flags. With SOFTWARE=1 that run failed on this machine at the first kit pickup, on both the previous and the new code. See [measurements](PERFORMANCE.md).

## 2026-12-19 · Horn, cabin light and windscreen

Three cab switches were added: horn, cabin light and windscreen heater. Snow and ice now build up on the front panes. The wipers clear only their arc and the heater melts the ice. Saves without the new fields load with defaults. Eleven unit tests, the build, the four-client protocol test and the VOICE=1 co-op browser run passed. Clean, snowed, wiped and frosted states were inspected in Chrome on Windows. Committed screenshots predate this change.

## 2026-12-19 · Solid street, kerbs, cab room and item icons

Kerbs, pavement and snow ridges are now continuous strips along the road edge. They were unrotated boxes and looked stepped in bends. Building, car, tree and fence placement moved to shared/obstacles.ts and is solid for players and the bus. Scenery that stood on the other line near the fork is gone. Top speed fell from 64.5 to 50 km/h and peak acceleration from 1.33 to 0.85 m/s². Crew members can walk into the cab beside the driver and click its switches. All ten items have icons. New tests in tests/obstacles.test.ts cover both lanes, every obstacle kind, a car crash and the cab.

## 2026-12-19 · City districts, river and side streets

The route now passes through distinct districts: panel estates with yards, an old town street with shop fronts, timber houses with glass towers behind them in Šnipiškės, and estates again beyond the river. The bridge spans a river bed with ice floes, with piers, lanterns, plinths and wing railings. Eleven crossings gained side streets with kerbs, lamps and parked cars. The zebra and lights moved before each side street. Parked cars have four body shapes. Pavement shows slabs and footprints. A hazy skyline with the television tower follows the crew. Placement stays in shared/obstacles.ts, which now also drops scenery that overlaps a side street, a stop building or other scenery. A new test checks the side streets and that nobody can walk down to the river. Committed screenshots predate this change.

## 2026-12-19 · Road flicker

While driving, the road could vanish under the snow for a single frame. The snow was made of triangles hundreds of metres long, whose interpolated depth was not exact enough for a 9 mm gap. This predates the city districts. The snow is now tiled and always tests behind the road. The two lines no longer share one height where they overlap near the fork, street name signs hang above the chase camera, and side street kerbs no longer cross the other line's road. The check rendered consecutive driving frames and compared the road brightness between them.

## 2026-12-19 · Roadside models and surroundings

Parked cars are now rounded hulls with separate glass, pillars, trim, wheels and settled snow. Kiosks have magazines, cladding, an awning and a sign. Poster columns, shop-front sills and hoods, timber window surrounds, shutters, icicles and contact-line pole fittings were added. Bare trees carry snow and spruces stand in yards. Crew members differ by cap, scarf and rucksack. The sky shows cloud lit by the city. Snow has wind relief, objects have soft contact shade, and lit shops and distant street lamps light the ground. High and Ultra add a slight vignette. The bus model and its Blender source are unchanged. Committed screenshots predate this change.

## 2026-12-20 · Winter post-Soviet Lithuanian microdistrict world overhaul

**Blender asset pipeline.** Added headless Blender 5.3.1 procedural asset scripts in `blender_scripts/` (`generate_textures.py`, `common.py`, `build_panels.py`, `build_kiosks.py`, `build_cars.py`, `build_nature_props.py`, and `build_world.sh`) exporting six Draco-compressed, WebP-textured `.glb` packs into `public/assets/` (1.96 MB combined), loaded via `client/worldAssets.ts` using local WebAssembly Draco decoders in `public/draco/`. The trolleybus model (`public/1615.glb`) and `assets/vehicle.py` were not modified.

**Architecture, kiosks and parking.** Replaced flat Soviet estate facades with detailed 5-story and 9-story 1-464LI concrete panel blocks (`Panel5A/B`, `Panel9A/B`, plus lean `Panel9Far` background LOD) featuring recessed window alcoves, snow-piled sills, white vertical stairwell columns, mismatched open/wooden/PVC-glazed balconies, concrete entrance canopies (*stogeliai*) with warm wall lamps, rooftop vent boxes/elevator shafts, gable numbers (`45`, `47`, `19`, `27`), and ~38% warmly lit windows including festive string lights. Placed prominent **"Lietuvos Spauda"** and **"Kebabai"** roadside kiosks along Antakalnis immediately ahead of the depot exit and at crossings along the route, complete with authentic Lithuanian signage, magazine racks, neon `"OPEN"` sign, backlit menu/food boards, trash bins, and warm light pools. Added dedicated courtyard slushy parking pads, angled/parallel bays, and six distinct European snow-covered parked car variants with frosted windshields and 3D sculpted snow caps.

**Terrain, dressing and atmosphere.** Upgraded roads (`client/road.ts`) with cracked dark wet/slushy tire tracks, central snow spines, and feathered wet reflections; upgraded sidewalks to snow-dusted interlocking concrete brick pavers (`trinkelės`), sculpted terrain elevation beyond flat corridors, continuous 3D snowbanks, snow-laden spruces, frosted birches/deciduous trees, bushes/hedges, benches, fenced dumpster enclosures, utility boxes, bollards, railings, Lithuanian road signs, manholes, storm drains, and sagging overhead cables. Enabled ACES Filmic tone mapping, a quarter-resolution separable bloom pass (`client/finish.ts`), and a priority-sorted 4-light dynamic pool covering nearby streetlamps, kiosks, and apartment entrances.

**Checks.** All 20 unit/simulation/obstacle/asset tests (`npm test`), `npm run build`, the 4-client protocol test (`tests/network.mjs`), the 2-client `VOICE=1` co-op browser run (`tests/browser.mjs`), `DEPOT=1 tests/view.mjs`, seven street-level/elevated world inspection angles, and the 4-preset Intel HD 630 benchmark (`tests/perf.mjs`) passed with zero console or WebGL errors.

## 2026-12-20 · Audio hush, black-screen flicker fix, heavy snowfall, road wear and sculpted snow verges

**Hushed ambient winter audio.** Rewrote the ambient noise bed in `client/audio.ts` with a 5-second seamless crossfaded pink/brown-filtered `winterAir` buffer replacing harsh white static. Lowered and softened outdoor wind (`165–245 Hz` lowpass at `0.014` baseline gain with slow breathing swells), added a delicate `frost` whisper, and attenuated idle electrical hum, fluorescent tube, compressor, traction idle, and breath levels so the street sounds peaceful and snowy.

**Black-screen flicker fix.** Diagnosed two root causes: (1) `client/main.ts` previously invoked `v.size(scale)` (`renderer.setSize`) *after* `game.render()` inside the same animation frame during adaptive scaling (and synchronously inside resize/settings callbacks), wiping the WebGL backbuffer to black right before browser compositing; (2) `client/finish.ts` used `HalfFloatType` MSAA render targets and mutated `target.samples` in-place without reallocating. Fixed by deferring all display and adaptive resizes to the very start of the RAF loop before drawing (with hysteresis and a 3.5 s cooldown), switching bloom/scene targets to `UnsignedByteType` with explicit disposal/reallocation on sample-count change, guarding `streetUv.w > 0.05` in `client/road.ts`, and clamping negative values in bloom shaders. Verified across 405 consecutive animation frames spanning menu, gameplay, walking, live viewport resizes, adaptive resolution scaling, and all four presets (0 black frames, 0 WebGL errors).

**Heavier, denser lamp-lit snowfall.** Upgraded `client/winter.ts` to an upward-shifted 3-layer snow volume (up to 38,000 points in one GPU draw call, with ~90% of particles kept above ground and early vertex culling for occluded flakes), power-law flake sizing, slanted wind-fall motion elongation, soft foreground bokeh, and dynamic golden-amber illumination inside the four active streetlamp/kiosk light cones plus bus headlights.

**Road wear and natural street objects.** Upgraded `client/road.ts` with 12 baked crumbling wet potholes (glossy `0.06` roughness puddles), weathered asphalt repair patches, 54 tar-sealed cracks, and muddy winter road dirt/salt grit along gutters and tire-track shoulders. Added Blender 3D road props (`RoadPotholeA/B`, `SlushChunk`, yellow Lithuanian `"SMĖLIS"` `SaltBin`, concrete-collared `ManholeCover`, and catch-basin `DrainGrate`) to `public/assets/urban_props.glb` and scattered them naturally along the carriageway and crossings in `client/city.ts`.

**Sculpted snow ground, roadside verges and pedestrian paths.** Split `kerbs()` in `client/city.ts` into a separate normal-mapped `paving` mesh (weathered curb + uneven `trinkelės` walkway) and a continuous 9-point `snowVergeMat` ploughed curb snowbank (muddy winter slush foot fading into wind-rippled frosty snow crest). Added `sculptedSnowVerge()` per 64 m chunk — a continuous 3D FBM snow topography (`1.6 m` longitudinal grid, 1 draw call/chunk) that encroaches organically across the outer sidewalk edge, banks naturally around trees, poles, walls, and fences, and feathers cleanly around parking pads, kiosks, and buildings. Removed blocky square tree/lamp root snow pyramids in `blender_scripts/build_nature_props.py` and floating curb snow pillows.

**Checks.** Re-ran `npm run build`, `npm test` (20/20 pass), `tests/network.mjs`, `VOICE=1 tests/browser.mjs`, `DEPOT=1 tests/view.mjs`, 10 street/close-up/aerial inspection shots, 405-frame live flicker check (0 black frames, 0 WebGL errors), and standalone Intel HD 630 GPU benchmarks (`tests/perf.mjs`: 32.2 FPS Low, 25.9 FPS Medium, 13.8 FPS High, 10.8 FPS Ultra).

## 2026-12-20 · Narrow rutted snow road, non-identical broken curbs, uneven sidewalks, living courtyards and full PBR lighting

**Twice-narrower rutted snow road.** Narrowed `curb` in `shared/obstacles.ts` from `5.8 m` to `3.2 m` (`6.4 m` curb-to-curb carriageway, flaring smoothly into the depot yard for `s < 14`), preserving full trolleybus lane clearance and stop access. Replaced the flat road quad with a high-resolution 17-column × `0.8 m` 3D displaced mesh (`buildSnowRoad` + `roadSnowProfile` in `client/road.ts` & `client/city.ts`) featuring lumpy matte packed snow ridges, center/mid snow spines, slushy lips, and deep 3D carved tire tracks revealing damp matte asphalt, slush, cracks, potholes, and manholes underneath (greatly reduced glossiness and reflection strength).

**Non-identical 3D concrete curbs.** Created `blender_scripts/build_curbs_courtyard.py` and `curb_concrete_*.png` PBR atlases in `generate_textures.py` exporting `public/assets/curbs_courtyard.glb` with six 1.0 m precast concrete curb stone variants (`CurbIntactA`, `CurbIntactB`, `CurbWorn`, `CurbChipped`, `CurbBroken` with diagonal fracture & gutter rubble, and `CurbSunken`). Placed end-to-end along both edges of the narrow road with per-stone weathering tints and micro height/yaw variation so intact, worn, chipped, and broken blocks visibly separate road and sidewalk.

**Realistic unevenly cleaned sidewalks.** Upgraded `client/nature.ts` to `1024 × 1024` PBR weathered precast concrete sidewalk tiles (normal + roughness + damp salt patches + mortar seams + cracks + boot tracks) overlaid by a continuous, smoothly feathered 3D sidewalk snow mesh (`kerbs()` in `client/city.ts`) alternating between shoveled concrete-slab stretches, meandering cleared paths, crusty uncleaned drifts, and discontinuous curb snow piles.

**Non-flat living courtyards & sculpted European cars.** Rebuilt `blender_scripts/build_cars.py` (`public/assets/cars.glb`) with 24-point × 15-station curved bodywork, smooth wheel-arch flares, 3D 5-spoke alloy wheels, wrap-around windshields, flush lights/grilles, and varied `LT` license plates (`HKL 482`, `JVN 914`). Added authentic post-Soviet Lithuanian courtyard models (`CourtyardBenchDeluxe`, `CourtyardCarpetRack`, `CourtyardSwing`, `CourtyardClimber`, `CourtyardSandbox`, `CourtyardWheelStop`, `CourtyardSteps`) to `curbs_courtyard.glb`, laid out continuous building-front and cross-courtyard concrete-slab sidewalks, concrete-curbed parking lots with wheel stops, and sculpted rolling 3D courtyard snow hills (`0.35–1.28 m` high) in `sculptedSnowVerge()`.

**Full PBR, twilight IBL & real dynamic shadows.** Enabled `PCFShadowMap` real shadows in `client/scene.ts` (following 2048×2048 directional twilight shadow frustum + shadow casting on the 2 closest hero streetlamps in an expanded 10-light dynamic pool), generated a procedural winter twilight + Vilnius sodium horizon PMREM environment map (`scene.environment`), preserved full `MeshStandardMaterial` PBR normal/roughness maps across buildings, curbs, cars, kiosks, sidewalks, roads, and courtyard props in `client/worldAssets.ts`, and expanded dynamic snow illumination to 8 lights in `client/winter.ts`.

**Checks.** `npm run build`, `npm test` (20/20 pass), `tests/network.mjs`, `VOICE=1 tests/browser.mjs`, 405-frame live flicker check (0 black frames, 0 WebGL/console errors or warnings), `DEPOT=1 tests/view.mjs`, and 9 close-up/street/courtyard/aerial visual inspections all passed. (Benchmarks omitted per request.)

## 2026-12-20 · Round road sign fix, denser winter fog, follower NPC removal, sidewalk footprint paths and snow-crunch footsteps

**Round road sign mesh fix.** Replaced the square `add_quad` overlay on `SignNoStop` in `blender_scripts/build_nature_props.py` (which exposed dark square texture corners around the red circle) with radial circular UVs mapped strictly inside the red ring directly onto the closed 24-segment cylinder cap, tightened `SignCrosswalk` border UVs, scaled the round sign's top snow cap to fit its curved rim, and rebuilt `public/assets/urban_props.glb` (144.5 KB) via Blender 5.3.1.

**Slightly denser winter fog.** Increased exponential winter haze in `client/winter.ts` (`FogExp2` base density `0.0195 + storm * 0.0205`, initial `0.0205`, up from `0.0128 + storm * 0.0185`) for deeper nocturnal microdistrict atmosphere.

**Removed follower NPC.** Removed the spawning and rendering of the dark stalking `g.ghost` (`echo`) figure from `director()` in `shared/game.ts` and `client/play.ts` (and updated `tests/simulation.test.ts`), eliminating the NPC that previously spawned after 18 s and followed the player from the start of the shift.

**Sidewalk snow footprint trails.** Built a dedicated `1024 × 1024` full-PBR `sidewalkSnowMat` in `client/nature.ts` (albedo, height-derived normal map, and roughness map) featuring soft, natural powdery winter boot-print walking paths (three overlapping bidirectional alternating left/right tracks with heels, arches, soft snow crumble edges, and gentle displaced rims) mapped with `ClampToEdgeWrapping` across the meandering `pathCenter` of `kerbs()` in `client/city.ts`. Raised live player footprint decals in `client/play.ts` to sit on top of the `0.194 m` sidewalk when walking off-road.

**Snow-crunch footstep audio.** Replaced the quiet single-bandpass noise puff in `client/audio.ts` with a 3-second granular ice-crystal micro-fracture `snowCrunch` buffer and a 4-layer `footstep()` synthesizer (soft heel compression thump, pitch-sweeping granular heel snow crunch, cold crystalline forefoot crunch-squeak, and light toe brush with alternating left/right pitch jitter; muffled rubber-floor step indoors). Wired `client/main.ts` to unlock `AudioContext` on gameplay key/mouse input and drive `audio.update()` from locally predicted `model` for zero-latency step response.

**Checks.** `npm run build`, `npm test` (20/20 pass), `tests/network.mjs`, `VOICE=1 tests/browser.mjs`, `DEPOT=1 tests/view.mjs`, 11 visual inspection shots (including direct close-ups of `SignNoStop` and the snowy sidewalk footprint trail), and a live Playwright gameplay check (`40` layered footstep bursts across `3.2 s` walking / `0` while still, `0` `ghost` spawns across `22.1 s` outdoors, `0` console/WebGL errors) all passed.

## 2026-12-20 · Realistic procedural volumetric winter skybox, mist-veiled Vilnius horizon and smooth atmospheric lamp halos

**Volumetric winter overcast sky shader.** Replaced the static low-resolution `1024 × 256` equirectangular sky bitmap in `client/nature.ts` (`sky()`) with an infinite-depth, full-sphere GLSL `ShaderMaterial` evaluated at native screen resolution (Early-Z rejected behind buildings/trees, working identically across main, aerial, mirror, and reflection cameras). Projects two parallax-drifting 6-octave domain-warped FBM winter cloud decks (upper wispy cirrostratus veil + lower heavy snow-bearing nimbostratus/stratocumulus with wind-torn edges) onto curved spherical atmospheric shells for true 3D perspective foreshortening. Lights clouds physically with Beer-Lambert optical attenuation of veiled moonlight (`uMoonDir`) for delicate silver cloud rims without artificial circular spots, warms heavy cloud undersides with Vilnius snow-reflected urban sodium skyglow, locks the horizon band seamlessly to `scene.fog.color` (`uFogColor`) with smooth sub-horizon fade, and applies interleaved gradient dithering to eliminate 8-bit sky banding.

**Mist-veiled Vilnius horizon & harmonized lighting.** Reworked `skyline()` in `client/city.ts` into a soft, fog-veiled multi-layer winter horizon (snow-covered Neris valley hills, misty distant panel clusters, softly haloed distant city glows, baroque church spires, and mist-diffused Vilnius TV tower beacons) and wired `City.update()` (`client/city.ts`, `client/play.ts`, `client/scene.ts`) to animate cloud drift and storm density in real time. Synchronized `makeWinterEnvironment()` PMREM IBL and the directional `moon` shadow light in `client/scene.ts` to match the reworked overcast sky and veiled moonlight direction. Replaced the 8-bit piecewise gradient in `fade()` (`client/art.ts`) with a smooth `256 × 256` continuous Mie-scattering curve and refined streetlamp glow sprites in `client/city.ts` so halos blend cleanly against the new sky without concentric rings.

**Checks.** `npm run build`, `npm test` (20/20 pass), `tests/network.mjs`, `VOICE=1 tests/browser.mjs`, `DEPOT=1 tests/view.mjs`, and 12 visual inspection angles (including a dedicated upward sky panorama `12_winter_sky_panorama.jpg`) all passed with 0 console/WebGL errors.

## 2026-12-20 · Night shift on the Neris

**World review.** Inspected the depot, neighbourhoods, stop interiors and bridge from street level. The six playable sites shared a blank wall, two ventilation grilles and a nearly black equipment room. The old stop duplicated the bench and the numbered sign intersected its roof. A courtyard bollard entered the first relay floor, and the final shelter extended over a bend in the road. The revised stops clear those overlaps while keeping the mission footprints, doors and server simulation unchanged.

**New assets.** Built a 23 KiB Draco-compressed [shelter](public/assets/winter_stop.glb) with Blender 5.3.1. The arched ribs, uneven snow cover, glazed panels, clamps, poster housing and stop flag come from [the generator](blender_scripts/build_stop.py). The Lithuanian graphics, route map, printed winter poster and frost are drawn locally. The depot gained painted corrugated doors, wired glass, bay numbers and lights. Shopfronts use their own materials, lit interiors and fittings. A projecting green cross identifies the pharmacy. Two relay sites retain the abstract symbol puzzle.

**Atmosphere.** Added ironwork and carriage lamps to the Neris crossing. The broken ice texture leaves a channel of moving water that catches streaks from the banks. Slush and ruts vary along the line. Street lights illuminate the haze and occasional vapour rises through the snow. The postprocessing path preserves more detail in low-light colours. Shadow maps are shared across cameras and refresh when vehicles or lights move. A reproduced freeze when changing quality was resolved by sharing shader variants across presets. The original interaction timeout remains in place. See [measurements](PERFORMANCE.md) and [limitations](KNOWN_ISSUES.md).

**Vehicle check.** Rebuilt the bus locally with `BLENDER=/home/art4k/.local/bin/blender sh assets/build.sh`. Verified the same 25 nodes and meshes, materials and accessor metadata. Kept the original vehicle binaries because this pass changes the street assets. Recaptured all nine vehicle views and reran the comparison and overlay for local inspection. All six source photo checksums matched. The compressed vehicle and reference photographs are unchanged in Git.

**Verification.** All 20 [automated tests](https://github.com/Art4k/tr14/blob/09d1bc4/tests/results/simulation.log) passed. The [production build](https://github.com/Art4k/tr14/blob/09d1bc4/tests/results/build.log) used a separate output directory to keep the existing production instance intact. The bundle size warning remains. All [ten street cameras](https://github.com/Art4k/tr14/blob/09d1bc4/tests/results/world.log) passed in Brave. The [full solo run](https://github.com/Art4k/tr14/blob/09d1bc4/tests/results/solo.log) visited both relay rooms and both pickups, cleared the breakdown and [evacuated two survivors](https://github.com/Art4k/tr14/blob/09d1bc4/screenshots/evacuation.jpg). The final odometer read 2,290 m after 324.07 simulation seconds. The [multiplayer check](https://github.com/Art4k/tr14/blob/09d1bc4/tests/results/multiplayer.log) passed with four sockets and two independent browser contexts, including handover, reconnect and synthetic voice. The full solo trip and ten camera checks preceded the final shader sharing fix. The preset timing, benchmark and co-op runs include that fix. No shared simulation or server code changed.

## 2026-12-20 · Night mail

**Route and survival.** A solo player or up to four friends choose three of six neighbourhood collections, carry mail back on foot and get at least one resident to Saulėtekis by 03:41. The two relay rooms now offer warmth and a battery top-up. A driver can stay aboard while a scout carries a bag. A coat, travelling together, food, a shared meal, the radio and the cabin heater give the crew ways to manage whiteouts. The heated cabin and stocked locker make 1615 a mobile base. See [the design and historical references](GAME_DESIGN.md) and [Lithuanian instructions](GAMEPLAY.md).

**Navigation and supplies.** M opens a schematic street plan with the Neris, both alignments, shared stop selection, live crew positions and the height profile. Tab and I open the 4 × 3 pack. Players can use the keyboard or mouse to inspect an item, consume it, stow it or give it to the nearest eligible teammate. The locker uses six columns. Incoming gear from an absent player can temporarily overflow its 30 normal slots. Mail has its own pouch.

**Streets.** A smooth vertical profile rises and falls over 17.1 m between its lowest and highest points. The route has level boarding platforms, a flat bridge deck and snow-covered banks above the road. The same profile moves the road surface, parked cars, audio, walkers, bus, lights and wires. Two 6.51 m collectors meet the individual wire segments as the bus pitches. The cache keeps two extra sections beyond the draw radius and releases older instance buffers and unique road geometry. The six kiosks have different signs and contents. A rear-wall regression test covers each kiosk.

**Connection handling.** The server rejects repeated input sequences before changing held throttle, clears movement on seat and door transitions and brakes after half a second without input. Inventory commands reference their original source grid. Interrupted connections retry with a capped delay and clear prediction when welcomed. A four-client test confirmed that the disconnected worker retains their pack through a short outage and that, after 45 seconds of active play, supplies appear once in the locker. An unbanked bag returns to its kiosk.

**Vehicle and references.** Rebuilt 1615 with Blender 5.3.1 using an isolated copy of the same generator, verified the resulting GLB with the vehicle test and recaptured nine inspection views plus the comparison and overlay for local review. The vehicle asset itself is unchanged. The six reference photo checksums matched and no photographs or saves went into the web build.

**Checks.** All 29 [automated tests](tests/results/simulation.log) and the [production build](tests/results/build.log) passed. The [full solo browser trip](tests/results/solo.log) completed in 412.27 seconds at Low with [three bags and both residents](screenshots/evacuation.jpg), both optional rooms and 2,291 m on the odometer. The simulation also completed the western route with a different set of three bags and Jonas alone. The solo browser test preceded the final collision fix behind the kiosks and the inspector camera controls. The collision tests and the [two-browser check](tests/results/multiplayer.log) include the fix. In two independent Brave contexts, one player stayed aboard while the other returned a mailbag. The run covered Tab, a gift, the shared locker, meal, route selection, driver handover, reconnect, restart, voice using a synthetic track and solo continuation. [The street inspection](tests/results/world.log) and [performance notes](PERFORMANCE.md) cover the final rendering changes.

## 2026-12-20 · 1980s–1990s vintage car models with realistic snow coverage & sidewalk/courtyard parking

**Six detailed 1980s–1990s car models in Blender 5.3.1.** Rebuilt `blender_scripts/build_cars.py` and upgraded `build_car_trim()` in `blender_scripts/generate_textures.py` to a dedicated `2048 × 1024` PBR trim/detail atlas (zero emissive on parked cars) exporting Draco+WebP `public/assets/cars.glb` (507.2 KB) with six distinct period-accurate European and post-Soviet street classics:
- `CarAudi80` (1984 Audi 80 B2 — crisp wedge body, 4-ring slatted grille, rectangular fluted headlamps + wraparound amber blinkers, matte-black wraparound bumpers, rear lip spoiler, 5-spoke alloys)
- `CarBMWE32` (1990 BMW 7-Series E32 / E34 — twin chrome-bordered kidney grilles, four 3D round chrome-ringed headlights, amber corner blinkers, chrome-trimmed bumper with fog lamps, BBS cross-spoke mesh alloys)
- `CarMercW124` (1991 Mercedes-Benz W124 — tall chrome radiator grille + 3D standing hood star, contrasting Sacco lower body cladding, fluted rectangular headlamps, 15-hole Gullideckel disc alloys)
- `CarLada2106` (1985 Lada VAZ-2106 "Žigulys" — chrome egg-crate mesh grille + Lada crest, four 3D round chrome headlamps, thin chrome blade bumpers with black rubber overrider fangs, domed chrome hubcaps)
- `CarLadaNiva` (1987 Lada Niva VAZ-2121 4×4 — tall 3-door boxy hatchback, recessed black grille + 2 round lamps with wipers, signature top-of-fender amber eyebrow blinkers, aluminum tube bumpers with black end caps, rubber mudflaps, vented steel wheels)
- `CarAudi100` (1989 Audi 100 C3 "Silkė" — sleek aerodynamic long sedan, 4-ring slatted grille, thick black protective body-side molding strip, full-width red rear taillight bar, multi-spoke alloys)

**Realistic winter interiors, frosted glass & conforming snow.** Added 3D recessed dark interiors (dashboard, steering wheel, front/rear seats & headrests) behind a closed manifold `CarGlass` frosted semi-transparent shell (`client/worldAssets.ts`), winter tire treads packed with white snow, four Lithuanian license plates (`HKL 482`, `JVN 914`, `VLA 307`, `BKP 615`), and custom organically rounded `add_sloped_snow_blanket` drifts hugging sloped hoods, roofs, lower windshields/rear windows, trunks, protruding bumpers, and wing mirrors with varied snow depth per model.

**Courtyard parking lots & main-road sidewalk parking.** Assigned period factory paint palettes per car model in `client/city.ts`, widened angled courtyard bay spacing to `5.0 m` in `shared/obstacles.ts` to eliminate bumper clipping, and placed vintage cars both densely across courtyard parking lots and along the main-road sidewalks (both pulled cleanly up onto the `0.194 m` sidewalk slabs at `y = 0.192 m` and straddling the concrete curb half-on-sidewalk / half-on-road with realistic `0.092 rad` roll tilt and matching contact shade).

**Checks.** `npm run build`, `npm test` (29/29 pass), `sh tests/server-run.sh node tests/network.mjs`, `VOICE=1 sh tests/server-run.sh node tests/browser.mjs`, `DEPOT=1 sh tests/server-run.sh node tests/view.mjs`, and 8 close-up car showcase & street/courtyard visual inspection shots all passed with 0 console/WebGL errors.

## 2026-12-20 · Post-Soviet Vilnius night lighting, wet asphalt and EffectComposer bloom/FXAA

**Authentic night lighting, sky & mist.** Retuned `client/scene.ts` to `ACESFilmicToneMapping` (`toneMappingExposure = 1.05`), explicit `SRGBColorSpace` output, `PCFShadowMap` soft shadows (r187 soft PCF alias with zero warnings), darkened Baltic night PMREM IBL (`#070b14` zenith, `#342922` faint sodium horizon bounce, `environmentIntensity = 0.42`), cool `HemisphereLight(0x283a56, 0x151922, 0.34)`, and cold moonlight `DirectionalLight(0x3a5075, 0.35)`. Retuned the procedural volumetric sky shader in `client/nature.ts` (`sky()`) to deep navy-charcoal `#070b14` fading seamlessly into `FogExp2` `#0b101b` (`density = 0.016 + storm * 0.0085`, strictly within `0.015–0.025`) in `client/winter.ts`, dimmed unlit ambient snow flakes and mist sprites, darkened `skyline()` silhouettes to `#0b101b` with muted multi-hue distant specks, and tuned streetlamps in `client/city.ts` to warm amber sodium-vapor `#ff9838` (`distance = 32`, `decay = 2`). Balanced close-range kiosk (`Spauda`/`Kebabai`), entrance canopy, courtyard lamp, and cab button light/emissive intensities after visual review to eliminate snow/signage HDR hotspots.

**Damp asphalt, wet puddle roughness maps & normal detail.** Added procedural multi-octave puddle noise fields in `client/road.ts`, `client/nature.ts` (`trinkeles` sidewalks and `parkingAsphalt`), and `client/worldAssets.ts` (`RoadPuddleMat`): shallow puddles drop to `roughness: 0.15` (reflecting sodium lamps and apartment windows), dry cracked asphalt stays `0.75–0.90`, and packed snow stays `0.88–0.96`. Rasterized procedural crack valleys into the road normal map and sidewalk tile height map, enabled throttled planar wet road reflections during live gameplay (`client/play.ts`, when `pref.quality > 0`), and exported shared procedural `weatheredConcreteMat` (`roughness: 0.85–0.95`, recessed seams, water-runoff staining) for retaining walls, depot walls, and piers.

**Weathered post-Soviet panels & multi-hue mostly-dark windows.** Updated `blender_scripts/generate_textures.py` (`build_panel_concrete`, `build_panel_windows`, `build_panel_balcony`) and `blender_scripts/build_panels.py`, rebuilding `public/assets/panel_buildings.glb` (815.2 KB, Blender 5.3.1 Draco+WebP). Concrete slabs and `PanelStairwell` now carry deep seams, water-runoff staining, muted Lazdynai/Šeškinė tones, and `0.85–0.95` roughness. The `8 × 4` window atlas is mostly dark (`9/32` lit): apartment rows `0–2` show warm tungsten (`#ffd28a`) and cool TV-screen blue (`#7aa8ff`), while row `3` is mapped exclusively to stairwell landing windows with dim hallway fluorescent green (`#b8e6c8`). Set `emissive: 0xffffff` with U-only column shifting in `client/worldAssets.ts` so hues remain true per building; upgraded `client/buildings.ts` facades to weathered `MeshStandardMaterial` (`roughness: 0.90`).

**EffectComposer post-processing.** Rewrote `client/finish.ts` using a non-MSAA `HalfFloatType` `WebGLRenderTarget` with `EffectComposer` -> `RenderPass` -> `UnrealBloomPass(strength = 0.35, radius = 0.6, threshold = 0.85)` -> `OutputPass` (`ACESFilmicToneMapping` + `SRGBColorSpace`) -> `FXAAPass`. Low quality disables bloom while keeping `OutputPass` + `FXAAPass` active to avoid shader recompilation.

**Checks.** `npm run build` (`tsc --noEmit && vite build`), `npm test` (29/29 pass), `sh tests/server-run.sh node tests/network.mjs`, `VOICE=1 sh tests/server-run.sh node tests/browser.mjs`, `DEPOT=1 sh tests/server-run.sh node tests/view.mjs`, 405-frame live flicker checks across all four quality presets (0 black frames, 0 WebGL errors), and visual inspection of `01_street_main.jpg`, `02_kiosk_spauda.jpg`, `03_kiosk_kebabai.jpg`, `04_courtyard_life.jpg`, `05_parking_cars.jpg`, `06_aerial_mikrorajonas.jpg`, `08_road_grooves_curbs.jpg`, `09_curb_sidewalk_snow.jpg`, `10_road_sign_fixed.jpg`, `12_winter_sky_panorama.jpg`, and `screenshots/driver.jpg` all passed. Benchmarks were skipped per user request.

## 2026-12-20 · Vite code splitting and unified sidewalk/courtyard snow

**Vite chunk splitting.** Added `vite.config.ts` with Rolldown `build.rolldownOptions.output.codeSplitting.groups` separating `three-core` (`255.56 kB`), `three-render` (`351.77 kB`), and `three-addons` (`133.19 kB`) from `index` (`207.49 kB`), eliminating the 500 kB chunk-size warning cleanly.

**Unified sidewalk & courtyard snow.** Replaced the mismatched `512 × 512` stippled `relief` snow texture and the `1024 × 1024` smooth sidewalk snow texture in `client/nature.ts` with one shared `1024 × 1024` (`4.8 m × 4.8 m` isotropic) wind-packed snow base (`snowNoise`, `baseSnowHeight`, `baseSnowRough`, `renderSnowAlbedo`, `snowNormalMap`), keeping natural wind-drift relief and 1:1 boot-print tracks. Added shared `sidewalkEdgeSnowHeight(s, d)` and matching vertex tint colors (`cSnowShadow`, `cSnowMid`, `cSnowCrest`) across `kerbs()` and `sculptedSnowVerge()` in `client/city.ts`, matched UV tiling (`4.8 m × 4.8 m`), disabled self-shadow casting on the sidewalk snow edge, and blended the courtyard snow hills seamlessly into the sidewalk edge (`dx = 6.50 m`, tucked `1.5 cm` beneath at `dx = 6.28 m`) so the straight cliff/trench seam is gone while both surfaces stay richly 3D sculpted.

## 2026-12-20 · Realistic snow-covered Lithuanian trees

**PBR bark, conifer frond & frosted twig atlases.** Upgraded `build_foliage_textures()` in `blender_scripts/generate_textures.py` to export a 4-species `1024 × 1024` Lithuanian bark PBR set (`bark_albedo/normal/rough.png`: Silver Birch with peeling creamy-white bark and dark fissured base, Scots Pine with dark fissured lower plates transitioning to flaking cinnamon-orange upper bark, scaly Norway Spruce, and deeply furrowed Linden/Maple), a `1024 × 1024` conifer frond set (`spruce_bough_rgba/normal.png`: Norway Spruce top + Scots Pine needle star-tufts bottom), and a `2048 × 1024` localized frosted winter twig spray set (`winter_twigs_rgba/normal.png`: pendulous weeping birch + catkins left, radiating linden/maple twigs right).

**Six 3D snow-covered Lithuanian species in Blender 5.3.1.** Rebuilt `public/assets/foliage.glb` (`1588.5 KB` Draco+WebP via `--foliage-only` in `blender_scripts/build_nature_props.py`, keeping `urban_props.glb` untouched) with smooth parallel-transport curved 3D branches (`add_curved_branch`), draped rounded 3D snow ribbons, individual arching 3D conifer fronds with intersecting under-sprigs & curved snow pads (`add_conifer_bough`), and compact 3-card branch-tip frosted twig clusters (`add_twig_cluster`, replacing flat 10 m trunk billboards): `SpruceTall` (11.4 m *Eglė*), `SpruceMed` (7.8 m courtyard *Eglė*), `PineTall` (12.6 m *Pušis*), `BirchTree` (10.4 m *Beržas*), `DeciduousTree` (10.6 m *Liepa*), and `MapleTree` (9.8 m *Klevas*).

**Full PBR foliage & map-wide placement.** Kept `SpruceMat` and `TwigsMat` as full `MeshStandardMaterial` (with normal maps) and configured `BarkMat` (`roughness: 0.92`, `normalScale: 1.45`) in `client/worldAssets.ts`. Updated `client/city.ts` to distribute all six species across courtyards, streets, the Neris riverbank, and outer depot-exit vistas with natural height/lean variation while preserving `shared/obstacles.ts` collision bounds untouched.

**Checks.** `npm run build` (`963ms`, 0 warnings), `npm test` (29/29 pass), `check_flicker.mjs` (405/405 frames, 0 black frames, 0 WebGL errors), `DEPOT=1 tests/view.mjs`, `tests/network.mjs`, and 8 dedicated tree showcase captures inspected visually. Benchmarks skipped per user request.

## 2026-12-20 · Snow-covered spruces and silver firs only

**Two-species conifer PBR atlases.** Updated `build_foliage_textures()` in `blender_scripts/generate_textures.py` to export a `2048 × 1024` conifer frond set (`spruce_bough_rgba/normal/rough.png`: Norway Spruce *Eglė* left, Silver Fir *Kėnis* right) and a `1024 × 1024` two-species conifer bark PBR set (`bark_albedo/normal/rough.png`: scaly dark reddish-brown spruce left, smoother silver-grey fir right). Added denser dark evergreen needle cores, thicker `5–8 px` needles, and soft powdery snow cushions to prevent mipmap alpha thinning on mid-range firs, keeping `winter_twigs_rgba/normal.png` solely for `SnowBush`.

**Four balanced mid-height conifers in Blender 5.3.1.** Replaced all birch, pine, linden, and maple variants in `blender_scripts/build_nature_props.py` (`--foliage-only`) and rebuilt `public/assets/foliage.glb` (`1247.2 KB` Draco+WebP) containing only four realistic snow-covered conifers: `SpruceA` (`9.2 m`), `SpruceB` (`8.2 m`), `FirA` (`8.8 m`), and `FirB` (`7.8 m`), preserving `SnowBush`, `SnowHedge`, `Snowbank*`, and `SnowDriftMound`. Tuned pass-2 whorl density (`8/7/6/4` boughs across `16/14` tiers), wider fronds, natural fir droop (`0.24`), hanging spruce under-sprigs, and spine-embedded narrow snow crests.

**Runtime material & natural world placement.** Lowered `SpruceMat.alphaTest` to `0.26` in `client/worldAssets.ts` (full PBR `MeshStandardMaterial`, `normalScale: 1.25`, `envMapIntensity: 0.58`) to preserve full foliage silhouettes at distance. Replaced every tree reference in `client/city.ts` (courtyards, street margins, Neris riverbank, outer depot-exit vistas, and rear gable corners behind front-row panel blocks) and `client/post.ts` exclusively with `SpruceA`, `SpruceB`, `FirA`, and `FirB` scaled `0.88–1.12` (`~7.0–10.1 m` in-world) while keeping `shared/obstacles.ts` collision bounds intact.

**Checks.** `npm run build` (`461ms`, 0 warnings), `npm test` (29/29 pass), `check_flicker.mjs` (405/405 frames across all quality tiers, 0 black frames, 0 WebGL errors), `PORT=1617 tests/network.mjs`, `PORT=1618 VOICE=1 tests/browser.mjs` (passed on clean rerun after a transient 7.5 s reconnect `page.goto` timeout under SwiftShader), `DEPOT=1 tests/view.mjs`, and visual inspection of `trees_01`–`trees_08` and `screenshots/driver.jpg`. Benchmarks skipped per user request.

## 2026-12-20 · Heavier winter snowfall and driver-only trolleybus controls

**Heavier wind-driven snowfall.** Expanded the single-draw GPU particle buffer in `client/winter.ts` from `38,000` to `96,000` flakes (`36k / 58k / 76k / 96k` by quality tier, boosted `+32%` during squalls). Tightened the three overlapping depth curtains (`5.5–12.5`, `12.5–25.5`, `25.5–44.0 m`), raised fall speed/drift, enlarged flake bokeh sizing (`1.5–7.6 px`), enhanced sodium-lamp cone shimmer, raised mist sprites from `19` to `24` (`0x30405a`, opacity `0.09 + storm * 0.13`), and nudged `FogExp2` base density to `0.0168 + storm * 0.0082`.

**Authoritative driver-only trolleybus controls.** Restricted `atControls` to `driving(g, p)` in `shared/game.ts`, limited `power`, `lights`, `cabin`, `heat`, `wipers`, `glass`, `assist`, `horn`, and `doors` strictly to the seated driver, removed passenger auto-opening when attempting to exit closed doors, and kept exterior door release only when `!b.driver` so crews cannot soft-lock on a driver disconnect. Added `closed` context/localization in `client/text.ts`, clear driver-only toast notifications and HUD/controls copy in `client/main.ts` and `client/ui.ts` (including hiding `[Q] Exit` against closed doors), and updated `tests/obstacles.test.ts`, `tests/simulation.test.ts`, and `tests/browser.mjs` to assert passengers cannot operate any cab button or doors while the driver is seated.

**Checks.** `npm run build` (`356ms`, 0 warnings), `npm test` (29/29 pass), `PORT=1617 check_flicker.mjs` (405/405 frames across `q0`–`q3`, 0 black frames, 0 WebGL errors), `PORT=1618 tests/network.mjs` (`2572 B`, `4.9 kB/s`), `PORT=1619 VOICE=1 tests/browser.mjs` (passed on clean rerun after a transient 7.5 s reconnect `page.goto` timeout under SwiftShader), `DEPOT=1 tests/view.mjs`, `tests/world.mjs antakalnis`, and visual inspection of `screenshots/driver.jpg`, `screenshots/apron.jpg`, and `screenshots/antakalnis.jpg`. Benchmarks skipped per user request.

## 2026-12-20 · Passengers, career, depot upgrades and the payphone

**Why.** Before this change a shift was a single 24-minute run that ended in a win or a loss. Nothing carried over, and the drive between stops had nothing to do.

**Passengers.** `shared/career.ts` defines `traffic()`. People wait at 11 halts: the 5 stations after the depot and the 6 post streets. With the bus stopped and its doors open within 24 m of a halt, riders alight first, then one waiting person boards each ~0.9 s. Boarders take seats that no crew member or other rider holds. A rider pays when they alight: `8 + 0.02 × distance`. Mood scales the fare: ×1.5 when above 0.6, ×0.5 when below 0.25. Mood rises when the saloon is warm (>12 °C) and falls when it is cold (<3 °C). Each knock to the body costs 0.35 mood. Passengers are drawn by `Playing.people()` as one instanced, merged posed figure (`figure()` in `client/worker.ts`) per coat and pose, so a full bus adds at most about 12 draws.

**Career.** The browser makes a random 48-hex key (`localStorage.career`) and sends it only in `create`. The server stores `SAVE_DIR/career-<sha256(key)[0..32]>.json`. The key never enters a snapshot. `tests/career-net.mjs` (scratch) asserts this. A solo save records the hash so Continue reloads the same career. `settle()` runs once per end of shift and pays a slip into `cash` and `earned`. A win on the current night unlocks the next, up to 12. Later nights raise `mailQuota`, cold (`chill`), gust length and frequency, and passengers, and thin out spare loot (`prepare`).

**Upgrades.** Eight keys with three levels each. `buy` (server message `buy`) works between shifts or at the depot before the kit is taken. `vehicleStep` takes `up` from `g.career.up`, and client prediction passes the same value. Effects are listed in GAMEPLAY.md.

**Payphone.** `client/payphone.ts` builds a merged hooded payphone at `phone = (7.3, −2.7)` beside the dispatch booth. The context `call` or `hangup` sets `p.call`. The server clears it when the caller walks more than 1.9 m away, boards or falls. The client plays `public/payphone.mp3` from a panner at the booth while any player holds the receiver.

**UI.** The depot panel shows night, rank, tickets and upgrade rows, and it can be opened from the lobby, pause and end screens. The end screen shows the pay slip, its total and any unlocked night. The HUD shows the night, the mail quota, riders and fares. Each fare appears as a toast with its tip or penalty. English and Lithuanian strings were added together.

**Checks.** `npm test` (37/37: 8 new in `tests/career.test.ts`), `npm run build`, `tests/browser.mjs`, the scratch career-over-network check, the depot panel and payphone screenshots, and the passenger renders inside and at stops.

## Visual evidence
- [Collecting the first satchel](screenshots/mail-0.jpg) · [Market](screenshots/mail-2.jpg) · [Bakery](screenshots/mail-3.jpg) · [Evacuation](screenshots/evacuation.jpg)
- [Uphill](screenshots/incline.jpg) · [Downhill](screenshots/descent.jpg) · [Side street](screenshots/street.jpg) · [Klinikos](screenshots/press.jpg) · [Cinema](screenshots/cinema.jpg) · [Market](screenshots/market.jpg) · [Bakery](screenshots/bakery.jpg) · [Flowers](screenshots/garden.jpg) · [Books](screenshots/books.jpg)
- [Workshop](screenshots/workshop.jpg) · [Antakalnis](screenshots/antakalnis.jpg) · [Žirmūnai](screenshots/zirmunai.jpg) · [Kalvarijų g.](screenshots/kalvariju.jpg)
- [Pharmacy façade](screenshots/vaistine.jpg) · [Pharmacy counter](screenshots/pharmacy.jpg) · [Šnipiškės](screenshots/snipiskes.jpg) · [Neris](screenshots/neris.jpg) · [Bridge deck](screenshots/tiltas.jpg) · [Saulėtekis](screenshots/sauletekis.jpg)
- [Menu](screenshots/menu.jpg) · [Lobby](screenshots/lobby.jpg) · [Two workers](screenshots/cooperative.jpg) · [Front steps](screenshots/depot.jpg)
- [Map](screenshots/map.jpg) · [Collector drums](screenshots/collectors.jpg) · [Cockpit](screenshots/cockpit.jpg) · [Moving passenger](screenshots/moving-passenger.jpg) · [Chase view](screenshots/chase.jpg)
- [Pack](screenshots/inventory.jpg) · [Locker](screenshots/locker.jpg) · [First relay](screenshots/relay-1.jpg) · [Fault](screenshots/fault.jpg) · [Second relay](screenshots/relay-4.jpg)
- [Front](screenshots/front.jpg) · [Rear](screenshots/rear.jpg) · [Left](screenshots/left.jpg) · [Doors](screenshots/right.jpg) · [Roof](screenshots/roof.jpg) · [Saloon](screenshots/saloon.jpg) · [Instruments](screenshots/cab.jpg) · [Night](screenshots/night.jpg)
