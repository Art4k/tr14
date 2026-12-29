import { refillSnow, type Snowpack } from './snowpack.ts'
import type { Model } from './fleet.ts'
import { elevation, clamp, line, wireY } from './route.ts'
import {
  BUS_PHYSICS_CONFIG as C,
  defaultVehicleUpgrades,
  emptyPayload,
  type VehicleUpgrades,
} from './busPhysicsConfig.ts'
import { advanceChassis, halt, speedOf } from './busDynamics.ts'
import { comZ, chassisState } from './suspension.ts'
import { roofPivot } from './catenary.ts'
import { guidance } from './guidance.ts'
import { resolveWorld, type WorldAdapter } from './worldAdapter.ts'
export const newBus = (model: Model = 'skoda') => ({
  model,
  district: false,
  rise: 0,
  s: 0,
  x: 0,
  z: 0,
  yaw: 0,
  v: 0,
  steer: 0,
  travel: 0,
  acc: 0,
  driver: '',
  branch: -1,
  assist: true,
  abs: Boolean(C.aids.abs),
  tcs: Boolean(C.aids.tcs),
  dynamics: chassisState(),
  payload: emptyPayload(),
  brakeLights: false,
  airBar: Number(C.air.cutOut),
  lineBar: 0,
  compressor: false,
  doors: true,
  open: 1,
  lights: false,
  highBeam: false,
  cabin: false,
  heat: false,
  wipers: false,
  wipePhase: 0,
  glassHeat: 0,
  water: 0,
  glass: false, // windscreen heater
  snow: 0, // loose snow on the windscreen, 0 to 1
  frost: 0, // ice on the windscreen, 0 to 1
  horn: 0, // seconds left to sound
  power: false,
  poles: [false, false],
  battery: 86,
  warm: -8,
  coolant: -8,
  signal: 0 as -1 | 0 | 1 | 2,
  signalArmed: false,
  body: 100,
  electric: 100,
  trip: 0,
  fault: false,
  damaged: false,
  grace: 0,
})
export const topSpeed = C.drivetrain.forwardLimit
export type Bus = ReturnType<typeof newBus>
export const idle = () => ({
  forward: 0,
  right: 0,
  yaw: 0,
  sprint: false,
  brake: false,
  reverse: false,
  retarder: false,
})
export type Input = ReturnType<typeof idle>
export const wired = (b: Bus, world?: WorldAdapter) => resolveWorld(b, world).isWired(b.model)
export const live = (b: Bus, grid: boolean[], world?: WorldAdapter) => {
  const w = resolveWorld(b, world)
  return (
    b.power &&
    (!w.isWired(b.model) || b.poles.every(Boolean)) &&
    !b.fault &&
    b.trip <= 0 &&
    b.body > 0 &&
    (!w.isWired(b.model) || w.gridLive(b, grid))
  )
}
export function attitude(b: Bus, world?: WorldAdapter) {
  const d = b.dynamics
  if (d.ready)
    return {
      pitch: Math.atan(d.pitch),
      roll: Math.atan(d.roll),
      base: d.height + (comZ(b.model) + b.payload.z) * d.pitch - b.payload.x * d.roll,
    }
  return resolveWorld(b, world).restAttitude(b)
}
// The roof rotates in YXZ order. Express each pivot in world space before
// intersecting its 6.51 m sphere with the actual four-metre wire segments.
const wire = C.catenary
export function pivot(b: Bus, i: number, world?: WorldAdapter) {
  return roofPivot(b, i, attitude(b, world))
}
export function contact(b: Bus, i: number) {
  const foot = pivot(b, i),
    route = Math.max(b.branch, 0)
  const sample = (s: number) => {
    const start = Math.floor(s / wire.segment) * wire.segment,
      t = (s - start) / wire.segment
    return {
      x:
        line(start, route) * (1 - t) +
        line(start + wire.segment, route) * t +
        (i ? 1 : -1) * wire.wireX,
      y:
        (elevation(start) + wireY(start)) * (1 - t) +
        (elevation(start + wire.segment) + wireY(start + wire.segment)) * t,
      z: -s,
    }
  }
  let far = -foot.z - wire.poleLength,
    near = -foot.z
  for (let j = 0; j < wire.iterations; j++) {
    const s = (far + near) / 2,
      c = sample(s)
    if ((c.x - foot.x) ** 2 + (c.z - foot.z) ** 2 + (c.y - foot.y) ** 2 > wire.poleLength ** 2) far = s
    else near = s
  }
  const pt = sample((far + near) / 2)
  return { ...pt, reach: Math.abs(foot.x - pt.x) }
}
const collision = C.collision
function move(
  b: Bus,
  h: Input,
  storm: number,
  active: boolean,
  up: VehicleUpgrades,
  grid: boolean[],
  bed?: Snowpack,
  adapter?: WorldAdapter,
) {
  const w = resolveWorld(b, adapter)
  const from = { x: b.x, z: b.z, yaw: b.yaw, travel: b.travel },
    s = -b.z
  const impact = speedOf(b)
  const hit = (canSlide?: (cand: typeof from) => boolean) => {
    if (impact > collision.safeSpeed)
      b.body = Math.max(0, b.body - impact * collision.impact * (1 - collision.reinforcement * up.body))
    if (canSlide && Math.abs(b.v) > 0.6) {
      const dx = b.x - from.x
      const dz = b.z - from.z
      const dyaw = b.yaw - from.yaw
      for (const cand of [
        { ...from, x: from.x + dx * 0.45, z: from.z, yaw: from.yaw + dyaw * 0.3 },
        { ...from, x: from.x, z: from.z + dz * 0.45, yaw: from.yaw + dyaw * 0.3 },
      ]) {
        if (canSlide(cand)) {
          b.x = cand.x
          b.z = cand.z
          b.yaw = cand.yaw
          b.v *= 0.42
          b.dynamics.side *= -0.25
          b.dynamics.yawRate = clamp(b.dynamics.yawRate * 0.4, -0.6, 0.6)
          for (const wheel of b.dynamics.wheels) wheel.omega = b.v / C.wheel.radius
          return
        }
      }
    }
    Object.assign(b, from)
    halt(b)
  }
  advanceChassis(b, h, active, storm, up, guidance(b, h.right, w), undefined, bed, w)
  const res = w.resolveMove(b, from, s, grid, up.poles)
  if (!res.ok)
    return hit(res.canSlide ? (cand) => res.canSlide!(cand) : undefined)
  if (res.rise !== undefined) b.rise = res.rise
  if (res.s !== undefined) b.s = res.s
  if (res.halt) halt(b)
}

