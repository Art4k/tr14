import { frontage, projection } from '../shared/didlaukio27.ts'
import { entrance } from './didlaukioEntrance.ts'
import { courtyard } from './didlaukioPaving.ts'
import type { Wall } from './baltBuildings.ts'
import { surface as mat } from './baltArchitectureAtlas.ts'
import { households } from './apartments.ts'
import { finish27 as finish } from './didlaukioMaterials.ts'
import { panelBlock, casement, sash, stormWindows, type BalconyStyle } from './panelBlock.ts'

type Tier = 0 | 1 | 2
type Grade = (x: number, z: number) => number
const white = 0xffffff,
  enamel = 0xe7e6db,
  steel = 0x53504b,
  shadow = 0x443f38
const rail = 0x5d493c
const housing = 0xe5e1d7

// Coordinates on the surveyed wall, in metres. d is the outer face,
// and increases toward the viewer. Add the rear of freestanding parts.
function box(
  w: Wall,
  tile: number,
  tint: number,
  x: number,
  y: number,
  d: number,
  width: number,
  h: number,
  depth: number,
  cap = false,
) {
  w.ledge(tile, tint, x, y, d, width, h, depth, cap)
  w.patch(tile, tint, 0.8, x + width, y, d - depth, -width, 0, 0, 0, h, 0)
}

// Four flats per landing, two landings per storey. The two sides of each
// landing see the same stairwell. Group the living-room and kitchen lamps
// in one household, and keep the IDs stable when the tile changes detail.
function apartment(level: number, flat: number, room: number) {
  return 1 + 2 * ((2789 + (level * 8 + flat) * 83) % households) + room
}

function windowBay(
  w: Wall,
  lod: Tier,
  left: number,
  width: number,
  y: number,
  pitch: number,
  level: number,
  flat: number,
  room: number,
  door = false,
  narrow = false,
) {
  const key = level * 37 + flat * 23 + room * 13 + Math.round(left) * 7
  const tile = finish.precast + ((key * 7 + (level >> 1)) % 4)
  const tint = door ? 0xaaa19c : [0xf8efdf, 0xe9e3db, 0xf0f0ea, 0xf4eee4, 0xe9e4dc][key % 5]
  const span = Math.min(width - 0.34, door ? width * 0.8 : narrow ? panelBlock.narrow : panelBlock.wide)
  const bottom = door ? 0.06 : panelBlock.sill
  const h = panelBlock.opening + panelBlock.sill - bottom
  const x = left + (width - span) / 2
  const sill = y + bottom
  const offset = (width - span) / 2,
    u = offset / width,
    v = bottom / pitch,
    top = (bottom + h) / pitch
  // Retain the panel's continuous texture coordinates across the cutout.
  w.face(tile, tint, left, y, 0, width, bottom, 1, 0, 0, 1, v)
  w.face(tile, tint, left, sill + h, 0, width, pitch - bottom - h, 1, 0, top, 1, 1)
  w.face(tile, tint, left, sill, 0, offset, h, 1, 0, v, u, top)
  w.face(tile, tint, x + span, sill, 0, offset, h, 1, 1 - u, v, 1, top)
  const depth = door ? 0.23 : 0.165
  w.side(finish.limestone, housing, x, sill, 0, depth, h, 0.63)
  w.side(finish.limestone, housing, x + span, sill, -depth, -depth, h, 0.66)
  w.top(finish.limestone, housing, x, sill + h, -depth, span, -depth, 0.38)
  w.top(door ? finish.skirt : mat.snow, white, x, sill, 0.064, span, 0.064 + depth)
  w.room = apartment(level, flat, room)
  const glass = [0xe3e0d9, 0xc0caca, 0xe6d2b8, 0x939caa, 0xb6b8bf, 0xfffcf5][key % 6]
  const shutter = flat === 7 && level === 0 && !door
  const blind = shutter || key % 5 === 1 || key % 9 === 0
  const forward = key % 2 === 0
  const tuck = [0, 0.07, 0.22, 0.12, 0.04, 0.31, 0.02][key % 7]
  w.face(
    blind ? finish.blinds : finish.curtains,
    glass,
    x,
    sill,
    -depth,
    span,
    h,
    1,
    forward ? tuck : 1 - tuck,
    blind ? (key % 4) * 0.065 : 0,
    forward ? 1 - tuck * 0.52 : tuck * 0.52,
    blind ? 1 - 0.09 * (key % 3) : 1,
  )
  if (level < 6 && !shutter) w.emit(x + span / 2, sill + 0.78, span, false, 0, door ? 1.18 : 0)
  w.room = 0
  if (!door) {
    w.face(mat.snow, white, x - 0.045, sill - 0.044, 0.064, span + 0.09, 0.048)
    w.face(mat.metal, 0x928d82, x - 0.045, sill - 0.074, 0.06, span + 0.09, 0.03)
  }
  sash(w, lod, x, sill, -depth, span, h, casement(level * 8 + flat, room), key, door)
  if (shutter) {
    w.ledge(finish.joinery, enamel, x - 0.048, sill + h - 0.076, 0.119, span + 0.096, 0.15, 0.177, true)
    w.face(mat.blank, 0xbcb9af, x, sill + 0.006, 0.008, span, h - 0.071)
    for (let i = 0; i < 27; i++)
      w.face(mat.metal, 0xa5a39a, x, sill + 0.027 + i * 0.052, 0.022, span, 0.013)
    for (const edge of [x, x + span - 0.052])
      w.ledge(mat.metal, enamel, edge, sill, 0.037, 0.052, h - 0.076, 0.051)
  }
}

