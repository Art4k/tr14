import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { ground, nextRise, roadOpen } from './baltGeo.ts'
import { chainage, terminus, track } from './baltRoute.ts'
import { checkCatenary, roofPivot } from './catenary.ts'
import { fleet, type Model } from './fleet.ts'
import { near, touches } from './obstacles.ts'
import { dist, elevation, grade, heading, line, local, sites, world, type Point } from './route.ts'
import { baltupiaiRoadHit, classicRoadHit, type GroundHit } from './winterRoad.ts'
import type { Bus } from './vehicle.ts'

export type CoursePoint = { x: number; z: number; yaw: number }
export type VehiclePose = { x: number; z: number; yaw: number }
export type MoveBoundsResult =
  | { ok: true; rise?: number; s?: number; halt?: boolean }
  | { ok: false; canSlide?: (cand: VehiclePose) => boolean }

export interface WorldAdapter {
  readonly id: string
  readonly district: boolean
  readonly manualOverridesAssist: boolean
  groundHeight(x: number, z: number, rise?: number): number
  roadHit(p: Point, rise: number, branch: number): GroundHit
  restAttitude(b: Bus): { pitch: number; roll: number; base: number }
  isWired(model: Model): boolean
  gridLive(b: Bus, grid: boolean[]): boolean
  courseAt(s: number, branch: number): CoursePoint
  routeS(b: Bus): number
  progressS(b: Bus): number
  resolveMove(
    b: Bus,
    from: VehiclePose,
    prevS: number,
    grid: boolean[],
    poleUpgrade: number,
  ): MoveBoundsResult
}

const collision = C.collision
const guideDistance = C.steering.guideDistance

function baltupiaiLevelAt(b: Bus, x: number, z: number) {
  const pt = world(b, x, z)
  return ground(pt.x, pt.z) + (b.rise > 0 ? (nextRise(pt, b.rise) ?? b.rise) : 0)
}

function projectBaltupiaiS(b: Bus) {
  let s = b.s
  for (let i = 0; i < 2; i++) {
    const p = track(s, b.branch)
    if (dist(p, b) > guideDistance) return chainage(b, b.branch)
    s -= local(p, b).z
  }
  return s
}

export const classicWorld: WorldAdapter = {
  id: 'classic',
  district: false,
  manualOverridesAssist: false,
  groundHeight: (_x, z) => elevation(-z),
  roadHit: (p, _rise, branch) => classicRoadHit(p, branch),
  restAttitude(b) {
    const slope = grade(-b.z)
    return {
      pitch: Math.atan(slope * Math.cos(b.yaw)),
      roll: Math.atan(slope * Math.sin(b.yaw)),
      base: elevation(-b.z),
    }
  },
  isWired: (model) => model === 'skoda',
  gridLive: (b, grid) => grid.every((on, i) => on || -b.z < sites[i ? 4 : 1].s + 2),
  courseAt: (s, branch) => ({ x: line(s, branch), z: -s, yaw: heading(s, branch) }),
  routeS: (b) => -b.z,
  progressS: (b) => -b.z,
  resolveMove(b, from, prevS, grid, poleUpgrade) {
    const route = Math.max(0, b.branch)
    if (this.isWired(b.model)) {
      const att = this.restAttitude(b)
      const left = roofPivot(b, 0, att),
        right = roofPivot(b, 1, att)
      checkCatenary(b, { x: (left.x + right.x) / 2, z: (left.z + right.z) / 2 }, prevS, poleUpgrade)
    }
    const ns = -b.z
    if (Math.abs(b.x - line(ns, route)) > collision.classicEdge) return { ok: false }
    let shouldHalt = false
    for (let i = 0; i < 2; i++) {
      const end = sites[i ? 4 : 1].s + collision.gateOffset
      if (this.isWired(b.model) && !grid[i] && ns >= end) {
        b.z = -end
        shouldHalt = true
      }
    }
    if (b.z > collision.begin || b.z < -collision.end) {
      b.z = Math.max(-collision.end, Math.min(collision.begin, b.z))
      shouldHalt = true
    }
    if (b.x === from.x && b.z === from.z && b.yaw === from.yaw) return { ok: true, halt: shouldHalt }
    const solid = near(-b.z)
    const overlap = ({ x, z, yaw }: VehiclePose) => {
      const box = { x, z, yaw, w: collision.width, d: fleet[b.model].length }
      return solid.some((o) => touches(box, o))
    }
    if (overlap(b) && !overlap(from)) {
      return {
        ok: false,
        canSlide: (cand) => !overlap(cand) && Math.abs(cand.x - line(-cand.z, route)) <= collision.classicEdge,
      }
    }
    return { ok: true, halt: shouldHalt }
  },
}

export const baltupiaiWorld: WorldAdapter = {
  id: 'baltupiai',
  district: true,
  manualOverridesAssist: true,
  groundHeight: (x, z, rise = 0) => ground(x, z) + (rise > 0 ? (nextRise({ x, z }, rise) ?? rise) : 0),
  roadHit: (p, rise) => baltupiaiRoadHit(p, rise),
  restAttitude(b) {
    const span = fleet[b.model].wheelbase
    const half = span / 2
    const slope = (baltupiaiLevelAt(b, 0, -half) - baltupiaiLevelAt(b, 0, half)) / span
    return {
      pitch: Math.atan(slope),
      roll: Math.atan((baltupiaiLevelAt(b, 1, 0) - baltupiaiLevelAt(b, -1, 0)) / 2),
      base: (baltupiaiLevelAt(b, 0, -half) + baltupiaiLevelAt(b, 0, half)) * 0.5 + C.road.pavement + C.road.crown / 2,
    }
  },
  isWired: () => false,
  gridLive: () => true,
  courseAt: (s, branch) => track(s, branch),
  routeS: (b) => b.s,
  progressS: (b) => projectBaltupiaiS(b),
  resolveMove(b, from) {
    if (b.x === from.x && b.z === from.z && b.yaw === from.yaw) return { ok: true }
    const route = Math.max(0, b.branch)
    const rise = nextRise(b, b.rise, collision.deckMargin)
    if (rise === undefined || !roadOpen(b)) {
      return {
        ok: false,
        canSlide: (cand) => roadOpen(cand) && nextRise(cand, b.rise, collision.deckMargin) !== undefined,
      }
    }
    const nextS = projectBaltupiaiS(b)
    if (b.assist && nextS >= terminus(route) && b.v > 0)
      return { ok: true, rise, s: terminus(route), halt: true }
    return { ok: true, rise, s: nextS }
  },
}

export const worldFor = (district: boolean): WorldAdapter => (district ? baltupiaiWorld : classicWorld)

export const resolveWorld = (b: { district: boolean }, world?: WorldAdapter): WorldAdapter =>
  world ?? worldFor(b.district)

export const worldHeight = (x: number, z: number, district: boolean, rise = 0) =>
  worldFor(district).groundHeight(x, z, rise)
