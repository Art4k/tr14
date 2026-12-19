# Development log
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

## Visual evidence
- [Menu](screenshots/menu.jpg) · [Lobby](screenshots/lobby.jpg) · [Two workers](screenshots/cooperative.jpg) · [Front steps](screenshots/depot.jpg)
- [Map](screenshots/map.jpg) · [Collector drums](screenshots/collectors.jpg) · [Cockpit](screenshots/cockpit.jpg) · [Moving passenger](screenshots/moving-passenger.jpg) · [Chase view](screenshots/chase.jpg)
- [Locker inventory](screenshots/inventory.jpg) · [First relay](screenshots/relay-1.jpg) · [Fault](screenshots/fault.jpg) · [Second relay](screenshots/relay-4.jpg)
- [Front](screenshots/front.jpg) · [Rear](screenshots/rear.jpg) · [Left](screenshots/left.jpg) · [Doors](screenshots/right.jpg) · [Roof](screenshots/roof.jpg) · [Saloon](screenshots/saloon.jpg) · [Instruments](screenshots/cab.jpg) · [Night](screenshots/night.jpg)
