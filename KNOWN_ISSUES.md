# Known limitations

## Didlaukio g. 27

The 1-464LI-53/1 series identification follows the two stairwells, nine floors and facade layout in the Vilnius guide. No site section was available to confirm the exact finished floor height. The plinth area and uphill clearance informed the model. The steeper downhill side exposes more foundation.

The facade represents a mix of eras from the reference photos. It retains more timber than the 2026 renovation inventory lists. The placement of specific frames, the refurbished east entrance, guards and two small graffiti designs are artistic choices. The two tags are fictional.

The paint palette is a visual match to the supplied photos. Snow, exposure and daylight affect the result, and there are no measured paint samples. The survey gives the footprint and entrance locations. The balcony depths, individual glazing repairs, far end wall, rooftop equipment and stair dimensions are estimates.

The door close-up shows number 71. It informed the timber, pipework, grilles and notice boxes at number 27. The ranges 1–36 and 37–72 assume four flats per floor per stairwell. Apartment lighting follows the game’s household schedules. Players can climb to both landings. The doors stay closed and there are no playable apartment interiors.

## Winter surfaces

The dry salt and powder are a visual treatment. The server still calculates traction, ice, slush and wheel sinkage independently, so a matte lane can still be slippery. Isolated frozen puddles remain on footpaths away from the driving lanes.

The older tyre tracks and boot prints repeat with variation. The boot prints use roughness estimated from impression depth. Fresh bus ruts use the live, saved snow simulation. A player's walk does not add persistent footprints.

## Menu artwork

The winter illustration always shows the Ikarus 260. The highlighted vehicle in the picker determines a new solo shift. A resumed shift keeps its saved vehicle.

## Terrain and camera clearance

- The chase camera checks mapped collision footprints, ground height and overhead road decks. Small decorations without collision footprints can still enter the view, especially during a tight orbit. The walking gloves retract near walls and vehicle sides. Cab controls and ticket punching use their own poses.
- A 25 cm mask controls snow coverage between terrain samples. Very narrow features can soften at a distance. Raised kerbs, bridge decks and painted markings retain their physical edges. The visual blend leaves the server's traction and snow simulation unchanged.
- The geometry tests detect coincident triangles within a mesh or building batch, collapsed faces, opposing normals and reversed closed shells. Partially intersecting objects and every possible pose of a moving part still need visual inspection.

## Winter handling

- The simulation assigns 78 kg to each rider, rescued person and online crew member aboard. It treats each as a point mass. It does not model luggage separately or passenger balance during a sudden turn.
- Both vehicles use one simulated air reservoir, a service line and a simplified spring brake. The gauge readings, valve rates and warning thresholds are gameplay tuning. ABS pulses change wheel torque without separately venting the reservoir. Door operation always remains available at a stop.

- Mass, inertia, tyre curves and brake response are tuned for gameplay. The stopping tests in [PERFORMANCE.md](PERFORMANCE.md) describe this simulation only. Electric braking applies rear torque. Recovered energy is outside the battery model.
- Suspension rays intersect the shared height field and the selected road deck. The initial lane cover and ice patches follow road coordinates. Decorative puddles and pre-existing tyre marks can differ from these boundaries.
- Wet snow uses a compressible surface with local displacement and shear. The loose material settles where it is pushed. There is no bulk fluid flow or gradual refill from falling flakes. The bus can push into the shoulder within the existing route limits. Large roadside drifts keep their sculpted profiles.
- Each shift retains up to 32,768 changed snow samples. Older samples return to their initial condition as the budget fills. Fine surface displacement fades near the perimeter of a 48 m window around the viewer. Distant and coarse road triangles can show less relief than the contact model.
- The chassis pitches and rolls within its suspension limits. Collisions still use a horizontal body footprint. The game does not simulate rollovers or independent motion of each tyre in a rear dual pair.

## Loading