// From ground to roof. The courtyard photo places newer white frames
// high on the outer stacks, with more timber in the middle. Preserve
// those runs rather than rolling a fresh style whenever a sector streams.
const stacks: BalconyStyle[][] = [
  ['walnut', 'open', 'iron', 'pine', 'pvc', 'walnut', 'pine', 'walnut', 'iron'],
  ['iron', 'walnut', 'aluminium', 'open', 'walnut', 'half', 'pine', 'iron', 'walnut'],
  ['walnut', 'painted', 'open', 'iron', 'pine', 'pvc', 'walnut', 'pine', 'walnut'],
  ['pine', 'walnut', 'aluminium', 'walnut', 'iron', 'walnut', 'aluminium', 'pine', 'walnut'],
  ['walnut', 'open', 'pine', 'pvc', 'open', 'pvc', 'ivory', 'pvc', 'pvc'],
  ['walnut', 'pvc', 'iron', 'open', 'walnut', 'pvc', 'pvc', 'open', 'open'],
  ['open', 'walnut', 'pvc', 'walnut', 'open', 'iron', 'pine', 'pvc', 'pvc'],
  ['walnut', 'pine', 'walnut', 'pvc', 'walnut', 'open', 'open', 'pvc', 'pvc'],
]
function balcony(
  w: Wall,
  lod: Tier,
  x: number,
  width: number,
  y: number,
  pitch: number,
  level: number,
  flat: number,
  last: boolean,
) {
  const key = flat * 43 + level * 13
  const front = projection
  const screen = stacks[flat][level]
  const glazed = screen !== 'open'
  const top = y + (glazed ? panelBlock.sill : 1.07)
  const head = top + panelBlock.opening
  // Each enclosing panel runs down past its slab edge to the head of
  // the glass below. Above an open balcony the slab soffit stays exposed.
  const fascia = level && stacks[flat][level - 1] !== 'open'
  const bottom = y - (fascia ? pitch - panelBlock.sill - panelBlock.opening : panelBlock.slab)
  const cap = 0.052
  const panelHeight = top - bottom - cap
  const missing =
    (flat === 5 && level === 1) ||
    (flat === 4 && level === 6) ||
    (flat === 7 && level === 7) ||
    (flat === 2 && level === 5)
  const tile = finish.balcony + (missing ? 0 : 1 + ((key + Math.floor(key / 9)) % 2))
  const lipFinish =
    level === 0 && flat >= 4 ? [finish.ochre, finish.tag, tile, finish.scrawl][flat - 4] : tile
  const c = [0xf8eee0, 0xece7e1, 0xe2d9d5, 0xf0e3db, 0xd5ccbf][key % 5]
  // The cantilever sits inside the front and return panels.
  w.ledge(
    finish.skirt,
    0xe1dbd0,
    x + 0.076,
    y - panelBlock.slab,
    front - 0.1,
    width - 0.152,
    panelBlock.slab + 0.055,
    front - 0.09,
  )
  const l = ((key * 11) % 19) / 73,
    r = 1 - ((key * 7) % 17) / 63
  const flip = key % 2 === 0 && !missing
  const tagged = lipFinish !== tile
  const band = glazed ? (flat >= 4 ? 0.206 : 0.105) : 0.214
  const skirt = panelHeight - band
  const pvc = screen === 'pvc' || screen === 'ivory' || screen === 'aluminium'
  const lining = pvc ? finish.joinery : finish.oak
  const tint = pvc ? white : 0xb8a693
  w.face(
    lipFinish,
    c,
    x,
    bottom,
    front + 0.014,
    width,
    skirt,
    1,
    tagged ? 0 : flip ? r : l,
    0,
    tagged ? 1 : flip ? l : r,
    1,
  )
  if (glazed) w.face(lining, tint, x, bottom + skirt, front + 0.012, width, band)
  else {
    w.top(mat.metal, rail, x, bottom + skirt, front + 0.014, width, 0.111)
    for (let j = 0; j <= 11; j++)
      w.ledge(
        mat.metal,
        rail,
        x + ((width - 0.024) * j) / 11,
        bottom + skirt,
        front,
        0.024,
        band,
        0.028,
      )
  }
  w.patch(
    finish.patched,
    0xbeb9b0,
    0.7,
    x + width,
    bottom,
    front - 0.097,
    -width,
    0,
    0,
    0,
    glazed ? panelHeight : skirt,
    0,
  )
  w.top(finish.skirt, steel, x, bottom, front - 0.097, width, -0.111, 0.49)
  box(w, mat.metal, rail, x - 0.015, top - cap, front + 0.043, width + 0.03, cap, 0.145, !glazed)
  for (const dir of [-1, 1]) {
    const side = dir === 1 ? x + width : x
    const edge = dir === 1 ? r - 0.3 : l
    const from = dir > 0 ? front + 0.014 : 0
    w.patch(
      tile,
      c,
      0.84,
      side,
      bottom,
      from,
      0,
      0,
      -dir * (front + 0.014),
      0,
      skirt,
      0,
      edge,
      0,
      edge + 0.3,
      1,
    )
    w.side(
      glazed ? lining : finish.patched,
      glazed ? tint : housing,
      side,
      bottom + skirt,
      from,
      dir * (front + 0.014),
      band,
    )
    w.side(
      finish.patched,
      housing,
      side - dir * 0.072,
      bottom,
      dir > 0 ? 0 : front - 0.1,
      -dir * (front - 0.1),
      panelHeight,
    )
    box(
      w,
      mat.metal,
      rail,
      dir > 0 ? side - 0.072 : side,
      top - cap,
      front - 0.102,
      0.072,
      cap,
      front - 0.102,
      !glazed,
    )
  }
  if (last) {
    const ceiling = y + pitch - 0.105
    if (glazed) w.ledge(finish.limestone, housing, x, head, front, width, ceiling - head, front)
    w.ledge(
      finish.limestone,
      housing,
      x - 0.047,
      ceiling,
      front + 0.08,
      width + 0.094,
      0.18,
      front + 0.11,
      true,
    )
  }
  if (screen === 'open') {
    if (lod === 2) {
      const post = flat % 2 ? x + width - 0.05 : x + 0.02
      box(w, mat.metal, steel, post, top, front - 0.11, 0.028, pitch - 1.18, 0.028)
      if (key % 3 === 0) {
        // A narrow weathered flower trough, empty in December.
        box(
          w,
          finish.steel,
          0x986552,
          x + width * 0.25,
          top - 0.23,
          front + 0.21,
          0.91,
          0.18,
          0.19,
          true,
        )
        for (const dx of [0.08, 0.78])
          w.ledge(mat.metal, steel, x + width * 0.25 + dx, top - 0.24, front + 0.225, 0.029, 0.24, 0.24)
      }
    }
    return
  }
  stormWindows(w, lod, x, top, front, width, panelBlock.opening, screen, key)
  if (screen === 'half') {
    // The unscreened half retains a raised iron guard.
    const start = x + (key % 2 ? 0 : width * 0.52)
    const gap = width * 0.48
    box(w, mat.metal, rail, start, y + 1.018, front, gap, cap, 0.069, true)
    for (let i = 0; i < 6; i++)
      w.ledge(
        mat.metal,
        rail,
        start + ((gap - 0.026) * i) / 5,
        top,
        front,
        0.026,
        1.018 - panelBlock.sill,
        0.026,
      )
  }
  if (lod && flat < 4 && key % 7 === 0) {
    // Corrugated replacement covering fixed over part of the old rail.
    const inset = 0.11 + 0.12 * (key % 3)
    const sheet = width * (key % 2 ? 0.34 : 0.73)
    w.face(
      finish.fluted,
      key % 2 ? 0xb9ae9d : 0x9a8b77,
      x + inset,
      bottom + 0.034,
      front + 0.033,
      sheet,
      skirt - 0.04,
    )
    for (const dx of [0, sheet - 0.037])
      w.face(mat.metal, steel, x + inset + dx, bottom + 0.034, front + 0.036, 0.037, skirt - 0.04)
  }
  if (lod === 2 && key % 5 === 0) {
    // A cabinet in the corner, just visible through the glazing.
    const side = key % 2 ? x + 0.15 : x + width - 0.8
    box(w, finish.oak, 0xb2a599, side, y + 0.08, 0.64, 0.62, 1.76, 0.49)
    w.face(mat.metal, 0xbeb39b, side + 0.5, y + 1.12, 0.65, 0.04, 0.16)
  }
}

