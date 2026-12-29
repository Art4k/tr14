# PASKUTINIS REISAS
### The Last Trolleybus

**Night mail** is a winter survival game for one to four players. Your shift starts at Jono Kazlausko st. at 23:17. Take the Škoda 14Tr or the Ikarus 260 up Kalvarijų, turn onto Didlaukio and find the stranded neighbours and missing mail. Reach Mykolo Romerio universitetas or Kalvarijos by 23:41.

| Winter squall | Screen print |
|---|---|
| [![Škoda 1615 in a squall on Baltupio Street](screenshots/winter/squall.jpg)](screenshots/winter/squall.jpg) | [![The same view in Screen print](screenshots/winter/screen-print.jpg)](screenshots/winter/screen-print.jpg) |

[District map](screenshots/baltupiai/map.jpg) · [Co-op departure](screenshots/baltupiai/driving.jpg) · [Didlaukio crossing](screenshots/baltupiai/signals.jpg) · [IKI](screenshots/baltupiai/iki.jpg) · [School](screenshots/baltupiai/school.jpg) · [Kalvarijų](screenshots/baltupiai/kalvariju.jpg) · [Ateities underpass](screenshots/baltupiai/viaduct.jpg)

The default world uses surveyed roads, footprints and terrain. Façades, snow, lamp placement and storey counts have [different levels of confidence](geodata/VALIDATION.md). The mail shift is fiction. 1615 uses fictional auxiliary propulsion on this route and travels with its collectors stowed. For the original route with working poles, open [Classic](http://127.0.0.1:1615/?classic) or turn off **Baltupiai · new games** in Settings. A saved shift keeps its own map.

## Start locally

Use Node.js 22.12+ and npm. The development command serves the browser client and the authoritative multiplayer server together. The district data and compressed models are included. Playing requires no map service or Blender installation.

```sh
npm ci
npm run dev
```

Open [the game](http://127.0.0.1:1615) in a desktop browser with **WebGPU**. Choose **New Game** to play alone. **Continue** resumes the most recent session from this browser. The room code and private resume token are stored locally. A private window has its own identity. **Create Lobby** gives a five-character invitation. Crew members open the same server address and choose **Join Lobby**. Everyone clicks Ready and the host clicks Start. A disconnected player has 45 seconds of active play to return with their gear. After that, supplies go to the central locker and any mail they were carrying returns to its kiosk. The host can remove lobby occupants or restart a run.

The game and vehicle inspector require WebGPU. Use localhost or 127.0.0.1 on the computer running the server. Other devices need HTTPS. If WebGPU is unavailable, the [setup guide](screenshots/webgpu/setup.jpg) opens before the city downloads. Choose English or Lithuanian, follow the steps for your browser, then select **Try again**. If the graphics device disconnects during play, retry and choose **Continue** to resume an available session.

[Start in Ultra](http://127.0.0.1:1615/?ultra) or choose **Settings → Quality → Ultra** for a fixed 122% render scale. New browsers start in Ultra. Opening the normal URL keeps existing settings. For lower power hardware, try **Low** with **Adaptive scale**. Adjust **View distance** and **Snowfall** independently.

The [loading screen](screenshots/snow/loading.jpg) stays visible while the city, vehicle and first street view are prepared. The shift clock starts on the server when you start a game. **Continue** restores the tracks from your saved shift.

## Choose a visual style

Pick a style in the top right of the main menu before starting or continuing a shift. You can also use the links below after starting the local server.

| Launch locally | In the cab | Driving |
|---|---|---|
| [Winter squall](http://127.0.0.1:1615/) · default | [Cab](screenshots/winter/winter-cab.jpg) | [Chase camera](screenshots/winter/winter-drive.jpg) |
| [Screen print](http://127.0.0.1:1615/?style=print) · playtest | [Cab](screenshots/winter/print-cab.jpg) | [Chase camera](screenshots/winter/print-drive.jpg) |

**Winter squall** keeps existing saves. Snow blows across the road from the start of the shift. Gusts shorten the view to a [near whiteout](screenshots/winter/whiteout.jpg). Medium and higher add lamp bloom and low drifting powder. High and Ultra add two ranges of moon shadows, shadowed headlights, contact shading and live reflections on wet tyre tracks. High and Ultra also add coloured light bounce, a local reflection probe and volumetric light shafts. All presets calculate falling snow on the GPU. See the [WebGPU view from the cab](screenshots/webgpu/lighting-cab.jpg) or compare the same Baltupiai bend in [snow](screenshots/webgpu/lighting.jpg) and a [whiteout](screenshots/webgpu/lighting-whiteout.jpg).

**Apartment lighting** follows the shift clock on both routes. Compare the same Baltupiai courtyard at [23:17](screenshots/webgpu/courtyard.jpg) and [23:19](screenshots/webgpu/courtyard-later.jpg). Watch the [live courtyard](http://127.0.0.1:1615/?balt=74,391,-48,5,9,84) for a minute to see individual rooms change. In the `?balt=` and `?world=` inspectors, add `&lightTime=0` or `&lightTime=120` to hold the scene at either time. This setting has no effect on a playable shift.

The [winter lighting view](screenshots/webgpu/lighting.jpg) shows the Ikarus on Didlaukio Street. Select **High** or **Ultra** and open the [same bend](http://127.0.0.1:1615/?balt=128.3,434.7,-59,4,0,90,119.9,425.8,-59.5,0.16). Try a [low winter sun](http://127.0.0.1:1615/?sun=5&balt=74,391,-24,5,4,94) or [blue hour](http://127.0.0.1:1615/?sun=-4&balt=74,391,-24,5,4,94). These visual previews leave the shift clock and saves alone.

Add `&buffers` to a winter survey URL for a [live lighting check](http://127.0.0.1:1615/?buffers&balt=128.3,434.7,-59,4,0,90,119.9,425.8,-59.5,0.16) on High or Ultra. Read the [nine views](screenshots/webgpu/buffers.png) left to right.

| Left | Centre | Right |
|---|---|---|
| View normals | Roughness in red, metalness in green, motion in blue | Eye depth |
| Screen-space bounce | Contact shadows | Ground-truth ambient occlusion |
| Screen-space reflections | Current depth in red and previous depth in green | Integrated fog |

Press **L** for the [dipped lights](screenshots/realism/dipped.jpg) and **Y** to switch to [high beams](screenshots/realism/main-beam.jpg). The blue indicator shows when high beams are on. They reach further and also light up more falling snow. **K** clears loose snow along the blades' paths. When switched off, the wipers finish their stroke. **J** warms the glass over several seconds and melts frost into droplets.

**Screen print** has a separate Continue slot and depot career for solo games and rooms you host. Switch back at the main menu to return to your original shift. Both styles support both vehicles, Baltupiai and [Classic](http://127.0.0.1:1615/?classic&style=print). Crew members can use different styles in the same room. Graphics settings are shared between styles on this browser. Snowfall changes visibility only.

## Choose a vehicle

Select **Ikarus 260** or **Škoda 14Tr** in the bottom right before **New game** or **Create lobby**. Both work in Baltupiai and Classic. Everyone in a room rides the host’s vehicle. **Continue** and **Restart** keep the vehicle and map of the saved shift. Earlier saves use the Škoda.

![Vilnius Ikarus 260 with its yellow and blue livery](screenshots/ikarus/reference.jpg)

[Vehicle selection](screenshots/ikarus/menu.jpg) · [Cab](screenshots/ikarus/cab.jpg) · [Saloon](screenshots/ikarus/saloon.jpg) · [Folding doors](screenshots/ikarus/open.jpg) · [Driver’s view](screenshots/ikarus/onboard.jpg) · [Driving through Baltupiai](screenshots/ikarus/driving.jpg) · [Ikarus reference notes](IKARUS_REFERENCE.md)

In the Ikarus, **P** starts or stops the diesel and the six forward gears shift for you. The lower display shows gear and engine speed. Use **R + W** from rest to reverse. The game limits both vehicles to 50 km/h. Only the Škoda on Classic needs the overhead line.

## Winter crew and ticket punches

The first player is an older driver with a peaked cap, grey moustache and lined winter coat. The other three crew members have their own faces, clothing and builds. Anyone can take the wheel. The gloves follow the wheel in first person.

![The winter crew](screenshots/crew/crew.jpg)

Every player starts each shift with the **20 paper tickets** from the reference sheet. These are personal keepsakes. Depot credits still pay for upgrades.

1. Take the case and board with **E** twice. Stay on your feet. If seated, press **E** to stand once the vehicle stops.
2. Stand beside a red punch on the left rail by any door. Press **Z** or choose **Tickets** in the inventory. Select a ticket with the arrow keys or mouse.
3. Press **X** or click **Punch ticket**. Press **Z** again to inspect the holes. The front, middle and rear punches leave different patterns. You can also press **X** directly while standing nearby.

Punched tickets stay in your wallet through reconnects and saved games. Starting a new shift replenishes the set. This activity is optional on both maps.

[Driver portrait](screenshots/crew/portrait.jpg) · [Škoda cockpit](screenshots/crew/skoda-wheel.jpg) · [Ikarus cockpit](screenshots/crew/ikarus-wheel.jpg) · [Ticket collection](screenshots/crew/wallet.jpg) · [Red punch](screenshots/crew/punch.jpg) · [Punching a ticket](screenshots/crew/validate.jpg) · [Punched ticket](screenshots/crew/collection.jpg)

## First departure in Baltupiai

Before collecting the case, press **Esc → Depot** to spend depot credits on upgrades. The payphone is beside the departure stop. Walk up and press **E** to use it. At intermediate stops, hold the doors open while passengers get off and board. Their fares depend on the distance along your chosen route and the warmth of the ride. Winning a shift unlocks the next career night, up to night 12.

1. Press **E** three times to take the yellow case, board and sit at the wheel. Start the engine or switch on power with **P**, then turn on heat **H**, lights **L**, wipers **K** and the windscreen heater **J**.
2. Open **M**. Drag to pan, scroll to zoom and select a shared stop. MRU is selected initially. You can change to Kalvarijos while stopped, before the fork at about 2.24 km. Close the map with **M**.
3. Close the doors with **O**. Hold **W** to drive with lane assistance. Use **S** to brake. The first collection is near Kalvarijų 206, roughly 170 m along the route. Stop with room at the right doors.
4. Open the doors with **O** while driving is still selected, then stand with **E** and leave with **Q**. Go to the marked parcel locker or yellow courier case, press **E** to collect and reboard to stow it. Luggage is limited to one bag per person per walk. Equip the coat from the first collection in **Tab** and take tea on long walks.
5. The first night requires three bags and at least one rescue. Stop at Baltupiai for Ona or Didlaukio st. for Jonas. Step outside to interact at the platform. Get the whole crew to the final shelter and press **E** there. The 24-minute clock runs during menus.

You can walk away from the service route or steer manually on the mapped roads. **F** gives you a torch. Use the map to find your way back. [Lietuviška instrukcija](GAMEPLAY.md) · [How the district was built](geodata/README.md)

## Classic departure from Antakalnis

1. Press **E** at the yellow case. Press **E** again at the open front door. Press **E** a third time to take the wheel. Use **P** for ignition or line power, **L** for lamps and **H** for the heater.
2. Open **M** to see the streets, terrain and crew. Click a numbered stop to share a destination. The Škoda starts with both poles connected once the case is collected. Switch between the direct line and western loop while stopped before 580 m.
3. **O** closes the doors and **W** accelerates. Steer with assistance or take over manually. In the Škoda, slow below 40 km/h at 640 and 1280 m. **S** brakes, **K** sweeps the snow and **J** clears frost.
4. Stop at a side street, starting with Klinikos at 96 m. Open with **O**, stand with **E** and leave with **Q**. Follow the yellow envelope signs. Press **E** by the box, then board again with **E** to deposit the bag. Bring any three of six mailbags and rescue Ona at the pharmacy or Jonas at the shop.
5. Press **Tab** for your pack. Use supplies, hand an item to a friend or combine tea and bread in a warm cabin for a crew meal. Gather everyone near the stopped bus in Saulėtekis and enter the shelter. The clock keeps running while menus are open. See [the route and survival rules](GAME_DESIGN.md) and [instructions in Lithuanian](GAMEPLAY.md).

[Route map](screenshots/map.jpg) · [Inventory](screenshots/inventory.jpg) · [Locker](screenshots/locker.jpg) · [Klinikos](screenshots/press.jpg) · [Downhill](screenshots/descent.jpg)

![The driver's view leaving Antakalnis](screenshots/driver.jpg)

## Winter handling

Watch **F3** as passengers board. The header shows total mass and the weight added by everyone on board. Riders at the back load the rear wheels. Walking across the aisle transfers weight to the other side. With more people on board the bus accelerates more slowly, settles lower and sinks further into soft snow.

The doors and brakes share a compressed air supply. The Škoda gauge and the upper Ikarus pressure gauge show the reserve. The lower Ikarus gauge shows brake line pressure. Repeated applications use air. Below 5.5 bar a warning appears. If the spring brakes engage, keep the engine or line power on while the compressor refills the tank.

Try driving a little off the cleared tracks. Snow gets deeper near the plough line. The loaded side sinks and the bus pulls into the soft patch. Press **V** to see the wheels throw slush and leave raised edges behind them. Reverse through the same grooves with a light throttle. The second pass is usually easier. Spinning the rear wheels can dig through the firm layer, leaving slippery slush that makes the next attempt harder.

Press **F3** to see [how deep each wheel has sunk](screenshots/snow/ruts.jpg) in centimetres and the combined snow resistance in kN. Tracks are shared with the crew. Restarting a shift resets the snow, including the area beneath the parked wheels.

The Škoda and Ikarus each have four independent tyre contacts. Braking with one side on ice pulls the bus toward the grippier side. As the front wheels lock, turning the wheel has less effect. Ease off the brake to let them roll again. You can try sustained black ice on Classic between 1,090 and 1,190 m.

**Steering assist** softens launches and follows the route. Turn it off in **Settings** for direct control. The driver can switch **ABS** and **TCS** independently for the whole bus. Both start enabled. With TCS off, a hard launch in the Škoda can spin the rear wheels. Hold **U** to apply its rear electric retarder. With ABS off on ice, the rear can slide out under heavy retardation.

Press **F3** to compare the wheels. The green bar shows how much available grip each wheel is using. The orange bar shows the magnitude of longitudinal slip. Watch the signed slip percentage, lateral slip angle, wheel load and RPM as the surface changes. The footer shows when an aid intervenes.

[In-cab wheel telemetry](screenshots/handling/telemetry.jpg) · [Driver aids](screenshots/handling/aids.jpg) · [Stopping distances](PERFORMANCE.md)

## Controls

Input | Action
---|---
Click and move the mouse, drag or use arrow keys | Look around
W A S D, left Shift | Walk, run
E | Context action, board, take or leave a seat, loot, revive or start a puzzle
Q | Leave by the nearest door while standing next to it. Open first if closed
Tab or I | Open or close inventory. Arrow keys or number keys select an item. Enter uses it or takes it from the locker
Z, X | Open the ticket wallet, punch the selected ticket at a red machine
F, M | Flashlight, route map and shared waypoints
1–4 | Enter the fictional symbol sequence
P, O, H, L, Y, K | Ignition or line switch, doors, heating, headlights, high beams, wipers
N, J, C | Cabin light, windscreen heater, horn
W, S, A / D, Space | Accelerate, brake, steer, emergency brake
U or left gamepad bumper | Hold for the Škoda's electric retarder
R + W from rest | Reverse
V | External view while aboard
T or Enter, G, B | Text chat, location ping, opt-in microphone or mute
Esc, F3 | Menu or cancel, performance and tyre telemetry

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

For LAN or internet play, put a single production process behind a TLS reverse proxy. Forward the original Host header and allow WebSocket upgrades at `/room`. Share the HTTPS address with other players and use a certificate their devices trust. A plain HTTP LAN address blocks WebGPU. A room code joins players on the same server. Use a persistent writable SAVE_DIR for solo saves. The default is .saves. The web client chooses wss on HTTPS. No external service or deployment is configured.

Voice is optional. It requests microphone access only after **B** or the menu voice action. Use HTTPS or localhost. Direct peer connections use empty ICE server configuration by default. To support peers separated by NAT, configure VITE_ICE_SERVERS as a JSON array of RTCIceServer entries at build time with your own STUN and TURN service. Browser build variables are visible to clients, so avoid embedding permanent private credentials. Text and pings remain available.

## Verification and authoring

The browser checks use WebGPU. On this Linux setup Playwright launches an isolated Brave process with Vulkan enabled. The tests leave your desktop browser configuration unchanged. `tests/webgpu.mjs` checks the startup guide, then injects a device loss during a real vehicle inspection and retries. Set `GUIDE_ONLY=1` for just the guide checks.

```sh
npm test
npm run build
npx playwright install chromium --only-shell
node_modules/.bin/tsx tests/handlingBench.ts
node_modules/.bin/tsx tests/snowBench.ts
sh tests/server-run.sh node tests/snow.mjs
sh tests/server-run.sh node tests/webgpu.mjs
sh tests/server-run.sh node tests/lighting.mjs
sh tests/server-run.sh node tests/apartments.mjs
CLASSIC=1 sh tests/server-run.sh node tests/apartments.mjs
sh tests/server-run.sh node tests/reconnect.mjs
QUALITY=3 sh tests/server-run.sh node tests/skyline.mjs
SNOW=1 DISTRICT=1 sh tests/server-run.sh node tests/network.mjs
sh tests/server-run.sh node tests/handling.mjs
ULTRA=1 sh tests/server-run.sh node tests/handling.mjs
QUALITY=2 sh tests/server-run.sh node tests/styles.mjs
PRINT=1 IKARUS=1 DISTRICT=1 sh tests/server-run.sh node tests/browser.mjs
MIXED=1 DISTRICT=1 sh tests/server-run.sh node tests/browser.mjs
sh tests/server-run.sh node tests/tickets.mjs
IKARUS=1 sh tests/server-run.sh node tests/tickets.mjs
OUTAGE=1 sh tests/server-run.sh node tests/network.mjs
DISTRICT=1 sh tests/server-run.sh node tests/browser.mjs
IKARUS=1 DISTRICT=1 sh tests/server-run.sh node tests/browser.mjs
IKARUS=1 DISTRICT=1 sh tests/server-run.sh node tests/network.mjs
DISTRICT=1 OUTAGE=1 sh tests/server-run.sh node tests/network.mjs
OUT=.tools/night sh tests/server-run.sh node tests/baltViews.mjs
VOICE=1 sh tests/server-run.sh node tests/browser.mjs
LOW=1 TRIP=1 sh tests/server-run.sh node tests/browser.mjs
DEPOT=1 sh tests/server-run.sh node tests/view.mjs
sh tests/server-run.sh node tests/world.mjs
sh tests/server-run.sh node tests/perf.mjs
```

The test wrapper starts a private production instance with disposable saves on 1616. Override PORT for a different free port. It needs curl. Browser tests select the local Brave executable on this Arch machine or use Playwright Chromium. Set SOFTWARE=1 for the fallback. The full solo trip takes several minutes in real time. VOICE=1 uses a synthetic audio source, without a physical microphone.

`tests/styles.mjs` drives and resumes each style in the same browser and stores its captures in `.tools/styles/`. For district co-op checks, `PRINT=1` starts in Screen print and `MIXED=1` switches the second player to the other style before joining. Set `SHOTS=.tools/coop` to keep these captures separate from the published screenshots.

Open [the inspection scene](http://127.0.0.1:1615/?inspect) to orbit 1615, or jump to [the cab](http://127.0.0.1:1615/?inspect=cab) and [the aisle](http://127.0.0.1:1615/?inspect=saloon). Run `BLENDER=/path/to/blender sh assets/build.sh` to regenerate both vehicles and the winter crew. Append `1615`, `ikarus` or `crew` to rebuild just one asset. The current assets were built with Blender 5.3.1. The contact shadow bake takes several minutes on the test desktop. With the local game running, `node tests/inspect.mjs reference front rear left right roof saloon cab night` captures the views. Run `sh tests/comparison.sh` with FFmpeg to assemble the local-only Škoda photo comparisons.

In either inspector, choose [Crew](http://127.0.0.1:1615/?inspect=crew), [Driver](http://127.0.0.1:1615/?inspect=portrait) or [Ticket punch](http://127.0.0.1:1615/?inspect=punch) to inspect the new models. The Blender source for the articulated characters and gloves is `assets/crew.py`. The client mounts the moving punches on the rail positions in `shared/tickets.ts`.

The Ikarus has its own [inspection scene](http://127.0.0.1:1615/?inspect&model=ikarus) with extra views of the driver’s seat, folding doors and rear quarter. To capture it from a production build, run the following command.

```sh
IKARUS=1 SHOTS=.tools/ikarus sh tests/server-run.sh node tests/inspect.mjs reference front rear left right roof saloon cab driver open aft night
```

The classic street inspection script visits nineteen fixed cameras in the running game. Pass individual names such as `zirmunai vaistine neris` to capture a subset. Run `blender -b --python-exit-code 1 -P blender_scripts/build_stop.py` to rebuild the transit shelter alone. It is also included in `blender_scripts/build_world.sh`.

Read [vehicle notes](VEHICLE_REFERENCE.md), [architecture](ARCHITECTURE.md), [asset terms](ASSET_LICENSES.md), [measurements](PERFORMANCE.md), [test history](PROGRESS.md) and [known limitations](KNOWN_ISSUES.md).

![Daylight inspection of 1615](screenshots/reference.jpg)
![Driver’s instruments](screenshots/cab.jpg)
![Two players in the depot](screenshots/cooperative.jpg)
![View down the moving aisle](screenshots/moving-passenger.jpg)
