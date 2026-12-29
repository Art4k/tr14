import { BUS_PHYSICS_CONFIG as C, type Payload, type RoadSurface } from './busPhysicsConfig.ts'
import type { Model } from './fleet.ts'
import { clamp, world, type Pose } from './route.ts'
import { pressSnow, sampleSnow, type Snowpack } from './snowpack.ts'
import { roadHit, type RoadProbe } from './winterRoad.ts'

const S = C.suspension,
  dt = C.step
export const corners = ['FL', 'FR', 'RL', 'RR'] as const
const wheelState = () => ({
  omega: 0,
  rotation: 0,
  steer: 0,
  compression: 0,
  ground: 0,
  load: 0,
  ratio: 0,
  angle: 0,
  usage: 0,
  mu: 0,
  surface: 'snow' as RoadSurface,
  pressure: 0,
  abs: false,
  deep: false,
  depth: 0,
  sink: 0,
  wet: 0,
  drag: 0,
})
export type Wheel = ReturnType<typeof wheelState>
export const chassisState = () => ({
  ready: false,
  wheels: corners.map(wheelState),
  side: 0,
  yawRate: 0,
  height: 0,
  heaveRate: 0,
  pitch: 0,
  roll: 0,
  pitchRate: 0,
  rollRate: 0,
  powerScale: 1,
  tcs: false,
  pedal: 0,
  remainder: 0,
})
export type ChassisState = ReturnType<typeof chassisState>
export type Body = Pose & {
  v: number
  model: Model
  district: boolean
  rise: number
  branch: number
  dynamics: ChassisState
  payload: Payload
}
export const wheelX = (i: number) => (i % 2 ? C.wheel.halfTrack : -C.wheel.halfTrack)
export const comZ = (model: Model) => {
  const m = C.chassis[model]
  return m.frontZ + m.wheelbase * m.rearFraction
}
export function wheelZ(model: Model, i: number) {
  const m = C.chassis[model]
  return m.frontZ + (i < 2 ? 0 : m.wheelbase)
}

