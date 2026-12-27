import type { Model } from './fleet.ts'
import { mail } from './expedition.ts'
import { clamp, dist, heading, line, local, site, sites, world, type Point } from './route.ts'
// Everything solid beside the road. The city draws these same boxes, so what is seen is what is hit.
type Kind =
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
type Style =
  | ''
  | 'panel'
  | 'town'
  | 'wood'
  | 'tower'
  | 'picket'
  | 'spruce'
  | 'birch'
  | 'spauda'
  | 'kebabai'
  | 'dumpster'
  | 'utility'
  | 'metal'
  | 'swing'
  | 'climber'
  | 'sandbox'
  | 'carpet'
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
// Narrow two-lane winter residential road (6.4 m curb-to-curb, ~2x narrower than the old 12.5 m strip)
export const curb = 3.2
const hash = (...n: number[]) => {
  let h = 1615
  for (const v of n) {
    h = Math.imul(h ^ v, 0x5bd1e995)
    h ^= h >>> 15
  }
  return (h >>> 0) / 4294967296
}
// Districts along the line: panel microdistricts (Antakalnis & Žirmūnai), Kalvarijų g.,
// Šnipiškės, then dense panel microdistricts again beyond the river toward Saulėtekis.
export const district = (s: number): Style =>
  s < 640 || s >= 1888 ? 'panel' : s < 1290 ? 'town' : 'wood'
// The river bed lies between these two distances. The deck of the bridge spans it.
export const river = [1792, 1888]
// Side streets. The crossings at two stops have no side street because the building is there.
export const crossing = (s: number) =>
  s > 0 && s % 160 === 96 && !sites.some((o) => o.s === s) && (s < river[0] || s >= river[1])
