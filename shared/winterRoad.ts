import { ground, bridgeRise, roadsAt, path, gap, clearedAt } from './baltGeo.ts'
import { clamp, elevation, heading, line, type Point } from './route.ts'
import { BUS_PHYSICS_CONFIG as C, type RoadSurface } from './busPhysicsConfig.ts'

export type GroundHit = { height: number; surface: RoadSurface; deep: boolean; depth?: number }
export type RoadProbe = (x: number, z: number) => GroundHit
const road = C.road

// The maps are height fields. A vertical ray intersects the terrain exactly
// at its sampled height. Select the current deck at stacked road crossings.
export function roadHit(p: Point, district: boolean, rise: number, branch: number): GroundHit {
  const { x, z } = p
  let height: number, offset: number, distance: number, deep: boolean, edge: number
  if (district) {
    let best,
      nearest = Infinity,
      deck = rise
    for (const l of roadsAt(x, z)) {
      if (path(l.way)) continue
      const h = bridgeRise(l.way, x, z)
      if (Math.abs(h - rise) > road.bridgeTolerance) continue
      const d = gap(l, x, z)
      if (d < nearest) {
        best = l
        nearest = d
        deck = h
      }
    }
    height = ground(x, z) + deck
    if (!best || nearest > best.way[4] / 2) {
      if (best && nearest < best.way[4] / 2 + 0.55 && !clearedAt(x, z))
        height += 0.11 * clamp((nearest - best.way[4] / 2) / 0.14, 0, 1)
      return { height, surface: 'snow', deep: true, depth: C.snow.shoulderDepth }
    }
    const width = best.way[4],
      lanes = Math.max(1, best.way[5]),
      lane = width / lanes
    const cross = (z - best.az) * best.dx - (x - best.ax) * best.dz
    offset = cross + width / 2 - (Math.floor((cross + width / 2) / lane) + 0.5) * lane
    distance = best.offset + (x - best.ax) * best.dx + (z - best.az) * best.dz
    height += road.pavement + road.crown * (1 - clamp((nearest * 2) / width, 0, 1))
    deep = false
    edge = width / 2 - nearest
    if (clearedAt(x, z) && Math.abs(offset) < road.trackOffset + road.slushWidth)
      return { height, surface: 'cleared', deep, depth: C.snow.depth.cleared }
  } else {
    distance = -z
    height = elevation(distance)
    const lateral = (x - line(distance, branch)) * Math.cos(heading(distance, branch))
    offset = lateral - Math.round(lateral / road.laneWidth) * road.laneWidth
    deep = Math.abs(lateral) > road.laneWidth
    edge = road.laneWidth - Math.abs(lateral)
    if (distance > 14 && Math.abs(lateral) > 3.25 && Math.abs(lateral) < 3.85)
      height += 0.09 * clamp((Math.abs(lateral) - 3.25) / 0.14, 0, 1)
    if (
      (distance > road.iceStart && distance < road.iceEnd) ||
      (distance > road.secondIceStart && distance < road.secondIceEnd)
    )
      return { height, surface: 'ice', deep: false }
  }
  // Patch positions depend only on road coordinates. Both clients and the
  // server see the same split grip, even if a chunk or texture is unloaded.
  const phase = ((distance % road.patchPeriod) + road.patchPeriod) % road.patchPeriod
  const side = road.sidePatchOffset + road.patchWidth * Math.sin(distance * road.patchScale)
  const rut = Math.abs(Math.abs(offset) - road.trackOffset)
  let surface: RoadSurface = 'snow'
  if (!deep) {
    if (
      distance > 0 &&
      phase > road.patchPeriod - road.patchLength &&
      Math.abs(offset - side) < road.patchWidth
    )
      surface = 'ice'
    else if (rut < road.clearWidth) surface = 'cleared'
    else if (rut < road.slushWidth) surface = 'slush'
  }
  // Wet deposits collect in low bands and at the edge of the ploughed
  // corridor. Keep the two bare ice sections and the depot apron firm.
  const shoulder = clamp(1 - edge / C.snow.shoulderWidth, 0, 1)
  const loose = C.snow.depth[surface] * (1 + 0.19 * Math.sin(distance * 0.39 + offset))
  const depth = surface === 'ice' ? 0 : loose + (C.snow.shoulderDepth - loose) * shoulder ** 2
  return { height, surface, deep, depth: district ? depth : depth * clamp((-z - 6) / 12, 0, 1) }
}
