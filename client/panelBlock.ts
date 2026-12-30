import type { Wall } from './baltBuildings.ts'
import { surface as mat } from './baltArchitectureAtlas.ts'
import { finish27 as finish } from './didlaukioMaterials.ts'

// Vilnius municipal survey, 1-464LI series, pp. 30–31 and 124–125.
// Dimensions describe the structural openings, before the frame goes in.
export const panelBlock = {
  pitch: 2.7,
  sill: 0.7,
  opening: 1.5,
  narrow: 1.5,
  wide: 2.3,
  parapet: 0.58,
  slab: 0.18,
}

// Keep one level floor across both stairwells. A median-only solution
// buries the uphill apartments on long blocks. Allow space at that end
// for the cellar window, lintel and slab even on the sloping game DEM.
export function panelSection(low: number, high: number, storeys: number, exposedPlinth: number) {
  const base = Math.max((low + high) / 2 + exposedPlinth, high + 1.02) + panelBlock.slab
  const roof = base + storeys * panelBlock.pitch + panelBlock.parapet
  return { base, roof }
}

// Different generations of retrofit. Width includes the glazing bead.
// The narrow sliding aluminium sections and broad PVC profiles should
// remain distinguishable even with the lights off.
const profiles = {
  pvc: { tile: mat.blank, tint: 0xf3f1e9, width: 0.079 },
  ivory: { tile: finish.joinery, tint: 0xfff7f1, width: 0.068 },
  pine: { tile: finish.joinery, tint: 0xbb7842, width: 0.059 },
  walnut: { tile: finish.joinery, tint: 0x673c2e, width: 0.064 },
  painted: { tile: finish.joinery, tint: 0x4b6058, width: 0.057 },
  aluminium: { tile: mat.metal, tint: 0xb5b7b4, width: 0.042 },
  iron: { tile: finish.steel, tint: 0x5d5550, width: 0.036 },
}
type Profile = keyof typeof profiles
type Tier = 0 | 1 | 2

// The per-flat choice also drives the balcony door, while individual
// rooms can have a different opening light or an older, unreplaced sash.
export function casement(flatKey: number, room: number): Profile {
  const age = (flatKey * 29 + 7) % 19
  if (age < 4 || (age === 5 && room === 1)) return 'ivory'
  if (age === 8) return 'pine'
  if (age === 12) return 'walnut'
  return 'pvc'
}