const forked = (s: number) => s > 640 && s < 1280
// Scenery must leave room for both lines near the fork, for side streets, for stop buildings,
// and for the depot apron / player spawn / menu camera sightline.
function clear(o: Box, own: number) {
  const fixed = ['pole', 'bench', 'rail', 'car'].includes(o.kind)
  // Keep depot spawn, kit, bus, rear collector drums & menu camera (-6.64, -12.4) completely unobstructed.
  if (
    o.kind !== 'pole' &&
    o.z > -16 &&
    o.z < 14 &&
    Math.abs(o.x) < 10.5 &&
    touches({ x: 0, z: -1, yaw: 0, w: 19, d: 28 }, o)
  ) {
    return false
  }
  if (!fixed) {
    const first = Math.ceil((-o.z - 60) / 32) * 32
    for (const b of [0, 1])
      for (let s = first; s < -o.z + 60; s += 32)
        if (crossing(s) && touches({ x: line(s, b), z: -s, yaw: 0, w: 124, d: 11 }, o)) return false
    for (const b of [0, 1])
      for (let i = 0; i < sites.length; i++)
        if (touches({ ...site(i, b), w: 9.5, d: 13.5 }, o)) return false
  }
  for (const b of [0, 1])
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= Math.ceil(o.d); j++) {
        const p = world(o, (i / 2 - 0.5) * o.w, (j / Math.ceil(o.d) - 0.5) * o.d)
        if (o.kind === 'car' && (b === own || !forked(-p.z))) continue
        if (Math.abs(p.x - line(-p.z, b)) < curb + 0.45) return false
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
    const loose = !['pole', 'bench', 'rail'].includes(kind)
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
      turn = 0,
    ) => {
      const p = world({ x, z, yaw }, dx, dz)
      put(kind, p.x, p.z, yaw + turn, w, d, Math.sign(dx) || 1, roll, style, h)
    }
    if (!bridge && s > 0 && s % 128 === 0 && zone === 'panel') beside('garage', -15.0, 6.88, 7.0, 17.2)
    for (const d of [-1, 1]) {
      const r = (n: number) => hash(s, d, b, n)
      // Stops and side streets have their opening in line with the span, so the pole stands past it.
      const past = crossing(s) || (d > 0 && sites.some((o) => o.s === s)) ? 5.8 : 0
      put('pole', line(s + past, b) + 6.45 * d, z - past, 0, 0.26, 0.26, d)
      const tree = (dx: number, dz: number, style: Style = '') =>
        put('tree', x + d * dx, z - dz, 0, 0.34, 0.34, d, r(20 + dz), style)

      if (bridge) {
        beside('rail', 6.8 * d, -15, 0.2, 32)
        if (s === river[0]) beside('rail', 7.8 * d, 1, 1.7, 1.7)
        if (s === river[1] - 32) beside('rail', 7.8 * d, -31, 1.7, 1.7)
        if (s === river[0]) beside('rail', 12.4 * d, 1, 10.4, 0.2)
        if (s === river[1] - 32) beside('rail', 12.4 * d, -31, 10.4, 0.2)
      } else if (s >= 32 && s < 2300) {
        if (zone === 'town') {
          if (s < 1280) beside('building', 21.0 * d, 0, 12, 26, r(1), 'town', 13 + r(0) * 3.4)
          // Second-row Soviet panel blocks rising behind the town rooftops
          if (s % 64 === 0) beside('building', 54 * d, 4, 12.6, 30, r(31), 'panel', 26.8)
          if (s % 64 === 32) beside('column', 7.4 * d, 8, 1.3, 1.3)
          tree(9.2 + r(2) * 1.8, 9 + r(3) * 3, r(21) < 0.35 ? 'birch' : '')
          if (r(22) < 0.5) tree(10.0 + r(4) * 1.5, -10 + r(5) * 4, 'spruce')
        } else if (zone === 'wood') {
          for (const [n, dz] of [
            [4, -8],
            [6, 8],
          ]) {
            beside('building', (15.8 + r(n) * 3) * d, dz, 7.4 + r(n + 1), 9, r(n + 2), 'wood', 3.1)
            beside('fence', 10.2 * d, dz + 2.9, 0.1, 10, 0, 'picket')
          }
          if (s % 64 === 32 && s < 1770)
            beside('building', 48 * d, 4, 21, 21, r(1), 'tower', 44 + r(0) * 34)
          else if (s < 1770) beside('building', 50 * d, -4, 12.6, 30, r(31), 'panel', 26.8)
          tree(8.4 + r(2), 0.5 + r(3), r(24) < 0.5 ? 'birch' : '')
          tree(25 + r(17) * 5, -3, 'spruce')
          tree(24 + r(18) * 7, 13, 'spruce')
        } else {
          // Dense Post-Soviet Lithuanian Microdistrict (Mikrorajonas) with deep living courtyards!
          if (s % 64 === 32) {
            // Front-row 5-story & 9-story Soviet panel blocks
            const is9 = r(1) >= 0.48
            beside('building', 29.8 * d, 0, 12.4, is9 ? 30 : 28, r(1), 'panel', is9 ? 26.8 : 15.6)
            // Deep background 9-story block behind courtyard for dense skyline (Ref Image 1!)
            beside('building', 63 * d, -8, 12.6, 30, r(33), 'panel', 26.8)
          } else if (s !== river[1]) {
            // Staggered / perpendicular courtyard wing blocks closer to the yard + deep second row (Ref Image 1!)
            const is9 = r(1) >= 0.35
            beside(
              'building',
              34.5 * d,
              0,
              12.4,
              is9 ? 30 : 28,
              r(1),
              'panel',
              is9 ? 26.8 : 15.6,
              r(29) < 0.45 ? (Math.PI / 2) * d : 0,
            )
            beside('building', 64 * d, 8, 12.6, 30, r(34), 'panel', 26.8)
          }

          // Prominent landmark kiosks sitting directly beside the narrowed Antakalnis sidewalk!
          if (s === 32 && b === 0) {
            if (d === 1) beside('kiosk', 8.3, -10, 2.5, 3.3, 0.25, 'spauda')
            if (d === -1) beside('kiosk', -8.4, -24, 2.5, 4.0, 0.75, 'kebabai')
          }

          // Lush evergreen spruces, frosted birches & deciduous trees framing sidewalks and snow hills
          tree(8.2 + r(2) * 2.4, 8 + r(3) * 3, r(25) < 0.48 ? 'birch' : '')
          tree(11.4 + r(3) * 3.0, -11 + r(4) * 4, r(19) < 0.65 ? 'spruce' : 'birch')
          tree(20.5 + r(4) * 2.8, 16 + r(5) * 4, 'spruce')
          tree(21.0 + r(6) * 2.4, -16 - r(7) * 3, 'spruce')

          // Dedicated Courtyard Parking Lots & Angled/Parallel Bays right in front of panel blocks!
          if (s % 64 === 32 && !crossing(s)) {
            const angled = r(40) < 0.58
            const slots = angled ? [-12.0, -7.0, -2.0, 3.0, 8.0, 12.8] : [-12.2, -5.5, 1.2, 7.9]
            for (let k = 0; k < slots.length; k++) {
              if (r(41 + k) < 0.88) {
                const jx = (r(51 + k) - 0.5) * 0.38
                const jz = (r(61 + k) - 0.5) * 0.3
                const jyaw = (r(71 + k) - 0.5) * 0.11
                const bayYaw = angled ? d * 0.52 + jyaw : (r(81 + k) < 0.5 ? 0 : Math.PI) + jyaw
                const bayX = angled ? 16.2 * d + jx : 17.2 * d + jx
                // Spread roll across all 6 distinct 1980s–90s car variants cleanly within each lot
                const carSeed = ((k + Math.floor(r(13 + k) * 6)) % 6) / 6 + r(23 + k) * 0.14
                beside('car', bayX, slots[k] + jz, 1.92, 4.9, carSeed, '', 0, bayYaw)
              }
            }
            // Courtyard life between sidewalk and parking lot: benches, swings, sandbox, climber, carpet rack!
            if (!sites.some((st) => Math.abs(st.s - s) < 28)) {
              beside('bench', 8.4 * d, 10.5, 0.7, 2.0, r(96))
              if (r(97) < 0.55) beside('fence', 10.6 * d, -14.0, 2.8, 2.8, r(98), 'sandbox')
              else beside('fence', 10.4 * d, -14.2, 0.9, 2.8, r(98), 'carpet')
            }
          } else if (!crossing(s) && s !== river[1] && !sites.some((st) => Math.abs(st.s - s) < 28)) {
            // Communal Courtyard Park & Playground Zone + Secondary Parking Bay + Dumpster/Utility/Benches!
            for (const [k, dz] of [
              [0, -11.5],
              [1, -5.2],
              [2, 1.2],
            ]) {
              if (r(85 + k) < 0.72) {
                const jyaw = (r(90 + k) - 0.5) * 0.15
                beside(
                  'car',
                  (17.8 + (r(95 + k) - 0.5) * 0.5) * d,
                  dz,
                  1.88,
                  4.65,
                  r(15 + k),
                  '',
                  0,
                  jyaw,
                )
              }
            }
            // Authentic post-Soviet courtyard playground & yard fixtures nestled among rolling snow hills
            beside('fence', 11.4 * d, -2.2, 1.6, 3.5, r(86), 'swing')
            beside('fence', 12.0 * d, 5.2, 1.0, 2.6, r(87), 'climber')
            beside('fence', 11.8 * d, -9.8, 2.8, 2.8, r(84), 'sandbox')
            if (r(88) < 0.58) beside('fence', 18.6 * d, 10.5, 2.3, 4.6, r(89), 'dumpster')
            else beside('fence', 16.5 * d, 9.8, 0.9, 2.8, r(89), 'carpet')
            if (r(92) < 0.48) beside('wall', 9.0 * d, -14.2, 0.8, 1.4, r(93), 'utility')
            beside('bench', 8.0 * d, 3.6, 0.7, 2.0, r(95))
            beside('bench', 8.0 * d, -6.5, 0.7, 2.0, r(91))
          }
        }

        // Kiosks ("Lietuvos Spauda" & "Kebabai") & side-street parking at crossings!
        if (crossing(s)) {
          if (r(5) < 0.78) {
            const kStyle: Style = (index + (d > 0 ? 1 : 0)) % 2 === 0 ? 'spauda' : 'kebabai'
            beside('kiosk', 8.6 * d, 9.5, 2.5, kStyle === 'kebabai' ? 4.0 : 3.3, r(6), kStyle)
          }
          // Parked cars along both sides of the side street with realistic snow caps & slight jitter
          for (const [n, at] of [
            [7, 13.5],
            [8, 20.0],
            [9, 27.0],
            [10, 34.5],
          ])
            if (r(n) < 0.74 && !mail.some((m) => m.s === s && Math.abs(m.dx - d * at) < 5)) {
              const jyaw = (r(n + 11) - 0.5) * 0.1
              put('car', x + at * d, z + 2.9 * d, Math.PI / 2 + jyaw, 1.88, 4.65, d, r(n + 3))
            }
        }
      } else if (s < 32) {
        // Antakalnis depot microdistrict surroundings (keeps depot apron & menu camera clear!)
        const is9 = r(1) >= 0.45
        put('building', x + d * 32, z - 2, 0, 12.4, is9 ? 30 : 28, d, r(1), 'panel', is9 ? 26.8 : 15.6)
        put('building', x + d * 62, z + 4, 0, 12.6, 30, d, r(31), 'panel', 26.8)
        tree(16.5, 5, 'spruce')
        tree(20.5, -10, 'birch')
        if (s >= 0) {
          tree(9.4, 17, 'spruce')
          tree(12.2, 23, 'birch')
          // Courtyard metal railing along depot exit approach (solid fence preserved for tests)
          put('fence', x + d * 6.8, z - 21.5, 0, 0.12, 12.0, d, 0, 'metal')
          // Parked residents' vintage 1980s–90s cars & courtyard benches visible right ahead of the depot
          if (d === -1) {
            put('car', x - 14.5, z - 19.5, 0.42, 1.86, 4.72, -1, 0.04) // Audi 80 B2
            put('car', x - 14.8, z - 24.5, 0.48, 1.86, 4.72, -1, 0.36) // Mercedes W124
            put('bench', x - 10.6, z - 16.5, 0, 0.7, 2.0, -1, 0.3)
          } else {
            put('car', x + 16.8, z - 20.0, -0.46, 1.86, 4.72, 1, 0.53) // Lada 2106
            put('car', x + 17.2, z - 25.0, -0.4, 1.86, 4.72, 1, 0.7) // Lada Niva
            put('fence', x + 12.2, z - 16.2, 0, 0.9, 2.8, 1, 0.5, 'carpet')
          }
        }
      }
    }
    if (bridge || s < 0) continue
    if (index % 6 === 5 && zone === 'panel') beside('wall', -10.8, -11.1, 0.36, 25.6)
    if (index % 2 === 1 || s === 0 || (zone === 'town' && index % 2)) {
      // Main-road sidewalk parked cars (mix of fully pulled up on sidewalk & classic 2-wheels-on-curb parking!)
      const at = s === 0 ? -7 : s + 13,
        a = heading(at, b)
      const stop = s === 0 || sites.some((o) => Math.abs(o.s - at) < 40)
      const side = stop || hash(s, b, 4) > 0.5 ? -1 : 1
      const straddle = s > 0 && hash(s, b, 12) < 0.52
      const lat = s === 0 ? curb + 0.88 : straddle ? curb + 0.46 : curb + 1.12
      const faceDir = s > 0 && hash(s, b, 14) < 0.35 ? Math.PI : 0
      if (Math.cos(a) > 0.86)
        put(
          'car',
          line(at, b) + side * (lat / Math.cos(a)),
          -at,
          a + faceDir + (hash(s, b, 9) - 0.5) * 0.05,
          1.86,
          4.72,
          side,
          hash(s, b, 5),
        )
    }
    // Additional staggered main-road sidewalk parked vintage cars on the opposite sidewalk in residential strips
    if (s >= 32 && (zone === 'panel' || zone === 'wood') && !crossing(s) && !crossing(s + 32)) {
      const at2 = s + 22,
        a2 = heading(at2, b)
      const nearStop = sites.some((o) => Math.abs(o.s - at2) < 42)
      const nearCross = crossing(s) || crossing(s + 32)
      if (!nearCross && Math.cos(a2) > 0.9 && hash(s, b, 19) < 0.62) {
        const side2 = nearStop ? -1 : hash(s, b, 20) > 0.5 ? -1 : 1
        const straddle2 = hash(s, b, 21) < 0.55
        const lat2 = straddle2 ? curb + 0.46 : curb + 1.12
        const faceDir2 = hash(s, b, 22) < 0.42 ? Math.PI : 0
        put(
          'car',
          line(at2, b) + side2 * (lat2 / Math.cos(a2)),
          -at2,
          a2 + faceDir2 + (hash(s, b, 23) - 0.5) * 0.05,
          1.86,
          4.72,
          side2,
          hash(s, b, 24),
        )
      }
    }
  }
  for (const [i, o] of sites.entries())
    if (i && Math.floor(o.s / 64) === j) put('bench', line(o.s, b) + 7.38, 7 - o.s, 0, 0.6, 3.7)
  cache.set(key, out)
  return out
}
// Classic streets are immutable. Reuse the same three-section collision
// neighbourhood during walking, vehicle prediction and server replay.
const neighbourhoods = new Map<number, readonly Box[]>()
export function near(s: number): readonly Box[] {
  const j = Math.floor(s / 64)
  const cached = neighbourhoods.get(j)
  if (cached) return cached
  const out: Box[] = []
  for (let i = j - 1; i <= j + 1; i++) {
    out.push(...obstacles(i, 0))
    if (i >= 10 && i < 20) out.push(...obstacles(i, 1))
  }
  neighbourhoods.set(j, out)
  return out
}
const reach = 0.28
// Poles and trunks are round, everything else is a rectangle.
const round = (o: Box) => o.kind === 'pole' || o.kind === 'tree' || o.kind === 'column'
const inside = (o: Box, q: Point) =>
  round(o)
    ? Math.hypot(q.x, q.z) < o.w / 2 + reach
    : Math.abs(q.x) < o.w / 2 + reach && Math.abs(q.z) < o.d / 2 + reach
