import { stairs, flight, type StairCore } from '../shared/didlaukioStairs.ts'
import { vestibule } from '../shared/didlaukio27.ts'
import { Parts, finish as m, type Point3 } from './stairMesh.ts'
import { debris } from './stairDebris.ts'
import { cage, elevator, gallery, utilities, windowBay } from './stairFittings.ts'

const { west, east, rear, near, far, front, lift, split, pitch, slab } = stairs
const iron = 0x594637,
  white = 0xffffff
const baseTrim = 0x776a51
const half = pitch / 2

// Render a wall in its own frame with the glossy washable paint line
// following the stair pitch. A vertical joint separates precast sections.
function wall(p: Parts, a: number, b: number, y: number, end: number, paint: number, seed: number) {
  const count = Math.ceil((b - a) / 2.25)
  const h = 1.255
  for (let i = 0; i < count; i++) {
    const u = i / count,
      v = (i + 1) / count
    const l = a + (b - a) * u,
      r = a + (b - a) * v,
      f = y + (end - y) * u,
      g = y + (end - y) * v
    const tint = (i + seed) % 3 === 1 ? 0xf4eee1 : white
    const panel = (t: number, lo: number, hi: number, z: number, c: number, ao?: number[]) =>
      p.quad(t, c, [l, f + lo, z], [r, g + lo, z], [r, g + hi, z], [l, f + hi, z], undefined, ao)
    panel(paint + ((seed + i) % 2), 0, h, 0, tint, [0.44, 0.51, 1, 1])
    panel(seed % 3 === 0 ? m.chalk : m.plaster, h, pitch, 0, tint, [1, 1, 0.64, 0.62])
    panel(m.plaster, h - 0.017, h, 0.003, 0x928354)
    panel(m.concrete, 0.006, 0.075, 0.006, baseTrim)
    if (i > 0) {
      p.face(m.concrete, 0x938b78, l - 0.005, f + 0.07, 0.003, 0.009, pitch - 0.104)
      p.face(m.plaster, 0xcac0a6, l + 0.004, f + 0.07, 0.004, 0.006, pitch - 0.104)
    }
  }
}

function slabAt(p: Parts, a: number, b: number, l: number, r: number, y: number) {
  p.box(m.concrete, 0xa69c8d, (a + b) / 2, y - slab, (l + r) / 2, b - a, slab - 0.004, r - l)
  p.quad(m.flag, white, [a, y, r], [b, y, r], [b, y, l], [a, y, l], undefined, [0.7, 0.81, 0.9, 0.82])
  p.quad(
    m.plaster,
    0xe0dcd2,
    [a, y - slab - 0.002, l],
    [b, y - slab - 0.002, l],
    [b, y - slab - 0.002, r],
    [a, y - slab - 0.002, r],
  )
}