export function sash(
  w: Wall,
  lod: Tier,
  x: number,
  y: number,
  d: number,
  width: number,
  height: number,
  type: Profile,
  key: number,
  door: boolean,
  storm = false,
) {
  const { tile, tint, width: b } = profiles[type]
  const old = tile === finish.joinery
  const slider = type === 'aluminium'
  const inset = old ? 0.055 : 0.04
  const face = d + inset
  const bar = (left: number, bottom: number, span: number, h: number, offset = 0) => {
    if (lod === 2 || (lod === 1 && storm))
      w.ledge(tile, tint, x + left, y + bottom, face + offset, span, h, inset)
    else w.face(tile, tint, x + left, y + bottom, face + offset, span, h)
  }
  for (const at of [0, width - b]) bar(at, 0, b, height)
  for (const at of [0, height - b]) bar(b, at, width - 2 * b, b)
  // A full-height door leaf, a fixed lower panel under the adjacent
  // window and a wooden kick plate under the glass in the door.
  const mirror = key % 2 === 0
  const cuts: number[] = []
  if (door) {
    const leaf = 0.74
    const jamb = mirror ? leaf : width - leaf
    cuts.push(jamb)
    if (width > 2.65) cuts.push(mirror ? (width + leaf) / 2 : (width - leaf) / 2)
    w.face(finish.patched, 0xb6aea1, x + (mirror ? leaf : 0), y, d + 0.009, width - leaf, 0.64)
    w.face(tile, tint, x + (mirror ? 0 : width - leaf), y, d + 0.012, leaf, 0.51)
    bar(b, 0.596, width - 2 * b, b)
  } else if (storm) {
    const count = Math.max(
      2,
      Math.round(width / (slider ? 0.98 : old ? 0.68 : type === 'pvc' ? 1.04 : 0.61)),
    )
    for (let i = 1; i < count; i++) cuts.push((width * i) / count)
  } else if (width > 1.82 && (old || key % 3 !== 0)) {
    const trim = old ? 0.32 : 0.27
    cuts.push(width * trim, width * (1 - trim))
  } else cuts.push(width * (old ? (mirror ? 0.35 : 0.65) : [0.5, 0.43, 0.6][key % 3]))
  cuts.sort((a, b) => a - b)
  for (const at of cuts) {
    bar(at - b / 2, b, b, height - 2 * b)
    if (lod && slider) bar(at + b / 2, b, 0.023, height - 2 * b, 0.017)
    if (lod && old)
      w.face(mat.metal, 0x453e35, x + at + 0.22 * b, y + b, face + 0.004, 0.011, height - b * 2)
  }
  // Original double timber frames have a little vent above one sash.
  // Some owner-built balcony rows have a continuous top transom instead.
  const vent = height - 0.387
  const edge = mirror ? b : cuts[cuts.length - 1] + b / 2
  const leaf = (mirror ? cuts[0] - b / 2 : width - b) - edge
  if (storm && (type === 'iron' || (old && key % 3 !== 0))) {
    bar(b, vent, width - 2 * b, 0.043, 0.009)
  } else if (old) {
    bar(edge, vent, leaf, 0.048, 0.005)
    if (lod === 2 && !storm) {
      w.face(mat.slats, 0xa2957c, x + edge + 0.04, y + vent + 0.08, d + 0.015, leaf * 0.34, 0.075)
      for (const at of [b, height - b - 0.07])
        w.face(mat.metal, 0x514b44, x + edge - 0.012, y + at, face + 0.012, 0.021, 0.07)
    }
  }
  if (lod === 2 && !storm) {
    // Thin dark rubber seal on PVC and a recessed second timber frame.
    const lip = old ? 0.021 : 0.011
    const color = old ? 0x9a8974 : 0x383939
    for (const at of [b, width - b - lip])
      w.face(mat.blank, color, x + at, y + b, d + 0.02, lip, height - 2 * b)
    for (const at of [b, height - b - lip])
      w.face(mat.blank, color, x + b + lip, y + at, d + 0.02, width - 2 * b - 2 * lip, lip)
  }
}

export type BalconyStyle = Profile | 'open' | 'half'
export function stormWindows(
  w: Wall,
  lod: Tier,
  x: number,
  y: number,
  front: number,
  width: number,
  h: number,
  style: Exclude<BalconyStyle, 'open'>,
  key: number,
) {
  const half = style === 'half'
  const type = half ? 'pine' : style
  const length = half ? width * 0.52 : width
  const start = x + (half && key % 2 ? width - length : 0)
  const d = front - 0.086
  const pane = [0x9cacaf, 0x716966, 0x5b625d, 0xadb4b5, 0x5a616c][key % 5]
  w.face(finish.glazing, pane, start, y, d, length, h)
  sash(w, lod, start, y, d, length, h, type, key, false, true)
  const frame = profiles[type]
  for (const dir of [-1, 1]) {
    const side = dir > 0 ? start + length - 0.025 : start + 0.025
    w.side(finish.glazing, pane, side, y, dir > 0 ? d : 0, dir * d, h)
    if (!lod) continue
    // Some replacement end lights were closed in with folded zinc sheet.
    if (key % 5 === 1)
      w.side(finish.fluted, 0xb2aaa0, side + dir * 0.009, y, dir > 0 ? 0.56 : 0, dir * 0.56, h)
    // Close the side lights all the way to the wall jamb at street distance.
    for (const z of [0.066, 0.59]) w.ledge(frame.tile, frame.tint, side - 0.03, y, z, 0.06, h, 0.055)
    for (const v of [0, h - 0.053, ...(lod === 2 && type === 'walnut' ? [h - 0.387] : [])])
      w.ledge(frame.tile, frame.tint, side - 0.029, y + v, d - 0.012, 0.058, 0.053, d - 0.016)
  }
}
