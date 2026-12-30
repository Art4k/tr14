import { frontage, projection, stoop } from '../shared/didlaukio27.ts'
import type { Wall } from './baltBuildings.ts'
import { surface as mat } from './baltArchitectureAtlas.ts'
import { households } from './apartments.ts'
import { finish27 as finish } from './didlaukioMaterials.ts'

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
  const key = level * 37 + flat * 23 + room * 13
  const tile = finish.precast + ((key * 7 + (level >> 1)) % 4)
  const tint = door ? 0xaaa19c : [0xf8efdf, 0xe9e3db, 0xf0f0ea, 0xf4eee4, 0xe9e4dc][key % 5]
  const span = door ? width * 0.8 : narrow ? 1.38 : Math.min(2.27, width * 0.69)
  const bottom = door ? 0.12 : 0.8
  const h = door ? 2.16 : 1.55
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
  w.face(mat.window + (key % 4), white, x, sill, -depth, span, h)
  if (level < 6) w.emit(x + span / 2, sill + 0.78, span, false, 0, door ? 1.18 : 0)
  w.room = 0
  if (!door) {
    w.face(mat.snow, white, x - 0.045, sill - 0.044, 0.064, span + 0.09, 0.048)
    w.face(mat.metal, 0x928d82, x - 0.045, sill - 0.074, 0.06, span + 0.09, 0.03)
  }
  if (lod === 2) {
    const frame = key % 5 === 1 ? 0x9a8b7b : enamel
    for (const at of [x, x + span - 0.045])
      w.ledge(mat.metal, frame, at, sill, 0.038 - depth, 0.045, h, 0.042)
    for (const line of [sill, sill + h - 0.046])
      w.ledge(mat.metal, frame, x + 0.045, line, 0.036 - depth, span - 0.09, 0.046, 0.042)
    if (door) {
      const hinge = flat % 2 === 0 ? 0.31 : 0.69
      w.ledge(
        mat.metal,
        frame,
        x + span * hinge - 0.032,
        sill + 0.01,
        -depth + 0.06,
        0.064,
        h - 0.02,
        0.06,
      )
      w.face(finish.limestone, frame, x + 0.03, sill + 0.03, -depth + 0.041, span - 0.06, 0.58, 0.74)
    }
  }
}