function stairFlight(p: Parts, c: StairCore, i: number) {
  const f = flight(c, i),
    sign = Math.sign(f.run),
    bottom = f.bottom - c.base,
    top = bottom + f.n * f.rise
  const w = f.end - f.x,
    reverse = sign === -1
  const coping = i === 0 && c.west ? m.pink : m.concrete
  const tread = (j: number) => f.d + j * f.run
  // Six strips form a shallow dish across a worn tread. The opposing
  // flight reverses both the riser normal and the direction of the nosing.
  for (let j = 0; j < f.n; j++) {
    const d = tread(j),
      z = tread(j + 1),
      y = bottom + j * f.rise
    const loss = (u: number) => (0.006 + 0.006 * Math.sin(52 * j + i) ** 2) * Math.sin(Math.PI * u) ** 2
    for (let k = 0; k < 6; k++) {
      const u = k / 6,
        v = (k + 1) / 6,
        a = f.x + w * u,
        b = f.x + w * v
      const ya = y + f.rise - loss(u),
        yb = y + f.rise - loss(v)
      // Six distinct painted risers occupy the entrance tile. Concrete
      // risers can instead take overlapping crops from the plain tile.
      const painted = coping === m.pink
      const top = painted ? 20 + (j % 6) * 80 : 6 + ((j * 73 + i * 31) % 247)
      const foot = top + (painted ? 72 : 251)
      const left = 6 + u * 500,
        right = 6 + v * 500
      const flip = (i + j) % 2 === 1
      const uv: [number, number, number, number] = [
        // Mirror the whole tread so all six strips still meet at their UV edges.
        flip ? 512 - left : left,
        reverse ? 506 : 6,
        flip ? 512 - right : right,
        reverse ? 6 : 506,
      ]
      const tint = (i + j) % 3 === 1 ? 0xe2dbcf : white
      const shade = [k ? 1 : 0.66, k < 5 ? 1 : 0.61, 0.72, 0.72]
      p.quad(
        m.tread,
        tint,
        [a, ya, Math.max(d, z)],
        [b, yb, Math.max(d, z)],
        [b, yb, Math.min(d, z)],
        [a, ya, Math.min(d, z)],
        uv,
        reverse ? shade : [shade[3], shade[2], shade[1], shade[0]],
      )
      const rise = (l: number, r: number, yl: number, yr: number) =>
        p.quad(
          coping,
          coping === m.pink ? white : 0xb8b8b2,
          [l, y - 0.012, d],
          [r, y - 0.012, d],
          [r, yr, d],
          [l, yl, d],
          [reverse ? left : right, top, reverse ? right : left, foot],
          [0.53, 0.53, 1, 1],
        )
      if (reverse) rise(a, b, ya, yb)
      else rise(b, a, yb, ya)
      // Faded bands survive at landings and on a few repaired flights.
      if (j === 0 || j === f.n - 1 || i % 6 === 4) {
        const edge = d + sign * 0.011
        p.quad(
          m.concrete,
          i % 6 === 4 ? 0xdbb664 : 0xe9e2cd,
          [a, ya + 0.002, edge + 0.009],
          [b, yb + 0.002, edge + 0.009],
          [b, yb + 0.002, edge - 0.009],
          [a, ya + 0.002, edge - 0.009],
          uv,
        )
      }
    }
    const inner = reverse ? f.x : f.end
    p.quad(
      m.plaster,
      0xd1c8b7,
      [inner, y - slab, d],
      [inner, y + f.rise - slab, z],
      [inner, y + f.rise, z],
      [inner, y + f.rise, d],
    )
  }
  const low = reverse ? top : bottom,
    high = reverse ? bottom : top
  p.quad(
    m.plaster,
    0xc1bcb2,
    [f.x, low - slab, near],
    [f.end, low - slab, near],
    [f.end, high - slab, far],
    [f.x, high - slab, far],
  )

  const x = reverse ? split + 0.048 : split - 0.048
  const rail = (j: number, h: number): Point3 => [x, bottom + f.rise * j + h, tread(j)]
  const color = i % 5 === 3 ? 0x774c3e : 0xdab69d
  for (let j = 0; j <= f.n * 2; j++) {
    const t = j / 2
    const start = f.rise * (Math.ceil(t) - t)
    p.rod(
      m.steel,
      j % 4 ? 0xccc6ae : iron,
      rail(t, start - 0.003),
      rail(t, 0.985),
      j % 4 ? 0.008 : 0.018,
      6,
    )
    if (j % 4 === 0) p.rod(m.steel, 0x986346, rail(t, -0.005), rail(t, 0.082), 0.033, 8, 0.024)
  }
  p.rod(m.steel, iron, rail(0, 0.941), rail(f.n, 0.941), 0.018)
  p.rod(m.steel, iron, rail(0, 0.219), rail(f.n, 0.219), 0.012)
  p.rod(m.rail, color, rail(0, 0.994), rail(f.n, 0.994), 0.037, 12)
  if (i < 2 * (stairs.floors - 1))
    p.rod(
      m.rail,
      color,
      rail(f.n, 0.994),
      [split + (reverse ? -0.048 : 0.048), top + 0.994, tread(f.n)],
      0.038,
      10,
    )
}

