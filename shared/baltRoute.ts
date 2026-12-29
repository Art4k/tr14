import { district, reliefStops, type Survey, type Way } from './baltGeo.ts'
import { clamp, dist, doors, local, world, type Point, type Pose } from './route.ts'

// Signed OSM way IDs follow the direction of travel. Both routes share
// Kalvarijų → Didlaukio → Baltupio, then use opposite sides of Ateities.
const approach = [
  375409714, 83676174, 377593129, 377593128, 377659485, 1137214051, 1137214053, 1137214052, 38169085,
  1137214050, 5720052, -151276967, -961092416, -1225455020, -151276966, 4926514, 353917037, 793206777,
  353917038, 353917039,
]
const west = [151276964, 328156912, 5517304, 79798371, 1106755681, 79798365]
const east = [328144833, -826080659, -392717722, 348713722, 1137214041]

// The return platforms share names with the outward platforms. Use the
// specific right-hand stop markers, including the one round the last turn.
// Start westbound on Didlaukio hill. Keep the approach as negative
// chainage so reversing and driving back downhill continue to work.
const commonStops = [3349788850, ...reliefStops.map((m) => m[3])]
const westStops = [661485501, 1430422541]
const eastStops = [1247536197, 763111765, 930390497]

type Halt = Point & { s: number; name: string; platform: Point }
type Route = { samples: Pose[]; start: number; stops: Halt[] }

// The original metre samples follow the road centreline. Resample after
// smoothing so s measures bus travel along the lane, including turns.
function metres(points: Point[]) {
  const result: Point[] = []
  let t = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      length = dist(a, b)
    for (; t < length; t++) {
      result.push({ x: a.x + ((b.x - a.x) * t) / length, z: a.z + ((b.z - a.z) * t) / length })
    }
    t -= length
  }
  return result
}

function lane(ways: Map<number, Way>, ids: number[], toEast: boolean) {
  const raw: Point[] = []
  // Bias the control points outwards at tight turns. Otherwise smoothing
  // cuts across the kerb and a 12 m vehicle cannot clear the corner.
  const turns = new Map([[-151276966, -4.5]])
  if (toEast) {
    turns.set(353917039, -4.5)
    turns.set(348713722, -6)
  } else turns.set(151276964, 4)
  const corners = Array.from(turns, ([id, shift]) => {
    const line = ways.get(Math.abs(id))![3]
    const i = id < 0 ? 0 : line.length - 2
    return { x: line[i], z: line[i + 1], shift }
  })
  let t = 0
  for (const id of ids) {
    const way = ways.get(Math.abs(id))
    if (!way) throw Error(`Missing Baltupiai route way ${id}`)
    const [, , , line, width] = way
    // Keep the outside lane, except for the left turns onto Didlaukio and
    // westbound Ateities. Use the leftmost northbound lane on each approach.
    let side = width / 2 - 1.65
    // Narrow verge with lamp 11364380947 on the approach to Naujakiemio.
    if (id === 1137214051) side -= 1
    if (id === 5720052) side = -side
    if (!toEast && (id === 353917038 || id === 353917039)) side = 0
    const step = id < 0 ? -2 : 2
    for (let i = id < 0 ? line.length - 2 : 0; i + step >= 0 && i + step < line.length; i += step) {
      const dx = line[i + step] - line[i],
        dz = line[i + step + 1] - line[i + 1]
      const length = Math.hypot(dx, dz)
      if (!length) continue
      for (; t < length; t++) {
        const x = line[i] + (t * dx) / length,
          z = line[i + 1] + (t * dz) / length
        let offset = side
        for (const c of corners) {
          offset += c.shift * Math.max(0, 1 - Math.hypot(x - c.x, z - c.z) / 45)
        }
        raw.push({ x: x - (offset * dz) / length, z: z + (offset * dx) / length })
      }
      t -= length
    }
  }
  // Spread lane changes and cornering across multiple bus lengths.
  const sigma = 12,
    radius = sigma * 3
  const weights = Array.from({ length: 2 * radius + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / sigma) ** 2),
  )
  const sum = weights.reduce((s, w) => s + w, 0)
  const smooth = raw.map((_, i) => {
    let x = 0,
      z = 0
    for (let j = 0; j < weights.length; j++) {
      const p = raw[clamp(i + j - radius, 0, raw.length - 1)]
      x += p.x * weights[j]
      z += p.z * weights[j]
    }
    return { x: x / sum, z: z / sum }
  })
  const path = metres(smooth)
  return path.map((p, i) => {
    const a = path[i - 1] ?? p,
      b = path[i + 1] ?? p
    return { ...p, yaw: Math.atan2(a.x - b.x, a.z - b.z) }
  })
}

