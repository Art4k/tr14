# Baltupiai architecture

## Source geometry and asset pipeline

`client/baltBuildings.ts` exports `buildings(houses, heightAt, lod)`. Each `House` uses the rings, identifiers, address, establishment name, use, floor count, height, construction year, material, colour and entrance positions from the district survey. Its flat coordinate arrays alternate east and south in metres. The roof triangulation takes the original exterior and each courtyard hole. A reversed winding puts the exposed face of each interior wall inside the courtyard. Collinear wall edges split by entry nodes are joined only when their offset from a straight run is below 9 mm. Entrance nodes are projected back to the closest wall. A door can shift inward at a corner to fit its frame.

A footprint's median sampled ground height anchors its horizontal floor plates. A skirt reaches below the lowest sampled corner to close the low side of the slope. The measured height takes priority. Where heights are missing, the model uses the source floor count and a nominal floor pitch of 2.88 m for dwellings, 3.5 m for public and office buildings and 4.7 m for street retail, with individual landmark adjustments. The street grade drives the bottom step at each entrance. These conversions, the roof snow depth, the exact positions of window openings, building finishes and the location of inferred entrances are estimates. The exterior detail does not create enterable rooms. The server uses the source polygons for collision.

`client/baltArchitectureAtlas.ts` draws a pair of shared 1024 × 1024 textures once in the browser. The colour atlas carries an interior illumination mask in its alpha channel. The other atlas holds tangent-space normals and material roughness. The opaque Three.js standard material samples both, which allows the glazing and concrete panels to reflect the same light differently. Window frames, curtains, blinds, shop shelving, stains, brick courses, panel joints, shutters, doorphones and enamel plates are procedural drawings. The apartment light mask comes from a repeatable hash of the source ID, wall, floor and bay. It does not record residents' activities. All lettering is rendered either on the atlas or from its limited glyph set. No source photography is in these assets.

The renderer produces one indexed mesh per non-empty building group. Position is a float vector, the unit normals and colours use packed bytes and UVs use unsigned 16-bit components. The caller releases group geometry using `group.userData.dispose?.()`. All groups keep the same atlas. A group can be rebuilt from the same survey, elevation function and detail level without a manual baking step.

| Detail | Geometry |
|---|---|
| 0, distant | Footprint, courtyard, facade bays, door and sign faces, flat snow caps, glass illumination |
| 1, intermediate | Adds projecting loggias, fascia, sill snow, stairs, canopies, drainpipes and shop blades |
| 2, close | Window openings with 141 mm reveals, return walls, snow ledges, balcony rails and slabs, address plates, pipe bands and selected air-conditioning units |

### Didlaukio g. 27

The survey ring for `w58924786` includes the projecting stairwells and both courtyard door positions. The 1978 block has nine storeys and 72 flats. `client/didlaukio27.ts` places four balcony stacks facing the street and four flanking the stairwells. Each storey has eight households, each with a pair of room light IDs that stay stable as detail changes. The model retains the balcony slabs, window reveals and slotted stair screens even at distance.