// Network and walking commands run at 30 Hz. A bounded accumulator also
// accepts arbitrary elapsed seconds from offline replays and test rigs.
export function vehicleStep(
  b: Bus,
  h: Input,
  grid: boolean[],
  dt: number,
  storm: number,
  up: VehicleUpgrades = defaultVehicleUpgrades(),
  bed?: Snowpack,
  world?: WorldAdapter,
) {
  if (!Number.isFinite(dt) || dt <= 0) return
  const clean = {
    ...h,
    forward: Number.isFinite(h.forward) ? clamp(h.forward, -1, 1) : 0,
    right: Number.isFinite(h.right) ? clamp(h.right, -1, 1) : 0,
  }
  const gust = Number.isFinite(storm) ? clamp(storm, 0, 1) : 0
  const d = b.dynamics
  d.remainder += Math.min(dt, C.maxCatchUp)
  const steps = Math.floor(d.remainder / C.step + 1e-9)
  d.remainder = Math.max(0, d.remainder - steps * C.step)
  for (let i = 0; i < steps; i++) tick(b, clean, grid, gust, up, bed, world)
}
function tick(
  b: Bus,
  h: Input,
  grid: boolean[],
  storm: number,
  up: VehicleUpgrades,
  bed?: Snowpack,
  world?: WorldAdapter,
) {
  const dt = C.step
  b.grace = Math.max(0, b.grace - speedOf(b) * dt)
  b.trip = Math.max(0, b.trip - dt)
  const prevOpen = b.open
  const doorSpeed =
    1.57 * (b.airBar >= 6 ? 1 : clamp((b.airBar - 1.5) / 4.5, 0.35, 1))
  b.open = clamp(b.open + dt * (b.doors ? doorSpeed : -doorSpeed), 0, 1)
  b.airBar = Math.max(0, b.airBar - Math.abs(b.open - prevOpen) * C.air.doorStroke)
  const active = live(b, grid, world)
  move(b, h, storm, active, up, grid, bed, world)
  if (bed && storm > 0.55) refillSnow(bed, storm, dt)
  // Auto-cancel left/right turn indicator after completing a turn.
  if (b.signal === -1 || b.signal === 1) {
    if (b.signal * b.steer > 0.22) b.signalArmed = true
    else if (b.signalArmed && b.signal * b.steer < 0.08) {
      b.signal = 0
      b.signalArmed = false
    }
  }
  if ((b.electric < 78 || b.body < 65) && !b.damaged) {
    b.damaged = true
    b.fault = true
    b.electric = 43
  }
  b.battery = clamp(
    b.battery +
      dt *
        (active
          ? 0.51 * (1 + 0.3 * up.battery)
          : -(1 - 0.22 * up.battery) *
            ((b.lights ? (b.highBeam ? 0.15 : 0.09) : 0) +
              (b.cabin ? 0.03 : 0) +
              (b.heat ? 0.27 : 0) +
              (b.glass ? 0.18 : 0) +
              (b.wipers || b.wipePhase > 0 ? 0.03 : 0))),
    0,
    100,
  )
  if (b.battery <= 0 && !active) {
    b.highBeam = b.lights = b.cabin = b.heat = b.glass = b.wipers = false
    b.signal = 0
    b.signalArmed = false
  }
  b.horn = Math.max(0, b.horn - dt)
  windscreenStep(b, storm, active || b.battery > 0)
  const heatScale =
    b.model === 'ikarus' && b.heat ? clamp((b.coolant + 8) / 52, 0.45, 1.08) : 1
  b.warm +=
    ((b.heat ? (b.doors ? 2 : 23 + 4 * up.heat) : b.doors ? -23 : -7) - b.warm) *
    dt *
    (b.doors ? 0.041 : 0.022 * (b.heat ? (1 + 0.4 * up.heat) * heatScale : 1))
  if (b.model === 'ikarus') {
    const target = active ? 84 : -10
    const rate = active ? 0.014 + Math.min(0.025, Math.abs(b.v) * 0.002) : 0.004
    b.coolant += (target - b.coolant) * dt * rate
  } else b.coolant = b.warm
}

