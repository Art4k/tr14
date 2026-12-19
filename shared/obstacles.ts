import { clamp, dist, heading, line, local, site, sites, world, type Point } from './route.ts'
// Everything solid beside the road. The city draws these same boxes, so what is seen is what is hit.
export type Kind =
  | 'building'
  | 'garage'
  | 'wall'
  | 'car'
  | 'tree'
  | 'pole'
  | 'fence'
  | 'bench'
  | 'rail'
  | 'kiosk'
  | 'column'
export type Style = '' | 'panel' | 'town' | 'wood' | 'tower' | 'picket' | 'spruce'
// Full width and depth in metres, rotated by yaw about the centre. h is the wall height of a
// building. roll is a stable random 0 to 1.
export type Box = Point & {
  yaw: number
  w: number
  d: number
  h: number
  kind: Kind
  style: Style
  side: number
  roll: number
}
export const curb = 5.8
const hash = (...n: number[]) => {
  let h = 1615
  for (const v of n) {
    h = Math.imul(h ^ v, 0x5bd1e995)
    h ^= h >>> 15
  }
  return (h >>> 0) / 4294967296
}
// Districts along the line: panel estates, the old town streets, timber Šnipiškės, then estates
// again beyond the river.
export const district = (s: number): Style =>
  s < 640 || s >= 1888 ? 'panel' : s < 1290 ? 'town' : 'wood'
// The river bed lies between these two distances. The deck of the bridge spans it.
export const river = [1792, 1888]
// Side streets. The crossings at two stops have no side street because the building is there.
export const crossing = (s: number) =>
  s > 0 && s % 160 === 96 && !sites.some((o) => o.s === s) && (s < river[0] || s >= river[1])
