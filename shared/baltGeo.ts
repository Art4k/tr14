// EPSG:3346. The survey grid is east/right, north/forward. Heights are metres
// above the Baltic datum. The same compact map drives server and client.
import { stairCore, stairs, stairSurface, type StairCore } from './didlaukioStairs.ts'
import { clamp, type Point, type Pose, local, world } from './route.ts'
import {
  didlaukioId,
  gardenTrees,
  frontage,
  projection,
  porch,
  recessRing,
  vestibule,
  pavedAt,
  paving,
} from './didlaukio27.ts'
export type Footprint = {
  id: string
  ring: number[]
  holes?: number[][]
  kind: string
  name: string
  address: string
  levels: number
  estimatedLevels?: number
  height: number
  roof: string
  color: string
  material: string
  year: number
  entrances?: number[]
}
export type Way = [
  id: number,
  kind: string,
  name: string,
  line: number[],
  width: number,
  lanes: number,
  oneWay: number,
  wire: number,
  measured: number,
  layer: number,
  path: string,
]
export type Mark = [
  kind: string,
  x: number,
  z: number,
  id: number,
  name: string,
  detail?: 'open' | 'backward' | 'tactile',
]
// Fictional emergency boarding points on the Baltupio leg. Keep these out
// of the survey itself and use the same cleared pads and signs as public stops.
export const reliefStops: Mark[] = [
  ['bus_stop', -324.56, 351.41, -1, 'Baltupio junction', 'open'],
  ['bus_stop', -375.47, 169.14, -2, 'Baltupio grove', 'open'],
  ['bus_stop', -450.02, -93.39, -3, 'Baltupio ridge', 'open'],
]
export type Zone = [kind: string, p: number[], id: string, name: string, holes: number[][]]
type Linear = [kind: string, p: number[], id: number, h: number]
export type Parked = [x: number, z: number, yaw: number, seed: number]
export type Survey = {
  bounds: number[]
  houses: Footprint[]
  ways: Way[]
  points: Mark[]
  areas: Zone[]
  linear: Linear[]
  cars: Parked[]
}
export type Terrain = {
  x: number
  z: number
  w: number
  h: number
  step: number
  cm: number[] | Uint16Array | Int32Array
}
export type Leg = {
  ax: number
  az: number
  bx: number
  bz: number
  dx: number
  dz: number
  length: number
  yaw: number
  offset: number
  way: Way
}
export const cellSize = 96
export const cellKey = (i: number, j: number) => i * 1000 + j
export const wardKey = (x: number, z: number) =>
  cellKey(Math.floor(x / cellSize), Math.floor(z / cellSize))
export type Cell = {
  houses: Footprint[]
  legs: Leg[]
  zones: Zone[]
  features: Mark[]
  linear: Linear[]
  cars: Parked[]
}
export let district: Survey, dem: Terrain
export const cells = new Map<number, Cell>()
export const path = (w: Way) =>
  ['footway', 'steps', 'shared', 'path', 'pedestrian', 'cycleway', 'bridleway'].includes(w[1])
export const arterial = (w: Way) =>
  ['trunk', 'secondary', 'primary', 'tertiary', 'residential', 'unclassified'].includes(w[1])