// The blades follow a crank. Releasing the switch completes the return
// stroke. Snow on the unswept part of the glass remains until the blade
// reaches it, while ice needs heat regardless of blade position.
export const bladeSweep = (phase: number) => 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI)
function windscreenStep(b: Bus, storm: number, powered: boolean) {
  const W = C.windscreen
  const dt = C.step
  b.glassHeat += (+b.glass - b.glassHeat) * (1 - Math.exp(-dt / W.glassTime))
  const precipitation = (W.deposition + storm * W.gust) * (1 + W.speedGain * Math.abs(b.v))
  const cold = (W.freeze + storm * W.gustFreeze) * (b.warm > 10 ? 0.4 : 1)
  const melt = Math.min(b.frost, dt * W.melt * b.glassHeat)
  b.frost = clamp(b.frost + (b.glass ? 0 : dt * cold) - melt, 0, 1)
  const wet = b.glassHeat * precipitation * dt
  b.water = clamp(b.water + wet + melt - b.water * dt * (W.drain + Math.abs(b.v) * W.airDry), 0, 1)
  if (powered && (b.wipers || b.wipePhase > 0)) {
    const next = b.wipePhase + (dt / W.period) * (1 - W.iceSlowdown * b.frost)
    if (next >= 0.5) b.snow = 0
    if (b.wipePhase < 0.5 && next >= 0.5) b.water *= 1 - W.clearing
    b.wipePhase = next < 1 ? next : b.wipers ? next - 1 : 0
  } else b.snow = clamp(b.snow + precipitation * dt - wet, 0, 1)
}
