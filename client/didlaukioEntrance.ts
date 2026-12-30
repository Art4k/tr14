import type { Wall } from './baltBuildings.ts'
import { surface as mat } from './baltArchitectureAtlas.ts'
import { finish27 as finish } from './didlaukioMaterials.ts'
import { porch, vestibule } from '../shared/didlaukio27.ts'

const white = 0xffffff,
  shade = 0xb4b3ad,
  iron = 0x574b45
const { left, pier, main, right, inset, leaf, height, run, step, landing, platform, handrail, hall } =
  vestibule
const back = -inset
type Tier = 0 | 1 | 2

// An open right leaf in the west tower reveals a short return flight.
// The playable part of the lobby ends at its bottom riser.
function lobby(w: Wall, centre: number, y: number) {
  const d = back - hall,
    tread = 0.28,
    rise = 0.164,
    count = 7
  const depth = hall + tread * count
  const hinge = centre + leaf
  w.top(finish.skirt, 0x948f88, centre, y, back, leaf, hall, 0.54)
  w.top(finish.limestone, shade, centre, y + height, back - depth, leaf, -depth, 0.3)
  for (const [x, dir] of [
    [centre, 1],
    [hinge, -1],
  ]) {
    const edge = dir === 1 ? back : back - depth
    w.side(finish.patched, 0x776b5b, x, y, edge, dir * depth, 1.26, 0.48)
    w.side(finish.limestone, shade, x, y + 1.26, edge, dir * depth, height - 1.26, 0.42)
  }
  for (let i = 0; i < count; i++) {
    const at = d - i * tread,
      h = y + i * rise,
      falloff = 0.66 - i * 0.067
    w.face(finish.patched, 0x97928c, centre, h, at, leaf, rise, falloff)
    w.top(finish.skirt, shade, centre, h + rise, at, leaf, tread, falloff)
    w.face(mat.metal, 0xbab5a4, centre, h + rise - 0.017, at + 0.006, leaf, 0.017, falloff)
  }
  w.face(
    finish.patched,
    0x3e3734,
    centre,
    y + count * rise,
    back - depth,
    leaf,
    height - count * rise,
    0.21,
  )
  // Door thickness and the two painted steel faces at 90 degrees.
  w.side(finish.burgundy, white, hinge - 0.045, y, back, -leaf, height)
  w.side(finish.burgundy, shade, hinge, y, back + leaf, leaf, height)
  w.face(finish.steel, 0x895547, hinge - 0.045, y, back + leaf, 0.045, height)
  w.ledge(mat.metal, iron, hinge - 0.12, y + 0.91, back + leaf - 0.108, 0.08, 0.21, 0.03)
}