- Both routes and the inspector require a working WebGPU device. A browser can expose the API without providing an adapter. This happened in clean headless Brave on this Linux system. The isolated Vulkan test browser used the Intel adapter. The guide cannot enable unsupported drivers, change a browser policy or make a plain HTTP LAN origin secure. Opening the guide after device loss does not extend the 45-second reconnect window.

- The menu background depicts fleet 1615 even when the Ikarus is selected. The vehicle slip indicates which one a new shift uses. The menu works on a phone, but driving still needs a keyboard or gamepad.
- WebGPU and world loading begin on launch. Slower devices can take several seconds. Returning to the title releases the running scene. The next launch prepares it again. The server’s existing 45-second crew reconnect period still applies.
- Didlaukio’s westbound platform is on the high approach at about 158 m above sea level. The street continues climbing gently. Baltupio junction, grove and ridge and two courier cases are fictional relief points. Existing saved shifts retain their world positions. A new shift or restart uses the new start.
- Historic ticket artwork now has English copy. Vilnius place names, brands, registration marks and source data retain their local spelling. The payphone plays the original dial and ring sounds, with no spoken exchange.

## Winter lighting and weather

- Apartment schedules and lamp colors are artistic estimates. Some addresses reuse one of 8,192 household schedules. Room depth is a shader effect behind the glass. Distant skyline scenery and some commercial windows still use painted lighting.
- Only a subset of nearby windows cast direct light. The four graphics presets share the same visible room states. High and Ultra refresh one off-screen reflection face at a time between block captures, so a change can take several seconds to reach the whole reflection.