export function ground(x: number, z: number) {
  const u = clamp((x - dem.x) / dem.step, 0, dem.w - 1.00001),
    v = clamp((z - dem.z) / dem.step, 0, dem.h - 1.00001)
  const i = Math.floor(u),
    j = Math.floor(v),
    n = i + j * dem.w,
    k = n + dem.w,
    a = u - i,
    b = v - j,
    H = dem.cm
  return ((H[n] * (1 - a) + H[n + 1] * a) * (1 - b) + (H[k] * (1 - a) + H[k + 1] * a) * b) * 0.01
}
export function limits(r: number[]) {
  let l = Infinity,
    b = Infinity,
    h = -Infinity,
    t = -Infinity
  for (let i = 0; i < r.length; i += 2) {
    l = Math.min(l, r[i])
    b = Math.min(b, r[i + 1])
    h = Math.max(h, r[i])
    t = Math.max(t, r[i + 1])
  }
  return [l, b, h, t]
}
export function inside(x: number, z: number, r: number[]) {
  let yes = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if (
      r[i + 1] > z !== r[j + 1] > z &&
      x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]
    )
      yes = !yes
  }
  return yes
}
export function along(l: Leg, x: number, z: number) {
  return clamp((x - l.ax) * l.dx + (z - l.az) * l.dz, 0, l.length)
}
export function gap(l: Leg, x: number, z: number) {
  const a = along(l, x, z)
  return Math.hypot(x - l.ax - a * l.dx, z - l.az - a * l.dz)
}
export function legPoint(l: Leg, s: number, side = 0) {
  return { x: l.ax + s * l.dx - side * l.dz, z: l.az + s * l.dz + side * l.dx }
}
function cell(x: number, z: number) {
  const key = wardKey(x, z)
  if (!cells.has(key))
    cells.set(key, { houses: [], legs: [], zones: [], features: [], linear: [], cars: [] })
  return cells.get(key)!
}
// Broad phase uses a smaller grid than the scene. Bind collision to original
// polygons (including courtyards), independently of rendering distance.
type Solid = { bounds: number[]; test: (x: number, z: number, r: number) => boolean }
const index = new Map<number, Solid[]>()
const nearbyRoads = new Map<number, Leg[]>()
const keyAt = (x: number, z: number) => cellKey(Math.floor(x / 24), Math.floor(z / 24))
function insert<T>(grid: Map<number, T[]>, bounds: number[], padding: number, item: T) {
  const [x, z, r, b] = bounds
  for (let i = Math.floor((x - padding) / 24); i <= Math.floor((r + padding) / 24); i++)
    for (let j = Math.floor((z - padding) / 24); j <= Math.floor((b + padding) / 24); j++) {
      const k = cellKey(i, j)
      if (!grid.has(k)) grid.set(k, [])
      grid.get(k)!.push(item)
    }
}
function solid(bounds: number[], test: Solid['test']) {
  insert(index, bounds, 2, { bounds, test })
}
export function roadsAt(x: number, z: number) {
  return nearbyRoads.get(keyAt(x, z)) ?? []
}
export function closest(x: number, z: number, filter: (w: Way) => boolean = arterial) {
  let best: Leg | undefined,
    d = Infinity
  for (const l of roadsAt(x, z)) {
    if (!filter(l.way)) continue
    const a = gap(l, x, z)
    if (a < d) {
      best = l
      d = a
    }
  }
  return best
}
function ringDistance(x: number, z: number, r: number[], radius: number, closed = false) {
  for (let i = closed ? 0 : 2, j = closed ? r.length - 2 : 0; i < r.length; j = i, i += 2) {
    const dx = r[i] - r[j],
      dz = r[i + 1] - r[j + 1],
      u = x - r[j],
      v = z - r[j + 1]
    const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1)
    if ((u - t * dx) ** 2 + (v - t * dz) ** 2 < radius * radius) return true
  }
  return false
}
export function blockedAt(x: number, z: number, r = 0.255) {
  const [a, b, c, d] = district.bounds
  if (x < a + r || z < b + r || x > c - r || z > d - r) return true
  for (const f of index.get(keyAt(x, z)) ?? []) {
    const g = f.bounds
    if (x >= g[0] - r && x <= g[2] + r && z >= g[1] - r && z <= g[3] + r && f.test(x, z, r)) return true
  }
  return false
}
export function roadOpen(p: Pose) {
  for (const z of [-4.56, -2.36, 0, 2.36, 4.56]) {
    const a = world(p, 0, z)
    if (blockedAt(a.x, a.z, 1.27)) return false
    if (!roadsAt(a.x, a.z).some((l) => !path(l.way) && gap(l, a.x, a.z) <= l.way[4] * 0.5 + 0.72))
      return false
  }
  return true
}
function circle(x: number, z: number, r: number) {
  solid([x - r, z - r, x + r, z + r], (a, b, w) => (a - x) ** 2 + (b - z) ** 2 < (r + w) ** 2)
}
export const stairwells: StairCore[] = []