const forked = (s: number) => s > 640 && s < 1280
// Scenery must leave room for both lines near the fork, for side streets and for stop buildings.
function clear(o: Box, own: number) {
  const fixed = ['pole', 'bench', 'rail', 'car'].includes(o.kind)
  if (!fixed) {
    const first = Math.ceil((-o.z - 60) / 32) * 32
    for (const b of [0, 1])
      for (let s = first; s < -o.z + 60; s += 32)
        if (crossing(s) && touches({ x: line(s, b), z: -s, yaw: 0, w: 124, d: 11 }, o)) return false
    for (const b of [0, 1])
      for (let i = 0; i < sites.length; i++)
        if (touches({ ...site(i, b), w: 9, d: 13 }, o)) return false
  }
  for (const b of [0, 1])
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= Math.ceil(o.d); j++) {
        const p = world(o, (i / 2 - 0.5) * o.w, (j / Math.ceil(o.d) - 0.5) * o.d)
        if (o.kind === 'car' && (b === own || !forked(-p.z))) continue
        if (Math.abs(p.x - line(-p.z, b)) < curb + 0.4) return false
      }
  return true
}
const cache = new Map<string, Box[]>()
// One 64 m section of one line. Sections 10 to 19 exist for both lines.
export function obstacles(j: number, b: number) {
  const key = j + ':' + b
  const known = cache.get(key)
  if (known) return known
  const out: Box[] = []
  // The second line gives way to what already stands along the first.
  const others = b ? [j - 1, j, j + 1].flatMap((i) => obstacles(i, 0)) : []
  const put = (
    kind: Kind,
    x: number,
    z: number,
    yaw: number,
    w: number,
    d: number,
    side = 1,
    roll = 0,
    style: Style = '',
    h = 0,
  ) => {
    const o = { kind, x, z, yaw, w, d, h, side, roll, style }
    const loose = !['pole', 'bench', 'rail', 'car'].includes(kind)
    if (clear(o, b) && !(loose && [...out, ...others].some((q) => touches(o, q)))) out.push(o)
  }
  for (const s of [j * 64, j * 64 + 32]) {
    const x = line(s, b),
      z = -s,
      yaw = heading(s, b),
      index = s / 32,
      zone = district(s)
    const bridge = s >= river[0] && s < river[1]
    const beside = (
      kind: Kind,
      dx: number,
      dz: number,
      w: number,
      d: number,
      roll = 0,
      style: Style = '',
      h = 0,
    ) => {
      const p = world({ x, z, yaw }, dx, dz)
      put(kind, p.x, p.z, yaw, w, d, Math.sign(dx), roll, style, h)
    }
    for (const d of [-1, 1]) {
      const r = (n: number) => hash(s, d, b, n)
      // Stops and side streets have their opening in line with the span, so the pole stands past it.
      const past = crossing(s) || (d > 0 && sites.some((o) => o.s === s)) ? 5.8 : 0
      put('pole', line(s + past, b) + 7 * d, z - past, 0, 0.26, 0.26, d)
      const tree = (dx: number, dz: number, style: Style = '') =>
        put('tree', x + d * dx, z - dz, 0, 0.32, 0.32, d, r(20 + dz), style)
      if (bridge) {
        beside('rail', 7.64 * d, -15, 0.2, 32)
        // Stone plinths and short wings keep people off the banks.
        if (s === river[0]) beside('rail', 8.7 * d, 1, 1.7, 1.7)
        if (s === river[1] - 32) beside('rail', 8.7 * d, -31, 1.7, 1.7)
        if (s === river[0]) beside('rail', 12.9 * d, 1, 10.4, 0.2)
        if (s === river[1] - 32) beside('rail', 12.9 * d, -31, 10.4, 0.2)
      } else if (s > 55 && s < 2300) {
        if (zone === 'town') {
          if (s < 1280) beside('building', 22.6 * d, 0, 12, 26, r(1), 'town', 13 + r(0) * 3.4)
          if (s % 64 === 32) beside('column', 8.7 * d, 8, 1.3, 1.3)
          tree(10.4 + r(2) * 2, 9 + r(3) * 3)
        } else if (zone === 'wood') {
          for (const [n, dz] of [
            [4, -8],
            [6, 8],
          ]) {
            beside('building', (17.4 + r(n) * 3) * d, dz, 7.4 + r(n + 1), 9, r(n + 2), 'wood', 3.1)
            beside('fence', 12.1 * d, dz + 2.9, 0.1, 10, 0, 'picket')
          }
          if (s % 64 === 32 && s < 1770)
            beside('building', 50 * d, 4, 21, 21, r(1), 'tower', 44 + r(0) * 34)
          tree(10.3 + r(2), 0.5 + r(3))
          tree(27 + r(17) * 5, -3, 'spruce')
          tree(26 + r(18) * 7, 13, 'spruce')
        } else {
          if (s % 64 === 32)
            beside('building', 30 * d, 0, 12 + r(0) * 3, 31, r(1), 'panel', r(1) < 0.5 ? 17 : 26)
          else if (s !== river[1]) beside('building', 62 * d, 6, 13, 40, r(1), 'panel', 26)
          tree(10 + r(2) * 6, 9)
          tree(15 + r(3) * 3, 15, r(19) < 0.6 ? 'spruce' : '')
          tree(19 + r(4) * 8, 21, 'spruce')
          // Residents' cars along the yard lane.
          if (s % 64 === 32 && !crossing(s))
            for (const [n, dz] of [
              [13, -11],
              [14, -4],
              [15, 9],
            ])
              if (r(n) < 0.6) beside('car', 20.2 * d, dz, 1.9, 4.6, r(n + 3))
        }
        if (crossing(s)) {
          if (r(5) < 0.6) beside('kiosk', 11.8 * d, 9, 2.5, 3.2)
          // Parked along the side street.
          for (const [n, at] of [
            [7, 15],
            [8, 22],
            [9, 34],
          ])
            if (r(n) < 0.7) put('car', x + at * d, z + 2.9 * d, Math.PI / 2, 1.9, 4.6, d, r(n + 3))
        }
      } else if (s < 55) {
        put('building', x + d * 38, z, 0, 12 + r(0) * 3, 31, d, r(1), 'panel', r(1) < 0.5 ? 17 : 26)
        tree(17, 5)
        if (s >= 0) {
          tree(11.4, 15)
          put('fence', x + d * 9, z - 17.5, 0, 0.08, 21.1, d)
        }
      }
    }
    if (bridge || s < 0) continue
    if (index % 3 === 2 && zone === 'panel') beside('wall', -11.22, -11.1, 0.36, 25.6)
    if (s > 0 && s % 128 === 0 && zone === 'panel') beside('garage', -15, 6.88, 7, 17.2)
    if (index % 3 === 1 || s === 0 || (zone === 'town' && index % 2)) {
      // Parked along the kerb. Keep the passenger side free around stops.
      const at = s === 0 ? -7 : s + 13,
        a = heading(at, b)
      const stop = s === 0 || sites.some((o) => Math.abs(o.s - at) < 40)
      const side = stop || hash(s, b, 4) > 0.5 ? -1 : 1
      // Skip the steep bends where a parked car would narrow the lane too far.
      if (Math.cos(a) > 0.86)
        put(
          'car',
          line(at, b) + side * (curb - 1.06 / Math.cos(a)),
          -at,
          a,
          1.9,
          4.6,
          side,
          hash(s, b, 5),
        )
    }
  }
  for (const [i, o] of sites.entries())
    if (i && Math.floor(o.s / 64) === j) put('bench', line(o.s, b) + 7.38, 7 - o.s, 0, 0.6, 3.7)
  cache.set(key, out)
  return out
}
export function near(s: number) {
  const j = Math.floor(s / 64),
    out: Box[] = []
  for (let i = j - 1; i <= j + 1; i++) {
    out.push(...obstacles(i, 0))
    if (i >= 10 && i < 20) out.push(...obstacles(i, 1))
  }
  return out
}
const reach = 0.28
// Poles and trunks are round, everything else is a rectangle.
const round = (o: Box) => ['pole', 'tree', 'column'].includes(o.kind)
const inside = (o: Box, q: Point) =>
  round(o)
    ? Math.hypot(q.x, q.z) < o.w / 2 + reach
    : Math.abs(q.x) < o.w / 2 + reach && Math.abs(q.z) < o.d / 2 + reach
