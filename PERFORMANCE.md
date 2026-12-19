# Performance

Measured on this workstation with an Intel Core i3-7100, Intel HD Graphics 630 (KBL GT2), 16 GB of RAM and Arch Linux. Playwright launched the installed Brave executable in headless mode with hardware ANGLE over Mesa OpenGL ES 3.2. The benchmark checked the WebGL renderer string. No software rendering results are mixed into this table.

The viewport was 1920 × 1080. Each sample measured animation frame timestamps for about six seconds after a 2.1 s settling period. The player stood at the depot facing 1615, with the local production server running and the performance HUD on. Dynamic resolution was disabled to keep the workload fixed. Other desktop processes were running. All rows come from one pass after the final model export. Raw benchmark output is recorded in tests/results/performance.log.

Preset | Internal pixels | Frames / seconds | Mean FPS | 95th percentile frame | Calls | Triangles
---|---|---|---:|---:|---:|---:
Low | 1075 × 604 | 249 / 6.017 | 41.4 | 33.4 ms | 188 | 136515
Medium | 1440 × 810 | 189 / 6.016 | 31.4 | 50.0 ms | 198 | 145803
High | 1920 × 1080 | 110 / 6.050 | 18.2 | 66.7 ms | 221 | 151492
Ultra | 2342 × 1317 | 74 / 6.100 | 12.1 | 100 ms | 221 | 151492

Draw and triangle counts are overlay samples. The GPU and server loads change as the player turns and moves. These short depot samples do not establish frame rates during an entire co-op session or on a 75 Hz display. The Low preset missed the requested 60 FPS. Medium reached the lower end of its target in this scene. The earlier presets at 66% and 84% measured 36.5 and 27.2 FPS. The current defaults reduce the number of submitted objects and lower render scale.

Start on Low with adaptive resolution on this GPU. Use F3 to see FPS, smoothed frame time, scale, calls, triangles, texture count, crew count, socket round-trip and server loop work time. Use Settings to tune resolution independently of preset. High and Ultra add a multisample render target, lens scatter and greater visibility distance.

The GLB uses Meshopt geometry compression. Static primitives are batched by material, trees and facades are instanced, nearby details are culled separately from the district, and the world is built on demand in 64 m sections. The section cache is retained across the bounded route. Snow is a single GPU point draw with an adjustable range. Shadows under the bus use a soft contact texture in gameplay. The inspection scene uses a shadow map. Mirror refresh frequency and particle counts scale with quality. A ring of reusable footprint meshes limits trail cost.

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

Reproduce with `npm run build` then `sh tests/server-run.sh node tests/perf.mjs`. Prefix with ONLY=0, 1, 2 or 3 to select one preset. Use one browser test at a time for comparable measurements.
