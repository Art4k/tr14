# PASKUTINIS REISAS
### The Last Trolleybus

**Night mail** is a winter survival game for one to four players. Your shift starts at Jono Kazlausko st. at 23:17. Take 1615 up Kalvarijų, turn onto Didlaukio and find the stranded neighbours and missing mail. Reach Mykolo Romerio universitetas or Kalvarijos by 23:41.

![Baltupio and its apartment blocks on the winter night shift](screenshots/baltupiai/baltupio.jpg)

[District map](screenshots/baltupiai/map.jpg) · [Co-op departure](screenshots/baltupiai/driving.jpg) · [Didlaukio crossing](screenshots/baltupiai/signals.jpg) · [IKI](screenshots/baltupiai/iki.jpg) · [School](screenshots/baltupiai/school.jpg) · [Kalvarijų](screenshots/baltupiai/kalvariju.jpg) · [Ateities underpass](screenshots/baltupiai/viaduct.jpg)

The default world uses surveyed roads, footprints and terrain. Façades, snow, lamp placement and storey counts have [different levels of confidence](geodata/VALIDATION.md). The mail shift is fiction. 1615 uses fictional auxiliary propulsion on this route and travels with its collectors stowed. For the original route with working poles, open [Classic](http://127.0.0.1:1615/?classic) or turn off **Baltupiai · new games** in Settings. A saved shift keeps its own map.

## Start locally

Use Node.js 22.12+ and npm. The development command serves the browser client and the authoritative multiplayer server together. The district data and compressed models are included. Playing requires no map service or Blender installation.

```sh
npm ci
npm run dev
```

Open [the game](http://127.0.0.1:1615) in a WebGL 2 desktop browser. Choose **New Game** to play alone. **Continue** resumes the most recent session from this browser. The room code and private resume token are stored locally. A private window has its own identity. **Create Lobby** gives a five-character invitation. Crew members open the same server address and choose **Join Lobby**. Everyone clicks Ready and the host clicks Start. A disconnected player has 45 seconds of active play to return with their gear. After that, supplies go to the central locker and any mail they were carrying returns to its kiosk. The host can remove lobby occupants or restart a run.

On Intel HD 630, choose **Low** with **Adaptive scale**. Adjust **View distance** and **Snowfall** in Settings. Press **F3** to check frame time. See the [benchmark results](PERFORMANCE.md).

## First departure in Baltupiai

Before collecting the case, press **Esc → Depot** to spend career tickets on upgrades. The payphone is beside the departure stop. Walk up and press **E** to use it. At intermediate stops, hold the doors open while passengers get off and board. Their fares depend on the distance along your chosen route and the warmth of the ride. Winning a shift unlocks the next career night, up to night 12.

1. Press **E** three times to take the yellow case, board and sit at the wheel. Turn on power **P**, heat **H**, lights **L**, wipers **K** and the windscreen heater **J**.
2. Open **M**. Drag to pan, scroll to zoom and select a shared stop. MRU is selected initially. You can change to Kalvarijos while stopped, before the fork at about 2.24 km. Close the map with **M**.
3. Close the doors with **O**. Hold **W** to drive with lane assistance. Use **S** to brake. The first collection is near Kalvarijų 206, roughly 170 m along the route. Stop with room at the right doors.
4. Open the doors with **O** while driving is still selected, then stand with **E** and leave with **Q**. Go to the marked parcel locker or yellow courier case, press **E** to collect and reboard to stow it. Luggage is limited to one bag per person per walk. Equip the coat from the first collection in **Tab** and take tea on long walks.
5. The first night requires three bags and at least one rescue. Stop at Baltupiai for Ona or Didlaukio st. for Jonas. Leave 1615 to interact at the platform. Get the whole crew to the final shelter and press **E** there. The 24-minute clock runs during menus.

You can walk away from the service route or steer manually on the mapped roads. **F** gives you a torch. Use the map to find your way back. [Lietuviška instrukcija](GAMEPLAY.md) · [How the district was built](geodata/README.md)

## Classic departure from Antakalnis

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

## Along the classic line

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
DISTRICT=1 sh tests/server-run.sh node tests/browser.mjs
DISTRICT=1 OUTAGE=1 sh tests/server-run.sh node tests/network.mjs
OUT=.tools/night sh tests/server-run.sh node tests/baltViews.mjs
VOICE=1 sh tests/server-run.sh node tests/browser.mjs
LOW=1 TRIP=1 sh tests/server-run.sh node tests/browser.mjs
DEPOT=1 sh tests/server-run.sh node tests/view.mjs
sh tests/server-run.sh node tests/world.mjs
sh tests/server-run.sh node tests/perf.mjs
```

The test wrapper starts a private production instance with disposable saves on 1616. Override PORT for a different free port. It needs curl. Browser tests select the local Brave executable on this Arch machine or use Playwright Chromium. Set SOFTWARE=1 for the fallback. The full solo trip takes several minutes in real time. VOICE=1 uses a synthetic audio source, without a physical microphone.

Open [the inspection scene](http://127.0.0.1:1615/?inspect) to orbit 1615, or jump to [the cab](http://127.0.0.1:1615/?inspect=cab) and [the aisle](http://127.0.0.1:1615/?inspect=saloon). Run `BLENDER=/path/to/blender sh assets/build.sh` to regenerate the model. The current assets were built with Blender 5.3.1. The contact shadow bake takes several minutes on the test desktop. With the local game running, `node tests/inspect.mjs reference front rear left right roof saloon cab night` captures the views. Run `sh tests/comparison.sh` with FFmpeg to assemble the local-only photo comparisons.

The classic street inspection script visits nineteen fixed cameras in the running game. Pass individual names such as `zirmunai vaistine neris` to capture a subset. Run `blender -b --python-exit-code 1 -P blender_scripts/build_stop.py` to rebuild the transit shelter alone. It is also included in `blender_scripts/build_world.sh`.

Read [vehicle notes](VEHICLE_REFERENCE.md), [architecture](ARCHITECTURE.md), [asset terms](ASSET_LICENSES.md), [measurements](PERFORMANCE.md), [test history](PROGRESS.md) and [known limitations](KNOWN_ISSUES.md).

![Daylight inspection of 1615](screenshots/reference.jpg)
![Driver’s instruments](screenshots/cab.jpg)
![Two players in the depot](screenshots/cooperative.jpg)
![View down the moving aisle](screenshots/moving-passenger.jpg)