export function stairAt(p: Point) {
  return stairwells.find(
    (c) =>
      p.x >= c.x + stairs.west &&
      p.x <= c.x + stairs.east &&
      p.z >= c.z + stairs.front &&
      p.z <= c.z + stairs.rear,
  )
}
export function shelteredAt(p: Point, rise: number) {
  const c = stairAt(p)
  if (!c) return
  const y = ground(p.x, p.z) + rise
  if (p.z >= c.z + vestibule.inset || y > c.sill + 0.38) return c
}

export function stairLevel(core: StairCore, p: Point & { rise: number }) {
  return (ground(p.x, p.z) + p.rise - core.base) / stairs.pitch
}

// Radiators are confined to the first three half-landings, beneath the glazing.
export function nearRadiator(core: StairCore, p: Point & { rise: number }) {
  const d = p.z - core.z,
    x = p.x - core.x
  if (d >= 1.65 || x > 0.39 || x < -1.72) return false
  const level = stairLevel(core, p)
  return level > 0 && level < 3 && Math.abs((level % 1) - 0.5) < 0.04
}

// A return value of null leaves the normal street collision query in
// charge. An undefined surface inside a core is an impassable wall.
export function stairMove(from: Point & { rise: number }, to: Point) {
  const c = stairAt(to)
  if (!c) return null
  const d = to.z - c.z,
    x = to.x - c.x,
    foot = ground(from.x, from.z) + from.rise
  if (d < vestibule.inset - 0.27 && foot < c.sill + 0.38) return null
  const y = stairSurface(c, x, d, foot)
  if (y === undefined || Math.abs(y - foot) > 0.26) return undefined
  return y - ground(to.x, to.z)
}
export function stepView(p: Point, rise: number) {
  const c = shelteredAt(p, rise)
  if (!c) return 0
  const foot = ground(p.x, p.z) + rise
  const y = stairSurface(c, p.x - c.x, p.z - c.z, foot, true)
  return y === undefined ? 0 : clamp(y - foot, -0.1, 0.1)
}
function indexDidlaukio(h: Footprint) {
  for (const [x, z, radius] of gardenTrees) circle(x, z, radius)
  const doors = h.entrances ?? []
  for (let k = 0; k < doors.length; k += 2) {
    const x = doors[k],
      z = doors[k + 1]
    const entry = porch(x, z, ground)
    stairwells.push(stairCore(entry, h.ring, ground))
    if (!entry.west) {
      const side = x - vestibule.handrail
      solid(
        [side - 0.02, z - entry.nose, side + 0.02, z],
        (u, v, r) => Math.abs(u - side) < r + 0.02 && v > z - entry.nose - r && v < z + r,
      )
    }
  }
  // The cantilevers reach down to the first storey. Keep walkers outside
  // their aprons even when no visual tile has been loaded on the client.
  const p = h.ring
  for (let k = 0; k < p.length; k += 2) {
    const x = p[k],
      z = p[k + 1],
      next = (k + 2) % p.length
    const dx = p[next] - x,
      dz = p[next + 1] - z
    if (Math.abs(dx) < 8 || Math.abs(dz) > 0.1) continue
    const length = Math.hypot(dx, dz),
      u = dx / length,
      v = dz / length
    for (const b of frontage(x, u, length).balconies) {
      const mid = b.left + b.width / 2,
        cx = x + u * mid,
        cz = z + v * mid
      const half = b.width / 2
      const edge = cz + u * projection
      solid(
        [cx - half - 0.05, Math.min(cz, edge) - 0.05, cx + half + 0.05, Math.max(cz, edge) + 0.05],
        (px, pz, r) => {
          const lateral = (px - cx) * u + (pz - cz) * v
          const depth = (pz - cz) * u - (px - cx) * v
          return Math.abs(lateral) < half + r && depth > -r && depth < projection + r
        },
      )
    }
  }
}
export function useDistrict(map: Survey, height: Terrain) {
  district = map
  dem = { ...height, cm: height.cm.slice() }
  if (height.w * height.h !== height.cm.length) throw Error('Incomplete elevation grid')
  cells.clear()
  index.clear()
  nearbyRoads.clear()
  stopPads.clear()
  stairwells.length = 0
  for (const h of map.houses) {
    let ring = h.ring
    if (h.id === didlaukioId) {
      indexDidlaukio(h)
      ring = recessRing(ring, stairwells)
    }
    const [x, z, r, b] = limits(h.ring)
    cell((x + r) / 2, (z + b) / 2).houses.push(h)
    solid(
      [x, z, r, b],
      (u, v, w) =>
        (inside(u, v, ring) && !h.holes?.some((p) => inside(u, v, p))) ||
        ringDistance(u, v, ring, w, true),
    )
  }
  for (const way of map.ways) {
    const p = way[3]
    let offset = 0
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2],
        z = p[i - 1],
        s = p[i] - x,
        t = p[i + 1] - z,
        len = Math.hypot(s, t)
      if (len < 0.02) continue
      const n = Math.ceil(len / 24)
      for (let j = 0; j < n; j++) {
        const ax = x + (s * j) / n,
          az = z + (t * j) / n,
          bx = x + (s * (j + 1)) / n,
          bz = z + (t * (j + 1)) / n
        const part = {
          ax,
          az,
          bx,
          bz,
          dx: s / len,
          dz: t / len,
          length: len / n,
          yaw: Math.atan2(-s, -t),
          offset: offset + (len * j) / n,
          way,
        }
        cell((ax + bx) / 2, (az + bz) / 2).legs.push(part)
        insert(nearbyRoads, limits([ax, az, bx, bz]), path(way) ? 6 : 26, part)
      }
      offset += len
    }
  }
  for (const mark of map.points.concat(reliefStops)) {
    const [kind, x, z] = mark
    cell(x, z).features.push(mark)
    if (kind === 'bus_stop') insert(stopPads, [x, z, x, z], 13, mark)
    if (
      [
        'tree',
        'willow',
        'grove',
        'spruce',
        'fir',
        'sapling',
        'street_lamp',
        'model_lamp',
        'bollard',
        'bench',
        'recycling',
        'waste_disposal',
        'parcel_locker',
      ].includes(kind)
    )
      circle(
        x,
        z,
        kind === 'tree' || kind === 'spruce'
          ? 0.17
          : kind === 'bench' || kind === 'parcel_locker'
            ? 0.38
            : 0.23,
      )
  }
  for (const c of map.cars) {
    const [x, z, yaw] = c
    cell(x, z).cars.push(c)
    solid([x - 2.6, z - 2.6, x + 2.6, z + 2.6], (u, v, r) => {
      const p = local({ x, z, yaw }, { x: u, z: v })
      return Math.abs(p.x) < 0.94 + r && Math.abs(p.z) < 2.29 + r
    })
  }
  for (const a of map.areas) {
    const [x, z, r, b] = limits(a[1])
    cell((x + r) / 2, (z + b) / 2).zones.push(a)
    if (a[2] === 'r4543071') {
      // An interpolated contour can cross the ice surface. Level the pond
      // and the adjacent DEM samples to its median shoreline elevation.
      const { x: ox, z: oz, step, w } = dem
      for (let j = Math.floor((z - oz) / step) - 1; j <= Math.ceil((b - oz) / step) + 1; j++)
        for (let i = Math.floor((x - ox) / step) - 1; i <= Math.ceil((r - ox) / step) + 1; i++) {
          const px = ox + i * step,
            pz = oz + j * step
          if (inside(px, pz, a[1]) || ringDistance(px, pz, a[1], step * 1.52, true))
            dem.cm[j * w + i] = 13000
        }
    }
    if (a[0] === 'water')
      solid([x, z, r, b], (u, v) => inside(u, v, a[1]) && !a[4].some((p) => inside(u, v, p)))
  }
  for (const line of map.linear) {
    const [k, p, id, h] = line
    for (let j = 2; j < p.length; j += 2) {
      const dx = p[j] - p[j - 2],
        dz = p[j + 1] - p[j - 1],
        n = Math.ceil(Math.hypot(dx, dz) / 24)
      for (let m = 0; m < n; m++) {
        const x = p[j - 2] + (dx * m) / n,
          z = p[j - 1] + (dz * m) / n,
          part = [x, z, x + dx / n, z + dz / n]
        cell(x, z).linear.push([k, part, id, h])
        if (['fence', 'wall', 'retaining_wall', 'guard_rail', 'handrail', 'city_wall'].includes(k))
          solid(
            limits(part),
            (u, v, w) =>
              ringDistance(u, v, part, w + 0.04) &&
              !roadsAt(u, v).some((l) => gap(l, u, v) < l.way[4] / 2 + 0.1),
          )
      }
    }
  }
}