// Two paired stacks at the middle of the street face, individual stacks
// at the corners. On the courtyard each stack abuts a stair tower.
function apartments(w: Wall, lod: Tier, base: number, pitch: number, levels: number) {
  const { bays, balconies } = frontage(w.x, w.u, w.width)
  for (let level = 0; level < levels; level++) {
    const y = base + pitch * level
    for (const b of bays)
      windowBay(w, lod, b.left, b.width, y, pitch, level, b.flat, b.room, b.door, b.narrow)
    for (const b of balconies)
      balcony(w, lod, b.left, b.width, y, pitch, level, b.flat, level === levels - 1)
  }
}

// The basement follows the slope but all cellar lintels are on a common
// datum. Open the plaster around the old timber units to get real shadows.
function foundation(w: Wall, lod: Tier, min: number, base: number, grade: Grade) {
  const count = Math.round(w.width / 3.2)
  const span = w.width / count
  const top = base - panelBlock.slab
  const frame = top - 0.19
  const { balconies } = frontage(w.x, w.u, w.width)
  for (let j = 0; j < count; j++) {
    const x = j * span
    const centre = w.at(x + span / 2, 0)
    const foot = grade(centre.x, centre.z)
    const floor = Math.max(min, foot - 0.38)
    const wall = top - floor
    const c = [0xe8e5df, 0xe0dace, 0xd3cfc5, 0xf8f5f2][j % 4]
    // Broad occlusion under the projecting slabs survives diffuse light
    // and low settings without a separate ambient-occlusion texture.
    const cover =
      balconies.reduce(
        (sum, b) => sum + Math.max(0, Math.min(x + span, b.left + b.width) - Math.max(x, b.left)),
        0,
      ) / span
    const shade = 1 - cover * 0.42
    if (floor > min) w.face(finish.skirt, shadow, x, min, 0, span, floor - min)
    if (lod && j > 0) w.face(finish.limestone, white, x - 0.021, floor, 0.008, 0.042, wall)
    if (j % 4 === 1) {
      w.face(finish.skirt, c, x, floor, 0, span, wall, shade)
      if (lod && w.u < 0) w.face(mat.slats, steel, x + span * 0.42, frame - 0.36, 0.011, 0.49, 0.32)
      continue
    }
    const width = 1.19
    const left = x + (span - width) / 2
    const y = frame - 0.46
    // Cut the opening without interrupting the wall's UV coordinates.
    const patch = (a: number, b: number, r: number, t: number) =>
      w.face(
        finish.skirt,
        c,
        a,
        b,
        0,
        r - a,
        t - b,
        shade,
        (a - x) / span,
        (b - floor) / wall,
        (r - x) / span,
        (t - floor) / wall,
      )
    patch(x, floor, x + span, y)
    patch(x, frame, x + span, top)
    patch(x, y, left, frame)
    patch(left + width, y, x + span, frame)
    w.side(finish.skirt, housing, left, y, 0, 0.14, 0.46)
    w.side(finish.skirt, housing, left + width, y, -0.14, -0.14, 0.46)
    w.top(finish.skirt, housing, left, frame, -0.14, width, -0.14, 0.37)
    w.ledge(finish.moss, housing, left - 0.06, y - 0.068, 0.098, width + 0.12, 0.068, 0.25, true)
    w.face(finish.blocks, 0x434a4b, left, y, -0.14, width, 0.46)
    if (lod) {
      for (const dx of [0, width / 2 - 0.027, width - 0.054])
        w.ledge(finish.joinery, 0xa48d6e, left + dx, y, -0.094, 0.054, 0.46, 0.046)
      for (const h of [0.049, 0.38])
        w.ledge(finish.steel, 0x796257, left, y + h, 0.038, width, 0.03, 0.026)
      if (lod === 2 && w.u > 0)
        for (let k = 0; k < 11; k++)
          w.ledge(finish.steel, 0x825a4b, left + 0.052 + k * 0.107, y, 0.055, 0.019, 0.46, 0.031)
    }
  }
  w.ledge(finish.skirt, 0xe3ded3, 0, top, 0.045, w.width, panelBlock.slab, 0.082)
  // Low guards around the light wells explain the same collision footprint
  // under the higher cantilevers at the downhill end of the block.
  if (w.u < 0) return
  for (const { left, width } of balconies) {
    const mid = w.at(left + width / 2, projection)
    const railHeight = grade(mid.x, mid.z) + 0.59
    const oxide = 0x695046
    for (const dx of [0.04, width / 2 - 0.022, width - 0.084])
      w.ledge(finish.steel, oxide, left + dx, railHeight - 0.87, projection - 0.02, 0.044, 0.91, 0.054)
    w.ledge(finish.steel, oxide, left, railHeight, projection, width, 0.054, 0.079, true)
    if (lod) {
      w.ledge(
        finish.steel,
        oxide,
        left + 0.044,
        railHeight - 0.39,
        projection - 0.025,
        width - 0.088,
        0.028,
        0.033,
      )
      if (lod === 2)
        for (let j = 1; j < 16; j++) {
          if (j === 8) continue
          w.ledge(
            finish.steel,
            oxide,
            left + (width * j) / 16 - 0.009,
            railHeight - 0.366,
            projection - 0.031,
            0.018,
            0.368,
            0.021,
          )
        }
    }
    for (const dx of [0, width - 0.044])
      w.ledge(
        finish.steel,
        oxide,
        left + dx,
        railHeight,
        projection - 0.08,
        0.044,
        0.045,
        projection - 0.08,
        true,
      )
  }
}