export const blocked = (list: Box[], p: Point) => list.some((o) => inside(o, local(o, p)))
// Slide a step along the face it runs into, in the frame of the obstacle.
export function slide(list: Box[], from: Point, to: Point) {
  for (const o of list) {
    if (Math.abs(o.x - to.x) + Math.abs(o.z - to.z) > o.w + o.d + 2) continue
    const q = local(o, to)
    if (!inside(o, q)) continue
    const old = local(o, from)
    if (round(o)) {
      const out = (o.w / 2 + reach + 0.001) / (Math.hypot(q.x, q.z) || 1)
      q.x *= out
      q.z *= out
    } else if (Math.abs(old.x) >= o.w / 2 + reach) q.x = Math.sign(old.x) * (o.w / 2 + reach + 0.001)
    else q.z = Math.sign(old.z) * (o.d / 2 + reach + 0.001)
    to = world(o, q.x, q.z)
  }
  return to
}
// Separating axes for two rotated rectangles.
export function touches(a: Pick<Box, 'x' | 'z' | 'yaw' | 'w' | 'd'>, o: Box) {
  if (dist(a, o) > (Math.hypot(a.w, a.d) + Math.hypot(o.w, o.d)) / 2) return false
  const c = Math.abs(Math.cos(a.yaw - o.yaw)),
    s = Math.abs(Math.sin(a.yaw - o.yaw))
  const p = local(a, o),
    q = local(o, a)
  return (
    Math.abs(p.x) < (a.w + o.w * c + o.d * s) / 2 &&
    Math.abs(p.z) < (a.d + o.d * c + o.w * s) / 2 &&
    Math.abs(q.x) < (o.w + a.w * c + a.d * s) / 2 &&
    Math.abs(q.z) < (o.d + a.d * c + a.w * s) / 2
  )
}
// Standing room in the bus, in body coordinates: the aisle, the front platform and the space
// beside the driver. The partition behind the driver stays closed.
const rooms = [
  [-0.45, 0.456, -3.647, 4.739],
  [0.37, 0.88, -4.8, -3.35],
  [-0.12, 0.88, -4.8, -4.12],
]
export function aboard(p: Point) {
  let best = p,
    far = Infinity
  for (const [l, r, f, b] of rooms) {
    const q = { x: clamp(p.x, l, r), z: clamp(p.z, f, b) }
    const d = dist(p, q)
    if (d < far) {
      far = d
      best = q
    }
  }
  return best
}