- A first view of the cab can stall while WebGPU compiles shaders, especially with two clients on the same integrated GPU. The room client gives pending snapshots a chance to arrive after the stall. It cannot recover frames lost during compilation.
- High and Ultra use visible surfaces for short-range bounce, reflections and contact shadows. Thin silhouettes, glass and newly exposed surfaces can show noise or missing hits. A block probe and the HDR sky cover reflection misses. Capturing the six cube faces can cause a hitch and the cached image can lag behind moving objects.
- Off-screen diffuse light estimates snow bounce from nearby fixtures. The probe volume omits wall occlusion and can leak light through buildings. Fog uses shadow maps for the main directional light, nearest streetlight and player headlights. Other local lights scatter without individual shadow maps. The sky angle is fixed per launch.
- The [photometric profiles](ASSET_LICENSES.md#lighting-data) approximate the district’s fixtures. Car and bus lights use a BEGA projector with a custom beam cutoff. No measured fleet-specific distribution was available. The windscreen keeps one shared heat, snow and water state. Droplet shapes, runoff and fine streaks are drawn locally. The wiper crank and glass condition follow the server.

- During a whiteout, distant buildings can disappear into the snow. The main view includes light scattered by blowing snow. Mirrors and wet road reflections use a simpler distance fade and can look clearer than the direct view.
- The Baltupio Street comparisons use a parked Škoda, the same camera and a chosen storm strength in the live renderer. The playable shift starts at Didlaukio. The district keeps its surveyed road layout and stowed collectors. Vehicles, crossings, pedestrians and lamps can occupy different positions from the concept art.
- Drifting powder and headlight beams end at the first opaque surface visible to the main camera. Glass does not block them. Snow crust on the vehicle is a material detail. Only the playable vehicle changes the road surface.
- Low reduces flake counts and omits bloom and drifting powder.

## Crew and ticket details

- The older driver and three colleagues are original game models. Faces have fixed expressions. Crowds reuse simplified seated and standing variants. Gloves follow the wheel through a limited wrist rotation. The gloves use fixed finger poses for walking, steering, holding paper and standing in third person. The wrists move as a unit.
- The red machines use proportions estimated from four photographs. Mounting points follow the existing rails. The three hole patterns, validation time and sounds are artistic choices. The punch animation briefly takes over the camera while standing in first person. The steel lever covers part of the inserted slip. The pins stay fixed and the paper texture switches to the punched design at the click.
- The wallet recreates the 20 slips in the photo, including two HJL serials. Small type, decorative marks and colours are approximations. The series on the green slip is read as PR 1-49. The game accepts all of these historical tickets in both vehicles as collectibles, regardless of issuing city or printed fare.

## Baltupiai

- The [play boundary](geodata/README.md#extent-and-datum) includes neighbouring approaches and stops at a rectangle. Street and building coordinates reproduce a dated map. Recently redeveloped plots, alleys and missing entrances can differ. The [comparison record](geodata/VALIDATION.md) documents the 14 street views and five overhead checks. Street View panoramas were unavailable. No resident navigation test has taken place.
- Most widths, building heights, roofs, finishes and individual balconies are estimates. Some modules repeat, especially away from the pilot. Traffic is parked, vehicle occupancy is modelled and signals have fixed aspects. Most streetlight positions and all light levels, lit rooms and weather are artistic choices. Lamp halos can overlap silhouettes. Diagnostic daylight retains some lit materials.
- The elevation grid resolves broad slopes. Yard terraces, retaining walls, doorsteps, road cuts, plowed banks and viaduct approaches are estimates. Kerbs, snowbanks and stacked road surfaces can overlap at complex intersections. Metal railings and small walls are decorative. Pond ice uses a level surface.
- The winter cover represents settled snow. Falling flakes do not deepen it over time. Drifts, thaw and frozen puddles vary by location. Walking height and footprints follow the rendered surface, which has less detail on Low and at a distance.
- The bus takes a guided lane or manual steering, with a planar collision envelope and separate deck heights. Both guided lines and the required walks were exercised. An arbitrary detour can encounter narrow exits, barriers or a turn that the bus cannot clear. Reverse to rejoin the line. Some signs, canopies, gates and small fixtures are decorative. Buildings are exterior models. The new shift uses outdoor platforms and the classic line retains its enterable rooms.
- The emergency service, equipment and timetable are fictional. Collectors stay down in Baltupiai and 1615 uses fictional auxiliary drive. Wires follow the mapped tags. Pole puzzles and wire constraints remain on the classic line.
- High and Ultra are demanding on Intel HD 630. Adaptive Low can fall below half viewport resolution, and first load or scene transitions can stutter. See [measurements](PERFORMANCE.md). The national map extract and public elevation services can change or expire. Preserve pinned inputs for an exact offline rebuild.

## Vehicle, multiplayer and classic route

- The [Ikarus 260 study](IKARUS_REFERENCE.md) combines the supplied views under fleet number 617. Exact colours, trim, dash layout, seat spacing and year-specific fittings are uncertain. The diesel audio is synthesized. The game shifts automatically and uses the existing 50 km/h cap. It has no separate fuel, clutch or pneumatic pressure simulation. The door steps are modelled, but boarding still moves the player directly to the aisle.

- 1615 is an original reference-based reconstruction. [The overlay](screenshots/overlay.jpg) shows residual differences in the front profile, overhangs, roof, shoe height and cabin. Instrument legends, terminal face, seat trim and auxiliary needles are illustrative. The references do not establish the full fleet-specific cabin, exact switch layout or motor recordings.
- The glass reflects a procedural skyline. The driver-side mirror and cabin monitor refresh on alternate schedules while driving. The passenger-side mirror stays static. Wet pavement uses the HDR environment on Low and Medium. High and Ultra also trace the main view each frame in Winter squall. The contact bake is fixed to the model. Fine trim, inner wheel faces and moving hardware can still show shading discontinuities. The chase camera clears the depot façade but can intersect other scenery when rotated.
- The compact route is an artistic interpretation of Vilnius. Street order, stop locations, posters, timetables and architecture are fictional. The six playable buildings use the same outer footprint, doorway and interaction volumes. Some fixtures such as the shelving and the shelter glazing are decorative. The shelter is set back at Saulėtekis to clear a bend. Traffic is parked and some façades repeat. Players can walk 22 m either side of the current line, up to 55 m down a side street and 7 m either side on the bridge. Views beyond the playable area can reveal sparse or overlapping scenery. The street plan stretches lateral distances for legibility. The 17.1 m of relief is fictional. Grades affect traction and vehicle pitch, but the steering and collision solver remains horizontal.
- The Neris uses a procedural ice mask and animated highlights aligned with the embankment lights. It does not reflect passing vehicles. Rising vapour and supplemental shaft sprites face the camera. The far skyline is a backdrop. Shadows update with bus movement, door movement and lamp selection. Small details such as wipers and individual crew movements can have stale or absent shadows while parked. Very close to a lamp the projected glow can overlap a silhouette.
- Movement uses constrained collision volumes, a walkable central aisle and seat/door transitions. Travel between pavement, steps and aisle is discrete. Buildings, garages, walls, parked cars, kiosks, railings and fences are solid rectangles. Trees, poles and poster columns are solid circles. People do not collide with each other or with a moving bus. Loose snow, signals, signs, bins and porches have no collision. Voltage, traction, pole shape and repairs are game abstractions. Do not use the game to train vehicle or electrical work.
- Snow and ice form only on the two front panes. The external view ignores them. The horn has no effect on the game.
- Route distance is longitudinal chainage. The odometer measures actual curved travel. A dead section has a stop boundary after traction drops. Reverse is available from a powered standstill. A driver who overshoots a pickup may have to reverse some distance.
- Primary multiplayer evidence is a two-context localhost browser run and a four-socket protocol test. Latency, jitter and stalls are covered only by a simulated link. Actions such as boarding, doors and taking a seat are not predicted and wait one round trip. WebSocket runs over TCP, so a lost packet still delays everything behind it, which the interpolation buffer hides up to about 350 ms. No public deployment, real internet latency test, NAT relay, microphone hardware test or multi-hour soak was performed. If automatic rejoin fails, reopen the page and use Continue. After 45 seconds of play without a crew member, their supplies transfer to the locker and an unbanked bag must be collected again. Automatic returns can temporarily take the locker over its 30-slot manual deposit limit. A full grid prevents further deposits until the crew makes space. A host transfer does not move the server. An online room is lost on server restart. Live voice defaults to direct WebRTC and works only between participants who opt in. A trusted private group is the intended hosting model.
- The original classic [GPU measurements](PERFORMANCE.md) are short depot samples on Intel HD 630, where Low with adaptive resolution is recommended. Moving shadows, mirrors and the two-route section add work while driving. High and Ultra remain costly on this GPU. Browser testing used Brave on Arch. The new panels reflow at small widths. A keyboard is still needed for some actions. Physical controller behaviour remains unverified. Vite splits Three.js into separate production chunks.
- Distant background Soviet panel blocks (>40 m from the road) use the simplified `Panel9Far` LOD geometry; close-up 3D recessed window reveals and snow-piled sills appear on front-row microdistrict blocks. Decorative roadside snowbanks, sculpted courtyard snow hills, curbs, wheel stops, bushes, bollards, signs, potholes, slush chunks, manholes, storm drains, salt bins and trash bins are non-colliding so pathways remain navigable while solid buildings, kiosks, cars, garages, dumpsters, utility boxes, walls, trees, poles, benches, playground frames (`swing`, `climber`, `sandbox`, `carpet`) and fences remain solid in `shared/obstacles.ts`.
- A running production server caches its list of assets at startup. Rebuilding in place can leave new filenames returning 404 until the process restarts. Finish active sessions before restarting. The development server handles changes during editing.
- The goal for this build is a complete compact shift. Further asset and material passes, public hosting hardening, longer co-op playtesting and broader browser profiling remain before a commercial launch.
- Passengers are props that board and alight at halts. They do not walk to the doors, they have no collision and they are not predicted, so they appear after one round trip. Riders still aboard when the shift ends do not pay. A career belongs to the browser that created the room. Guests in an online room spend the host's tickets, and clearing site data loses the key. Upgrade prices and balance need playtesting.
- The payphone recording is heard by everyone near the booth and restarts each time someone lifts the receiver. The payphone has no collision.
