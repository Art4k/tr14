# Vilnius Ikarus 260 · 617

![Front and passenger side in daylight](screenshots/ikarus/reference.jpg)

## What the pictures establish

The seven supplied photos guide the design. The number 617 on the partition in photo 6 gives the bus its game identity. A [Vilnius fleet entry for 617](https://phototrans.pl/15%2C63828%2C458.html) identifies the 260.37 variant. The pictures show different settings and finishes. They do not establish that every fitting belonged to 617 at the same time.

View | Details used in the model
---|---
1–2, front and passenger side | Gold body, blue skirt and roof, split curved windscreen with a bright centre post, inward-resting wipers, black grille, round headlights and Vilniaus autobusai marking
3, rear | Large window, white strip, window card, six rectangular lamps, pale operator mark and two-line display plate
4, front stairs | Ribbed treads, contrasting step edges, black rails, sliding window divisions and narrow glazed leaves
5, driver side | Continuous rub strip, wheel arches, service panels, vents, mirror arms and display plate
6, saloon | Narrow aisle, single and double seat banks, vinyl with dark edging, tubular handles, warm brown lining and pale roof hatches
7, cab | Ribbed dark red seat, black two-spoke wheel, round gauges, switch banks, floor lever, cup and pink flowers on the right shelf

The [Vilnius photo of 607](https://fotobus.msk.ru/photo/73053/) provided another front view in snow. The [15min photo series](https://www.15min.lt/verslas/naujiena/autorinka/vilniaus-gatvese-nuo-metalo-lauzyno-isgelbetas-paskutinis-ikarus-autobusas-1636-868834) shows the back and driver side of a surviving Vilnius bus. Additional [rear](https://fotobus.msk.ru/photo/3558866/), [front](https://ebus.ee/view/2278/) and [side](https://www.ebus.ee/view/6354/) views of other 260s helped check the panel breaks. The paint values are estimates for the game lighting. The generator uses sRGB `#f0a817` on the main panels, `#175597` on the lower skirt and `#286bb0` on the upper band and roof.

## Dimensions and motion

The [1986 Ikarus factory sheet, page 2](https://wikibus.blob.core.windows.net/sources1586/Ikarus%20260%20City-Suburban%20Bus.pdf#page=2) gives the nominal 11.00 × 2.50 × 3.04 m body, 5.40 m wheelbase, three 1.30 m openings in the drawing, 22 passenger seats and three roof hatches. The model uses metres. Hatch covers, trim, mirrors and tow fittings extend past the nominal body. Axle centres are at local Z −3.03 and +2.37 m. The passenger-side stair centres are at −4.34, −0.25 and +4.35 m. Door pivots and seat positions are estimated from the drawing and photos.

The same sheet lists the horizontal six-cylinder Rába-MAN diesel, peak torque at 1,300 rpm, rated power at 2,100 rpm and a mechanical six-speed option. The game supplies automatic shifts, a simplified torque curve, reverse and a 50 km/h limit shared with the trolleybus. Gear, tachometer, gear lever and synthesized firing pulses follow vehicle speed. The engine is independent of the contact line. The auxiliary gauges are illustrative. The cab layout, shift pattern, sound, corrosion and upholstery are interpretations.

## Inspect and rebuild

Open [the viewer](http://127.0.0.1:1615/?inspect&model=ikarus) with the local game running, or select **Ikarus 260 → Inspect vehicle**. The browser adds the lettering, lens textures, live controls and frost to the authored meshes.

[Door motion](screenshots/ikarus/open.jpg) · [Rear quarter](screenshots/ikarus/aft.jpg) · [Saloon](screenshots/ikarus/saloon.jpg) · [Instruments](screenshots/ikarus/cab.jpg) · [Driver’s station](screenshots/ikarus/driver.jpg) · [Night drive](screenshots/ikarus/driving.jpg)

Run `BLENDER=/path/to/blender sh assets/build.sh ikarus` from the repository root to regenerate `assets/ikarus.blend` and `public/ikarus.glb`. The two vehicles share geometry helpers in `assets/coachwork.py` and the contact bake in `assets/occlusion.py`. The original photos and the research images stay outside the web build.