// The four major bridge ways are surveyed. Clearance and easing of the approach
// embankments are estimates. Keep both surfaces at a junction so an east-west
// trip on Ateities never jumps onto the north-south carriageway overhead.
const upperRoads = new Set([
  26850547, 624255930, 5811391, 5811392, 19606596, 375516613, 5957187, 5957237, 5957191, 5957239,
  4924638, 5228428, 375407780, 375511993,
])
export function bridgeRise(w: Way, x: number, z: number) {
  if (!upperRoads.has(w[0])) return 0
  const d = w[2] === 'Ozo g.' ? Math.abs(x + 140) - 37 : Math.abs(z + 422) - 45
  const t = clamp(1 - d / 109, 0, 1)
  return 6.84 * t * t * (3 - 2 * t)
}
// Returns undefined for a step off the edge of a raised deck. A person or a
// bus on the lower road remains at grade when entering the underpass.
export function nextRise(p: Point, previous: number, margin = 0) {
  let rise = stairwells.length && pavedAt(p.x, p.z) ? paving.lift : 0
  for (const entry of stairwells) {
    const depth = entry.z - p.z
    const s = entry.x - p.x
    const { left, main, right, inset, hall, platform, run, step } = vestibule
    if (s < left + margin || s > right - margin || depth < -inset - hall) continue
    if (s < main) {
      if (depth <= platform) rise = entry.sill - ground(p.x, p.z)
    } else if (depth <= entry.nose) {
      const i = Math.min(entry.count, 1 + Math.floor((entry.nose - depth) / run))
      rise = entry.bottom + step * i - ground(p.x, p.z)
    }
  }
  for (const l of roadsAt(p.x, p.z)) {
    const h = bridgeRise(l.way, p.x, p.z)
    if (!h || gap(l, p.x, p.z) > l.way[4] / 2 - margin) continue
    rise = Math.max(rise, h)
  }
  if (Math.abs(rise - previous) < 0.34) return rise
  if (previous > 0.32) return undefined
  return rise > 4.8 ? 0 : undefined
}
const stopPads = new Map<number, Mark[]>()
export function clearedAt(x: number, z: number) {
  for (const [, u, v] of stopPads.get(keyAt(x, z)) ?? []) {
    if ((x - u) ** 2 + (z - v) ** 2 < 12.5 ** 2) return true
  }
  return false
}
