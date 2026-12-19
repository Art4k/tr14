# 1615 study
The primary file is `references/Skoda_14Tr_Side.jpg2.jpg` (1254 × 836). [Fleet record](https://relay.transphoto.org/vehicle/15122/) and [Alltransua](https://www.alltransua.com/database/model/255) identify Vilnius BNA 615 as **Škoda 14Tr13/6**, 1996. The photograph resolves the split front with a fine bright trim over the rubber, narrow corner lights, 2 card on the passenger side, slanted VVT, twin mid-height wipers, asymmetric mirrors, inset fascia with two clasps, amber outboard indicators, offset lower service hatch handles and seven full left windows plus rear quarter glass. It determines the livery and wear. RGB medians taken in image coordinates follow.

Area | rectangle | sRGB
---|---|---
Fascia | 270,583–355,620 | 213 191 170
Side shadow | 815,541–858,582 | 194 165 135
Lower skirt | 600,688–647,742 | 148 26 13
Roof leading edge | 378,255–424,276 | 204 84 77
Bumper | 289,722–327,742 | 200 58 43

Paint albedo compensates for shadow and warm cast. [14Tr specifications](https://tsomik.estranky.cz/clanky/trolejbusy/trolebus-14-tr.html) give 11.34 × 2.50 × 3.41 m, 5.42 m wheelbase, 0.75 m floor and 1.2 m doors. The published 2.50 / 3.19 m overhangs leave 0.23 m difference to overall length. [Kharkiv data](https://gortransport.kharkov.ua/ps_models/509/) gives 2.63 m front. Allow for bumpers and use 2.67 / 3.25 m. [Museum](https://expozicemhd.cz/exponaty/trolejbusy/skoda-14tr01/) corroborates wheelbase on an earlier variant. [14Tr M drawings](https://wikibus.blob.core.windows.net/sources2299/SKODA%2014Tr%20M%20TROLLEYBUS.pdf) concern a later face.

Right side inferred from supplied 1612, rear from 1617, cabin from three supplied interior studies and [cockpit](https://commons.wikimedia.org/wiki/File:Škoda_14Tr_Cockpit.jpg) and [saloon](https://commons.wikimedia.org/wiki/File:Trolejbus_Škoda_14Tr,_interiér.jpg) references. Seat spacing, trim behind the partition, roof internals, collector length and dashboard legends are approximations. [Vilnius driving reference](https://www.youtube.com/watch?v=Uz4GY3Whimk). [Rail Island](https://factory.railisland.com/model/proc-vehicle-skoda-14tr/) and [Sketchfab](https://sketchfab.com/3d-models/skoda-14tr-trolleybus-cd04a1307e0c4c79855cefa55b68a53c) listings did not establish the required fleet-specific match. No external model or recording imported.

## Review procedure

Open [inspection](http://127.0.0.1:1615/?inspect), use the view buttons and drag to orbit. Right drag pans and the wheel zooms. The reference camera uses an 836-pixel high frame at 1254 pixels wide, 11.565° vertical FOV, position (−11.474, 1.339, −23.915) and target (0, 2.310, −1.574). Run node assets/calibrate.mjs to repeat the camera fit. The RMS distance across 18 manually selected screen landmarks fell from 55.0 to 23.6 pixels. The fit is approximate and covers neither the unseen geometry nor texture quality. The back, sides and roof are independently accessible even when parked under the contact wires in the game.

[Pass one](screenshots/pass1.jpg) had grey wheel boxes cutting through the tires, too little wear and a high vehicle placement in frame. A closer second camera cropped the tail. The [revised comparison](screenshots/comparison.jpg) and [50 percent overlay](screenshots/overlay.jpg) show the revised wheel housings and seven-bay left side with a short quarter window. The tires, number board, two-pane windshield and front corner trim now read clearly. The front bumper and windshield corners still show offsets, and the headlamps, glass reflections, raised poles, chipped roof edge, retrieval ropes, door pivots and side service cover shapes are approximations. The overlay mixes two different backgrounds and is useful for alignment only.

## Editing

Run the Blender script from the root using assets/build.sh. It writes the named part meshes with UVs to assets/1615.blend, exports a GLB and compresses the geometry with Meshopt. Manual edits to the .blend need a separate saved copy before regeneration. The generator calls assets/occlusion.py to bake a 2048 × 2048 local occlusion atlas. Its Contact UVs occupy the second set. Keep the first set for the browser's repeating surface maps. The packer checks both sets before writing the compressed file. The asset test checks the exported pivot locations against the route and vehicle dimensions.

Dynamic lettering and collector motion are editable in client/vehicle.ts. Material maps, glass reflections and ground contact are in client/art.ts and client/surfaces.ts. The gauges, switches and fare terminal face are in client/instruments.ts. They appear in the browser in addition to the GLB. The clear floor envelope, aisle and seat positions are in shared/game.ts. The low-detail view is produced at runtime by dropping small components at distance. The primary silhouette is retained.


## Winter material pass

The [driver study](screenshots/cab.jpg) follows the photo’s two-spoke wheel, lacquered panel, grouped small instruments and separate fare terminal. The coloured controls retain the original game actions. Only the speed and battery readings are calibrated to those game quantities. The auxiliary scales, counter and terminal legends are illustrative. No evidence identifies them as the exact fittings in 1615.

The [saloon study](screenshots/saloon.jpg) uses the burgundy cushions and metal seat frames from the first interior photo with the orange rails and pale ceiling from the second. The three pairs of door leaves, original seat positions and clear central aisle are retained. The glass uses an angular skyline drawn in the browser, with reduced reflection strength looking out from the cab. The six photographs remain outside the shipped game.