// The metal storm enclosures were fitted independently, some up to a
// transom, some only halfway across a balcony. Leave open bays in every stack.
const screens = [
  '112011101',
  '001101210',
  '011201110',
  '101110010',
  '011210101',
  '101111021',
  '110101110',
  '012011010',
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
  const front = projection,
    lip = 0.16,
    top = y + 1.07
  const tile = finish.balcony + ((key + Math.floor(key / 9)) % 3)
  const c = [0xfff5ec, white, 0xe5dddd, 0xf2eeed, 0xe2d6d3][key % 5]
  const screen = screens[flat][level]
  const glazed = screen === '1',
    half = screen === '2'
  const frame = [0x44332f, 0x594740, 0x76513d, 0x393631, 0x765f52, 0xd4cdc0][key % 6]
  // An actual cantilever, including the underside seen from the pavement.
  w.ledge(finish.skirt, 0xe1dbd0, x, y - lip + 0.055, front, width, lip, front + 0.01)
  w.ledge(tile, c, x, y + 0.055, front + 0.014, width, 0.91, 0.111)
  w.patch(finish.patched, 0xbeb9b0, 0.7, x + width, y + 0.055, front - 0.097, -width, 0, 0, 0, 0.91, 0)
  for (const dir of [-1, 1]) {
    const side = dir === 1 ? x + width : x
    w.side(tile, c, side, y + 0.055, dir > 0 ? front - 0.1 : 0, dir * (front - 0.1), 0.91)
    w.side(
      finish.patched,
      housing,
      side - dir * 0.072,
      y + 0.055,
      dir > 0 ? 0 : front - 0.1,
      -dir * (front - 0.1),
      0.91,
    )
    w.top(mat.metal, rail, dir > 0 ? side - 0.072 : side, y + 0.965, front - 0.1, 0.072, front - 0.1)
  }
  if (last)
    w.ledge(
      finish.limestone,
      housing,
      x - 0.047,
      y + pitch - 0.105,
      front + 0.08,
      width + 0.094,
      0.18,
      front + 0.11,
      true,
    )
  if (lod) {
    box(w, mat.metal, rail, x - 0.015, top - 0.065, front + 0.043, width + 0.03, 0.065, 0.116, !glazed)
    for (const at of [x + 0.022, x + width - 0.079]) {
      box(w, mat.metal, rail, at, top - 0.068, front - 0.072, 0.057, 0.068, front - 0.075, !glazed)
    }
    for (let j = 0; j <= 4; j++)
      w.face(mat.metal, rail, x + ((width - 0.033) * j) / 4, y + 0.949, front + 0.026, 0.033, 0.067)
  }
  if (!glazed && !half) {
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
  const length = half ? width * 0.52 : width
  const start = x + (half && flat % 2 ? width - length : 0)
  const h = pitch - 1.176
  const pane = [0x657270, 0x41494b, 0x64594e, 0x839090, 0x585450][key % 5]
  w.face(finish.glazing, pane, start, top, front - 0.061, length, h)
  const bars = half ? 3 : 4 + (key % 3)
  for (let j = 0; j <= bars; j++) {
    const at = start + ((length - 0.053) * j) / bars
    if (lod) box(w, mat.metal, frame, at, top, front - 0.034, 0.053, h, 0.069)
    else w.face(mat.metal, frame, at, top, front - 0.034, 0.053, h)
  }
  for (const v of [0, h - 0.052, ...(key % 3 === 0 ? [h * 0.71] : [])])
    w.face(mat.metal, frame, start, top + v, front - 0.03, length, 0.052)
  if (lod) {
    for (const dir of [-1, 1]) {
      const side = dir > 0 ? start + length - 0.025 : start + 0.025
      w.side(finish.glazing, pane, side, top, dir > 0 ? front - 0.092 : 0, dir * (front - 0.092), h)
      if (lod === 2) box(w, mat.metal, frame, side - 0.021, top, 0.56, 0.042, h, 0.043)
    }
  }
  if (lod === 2 && key % 5 === 0)
    w.ledge(finish.steel, 0xf0f0ee, start + 0.21, top - 0.45, front + 0.036, 0.52, 0.27, 0.043)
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

// Inset basement grates, cracks and splashback at the foot of the plinth.
function foundation(w: Wall, lod: Tier, min: number, base: number) {
  const bays = Math.ceil(w.width / 3.6)
  const span = w.width / bays
  for (let j = 0; j < bays; j++) {
    const x = j * span
    w.face(finish.skirt, housing, x, min, 0, span, base - min)
    if (lod && span > 2.3) {
      const left = x + span / 2 - 0.64
      w.face(mat.railing, shadow, left, base - 0.51, 0.015, 1.28, 0.356)
      w.ledge(finish.moss, housing, left - 0.11, base - 0.156, 0.115, 1.5, 0.071, 0.135, true)
      if (lod === 2)
        for (let j = 0; j < 12; j++)
          w.ledge(mat.metal, 0x714935, left + j * 0.114, base - 0.513, 0.051, 0.021, 0.36, 0.033)
    }
  }
}

function grille(w: Wall, lod: Tier, x: number, y: number, width: number, h: number) {
  w.face(mat.window + 2, 0xbbcbc8, x, y, 0.024, width, h)
  w.ledge(finish.moss, housing, x - 0.07, y - 0.085, 0.21, width + 0.14, 0.085, 0.21, true)
  if (!lod) return
  for (let i = 0; i < 7; i++) {
    const left = x + 0.035 + ((width - 0.082) * i) / 6
    w.ledge(mat.metal, steel, left, y, 0.126, 0.017, h, 0.022)
    if (lod === 2 && i < 6) {
      const span = (width - 0.082) / 6
      for (const z of [0.24, h - 0.24]) {
        for (const dir of [-1, 1])
          w.patch(
            mat.metal,
            steel,
            1,
            left,
            y + z + dir * 0.13,
            0.13,
            span,
            -dir * 0.26,
            0,
            0,
            0.019,
            0,
          )
      }
    }
  }
  for (const v of [0, h * 0.48, h - 0.026])
    w.ledge(mat.metal, rail, x, y + v, 0.134, width, 0.024, 0.035)
}

function serviceBox(w: Wall, mid: number, y: number) {
  const x = mid + 1.05
  // The old blue notice cabinet and a tilted folded-steel rain hood.
  w.ledge(finish.notices, white, x, y + 0.79, 0.315, 0.54, 0.72, 0.32)
  w.patch(finish.steel, white, 1, x - 0.045, y + 1.53, 0.39, 0.63, 0, 0, 0, 0.33, -0.39)
  w.patch(finish.steel, white, 0.44, x - 0.045, y + 1.86, 0, 0.63, 0, 0, 0, -0.33, 0.39)
  w.face(finish.steel, housing, x - 0.045, y + 1.48, 0.39, 0.63, 0.05)
  for (const [u, v, width, h] of [
    [0.08, 0.06, 0.23, 0.16],
    [0.2, 0.32, 0.27, 0.34],
    [0.05, 0.44, 0.1, 0.15],
  ]) {
    w.face(mat.render, 0xeee9cf, x + u, y + 0.79 + v, 0.317, width, h)
    for (let j = 1; j <= 6; j++)
      w.face(
        mat.blank,
        steel,
        x + u + 0.02,
        y + 0.79 + v + (j * h) / 7,
        0.319,
        (width - 0.04) * (j === 4 ? 0.65 : 1),
        0.007,
      )
  }
  for (const dx of [0.04, 0.29])
    w.ledge(finish.steel, housing, x + dx, y - 0.67, 0.198, 0.05, 1.47, 0.055)
  // Round bulkhead light above the notice box.
  const sides = 16
  for (let i = 0; i < sides; i++) {
    const a = (i * Math.PI * 2) / sides,
      b = ((i + 1) * Math.PI * 2) / sides
    w.patch(
      mat.metal,
      steel,
      1,
      x - 0.19 + 0.15 * Math.cos(a),
      y + 1.83 + 0.15 * Math.sin(a),
      0.148,
      0.15 * (Math.cos(b) - Math.cos(a)),
      0.15 * (Math.sin(b) - Math.sin(a)),
      0,
      -0.035 * Math.cos(a),
      -0.035 * Math.sin(a),
      0,
    )
  }
  w.face(mat.lamp, enamel, x - 0.305, y + 1.715, 0.143, 0.23, 0.23)
}

// Cast-iron rainwater pipe. Successive sections share a circular rim.
function drain(w: Wall, x: number, base: number, top: number) {
  const rim = [
    [base, 0.36],
    [base + 0.07, 0.3],
    [base + 0.22, 0.119],
    [top, 0.119],
  ]
  const r = 0.059
  for (let i = 1; i < rim.length; i++) {
    const [y, d] = rim[i - 1],
      [next, depth] = rim[i]
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5,
        b = ((j + 1) * Math.PI) / 5
      w.patch(
        mat.metal,
        0x89887f,
        1,
        x + r * Math.sin(a),
        y,
        d + r * Math.cos(a),
        r * (Math.sin(b) - Math.sin(a)),
        0,
        r * (Math.cos(b) - Math.cos(a)),
        0,
        next - y,
        depth - d,
      )
    }
  }
  for (const y of [base + 0.46, top - 0.34])
    w.ledge(mat.metal, steel, x - 0.082, y, 0.194, 0.164, 0.043, 0.2)
}

function entrance(
  w: Wall,
  lod: Tier,
  grade: Grade,
  mid: number,
  min: number,
  crown: number,
  west: boolean,
) {
  const center = w.at(mid, stoop.nose)
  const bottom = grade(center.x, center.z)
  const step = stoop.step,
    sill = bottom + stoop.count * step
  const left = mid - 0.68,
    span = 1.36
  const head = sill + 2.1
  // Keep the doorway open through the front layer of concrete. Shade its
  // returns and recess the boards and lock behind the weather seal.
  for (const [x, width] of [
    [0, left],
    [left + span, w.width - left - span],
  ]) {
    w.face(finish.patched, white, x, min, 0, width, crown - min, 1, 0, 0, x === 0 ? 1 : 0.68, 1)
    w.face(finish.skirt, white, x, min, 0.018, width, sill - min)
    w.ledge(finish.moss, housing, x, sill - 0.072, 0.16, width, 0.069, 0.18, true)
    const gx = x + (x === 0 ? 0.26 : width - 1.27)
    grille(w, lod, gx, sill + 0.5, 1.01, 1.68)
  }
  w.face(finish.patched, housing, left, head, 0, span, crown - head)
  w.face(finish.skirt, housing, left, min, 0, span, sill - min)
  w.side(finish.patched, housing, left, sill, 0, 0.19, 2.1, 0.56)
  w.side(finish.patched, housing, left + span, sill, -0.19, -0.19, 2.1, 0.55)
  w.top(finish.moss, housing, left, head, -0.19, span, -0.19, 0.48)
  w.face(finish.oak, west ? 0xeedcd3 : 0xe9ddd5, left, sill, -0.19, span, 2.1)
  w.face(mat.metal, shadow, mid - 0.012, sill, -0.172, 0.024, 2.1)
  // The stoop follows the local grade. Each tread has a single exposed
  // riser and a worn nosing instead of four overlapping solid boxes.
  for (let i = 0; i < stoop.count; i++) {
    const d = stoop.nose - i * stoop.run,
      y = bottom + (i + 1) * step,
      depth = i === stoop.count - 1 ? d + 0.21 : stoop.run
    const x = mid - stoop.half - i * stoop.flare,
      width = (mid - x) * 2
    // Preserve the aggregate's scale on shallow treads and risers.
    const v = i * 0.104
    w.patch(finish.patched, 0xdedbd4, 1, x, y, d, width, 0, 0, 0, 0, -depth, 0, v, 1, v + depth / width)
    w.face(
      finish.skirt,
      housing,
      x,
      i ? y - step : bottom - 0.15,
      d,
      width,
      i ? step : step + 0.15,
      0.89,
      0,
      v,
      1,
      v + 0.09,
    )
    w.side(finish.moss, white, x, bottom - 0.16, d - depth, -depth, y - bottom + 0.16)
    w.side(finish.moss, white, x + width, bottom - 0.16, d, depth, y - bottom + 0.16)
    if (lod) {
      w.face(
        finish.moss,
        housing,
        x - 0.012,
        y - 0.05,
        d + 0.021,
        width + 0.024,
        0.051,
        0.93,
        0,
        v,
        1,
        v + 0.025,
      )
      w.top(finish.skirt, enamel, x - 0.012, y, d + 0.021, width + 0.024, 0.021)
      // Wind catches on the broken edges of a swept tread.
      for (const edge of [0, 1]) {
        const cuts = i === 3 ? 14 : 5
        for (let j = 0; j < cuts; j++) {
          const drift =
            0.07 + 0.042 * Math.cos(j * 2.7 + edge * 1.82 + i) + 0.038 * Math.sin(j + edge - i)
          w.top(
            mat.snow,
            white,
            edge ? x + width - drift : x,
            y + 0.014,
            d - (j * depth) / cuts,
            drift,
            depth / cuts,
          )
        }
      }
    }
  }
  const canopy = head + 0.12
  w.ledge(finish.moss, white, mid - 1.67, canopy, 1.48, 3.34, 0.164, 1.54, true)
  w.face(finish.moss, 0xcac6b1, mid - 1.67, canopy, 1.484, 3.34, 0.129, 0.89, 0, 0.48, 1, 0.53)
  w.ledge(mat.metal, steel, mid - 0.29, canopy - 0.095, 0.845, 0.58, 0.095, 0.14)
  w.face(mat.lamp, white, mid - 0.26, canopy - 0.073, 0.85, 0.52, 0.062)
  w.out.entrances.push({ ...w.at(mid, 0.9), y: canopy - 0.126, yaw: Math.atan2(w.v, -w.u) })
  if (!lod) return
  w.sign('27', mid - 0.926, sill + 1.56, 0.068, 0.298, 0.207)
  w.sign(west ? '1-36' : '37-72', mid, head + 0.008, 0.055, 0.47, 0.097)
  for (const x of [left - 0.055, left + span])
    w.ledge(mat.metal, shadow, x, sill, 0.025, 0.055, 2.12, 0.075)
  for (const x of [mid - 0.073, mid + 0.041]) {
    w.ledge(finish.steel, 0xd6c6a9, x, sill + 0.83, -0.085, 0.031, 0.296, 0.098)
  }
  w.ledge(mat.metal, 0x4b4945, mid + 0.702, sill + 1.05, 0.088, 0.14, 0.29, 0.09)
  if (lod === 2) {
    for (let i = 0; i < 12; i++)
      w.face(
        mat.metal,
        enamel,
        mid + 0.727 + (i % 3) * 0.032,
        sill + 1.076 + Math.floor(i / 3) * 0.036,
        0.093,
        0.018,
        0.022,
      )
    w.face(mat.lamp, 0xb6ddaa, mid + 0.73, sill + 1.265, 0.098, 0.085, 0.029)
    serviceBox(w, mid, sill)
    drain(w, mid - 1.32, sill + 0.084, canopy + 0.02)
    // Basement ventilation grilles below the protected ground floor windows.
    for (const at of [0.26, w.width - 1.27]) {
      w.face(mat.railing, shadow, at, sill - 0.459, 0.033, 1.01, 0.298)
      for (let j = 0; j <= 10; j++)
        w.ledge(mat.metal, 0x84472d, at + j * 0.099, sill - 0.46, 0.085, 0.021, 0.303, 0.031)
    }
    for (const dx of [-1.4, 1.4]) {
      w.ledge(finish.moss, 0xb0a89c, mid + dx - 0.075, canopy - 0.16, 0.73, 0.15, 0.16, 0.75)
    }
  }
  // Pipework follows the outer edges of the screen and avoids the doorway.
  w.ledge(mat.metal, 0xe8b435, 0, sill + 2.61, 0.148, w.width, 0.052, 0.064)
  for (let x = 0.17; x < w.width; x += 0.94)
    w.ledge(mat.metal, steel, x, sill + 2.58, 0.166, 0.032, 0.12, 0.166)
}

function stairwell(
  w: Wall,
  lod: Tier,
  grade: Grade,
  base: number,
  min: number,
  roof: number,
  pitch: number,
  levels: number,
) {
  const mid = w.entries[0],
    west = w.x < -75
  const start = base + pitch + 0.1,
    top = roof + 1.03
  entrance(w, lod, grade, mid, min, start, west)
  const extent = 3.72
  const chalk = 0xd6d5d3
  const a = (w.width - extent) / 2
  const floor = (top - start) / levels
  // Deep slots reveal a second skin of wired glass behind the concrete
  // blades. The recess stays dark even in diffuse light on a snowy day.
  for (let i = 0; i < levels; i++) {
    const y = start + i * floor
    const gap = floor - 0.6
    w.face(finish.blocks, 0x494647, a, y, -0.4, extent, floor, 0.46)
    w.face(finish.limestone, chalk, 0, y, 0, a, floor)
    w.face(finish.limestone, chalk, a + extent, y, 0, a, floor)
    w.side(finish.patched, shadow, a, y, 0, 0.42, floor)
    w.side(finish.patched, shadow, a + extent, y, -0.42, -0.42, floor)
    w.ledge(finish.limestone, chalk, a, y, 0.017, extent, 0.6, 0.42)
    const slots = 9,
      stride = extent / slots
    for (let j = 0; j <= slots; j++) {
      const x = a + stride * j
      const left = Math.max(a, x - 0.108),
        right = Math.min(a + extent, x + 0.108)
      w.face(finish.limestone, chalk, left, y + 0.6, 0.017, right - left, gap)
      for (const dir of [-1, 1])
        w.side(
          finish.patched,
          0x544e49,
          dir === 1 ? right : left,
          y + 0.6,
          dir === 1 ? 0.017 : -0.403,
          dir * 0.42,
          gap,
          0.42,
        )
    }
    if (lod === 2 && i % 3 === 0) w.face(mat.lamp, 0x837452, a + 1.4, y + 0.98, -0.393, 0.82, 0.07)
  }
  for (const x of [0.062, w.width - 0.16]) {
    w.ledge(mat.metal, 0x979994, x, base - 0.17, 0.104, 0.098, top - base + 0.2, 0.13)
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
  if (bottom < base) w.face(finish.skirt, housing, 0, bottom, 0, w.width, base - bottom)
  for (let i = 0; i < levels; i++) {
    const y = base + i * pitch,
      sill = Math.max(bottom, y)
    if (sill >= y + pitch) continue
    for (let j = 0; j < cols; j++) {
      const tint = [white, 0xffeee6, 0xf3edeb, 0xeedcd9][(i + j * 3) % 4]
      w.face(finish.gable, tint, j * step, sill, 0, step, y + pitch - sill, 1, 0, (sill - y) / pitch)
      if (lod) w.face(finish.limestone, 0xddd4cb, j * step, sill, 0.009, 0.059, y + pitch - sill)
    }
    if (lod) w.face(finish.limestone, 0xd8cfc6, 0, y + pitch - 0.057, 0.012, w.width, 0.057)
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
  const pitch = (roof - base - 0.26) / levels
  for (const w of walls) {
    if (w.entries.length) {
      stairwell(w, lod, grade, base, min, roof, pitch, levels)
      continue
    }
    if (w.width < 2) {
      w.face(finish.limestone, white, 0, min, 0, w.width, roof + 1.03 - min)
      continue
    }
    if (Math.abs(w.v) > 0.96) endWall(w, lod, min, base, pitch, levels)
    else {
      foundation(w, lod, min, base)
      apartments(w, lod, base, pitch, levels)
    }
    w.face(finish.limestone, 0xded9ce, 0, roof - 0.26, 0, w.width, 0.26)
    w.ledge(mat.metal, steel, 0, roof - 0.035, 0.085, w.width, 0.095, 0.29, true)
  }
}