function stairwell(
  w: Wall,
  lod: Tier,
  grade: Grade,
  base: number,
  min: number,
  roof: number,
  levels: number,
) {
  const west = w.x < -75
  // The screens cover the half-landings, starting at the entrance lintel.
  const start = entrance(w, lod, grade, min),
    top = roof + 1.03
  const extent = 3.64
  const chalk = 0xe7e6df
  const a = (w.width - extent) / 2
  const floor = (top - start) / levels
  // Deep slots reveal a second skin of wired glass behind the concrete
  // blades. The recess stays dark even in diffuse light on a snowy day.
  for (let i = 0; i < levels; i++) {
    const y = start + i * floor
    const band = 0.45,
      gap = floor - band
    w.face(finish.blocks, 0x494647, a, y, -0.4, extent, floor, 0.46)
    const shade = [0xf8f8f6, 0xe3e1dc, 0xdfdcd8, 0xffffff][(i + (west ? 2 : 0)) % 4]
    w.face(finish.limestone, shade, 0, y, 0, a, floor)
    w.face(finish.limestone, shade, a + extent, y, 0, a, floor, 1, 1, 0, 0, 1)
    w.side(finish.patched, shadow, a, y, 0, 0.42, floor)
    w.side(finish.patched, shadow, a + extent, y, -0.42, -0.42, floor)
    w.ledge(finish.limestone, shade, a, y, 0.017, extent, band, 0.42)
    if (i === 0) w.face(finish.moss, 0xb7b5af, 0, y, 0.023, w.width, 0.19)
    if (lod) w.face(finish.patched, 0xb7b6af, 0, y + 0.18, 0.026, w.width, 0.028)
    const slots = 9,
      stride = extent / slots
    for (let j = 0; j <= slots; j++) {
      const x = a + stride * j
      const left = Math.max(a, x - 0.113),
        right = Math.min(a + extent, x + 0.113)
      const u0 = (left - a) / extent,
        u1 = (right - a) / extent
      w.face(finish.limestone, shade, left, y + band, 0.017, right - left, gap, 1, u0, 0, u1, 1)
      for (const dir of [-1, 1])
        w.side(
          finish.patched,
          0x544e49,
          dir === 1 ? right : left,
          y + band,
          dir === 1 ? 0.017 : -0.403,
          dir * 0.42,
          gap,
          0.42,
        )
    }
    if (lod === 2 && i % 3 === 1) w.face(mat.lamp, 0x837452, a + 1.4, y + 0.98, -0.393, 0.82, 0.07)
  }
  for (const x of [0.062, w.width - 0.16]) {
    const at = w.at(x)
    const bottom = grade(at.x, at.z) + 0.13
    w.ledge(mat.metal, 0x716e67, x, bottom, 0.104, 0.079, top - bottom, 0.13)
    if (lod === 2)
      for (let y = base + 0.36; y < top; y += 2.79)
        w.ledge(mat.metal, steel, x - 0.009, y, 0.127, 0.116, 0.064, 0.15)
  }
  // Lift overrun, flashing, louvres and a light rooftop aerial.
  box(w, finish.limestone, chalk, 0.015, roof, -0.46, w.width - 0.03, top - roof, 1.09)
  w.ledge(mat.metal, 0x82796d, -0.08, top, 0.135, w.width + 0.16, 0.091, 1.8, true)
  box(w, finish.patched, enamel, 0.49, roof, -0.83, w.width - 0.98, 2.77, 4.27)
  if (lod)
    for (let j = 0; j < 2; j++)
      w.face(mat.slats, steel, 0.83 + j * (w.width - 2.31), roof + 1.63, -0.81, 0.65, 0.6)
  box(w, mat.metal, steel, 0.33, roof + 2.77, -0.68, w.width - 0.66, 0.14, 4.57, true)
  const mast = west ? 1.13 : w.width - 1.13
  box(w, mat.metal, steel, mast, roof + 2.86, -1.69, 0.046, west ? 3.12 : 2.43, 0.046)
  if (lod) {
    const h = roof + (west ? 5.64 : 5.0)
    for (let i = 0; i < 3; i++)
      box(
        w,
        mat.metal,
        steel,
        mast - 0.54 + i * 0.092,
        h - 0.173 * i,
        -1.63,
        1.08 - 0.184 * i,
        0.019,
        0.024,
      )
    box(w, finish.steel, white, w.width / 2 - 0.27, roof + 2.85, -3.15, 0.54, 0.51, 0.51)
    box(w, mat.metal, steel, w.width / 2 - 0.348, roof + 3.36, -3.08, 0.696, 0.05, 0.65, true)
  }
}