// A conservative square avoids rotating the point for distant objects.
function nearby(o: Box, p: Point) {
  const limit = (o.w + o.d) * 0.5 + 2 * reach
  return Math.abs(o.x - p.x) <= limit && Math.abs(o.z - p.z) <= limit
}
export const blocked = (list: readonly Box[], p: Point) =>
  list.some((o) => nearby(o, p) && inside(o, local(o, p)))
// Slide a step along the face it runs into, in the frame of the obstacle.
export function slide(list: readonly Box[], from: Point, to: Point) {
  for (const o of list) {
    if (!nearby(o, to)) continue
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
  const bound = (a.w + a.d + o.w + o.d) * 0.5
  if (Math.abs(a.x - o.x) > bound || Math.abs(a.z - o.z) > bound) return false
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
// Clearance between the single and double seat banks and the three stairwells.
const ikarusRooms = [
  [-0.458, 0.082, -3.63, 4.87],
  [0.04, 0.81, -0.74, 0.26],
  [0.04, 0.81, 3.8, 4.82],
  [0.04, 0.817, -3.625, -3.48],
]
export function aboard(p: Point, model: Model = 'skoda') {
  let best = p,
    far = Infinity
  for (const [l, r, f, b] of model === 'ikarus' ? ikarusRooms : rooms) {
    const q = { x: clamp(p.x, l, r), z: clamp(p.z, f, b) }
    const d = dist(p, q)
    if (d < far) {
      far = d
      best = q
    }
  }
  return best
}
