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

The indexed mesh for this block has two additional material groups. One uses the [dedicated PBR atlases](../ASSET_LICENSES.md#didlaukio-g-27) and one draws the translucent balcony panes. The district material still drives the window lights. The two maps load on Baltupiai departure. The adjoining five-storey wing at no. 25 uses the district’s pale panel finish.

`shared/didlaukio27.ts` defines the 1.22 m balcony projection, stair dimensions and approach length. The service uses the same dimensions for collision and walk height. Each staircase starts at the terrain height of its own bottom step. The two starting elevations differ by about 0.71 m. The client clears an 8.1 m approach through the snow at each entrance.

## Visual references

[The Lithuanian national encyclopaedia](https://www.vle.lt/straipsnis/baltupiai/) and [the state archives exhibition](https://virtualios-parodos.archyvai.lt/lt/virtualios-parodos/34/kaip-augo-vilniaus-miegamieji-rajonai/exh-345/baltupiai/case-1852) describe large-panel and brick construction beginning in 1978, and a later group on Didlaukio. Material distinctions come from a combination of metadata and visual comparisons. An address or code match identifies the building. A style observed on one block is only an estimate on its neighbours.

| Location | Visual evidence | Treatment and confidence |
|---|---|---|
| Didlaukio g. 27 | Supplied courtyard and street photos, plus an entrance detail marked 71 | [Courtyard](../screenshots/didlaukio27/courtyard.jpg) and [street](../screenshots/didlaukio27/street.jpg) views show the cream panel grid, paired white stair screens, terracotta balconies and red end wall. The [door fittings](../screenshots/didlaukio27/entrance.jpg), number ranges and exact paint colours are interpretations. |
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