The [Vilnius guide to large-panel housing](https://vilnius.lt/rest/assets/53d50d95-1d92-4afb-8536-82313d618ff8#page=24) shows the matching two-section 1-464LI-53/1 elevation on printed page 47. See also PDF pages 16, 28–29, 54, 58–59 and 63 for dimensions, district distribution and resident alterations. The [building’s August 2026 survey](https://amiestas.lt/data/public/uploads/2026/08/ip_k_parengtas_tinklapiui_didlaukio_27_2026-08-11.pdf#page=4) records about 163 m² of above-ground plinth. Page 6 describes spalling and damp, timber basement windows and different replacement histories for the two stairwells.

`client/panelBlock.ts` defines the common section and frame profiles. Storeys are 2.70 m apart. Window openings are 1.50 m high with sills at 0.70 m, so the heads align with the balcony door heads at 2.20 m. The plinth area divided by approximately 115 m of exposed perimeter suggests about 1.42 m of visible base on level terrain. The game terrain drops 1.56 m along the building. At this address the uphill clearance governs, leaving at least 1.02 m below a 0.18 m floor slab. The resulting floor elevation is 159.994 m. The roof and the shared-wall visibility calculation both use this datum. The survey does not give the precise first floor elevation.

The indexed mesh has two additional material groups. One uses the [dedicated PBR atlases](../ASSET_LICENSES.md#didlaukio-g-27) for the walls, fittings and recessed windows. It reads the same room light table as the district shader. Each opening has physical sashes in front of the frameless curtain or blind texture. The second group draws the translucent balcony panes with more condensation along the edges. The maps load on Baltupiai departure. The adjoining five-storey wing at no. 25 uses the district’s pale panel finish.

To adapt this model to another address, reuse the section, casement and storm window functions. Choose that footprint's own frontages, height evidence, lighting IDs and stack layout. The balcony schedule in `client/didlaukio27.ts` runs from the first floor to the ninth and intentionally mixes earlier timber enclosures with later replacements. It is an interpretation of the supplied photographs across different years. The 2026 inventory counts separate doors and windows, while a game balcony opening combines the two in one lit bay.

### Courtyard photographs and winter treatment

The new address-specific photographs supersede the earlier door detail marked 71. Looking toward the building from the courtyard, left is east. Views 2–4 show four steps and a thin rail up to the green double doors. Views 5–7 show a lower platform with a ribbed refuse door, a maroon pair and the right leaf open. The parked car obscures the exact number of risers. The 5.75 and 5.96 m survey frontages set the scale of the outer piers. Each sheltered entrance has a 1.34 m refuse bay and a 2.42 m main bay separated by 16 cm of concrete. The door plane lies approximately 1.23 m behind the facade. The [building survey, page 6](https://amiestas.lt/data/public/uploads/2026/08/ip_k_parengtas_tinklapiui_didlaukio_27_2026-08-11.pdf#page=6) informed the worn steel and moisture damage.

`shared/didlaukio27.ts` defines the 1.22 m balcony projection, stair dimensions and approach lengths. Only the collision outline follows the two split recesses. The original survey ring still defines the roof and exterior. The two approaches begin on paving at elevations 157.870 m east and 158.571 m west. The four east and two west risers are each 0.158 m high. The open right leaf at each entrance leads to a walkable stairwell.

Views 7–9 guide the shutter positions, broken tile clusters, timber transoms and replacement glazing on the outer stacks. The [municipal guide, PDF pages 29 and 64](https://vilnius.lt/rest/assets/53d50d95-1d92-4afb-8536-82313d618ff8#page=64) documents the slotted screens, aggregate surfaces and small balcony mosaics. Image 1 identifies the exposed gable for new artwork. View 8 shows the smaller marks near the other end of the same wall. The west gable uses two adjoining texture slots covering the base and first row of red panels.

The path turns around the west corner using 650 individually graded flags. Three adjoining texture slots carry a 7.5 m sequence of clear, snowy and trampled concrete. The underlying snow surface tapers below it on both sides of the sector boundary. The 8.1 m access paths meet this walk at both entrances.

### Interior plan and winter lighting

The plan on [printed page 47 of the Vilnius guide](https://vilnius.lt/rest/assets/53d50d95-1d92-4afb-8536-82313d618ff8#page=24) groups two flights with a rectangular lift shaft and four flat entrances. The [building survey on page 6](https://amiestas.lt/data/public/uploads/2026/08/ip_k_parengtas_tinklapiui_didlaukio_27_2026-08-11.pdf#page=6) distinguishes original timber from replacement stairwell windows. The model puts the timber in the west core and PVC in the east. That assignment and the fit of each core to its entrance are estimates.

The three supplied interior images guided the peeling green oil paint and plain wood door, the [ochre lobby and worn entrance steps](../screenshots/didlaukio27/lobby.jpg), and the [panelled door numbered 7](../screenshots/didlaukio27/stair-7.jpg) with wiring above the lintel. Individual door finishes, locks, storage and damage are imagined. The [lift](../screenshots/didlaukio27/lift.jpg) opens onto the full landing in the plan. A [chute and bicycle](../screenshots/didlaukio27/bicycle.jpg) occupy the window end of a half-landing. The [west entrance risers](../screenshots/didlaukio27/risers.jpg) retain traces of faded rose paint towards the sides, with more exposed concrete where boots wear through it. The frosted panes are opaque to exterior light.

A [caged ceiling light](../screenshots/didlaukio27/bulb.jpg) on each apartment landing throws shadows across the [return flight](../screenshots/didlaukio27/return.jpg). The two closest landings share a pair of shadow maps. The shader estimates reflected light from the bulb using the distance to the illuminated floor and the orientation of the surface. The return fades with the 48-second timer. Walking gloves and cuffs also use the stair lamps. The flashlight is independent.

[Loose plaster, bills, bottles and cigarette ends](../screenshots/didlaukio27/dust.jpg) share the indexed geometry of their storey. A seed based on the entrance and floor keeps each arrangement stable. Boot marks, dust and oxide affect the surface colour, normals and roughness. The player can walk over the small items.

| Model measurement | West | East |
|---|---:|---:|
| Porch datum (m) | 158.887 | 158.502 |
| First flight | 6 risers | 9 risers |
| First and last floors (m) | 159.994–181.594 | 159.994–181.594 |
| Flat numbers | 1–36 | 37–72 |

`shared/didlaukioStairs.ts` uses survey coordinates local to the doorway, east along X and inward along +Z. Each core occupies about 4.13 × 5.89 m. Above the first floor each half-flight climbs 1.35 m in eight steps with a 300 mm going. The server selects a walking surface from the previous foot height and rejects moves across railings, walls and the lift shaft. The mesh shares those endpoints. Only the visible tread dishes and camera smoothing depart from the discrete step heights. The [PBR source and rebuild instructions](../ASSET_LICENSES.md#stairwell-materials) describe the two interior atlases.

### Courtyard planting and balcony glazing

The close comparison of the west stack shows the sill of the timber enclosure level with the roller shutter. All 60 enclosed or partly enclosed balconies now use the same 0.70 m sill and 2.20 m head as the apartment openings, including the side glazing. The open balconies keep a 1.07 m guard. In the four courtyard stacks, the side wall ends on the pier 115 mm from the smaller opening, allowing for the shutter box. These dimensions are model estimates. The block keeps its surveyed footprint and all 144 room-light channels.

Views 3 and 5 show trees and shrubs filling the space between stairwells. The [winter planting](../screenshots/didlaukio27/garden.jpg) uses a group of four trees and a smaller tree in the east bed. The crowns reach over the path and shorten towards the wall. Only the trunks are solid. Seeded shrubs, tufts, receipts, cans and leaves share geometry between instances.

`client/didlaukioSnow.ts` supplies the snow heights for the camera, planting and both banks. `client/didlaukioGarden.ts` builds the two ribbons in one local mesh so the western end can cross the sector boundary without a joint. The raised walkway remains clear for a central 1.10 m, and the snow tapers away beside both stairwells. `client/didlaukioWear.ts` places separate trails of boot marks over the pavement and approaches. The close detail follows tilted flags, while the player walks over their mean level.

## Visual references

[The Lithuanian national encyclopaedia](https://www.vle.lt/straipsnis/baltupiai/) and [the state archives exhibition](https://virtualios-parodos.archyvai.lt/lt/virtualios-parodos/34/kaip-augo-vilniaus-miegamieji-rajonai/exh-345/baltupiai/case-1852) describe large-panel and brick construction beginning in 1978, and a later group on Didlaukio. Material distinctions come from a combination of metadata and visual comparisons. An address or code match identifies the building. A style observed on one block is only an estimate on its neighbours.

| Location | Visual evidence | Treatment and confidence |
|---|---|---|
| Didlaukio g. 27 | Supplied street photos, eight courtyard views and the in-game gable view | [Courtyard](../screenshots/didlaukio27/courtyard.jpg) and [street](../screenshots/didlaukio27/street.jpg) views show the cream panel grid, paired white stair screens, terracotta balconies and red end wall. The [west](../screenshots/didlaukio27/entrance.jpg) and [east](../screenshots/didlaukio27/east-entrance.jpg) entrances share the [paved walk](../screenshots/didlaukio27/pavement.jpg). |
| Baltupio g. 49 and 51 | [Municipal photo survey, sheets 8–10](https://vilnius.lt/rest/assets/57ab1cf5-7af2-4019-aaa1-832768721330?download=#page=9) | Nine and five floors respectively. Pale wall panels, terracotta blind end panels, brighter ground-floor repairs, grey plinth and red-brown enclosed loggias. High confidence for the storey transition and end colour. Approximate glazing, entry bays and repair patches. |
| Didlaukio g. 80A | [IKI street view from the bus](https://baltasislinaris.lt/vilnius/iki-baltupiai/) | Dark horizontal sun blades, wraparound glazing, green and yellow lettering on a raised white panel. High confidence for the street frontage. The second sign face, rear elevation, shelving and dimensions are estimates. |
| Didlaukio g. 23 | [Vilnius municipality school photograph](https://vilnius.lt/nfe/assets/3b0af3b2-8a42-49ec-b573-a83e59824673/Baltupiai.jpg) | Cream walls, sage plinth, broad paired classroom windows and the school name above the south vestibule on square posts. The photograph shows three occupied levels at the entrance. Other wing heights, railings and flags require further survey. |
| Didlaukio g. 9, 10 and 50 | [No. 9](https://vilnius21.lt/didlaukio9-n13189.html), [No. 10](https://vilnius21.lt/didlaukio10-n13198.html), [No. 50](https://vilnius21.lt/didlaukio50-n13247.html) | Red-orange brick fins, vertical groups of partly glazed balconies, white parapets and narrow windows beside larger ones. The pilot OSM extract lists six storeys at 50 while an earlier photograph shows five. Colour and balcony rhythm have moderate confidence. |
| Didlaukio g. 17 | [Local building directory](https://vilnius21.lt/didlaukio17-n13181.html) | Brick high-rise, a mix of narrow windows and stacked pale parapets. Initial OSM value of 20 levels conflicts with the directory's 13. Exact cut corners and roof equipment remain uncertain. |
| Didlaukio g. 68 and 80 | [No. 68](https://vilnius21.lt/didlaukio68-n13271.html), [No. 80](https://vilnius21.lt/didlaukio80-n13278.html) | Contrasting low panel block and tall brick volume. Pale panel bands at 68 with muted vermilion balcony edges. Vertical pale glazing and opaque brick ends at 80. The window count in individual bays is estimated. |
| Baltupio g. 57 | [Local building record](https://vilnius21.lt/baltupio57-n13306.html) | The record indicates renovation in 2009, so the renderer uses rendered insulation. Finish colour remains uncertain. |
| Baltupio g. 89 and 101 | [No. 89](https://vilnius21.lt/baltupio89-n13620.html), [No. 101](https://vilnius21.lt/baltupio101-n13661.html) | Five-storey red brick volumes, vertical white strips, projecting glass corner bays and white frames. Treated as a separate family. The inferred continuation of that rhythm at other addresses in the group has lower confidence. |

## Comparison workflow and limitations

At the pilot intersection, position a camera about 1.6 m above the surveyed surface. Look from local (−310, 380) towards (−283, 357) to compare the southern end wall of Baltupio 49 with the municipal survey. Then move north along Baltupio to check the nine-to-five-level transition. At (−289, 402) aim towards (−264, 422) for IKI's corner, and at (−6, 344) aim towards (−3, 323) for the school's main entrance. These are comparison positions in the game. The photographs' exact camera heights and lenses are unknown.

The initial isolated geometry check used a 45 × 12 m nine-storey slab. Its roof triangulation covered 540 m² at the far detail level. A separate local WebGL smoke check rendered selected actual footprints with the atlas and a simple test light. This established orientation and visibility of the paired loggias, exposed end panels, shop lettering and school entrance. The final in-game views are the evidence for the combined terrain, lighting and street scene.

Roof forms are simplified to level snow and parapet surfaces in the pilot. The pilot polygon extract had no roof-shape metadata. On a slope, cuts between storeys of linked blocks, the transition from ground to foundation and basement openings require on-site checks. Most buildings outside the references have inferred material families, repeated modelled bays and assumed lighting. When data are missing, the default use and area can determine a fallback floor count. Such massing and finish estimates must not be interpreted as survey measurements. No real occupant, vehicle or business activity is simulated from photographs.

## Full district

The expanded crop has 24 tagged flat roofs, a hipped roof at Ozo 3 and a half-hipped roof at Naujakiemio 6. The two ridge profiles use the long wall for orientation and estimated pitch. The many untagged roofs use the simpler snow cap. The compiler records 13 storeys for Didlaukio 17. At Didlaukio 23 the renderer separates the low entrance roof from the classroom volume, adds flags and lights the name above the front doors. The [comparison record](VALIDATION.md) distinguishes these checks from the inferred façades elsewhere.
