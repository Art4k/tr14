# Architecture

## Simulation boundary

The only writable simulation runs in server/main.ts. A monotonic accumulator advances shared/game.ts at 30 Hz, with a cap on catch-up time. Each room sends 15 full JSON snapshots per second. Fixed-step input values are clamped, expire after 500 ms and are separate from discrete actions. Discrete interaction targets come from the authoritative position and game phase. Clients cannot submit positions, item lists, velocities or mission updates. The room code is a private invitation, and a separate random resume token proves possession of a slot. Hostship transfers on disconnect. Solo data is written by atomic rename on a ten-second cadence and on disconnect. Empty online rooms age out after an hour.

shared/route.ts supplies the line functions, contact height, doors, sites and reference frame transforms. shared/vehicle.ts integrates a planar bicycle model with a bounded acceleration and power envelope, braking, rolling drag, ice and storm grip, lateral constraints, electrical interlocks, auxiliary load and cabin heat. This deliberately uses a constrained solver tailored to the contact line. It does not depend on a 3D rigid-body engine. Both contact points are solved separately against the same sampled four-metre wire segments the city draws.

shared/game.ts covers the aisle, site collision volumes, inventory transfers, player condition, director, goals and outcome rules. Seated and standing occupants use bus-local positions. A pose transform yields world coordinates for markers, audio and teammate rendering. A passenger cannot leave while moving. Static rooms and the rotated bus use separate collision tests.

## Browser

- client/net.ts handles transport, position interpolation, bounded extrapolation from recent snapshots and WebRTC audio signaling. Microphone capture begins only on request. Signaling stays on the room socket. Audio goes between peers with distance and cabin attenuation.
- client/main.ts binds keyboard, gamepad, pointer lock and input suppression while panels are open. UI and settings live in client/ui.ts, text.ts and style.css. The renderer never determines the outcome of an interaction.
- client/vehicle.ts consumes the Blender GLB, batches compatible rigid primitives and adds decals and dynamic collectors. client/surfaces.ts combines the baked contact atlas with paint, glass and lamp maps. client/instruments.ts drives the needles and clickable controls. client/inspect.ts isolates the model for camera matching.
- client/scene.ts, city.ts, winter.ts, play.ts and finish.ts stage the main scene, instanced architecture, weather, local cameras, detail removal and optional multisample pass. The same vehicle appears in the menu and game. client/road.ts shares a packed normal and roughness map across road sections. The parked menu view periodically projects the reflected scene onto wet areas. During driving, two rear-facing cameras take turns updating small render targets. Only the main camera sees the mirror surfaces.
- client/audio.ts generates filtered noise, harmonics and transients using Web Audio. Vehicle layers share a positional panner and a filter changes the exterior sound heard inside.
- tests use the shared step functions, real WebSocket connections and separate Playwright browser contexts. Browser steering reads incoming state for feedback. It does not patch the server or inject player positions.