function endWall(w: Wall, lod: Tier, min: number, base: number, pitch: number, levels: number) {
  const bottom = w.neighbourRoof ?? min
  // The east end is split by the five-storey neighbour. Align its mortar
  // grid across both survey segments, keeping the shared wall closed.
  const cols = Math.round(w.width / 3.02)
  const step = w.width / cols
  // One continuous spray piece across the exposed west end. It replaces
  // the first course in the mesh, so there is no coplanar decal or seam.
  const mural = w.v > 0.96 && cols === 4 && bottom < base
  const paintBase = base - 1.8
  if (bottom < (mural ? paintBase : base))
    w.face(finish.skirt, housing, 0, bottom, 0, w.width, (mural ? paintBase : base) - bottom)
  for (let i = 0; i < levels; i++) {
    const y = base + i * pitch,
      sill = Math.max(bottom, y)
    if (sill >= y + pitch) continue
    for (let j = 0; j < cols; j++) {
      if (mural && !i) {
        const u = (j % 2) * 0.5
        w.face(
          finish.aerosol + Math.floor(j / 2),
          white,
          j * step,
          paintBase,
          0,
          step,
          pitch + 1.8,
          1,
          u,
          0,
          u + 0.5,
          1,
        )
        if (lod && j) w.face(finish.patched, enamel, j * step, base, 0.009, 0.039, pitch)
        continue
      }
      const tint = [white, 0xffeee6, 0xf3edeb, 0xeedcd9][(i + j * 3) % 4]
      const eroded = (i * 3 + j * 5) % 7 < (i >= levels - 3 ? 4 : 1)
      const reverse = (i + j) % 2 === 1
      w.face(
        eroded ? finish.erodedGable : finish.gable,
        tint,
        j * step,
        sill,
        0,
        step,
        y + pitch - sill,
        1,
        reverse ? 1 : 0,
        (sill - y) / pitch,
        reverse ? 0 : 1,
      )
      if (lod) w.face(finish.limestone, 0xddd4cb, j * step, sill, 0.009, 0.042, y + pitch - sill)
    }
    if (lod) w.face(finish.limestone, 0xd8cfc6, 0, y + pitch - 0.043, 0.012, w.width, 0.043)
  }
}