function lobby(p: Parts, c: StairCore) {
  const d = vestibule.inset,
    y = c.sill - c.base
  const l = -1.79,
    r = -0.75
  slabAt(p, l, r, d, near, y)
  p.frame(l, 0, Math.PI / 2)
  wall(p, -near, -d, y, y, c.west ? 4 : 6, 3)
  p.frame(r, 0, -Math.PI / 2)
  wall(p, d, near, y, y, c.west ? 4 : 6, 5)
  p.frame()
  // Close the masonry between the narrower exterior jambs and stair width.
  p.face(m.plaster, 0xddcfa8, west, y, near, l - west, half - y)
  p.face(m.plaster, 0xddcfa8, r, y, near, split - r, half - y)
  p.box(m.plaster, 0xbfb8a3, (r + l) / 2, y + 2.21, d - 0.014, r - l, half - y - 2.21, 0.041)
  // Below the first outgoing flight is the locked cellar. The sloping
  // soffit and the partly enclosed, low entry reproduce the narrow passage.
  p.face(m.plaster, 0xb99853, split, y, near, lift - split, half - y)
  // Close the wedge between opposite flights up to the underside of
  // the first return stair. Its height depends on the surveyed doorstep.
  p.frame(split, 0, Math.PI / 2)
  p.quad(
    c.west ? 4 : 6,
    white,
    [-far, -slab, 0],
    [-near, y - slab, 0],
    [-near, half - slab, 0],
    [-far, 0, 0],
  )
  p.frame(west, 0, Math.PI / 2)
  p.face(m.plaster, white, -far, y + 2.4, -0.02, far - near, 0.61)
  p.frame()
  p.box(m.plaster, 0xd7d1c5, (l + r) / 2, half - slab - 0.09, (near + d) / 2, r - l, 0.09, near - d)
  // Inner steel reveal and kick plate behind the weather door.
  for (const x of [l + 0.016, r - 0.016])
    p.box(m.steel, c.west ? 0x7d3928 : 0x597366, x, y, d + 0.043, 0.037, 2.19, 0.088)
  p.box(m.steel, 0x783520, (l + r) / 2, y + 2.151, d + 0.043, r - l, 0.06, 0.095)
  p.box(m.steel, 0x81796a, (l + r) / 2, y, d + 0.04, r - l, 0.022, 0.107)
  stairFlight(p, c, 0)
}

export function storey(c: StairCore, f: number) {
  const p = new Parts()
  const y = pitch * f,
    paint = c.west ? [4, 2, 0, 0, 2, 6, 2, 0, 2][f] : [6, 6, 2, 4, 0, 2, 6, 0, 6][f]
  const last = f === stairs.floors - 1
  if (!f) lobby(p, c)
  slabAt(p, west, east, far, rear, y)
  p.frame(0, rear, Math.PI)
  wall(p, -east, -west, y, y, paint, f)
  p.frame(west, 0, Math.PI / 2)
  wall(p, -rear, -far, y, y, paint, f + 1)
  wall(p, -far, -near, y, !f ? c.sill - c.base : y - half, paint, f + 2)
  p.frame(east, 0, -Math.PI / 2)
  wall(p, far, rear, y, y, paint, f + 2)
  p.frame(0, far)
  wall(p, lift, east, y, y, paint, f + 2)
  p.frame(lift, 0, -Math.PI / 2)
  wall(p, near, far, y + half, y, paint, f + 3)
  p.frame()
  // Glazed return landing at the front. The full-storey rear landing
  // carries the lift, four homes and a shallow precast beam above the doors.
  if (!last) {
    const landing = y + half
    slabAt(p, west, east, front, near, landing)
    p.frame(0, front)
    wall(p, west, east, landing, landing, paint, f + 1)
    p.frame(west, 0, Math.PI / 2)
    wall(p, -near, -front, landing, landing, paint, f + 2)
    p.frame(east, 0, -Math.PI / 2)
    wall(p, front, near, landing, landing, paint, f)
    p.frame(0, near, Math.PI)
    wall(p, -east, -lift, landing, landing, paint, f)
    p.frame()
    windowBay(p, c, f, landing)
    utilities(p, c, f, landing)
    stairFlight(p, c, 2 * f + 1)
    stairFlight(p, c, 2 * f + 2)
  } else {
    slabAt(p, west, east, front, rear, y + pitch)
    p.box(m.plaster, 0xd3cabe, (west + east) / 2, y + half, front, east - west, half, 0.08)
    p.box(m.plaster, 0xbaac97, east, y + half, (front + near) / 2, 0.06, half, near - front)
    p.box(m.plaster, 0xc9bdab, (east + lift) / 2, y + half, near, east - lift, half, 0.072)
    p.box(m.plaster, 0xbaac97, west, y + 1.35, 2.59, 0.06, 1.35, 3.8)
    // The top landing ends in a guard, with no phantom tenth flight.
    p.box(m.rail, white, 0.008, y + 0.963, far, 1.22, 0.069, 0.072)
    for (let k = 0; k < 9; k++) p.box(m.steel, iron, -0.596 + k * 0.149, y, far, 0.026, 0.966, 0.026)
  }
  p.box(m.plaster, 0xcecabf, 0.119, y + 2.353, 5.803, east - west, 0.203, 0.232)
  gallery(p, c, f, y)
  elevator(p, f, y)
  cage(p, y)
  debris(p, c, f)
  return p.geometry()
}
