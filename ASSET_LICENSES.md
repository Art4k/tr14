# Asset provenance

## Didlaukio g. 27

The two 2048 × 4096 WebP atlases in `public/assets/didlaukio27/` use ambientCG’s [Concrete032](https://ambientcg.com/view?id=Concrete032) under [CC0 1.0](https://docs.ambientcg.com/license/). The 2K JPG package supplies concrete grain, displacement, OpenGL normals and roughness. The game adds tinted paint, seams, chipped edges, runoff, moss, timber and metal finishes, original spray lettering, mosaic tile loss, curtains, blinds, frost, paving slabs and trampled snow. The gable piece and boot tread masks are original vector drawings in `assets/didlaukioPaint.mjs`. The supplied building photos and municipal documents guided the design. Their images stay outside the game.

Run `node assets/didlaukio27.mjs` from the project root to regenerate both atlases. It uses curl, unzip and sharp, checks the source archive against its SHA-256 digest and keeps the archive in the ignored `.tools/d27/` directory. The runtime reads the two local maps.

### Stairwell materials

The two 2048 × 3072 WebP sheets [stairs-colour](public/assets/didlaukio27/stairs-colour.webp) and [stairs-normal-roughness](public/assets/didlaukio27/stairs-normal-roughness.webp) use ambientCG’s [Plaster007](https://ambientcg.com/view?id=Plaster007), [PaintedPlaster017](https://ambientcg.com/view?id=PaintedPlaster017), [Wood049](https://ambientcg.com/view?id=Wood049), [Metal036](https://ambientcg.com/view?id=Metal036) and [Concrete032](https://ambientcg.com/view?id=Concrete032) under [CC0 1.0](https://docs.ambientcg.com/license/). Base colour is sRGB. The second sheet packs OpenGL tangent normals in linear RGB and roughness in alpha. The mesh supplies metalness. The 24 tiles include original paint colours, flake edges, cracks, tread wear, grout, partial boot prints, concrete dust, rust, water streaks, rubber, mats, glass, door numbers, lift indicators and fictional notices. The folded bills use parts of the same noticeboard texture. No reference photo pixels, residents’ details or access codes are included.

Run `node assets/stairwell.mjs` with the npm development dependencies, curl and unzip. It verifies all five archives, uses `.tools/d27/stairs/` as its cache and reuses the 2K concrete archive from `.tools/d27/`. DejaVu Sans is used for the lettering.

## Winter ground surfaces

The four 2K materials in `public/assets/ground/` use ambientCG’s [Snow001](https://ambientcg.com/view?id=Snow001), [Footsteps001](https://ambientcg.com/view?id=Footsteps001), [Asphalt004](https://ambientcg.com/view?id=Asphalt004) and [PavingStones036](https://ambientcg.com/view?id=PavingStones036). All four sources are available under [CC0 1.0](https://docs.ambientcg.com/license/). A [source notice](public/licenses/ground.txt) ships with the game.

Run `node assets/ground.mjs` from the repository root with curl, unzip and the npm development dependencies to regenerate the five WebPs. The script verifies the archive hashes, caches the JPG packages under `.tools/ground/` and packs tangent normals, neutral diffuse luminance and roughness into each material. The footprint tile wraps four sole impressions across the edges and derives roughness from displacement. The separate `traffic.webp` is an original procedural map of wheel passes, salt and tread blocks. The game loads the baked files locally.

## Title, signage and dispatch

The snowy illustration in `public/night-shift.webp` was generated for this project with OpenAI Imagegen. The selection strip uses hand-coded SVG profiles. The English departure announcement was generated with OpenAI Sound and filtered for a bus loudspeaker. The payphone uses the dialing and ringing from the original project recording. The English signs on kiosks and sand bins come from the project’s procedural texture generator. Only the affected image buffers changed in the GLBs.

## Lighting data

The three LM-63 files under `client/ies/` come from [Three.js r188 example data](https://github.com/mrdoob/three.js/tree/r188/examples/ies), credited upstream to the [IES Library](https://ieslibrary.com/en/home). The headers identify BEGA and carry “Copyright LUMCat V”. Original attribution is retained. The manufacturer's data remains subject to its own terms.

| Local file | Catalogue entry | Source and use |
|---|---|---|
| bega-84659.ies | 84659K4 (Preliminary) | [Asymmetric street optic](https://github.com/mrdoob/three.js/blob/r188/examples/ies/02a7562c650498ebb301153dbbf59207.ies) |
| bega-50899.ies | 50899.2K3 | [Entrance downlight](https://github.com/mrdoob/three.js/blob/r188/examples/ies/06b4cfdc8805709e767b5e2e904be8ad.ies) |
| bega-50975.ies | 50975.6K3 (Preliminary) | [Projector](https://github.com/mrdoob/three.js/blob/r188/examples/ies/007cfb11e343e2f42e3b476be4ab684e.ies) used as a vehicle beam proxy |

The renderer normalizes the distributions and applies a custom dipped-beam shutter. The sky radiance map, irradiance volume and local cube maps are produced by the game.

## Baltupiai

The [district database and notice](public/baltupiai/NOTICE.txt) ship alongside the game. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), supplied via Geofabrik. The derivative map database is available as [map.json](public/baltupiai/map.json) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Contains modified Copernicus Land Monitoring Service information 2012, European Environment Agency. [Elevation](public/baltupiai/height.json) is adapted from Lithuanian SSVA / NŽT INSPIRE data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the notice and attribution with redistributed data.

The [survey](geodata/README.md) records the data transformations. The [reference links](geodata/FIELDWORK.md) are for manual comparison. No third-party street photos, commercial map imagery or orthophoto tiles were imported into the scene. The district captures are game renders. Façade textures, street and shop lettering, road markings, the parcel locker, recycling containers and rack are original procedural work. Brand names identify local landmarks. Their owners retain their rights.

## Crew, validators and paper tickets

The crew and glove geometry, vertex colours, clothing texture, punch mechanism, enamel atlas, ticket layouts and mechanical sound effects were authored for this project. Four supplied photographs guided the shape and wear of the punch. The fifth guided the 20 individual ticket designs, including their serial numbers. The game redraws the lettering and ornaments and uses no pixels from those photographs. Printed names and marks identify the historic tickets and remain with their respective owners.

## Vehicle and common assets

The Ikarus 260 body, saloon, cab, rig, canvas decals and synthesized engine audio were authored for this project. The [reference record](IKARUS_REFERENCE.md) lists the supplied views, vehicle photographs and factory specification used for study. No source photographs, brochure pages, extracted meshes or third-party engine recordings are included. Ikarus and Vilniaus autobusai markings identify the subject. Their marks remain with their respective owners.

The supplied photographs remain in references/ for local evaluation. The source photographers and redistribution permissions have not been established. The comparison and overlay JPEGs also contain the supplied primary photo. Keep those files for internal review. Neither the photographs nor those two composites ship in dist/.

The original vehicle mesh, procedural paint masks, upholstery, equipment, collector assemblies, canvas signs, crew, scenery, Blender-generated winter world GLBs and PBR atlases (blender_scripts/ -> public/assets/), weather shaders and generated sound layers were made in this project. The livery, fleet identifier and abbreviated VVT sign identify local operators. Brand marks remain with their owners. The origin and redistribution rights of the original payphone recording have not been established. No project-wide redistribution license has been assigned.

The curved winter shelter is authored in `blender_scripts/build_stop.py`. The Vilnius winter poster, line diagram, stop flag and workshop glass are original procedural drawings in `client/transit.ts`. The river, fog and steam effects use generated textures.

The six collection kiosks, enamel mailboxes, posters and letters are original work in `client/post.ts` and `shared/expedition.ts`. The paper plan draws the game’s own coordinates. The pack and locker use the in-project SVGs from `client/icons.ts`. [The street studies](GAME_DESIGN.md#geography) guided the layout and winter treatment. No research photos or external map tiles are bundled.

The three type families come from the corresponding Fontsource packages under SIL Open Font License terms. Three.js and the meshoptimizer decoder are MIT licensed. The Draco glTF WebAssembly decoder bundled in public/draco/ is Apache 2.0 licensed. Notices for shipped code and fonts are included in public/licenses and copied into the browser build. Server and build dependencies retain their package licenses. The dependency versions are locked by package-lock.json. Blender is a separate authoring tool. Its executable is not part of the build.