// 1978, 72 flats. Long axis runs approximately east–west. Use the measured
// wall segments and both original entry nodes, including the 1.2 m returns.
export function didlaukio27(
  walls: Wall[],
  grade: Grade,
  lod: Tier,
  base: number,
  min: number,
  roof: number,
  levels: number,
) {
  const pitch = panelBlock.pitch
  courtyard(walls[0], grade, lod)
  for (const w of walls) {
    if (w.entries.length) {
      stairwell(w, lod, grade, base, min, roof, levels)
      continue
    }
    if (w.width < 2) {
      // Short tower returns have the same finish as the piers. Keep
      // the aggregate at storey scale all the way up the exposed edge.
      const start = grade(w.x, w.z) - 0.08
      w.face(finish.skirt, housing, 0, min, 0, w.width, start - min)
      for (let y = start; y < roof + 1.03; y += pitch)
        w.face(
          y === start ? finish.limewash : finish.limestone,
          white,
          0,
          y,
          0,
          w.width,
          Math.min(pitch, roof + 1.03 - y),
        )
      continue
    }
    if (Math.abs(w.v) > 0.96) endWall(w, lod, min, base, pitch, levels)
    else {
      foundation(w, lod, min, base, grade)
      apartments(w, lod, base, pitch, levels)
    }
    w.face(finish.limestone, 0xded9ce, 0, roof - panelBlock.parapet, 0, w.width, panelBlock.parapet)
    w.ledge(mat.metal, steel, 0, roof - 0.035, 0.085, w.width, 0.095, 0.29, true)
  }
}