function doors(w: Wall, lod: Tier, mid: number, sill: number, west: boolean) {
  const trash = mid + (left + pier) / 2,
    centre = mid + (main + right) / 2
  const tile = west ? finish.burgundy : finish.verdigris
  // Smaller independent refuse-room door to the left of the partition.
  const width = 0.96,
    low = sill + 0.035
  for (const [x, span] of [
    [trash - width / 2, width],
    [centre - leaf, leaf * 2],
  ]) {
    for (const edge of [x - 0.046, x + span])
      w.ledge(mat.metal, iron, edge, sill, back + 0.032, 0.046, height, 0.065)
    w.ledge(mat.metal, iron, x - 0.046, sill + height, back + 0.032, span + 0.092, 0.046, 0.065)
    w.ledge(finish.steel, shade, x, sill - 0.008, back + 0.061, span, 0.042, 0.087)
  }
  w.face(
    west ? finish.burgundy : finish.steel,
    west ? 0xad9180 : 0xfffdfb,
    trash - width / 2,
    low,
    back,
    width,
    height - 0.035,
    0.72,
  )
  if (west)
    for (let j = 1; j < 15; j++)
      w.face(
        mat.metal,
        0x492f2b,
        trash - width / 2 + (j * width) / 15,
        low,
        back + 0.006,
        0.012,
        height - 0.035,
      )
  w.face(tile, white, centre - leaf, sill, back, leaf, height, 0.81)
  if (west) lobby(w, centre, sill)
  else {
    w.face(tile, 0xf5f8f6, centre, sill, back, leaf, height, 0.81, 0.81, 0, 0.11, 0.935)
    w.ledge(mat.metal, 0x3f4540, centre - 0.016, sill, back + 0.024, 0.032, height, 0.031)
  }
  if (!lod) return
  const latch = trash - width / 2 + 0.12
  w.ledge(mat.metal, iron, latch, sill + 0.94, back + 0.051, 0.14, 0.052, 0.061)
  w.ledge(finish.steel, 0xffd18c, latch + 0.014, sill + 0.866, back + 0.077, 0.061, 0.076, 0.047)
  for (const x of [trash + width / 2 - 0.022, centre - leaf - 0.012, centre + leaf - 0.012])
    for (const y of [sill + 0.24, sill + 1.85])
      w.ledge(finish.steel, 0xe3c7b5, x, y, back + 0.04, 0.035, 0.125, 0.049)
  const lock = centre - 0.127
  w.ledge(mat.metal, 0x79695d, lock - 0.045, sill + 1.03, back + 0.027, 0.09, 0.24, 0.03)
  for (const y of [0.98, 1.16])
    w.ledge(mat.metal, iron, lock - 0.013, sill + y, back + 0.112, 0.032, 0.026, 0.12)
  w.ledge(finish.steel, 0xddd4c6, lock - 0.013, sill + 0.969, back + 0.126, 0.032, 0.22, 0.032)
  if (!west) {
    w.ledge(mat.metal, iron, centre + 0.163, sill + 1.04, back + 0.112, 0.032, 0.203, 0.124)
    w.face(mat.blank, 0xd1bb93, centre + 0.42, sill + 1.927, back + 0.017, 0.18, 0.075)
  }
  // Old enamel plate, small paper warning and torn adhesive residue.
  w.sign(west ? '1-36' : '37-72', centre - 0.57, sill + 2.01, back + 0.019, 0.29, 0.065)
  const note = centre - 0.254
  w.face(mat.blank, 0xe5ddd0, note, sill + 1.74, back + 0.019, 0.166, 0.22)
  for (let j = 0; j < 5; j++)
    w.face(
      mat.blank,
      j === 4 ? 0x9b2b1f : 0x40372c,
      note + 0.021,
      sill + 1.78 + j * 0.031,
      back + 0.024,
      0.12,
      0.012,
    )
  for (let j = 0; j < 9; j++)
    w.face(
      finish.joinery,
      shade,
      note + 0.084 * Math.sin(j * 51),
      sill + 1.42 + j * 0.031,
      back + 0.014,
      0.016 + 0.007 * (j % 4),
      0.018,
    )
}

function stairs(w: Wall, lod: Tier, mid: number, entry: ReturnType<typeof porch>) {
  const { sill, bottom, nose, count, west } = entry
  const x = mid + main,
    width = right - main
  // The left platform reaches further out than the landing. The main
  // treads end at the wall line and continue inside as a single slab.
  w.ledge(
    finish.patched,
    shade,
    mid + left,
    bottom - 0.24,
    platform,
    main - left,
    sill - bottom + 0.17,
    platform,
  )
  w.ledge(
    finish.moss,
    white,
    mid + left,
    sill - 0.07,
    platform + 0.026,
    main - left,
    0.07,
    platform + 0.026,
  )
  for (let i = 0; i < count; i++) {
    const d = nose - i * run,
      y = bottom + (i + 1) * step,
      depth = i === count - 1 ? landing : run
    const v = i * 0.122,
      low = i ? y - step : bottom - 0.18
    w.patch(finish.patched, shade, 1, x, y, d, width, 0, 0, 0, 0, -depth, 0, v, 1, v + depth / width)
    w.face(finish.skirt, shade, x, low, d, width, y - low, 0.93, 0, 0.58 + v, 1, 0.63 + v)
    for (const dir of [-1, 1])
      w.side(
        finish.moss,
        shade,
        dir === 1 ? x + width : x,
        bottom - 0.18,
        dir === 1 ? d : d - depth,
        dir * depth,
        y - bottom + 0.18,
      )
    if (!lod) continue
    // Broken nosings interrupt the pale edge at different spots per tread.
    const chip = 0.21 + 0.48 * ((i + 2) % 4)
    for (const [at, size] of [
      [x, chip],
      [x + chip + 0.083, width - chip - 0.083],
    ]) {
      w.face(finish.moss, white, at, y - 0.048, d + 0.02, size, 0.048, 1, 0, v, 1, v + 0.049)
      w.top(finish.skirt, white, at, y, d + 0.02, size, 0.02)
    }
    for (const dir of [-1, 1])
      for (let j = 0; j < 6; j++) {
        const drift = 0.063 + 0.041 * Math.sin(j * 2.7 + dir * 1.82 + i) + 0.018 * Math.cos(j - i)
        w.top(
          mat.snow,
          white,
          dir === 1 ? x + width - drift : x,
          y + 0.009,
          d - (j * depth) / 6,
          drift,
          depth / 6,
        )
      }
  }
  if (!west) {
    const at = mid + handrail
    for (const d of [0.1, landing - 0.06, nose - 0.061]) {
      const y = d > landing ? bottom + step : sill
      w.ledge(finish.steel, 0xe19a7b, at - 0.018, y, d, 0.036, 0.925, 0.037)
    }
    w.ledge(
      finish.steel,
      0xd5a588,
      at - 0.022,
      sill + 0.88,
      landing - 0.06,
      0.044,
      0.046,
      landing,
      true,
    )
    w.slopeRail(at, landing - 0.06, sill + 0.876, nose - landing, step * (count - 1))
  }
}

