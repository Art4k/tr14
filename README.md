# PASKUTINIS REISAS
### The Last Trolleybus

**Night mail** is a winter survival adventure for one to four friends. Leave Antakalnis at 03:17 aboard 1615. Explore side streets for undelivered letters, pick up a stranded neighbour and reach the evacuation shelter before the last convoy at 03:41.

![Winter depot](screenshots/menu.jpg)

## Start locally

Use Node.js 22.12+ and npm. The development command serves the browser client and the authoritative multiplayer server together. The compressed vehicle is included. Blender is only needed to regenerate it.

```sh
npm ci
npm run dev
```

Open [the depot](http://127.0.0.1:1615) in a WebGL 2 desktop browser. Choose **New Game** to play alone. **Continue** resumes the most recent session from this browser. The room code and private resume token are stored locally. A private window has its own identity. **Create Lobby** gives a five-character invitation. Crew members open the same server address and choose **Join Lobby**. Everyone clicks Ready and the host clicks Start. A disconnected player has 45 seconds of active play to return with their gear. After that, supplies go to the central locker and any mail they were carrying returns to its kiosk. The host can remove lobby occupants or restart a run.

## First departure

1. Press **E** at the yellow case. Press **E** again at the open front door. **P** turns on the line switch, **L** the lamps and **H** the heater. These switches also work from the front partition.
2. Open **M** to see the streets, terrain and crew. Click a numbered stop to share a destination. Both poles start connected once the case is collected. Switch between the direct line and western loop while stopped before 580 m.
3. Press **E** at the front to drive. **O** closes the doors and **W** accelerates. Steer with assistance or take over manually. Slow below 40 km/h at 640 and 1280 m. **S** brakes, **K** sweeps the snow and **J** clears frost.
4. Stop at a side street, starting with Klinikos at 96 m. Stand with **E**, open with **O** and leave with **Q**. Follow the yellow envelope signs. Press **E** by the box, then board 1615 with **E** to deposit the bag. Bring any three of six mailbags and rescue Ona at the pharmacy or Jonas at the shop.
5. Press **Tab** for your pack. Use supplies, hand an item to a friend or combine tea and bread in a warm cabin for a crew meal. Gather everyone near the stopped bus in Saulėtekis and enter the shelter. The clock keeps running while menus are open. See [the route and survival rules](GAME_DESIGN.md) and [instructions in Lithuanian](GAMEPLAY.md).

[Route map](screenshots/map.jpg) · [Inventory](screenshots/inventory.jpg) · [Locker](screenshots/locker.jpg) · [Klinikos](screenshots/press.jpg) · [Downhill](screenshots/descent.jpg)

![The driver's view leaving Antakalnis](screenshots/driver.jpg)

## Controls

Input | Action
---|---
Click and move the mouse, drag or use arrow keys | Look around
W A S D, left Shift | Walk, run
E | Context action, board, take or leave a seat, loot, revive or start a puzzle
Q | Leave by the nearest door while standing next to it. Open first if closed
Tab or I | Open or close inventory. Arrow keys or number keys select an item. Enter uses it or takes it from the locker
F, M | Flashlight, route map and shared waypoints
1–4 | Enter the fictional symbol sequence
P, O, H, L, K | Line switch, doors, heating, headlights, wipers
N, J, C | Cabin light, windscreen heater, horn
W, S, A / D, Space | Accelerate, brake, steer, emergency brake
R + W from rest | Reverse
V | External view while aboard
T or Enter, G, B | Text chat, location ping, opt-in microphone or mute
Esc, F3 | Menu or cancel, performance overlay

Look down and center a cab switch to click it. Stand by the green locker near the middle exit and use E or open inventory to stow and retrieve supplies. Stay close outdoors to slow heat loss. Sprinting uses more food. Meals restore energy and warmth for everyone aboard. A standard gamepad maps both sticks, primary action, exit, doors and view. Keyboard access is needed for additional systems.

## Along the line

[Žirmūnai](screenshots/zirmunai.jpg) · [Kalvarijų g.](screenshots/kalvariju.jpg) · [The pharmacy](screenshots/vaistine.jpg) · [Šnipiškės](screenshots/snipiskes.jpg) · [Žaliasis tiltas](screenshots/tiltas.jpg) · [Saulėtekis](screenshots/sauletekis.jpg)

![The Neris crossing](screenshots/neris.jpg)

## Production and multiplayer hosting

```sh
npm ci
npm run build
npm start
```

Restart the production server after each rebuild so it picks up the new asset filenames. Use `npm run dev` for live previews during editing.

To serve on a private LAN use `HOST=0.0.0.0 PORT=1615 npm start`. Other players enter the host's LAN address and port in their browsers. A room code joins players on the same server. For internet hosting place a single production process behind a TLS reverse proxy, forward the original Host header and allow WebSocket upgrades at /room. Use a persistent writable SAVE_DIR for solo saves. The default is .saves. The web client chooses wss on HTTPS. No external service or deployment is configured.

Voice is optional. It requests microphone access only after **B** or the menu voice action. Use HTTPS or localhost. Direct peer connections use empty ICE server configuration by default. To support peers separated by NAT, configure VITE_ICE_SERVERS as a JSON array of RTCIceServer entries at build time with your own STUN and TURN service. Browser build variables are visible to clients, so avoid embedding permanent private credentials. Text and pings remain available.

## Verification and authoring

```sh
npm test
npm run build
npx playwright install chromium --only-shell
OUTAGE=1 sh tests/server-run.sh node tests/network.mjs
VOICE=1 sh tests/server-run.sh node tests/browser.mjs
LOW=1 TRIP=1 sh tests/server-run.sh node tests/browser.mjs
DEPOT=1 sh tests/server-run.sh node tests/view.mjs
sh tests/server-run.sh node tests/world.mjs
sh tests/server-run.sh node tests/perf.mjs
```

The test wrapper starts a private production instance with disposable saves on 1616. Override PORT for a different free port. It needs curl. Browser tests select the local Brave executable on this Arch machine or use Playwright Chromium. Set SOFTWARE=1 for the fallback. The full solo trip takes several minutes in real time. VOICE=1 uses a synthetic audio source, without a physical microphone.

Open [the inspection scene](http://127.0.0.1:1615/?inspect) to orbit 1615, or jump to [the cab](http://127.0.0.1:1615/?inspect=cab) and [the aisle](http://127.0.0.1:1615/?inspect=saloon). Run `BLENDER=/path/to/blender sh assets/build.sh` to regenerate the model. The current assets were built with Blender 5.3.1. The contact shadow bake takes several minutes on the test desktop. With the local game running, `node tests/inspect.mjs reference front rear left right roof saloon cab night` captures the views. Run `sh tests/comparison.sh` with FFmpeg to assemble the local-only photo comparisons.

The street inspection script visits nineteen fixed cameras in the running game. Pass individual names such as `zirmunai vaistine neris` to capture a subset. Run `blender -b --python-exit-code 1 -P blender_scripts/build_stop.py` to rebuild the transit shelter alone. It is also included in `blender_scripts/build_world.sh`.

Read [vehicle notes](VEHICLE_REFERENCE.md), [architecture](ARCHITECTURE.md), [asset terms](ASSET_LICENSES.md), [measurements](PERFORMANCE.md), [test history](PROGRESS.md) and [known limitations](KNOWN_ISSUES.md).

![Daylight inspection of 1615](screenshots/reference.jpg)
![Driver’s instruments](screenshots/cab.jpg)
![Two players in the depot](screenshots/cooperative.jpg)
![View down the moving aisle](screenshots/moving-passenger.jpg)