function pose(samples: Pose[], s: number): Pose {
  const i = clamp(Math.floor(s), 0, samples.length - 2)
  const a = samples[i],
    b = samples[i + 1],
    t = s - i
  const angle = b.yaw - a.yaw
  return {
    x: a.x + t * (b.x - a.x),
    z: a.z + t * (b.z - a.z),
    yaw: a.yaw + t * Math.atan2(Math.sin(angle), Math.cos(angle)),
  }
}

function nearest(samples: Pose[], p: Point) {
  let best = Infinity,
    at = 0
  // Each 32-segment block lies within 32 m of its first sample.
  for (let j = 0; j < samples.length - 1; j += 32) {
    if (dist(samples[j], p) > best + 32) continue
    for (let i = j; i < j + 32 && i < samples.length - 1; i++) {
      const a = samples[i],
        b = samples[i + 1]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const x = p.x - a.x,
        z = p.z - a.z
      const t = clamp((x * dx + z * dz) / (dx * dx + dz * dz), 0, 1)
      const d = Math.hypot(x - dx * t, z - dz * t)
      if (d < best) {
        best = d
        at = i + t
      }
    }
  }
  return at
}

// The historic stop names remain intact in the survey and on the server.
export function stopLabel(name: string) {
  if (name === 'Mykolo Romerio universitetas') return 'Mykolas Romeris University'
  if (name === 'Pramogų arena') return 'Entertainment Arena'
  if (name === 'Ozo žiedas') return 'Ozo Roundabout'
  if (name === 'Šeškinės kalvos') return 'Šeškinės Hills'
  if (name === '2-asis paplūdimys') return 'Beach 2'
  return name.replace(/ st\.$/, ' St.')
}

function build(ways: Map<number, Way>, toEast: boolean): Route {
  const samples = lane(ways, approach.concat(toEast ? east : west), toEast)
  const stops = commonStops.concat(toEast ? eastStops : westStops).map((id) => {
    const mark = (id < 0 ? reliefStops : district.points).find(
      (m) => m[3] === id && m[0] === 'bus_stop',
    )
    if (!mark) throw Error(`Missing Baltupiai stop ${id}`)
    const [, x, z, , name] = mark
    const platform = { x, z }
    let s = nearest(samples, platform) + doors[0]
    // On a bend the door and bus centre have different projections.
    for (let i = 0; i < 5; i++) s += doors[0] - local(pose(samples, s), platform).z
    const bus = pose(samples, s)
    if (local(bus, platform).x <= 0) throw Error(`Wrong side for ${name}`)
    return { s, name, platform, ...world(bus, 2.1, doors[0]) }
  })
  const start = stops[0].s
  for (const stop of stops) stop.s -= start
  return { samples, start, stops }
}

let source: Survey | undefined
let routes: Route[]
let fork: number
function route(b: number) {
  if (!district) throw Error('Load Baltupiai before requesting a route')
  if (source !== district) {
    const ways = new Map(district.ways.map((w) => [w[0], w]))
    routes = [build(ways, false), build(ways, true)]
    const [a, b] = routes
    const differs = a.samples.findIndex((p, i) => p.yaw !== b.samples[i].yaw)
    fork = differs - 1 - a.start
    source = district
  }
  return routes[b === 1 ? 1 : 0]
}

export function track(s: number, b: number): Pose {
  const r = route(b)
  return pose(r.samples, r.start + s)
}

export function chainage(p: Point, b: number) {
  const r = route(b)
  return nearest(r.samples, p) - r.start
}

export function forkDistance() {
  route(0)
  return fork
}

export function haltsAt(b: number) {
  return route(b).stops
}

export function terminus(b: number) {
  return haltsAt(b).at(-1)!.s
}
