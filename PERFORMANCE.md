# Performance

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