export function sampleSuspension(
  b: Body,
  storm: number,
  tyres: number,
  probe?: RoadProbe,
  bed?: Snowpack,
  roadQuery?: (p: { x: number; z: number }, rise: number, branch: number) => ReturnType<typeof roadHit>,
) {
  const d = b.dynamics,
    m = C.chassis[b.model]
  const hits = d.wheels.map((_, i) => {
    const p = world(b, wheelX(i), wheelZ(b.model, i))
    const hit = probe
      ? probe(p.x, p.z)
      : roadQuery
        ? roadQuery(p, b.rise, Math.max(0, b.branch))
        : roadHit(p, b.district, b.rise, Math.max(0, b.branch))
    const depth = hit.depth ?? 0
    const upper = b.rise > C.road.bridgeTolerance
    const imprint = bed && depth ? sampleSnow(bed, p.x, p.z, upper) : undefined
    const change = Math.max(-depth * C.snow.maxSink, imprint?.height ?? 0)
    return {
      ...p,
      ...hit,
      height: hit.height + change,
      depth,
      upper,
      sink: Math.max(0, -change),
      ridge: Math.max(0, change),
      wet: imprint?.wet ?? 0,
    }
  })
  const front = (hits[0].height + hits[1].height) / 2
  const rear = (hits[2].height + hits[3].height) / 2
  const rearShare = m.rearFraction + b.payload.z / m.wheelbase
  const pitch = clamp((front - rear) / m.wheelbase, -S.maxSlope, S.maxSlope)
  const roll = clamp(
    (hits[1].height - hits[0].height + hits[3].height - hits[2].height) / (4 * C.wheel.halfTrack),
    -S.maxSlope,
    S.maxSlope,
  )
  const height = front * (1 - rearShare) + rear * rearShare + roll * b.payload.x
  const reset = !d.ready || Math.abs(d.height - height) > S.resetHeight
  if (reset) {
    d.ready = true
    d.height = height
    d.pitch = pitch
    d.roll = roll
    d.heaveRate = d.pitchRate = d.rollRate = 0
  }
  for (const [i, w] of d.wheels.entries()) {
    const hit = hits[i],
      axle = i < 2 ? 0 : 1
    const f = comZ(b.model) + b.payload.z - wheelZ(b.model, i),
      x = wheelX(i) - b.payload.x
    // Ray originates on the sprung body. Positive compression moves the
    // wheel upwards relative to the body, including roll and pitch.
    const origin = d.height + d.pitch * f + d.roll * x + S.rayOrigin
    const length = Math.max(0, origin - hit.height)
    const travel = S.rayOrigin - length
    const groundSpeed = reset
      ? 0
      : clamp((hit.height - w.ground) / dt, -S.maxGroundSpeed, S.maxGroundSpeed)
    const rate = groundSpeed - d.heaveRate - f * d.pitchRate - x * d.rollRate
    // Keep the original spring preload. The extra weight must compress
    // the suspension before the contact patches can carry it.
    const preload = (m.mass * C.gravity * (axle ? m.rearFraction : 1 - m.rearFraction)) / 2
    w.ground = hit.height
    w.compression = clamp(travel, -S.droop, S.bump)
    const damper = S.damping[axle] * (rate < 0 ? S.reboundDamping : 1)
    w.load =
      preload +
      S.spring[axle] * w.compression +
      damper * rate +
      S.bumpRate * Math.max(0, travel - S.bump)
    w.surface = hit.surface
    w.deep = hit.deep
    // A compacted base supports the next wheel. High slip instead
    // produces a weak film of water and grains over that base.
    w.depth = hit.depth + hit.ridge
    w.sink = hit.sink
    w.wet = hit.wet
    const soft = Math.max(0, w.depth - w.sink) / C.snow.shoulderDepth
    const packed = w.sink / C.snow.shoulderDepth
    const layer =
      (1 - C.snow.looseLoss * soft + C.snow.firmGain * packed) * (1 - C.snow.slurryLoss * w.wet)
    const mu =
      layer * C.surfaces[hit.surface].mu * (1 - storm * C.road.gustLoss) * (1 + tyres * C.road.tyreGain)
    w.mu = reset ? mu : w.mu + (mu - w.mu) * (1 - Math.exp(-C.road.roadBlend * dt))
    if (reset) w.omega = b.v / C.wheel.radius
  }
  // Opposite bar forces add roll stiffness without adding heave force.
  for (const axle of [0, 1]) {
    const a = d.wheels[2 * axle],
      c = d.wheels[2 * axle + 1]
    const bar = S.antiRoll[axle] * (a.compression - c.compression)
    a.load = a.compression <= -S.droop ? 0 : clamp(a.load + bar, 0, S.maxLoad)
    c.load = c.compression <= -S.droop ? 0 : clamp(c.load - bar, 0, S.maxLoad)
  }
  // All four contacts read the same start-of-tick bed. Only write
  // after anti-roll forces have redistributed the actual supported load.
  if (bed)
    for (const [i, w] of d.wheels.entries()) {
      const h = hits[i]
      if (!h.depth || !w.load) continue
      const slip = Math.hypot(
        w.ratio * Math.max(Math.abs(b.v), C.tyre.velocityFloor),
        Math.tan(w.angle) * Math.max(Math.abs(b.v), C.tyre.lateralFloor),
      )
      pressSnow(bed, h.x, h.z, h.upper, b.yaw - w.steer, i >= 2, w.load, h.depth, slip)
    }
  return { pitch, roll }
}

export function integrateSuspension(b: Body, forward: number, right: number) {
  const m = C.chassis[b.model],
    d = b.dynamics
  // Tyre forces act below the COM. A forward force pitches the nose up,
  // and a rightward force lifts the right side. Springs oppose both.
  const load = b.payload
  const mass = m.mass + load.kg
  let vertical = -mass * C.gravity,
    pitch = forward * (m.comHeight + load.y),
    roll = right * (m.comHeight + load.y)
  for (const [i, w] of d.wheels.entries()) {
    vertical += w.load
    pitch += w.load * (comZ(b.model) + load.z - wheelZ(b.model, i))
    roll += w.load * (wheelX(i) - load.x)
  }
  d.heaveRate = clamp(d.heaveRate + (dt * vertical) / mass, -S.maxHeaveRate, S.maxHeaveRate)
  d.pitchRate = clamp(d.pitchRate + (dt * pitch) / (m.pitchInertia + load.pitch), -S.maxRate, S.maxRate)
  d.rollRate = clamp(d.rollRate + (dt * roll) / (m.rollInertia + load.roll), -S.maxRate, S.maxRate)
  d.height += d.heaveRate * dt
  d.pitch = clamp(d.pitch + d.pitchRate * dt, -S.maxSlope, S.maxSlope)
  d.roll = clamp(d.roll + d.rollRate * dt, -S.maxSlope, S.maxSlope)
}