export function entrance(w: Wall, lod: Tier, grade: (x: number, z: number) => number, min: number) {
  const mid = w.entries[0],
    at = w.at(mid)
  const entry = porch(at.x, at.z, grade)
  const { west, sill } = entry,
    head = sill + 2.36
  const foot = grade(at.x, at.z) - 0.07
  // Outer piers and the full-depth dividing wall enclose two individual
  // bays under a common soffit. No front face spans the openings.
  for (const [x, end] of [
    [0, mid + left],
    [mid + right, w.width],
  ]) {
    w.face(finish.limewash, white, x, foot, 0, end - x, head - foot, 1, x ? 1 : 0, 0, x ? 0 : 1, 1)
    w.face(finish.skirt, shade, x, min, 0, end - x, foot - min)
  }
  w.face(finish.limewash, white, mid + pier, sill, 0, main - pier, head - sill)
  w.face(finish.skirt, shade, mid + left, min, 0, right - left, sill - min)
  for (const [a, b, span] of [
    [left, pier, 0.96],
    [main, right, 2 * leaf],
  ]) {
    const x = mid + a,
      width = b - a,
      trim = (width - span) / 2
    w.side(finish.limewash, white, x, sill, 0, inset, head - sill, 0.57)
    w.side(finish.limewash, white, x + width, sill, back, -inset, head - sill, 0.52)
    w.top(finish.patched, shade, x, sill, 0, width, inset, 0.81)
    w.top(finish.limestone, shade, x, head, back, width, -inset, 0.65)
    for (const edge of [x, x + width - trim])
      w.face(finish.limewash, shade, edge, sill, back, trim, height, 0.73)
    w.face(finish.limestone, shade, x, sill + height, back, width, head - sill - height, 0.67)
  }
  doors(w, lod, mid, sill, west)
  stairs(w, lod, mid, entry)
  const centre = mid + (main + right) / 2
  w.ledge(finish.moss, white, 0, head, 0.09, w.width, 0.148, 0.38)
  w.ledge(mat.metal, 0x85847b, -0.025, head + 0.148, 0.122, w.width + 0.05, 0.042, 0.36, true)
  w.ledge(mat.metal, iron, centre - 0.164, head - 0.064, -0.39, 0.328, 0.064, 0.215)
  w.face(mat.lamp, white, centre - 0.128, head - 0.061, -0.384, 0.256, 0.042)
  w.top(mat.lamp, white, centre - 0.128, head - 0.071, -0.59, 0.256, -0.17)
  w.out.entrances.push({ ...w.at(centre, -0.46), y: head - 0.14, yaw: Math.atan2(w.v, -w.u) })
  // The district's narrow entrance optic points out at the treads.
  // Model diffuse spill off the white soffit inside the recess as well.
  w.out.emitters.push({
    ...w.at(centre, -0.4),
    y: head - 0.19,
    color: west ? 0xffd5a5 : 0xffe6c6,
    intensity: 22,
    distance: 2.85,
    priority: 0,
  })
  if (lod) {
    w.top(mat.metal, 0x453531, centre - 0.42, sill + 0.007, -0.18, 0.84, 0.49)
    for (let i = 0; i < 16; i++)
      w.top(finish.steel, 0xc0ad9a, centre - 0.4 + i * 0.052, sill + 0.011, -0.19, 0.014, 0.47)
    w.sign('27', mid + right + 0.37, sill + 1.65, 0.012, 0.145, 0.119)
  }
  return head + 0.19
}
