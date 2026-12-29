import { BUS_PHYSICS_CONFIG as C, type VehicleUpgrades } from './busPhysicsConfig.ts'
import { airBrakes } from './airBrakes.ts'
import { dieselDrive } from './fleet.ts'
import { clamp, world } from './route.ts'
import { comZ, integrateSuspension, sampleSuspension, wheelX, wheelZ } from './suspension.ts'
import { solveTyre } from './tyre.ts'
import type { Bus, Input } from './vehicle.ts'
import type { Snowpack } from './snowpack.ts'
import type { RoadProbe } from './winterRoad.ts'
import type { WorldAdapter } from './worldAdapter.ts'

const D = C.drivetrain,
  A = C.aids,
  S = C.steering,
  dt = C.step
export type Guidance = { steer: number; speed: number }
export const speedOf = (b: Bus) => Math.hypot(b.v, b.dynamics.side)
export const stationary = (b: Bus) =>
  speedOf(b) < D.holdSpeed && Math.abs(b.dynamics.yawRate) < D.stopYaw

export function halt(b: Bus) {
  b.v = b.acc = b.dynamics.side = b.dynamics.yawRate = 0
  b.dynamics.tcs = false
  b.dynamics.powerScale = 1
  for (const w of b.dynamics.wheels) {
    w.omega = w.ratio = w.angle = w.usage = 0
    w.abs = false
  }
}

function steering(b: Bus, right: number, guide?: Guidance) {
  const m = C.chassis[b.model],
    half = C.wheel.halfTrack,
    speed = speedOf(b)
  const lock = Math.atan(m.wheelbase / (m.wheelbase / Math.tan(S.innerLock) + half))
  const limit = S.fastLock + (lock - S.fastLock) / (1 + (speed / S.speedScale) ** 2)
  const limitGuide = guide ? Math.max(limit, S.minGuideLock) : limit
  // Rear slip towards +X calls for a small right counter-steer. The driver
  // always has priority at full lock. The rack unwinds when input is released.
  const rearSide =
    b.dynamics.side + b.dynamics.yawRate * (m.wheelbase * (1 - m.rearFraction) - b.payload.z)
  const counter = clamp(
    S.counterGain * Math.atan2(rearSide, Math.max(S.slipSpeed, Math.abs(b.v))),
    -S.counterLimit,
    S.counterLimit,
  )
  const target = clamp(
    (guide?.steer ?? 0) + right * limit + counter * (1 - Math.abs(right)),
    -limitGuide,
    limitGuide,
  )
  const rate = Math.abs(target) < Math.abs(b.steer) ? S.returnRate : S.rate
  b.steer += clamp((target - b.steer) * S.response, -rate, rate) * dt
  const curvature = Math.tan(b.steer) / m.wheelbase
  for (let i = 0; i < 2; i++) {
    b.dynamics.wheels[i].steer = Math.atan2(curvature * m.wheelbase, 1 - wheelX(i) * curvature)
  }
}

function motor(b: Bus, throttle: number, reverse: boolean, grade: number, upgrade: number) {
  const m = C.chassis[b.model],
    d = b.dynamics,
    diesel = b.model === 'ikarus'
  const speed = Math.abs(b.v)
  const maxDrive = Math.min(m.driveForce, m.drivePower / Math.max(1, speed))
  let force = maxDrive
  if (diesel) {
    const { gear, rpm } = dieselDrive(b.v)
    force *= 1 - D.torqueDrop * ((rpm - D.peakRpm) / D.rpmRange) ** 2
    if (gear > 0 && rpm > D.shiftRpm) force *= D.shiftFactor
  }
  // Passenger-friendly throttle map with steering assistance. Manual mode
  // exposes all of the low-speed torque, including on an icy departure.
  const dir = reverse ? -1 : 1
  d.pedal = clamp(d.pedal + (dt * (throttle > 0 ? 1 : -1)) / S.launchTime, 0, 1)
  if (b.assist) {
    const i = Number(diesel)
    const target = Math.min(S.comfortAccel[i] * d.pedal, S.assistPower[i] / Math.max(1, speed))
    force = Math.min(
      force,
      m.mass * Math.max(0, target + dir * grade * C.gravity * S.gradeCompensation),
    )
  }
  const slip = Math.max(d.wheels[2].ratio * dir, d.wheels[3].ratio * dir)
  d.tcs = b.tcs && throttle > 0 && slip > (d.tcs ? A.spinEnd : A.spinStart)
  d.powerScale = b.tcs ? clamp(d.powerScale + dt * (d.tcs ? -A.cutRate : A.restoreRate), 0, 1) : 1
  if (dir * b.v >= (reverse ? D.reverseLimit : D.forwardLimit)) return 0
  // Equal torque to the two outputs of an open rear differential.
  return (dir * force * throttle * d.powerScale * (1 + D.motorUpgrade * upgrade) * C.wheel.radius) / 2
}

export function advanceChassis(
  b: Bus,
  h: Input,
  powered: boolean,
  storm: number,
  up: VehicleUpgrades,
  guide?: Guidance,
  probe?: RoadProbe,
  bed?: Snowpack,
  adapter?: WorldAdapter,
) {
  const m = C.chassis[b.model],
    d = b.dynamics
  const grade = sampleSuspension(
    b,
    storm,
    up.tyres,
    probe,
    bed,
    adapter ? (p, rise, branch) => adapter.roadHit(p, rise, branch) : undefined,
  )
  steering(b, h.right, guide)
  const reverse = h.reverse && b.v < D.reverseEngage
  const automatic = guide ? clamp((b.v - guide.speed) * S.speedGain, 0, D.service) : 0
  const demand = h.brake
    ? D.emergency
    : b.doors || !b.driver
      ? D.service
      : Math.max(automatic, -h.forward * D.service)
  const service = airBrakes(b, demand, powered)
  const retarder = h.retarder && powered && b.model === 'skoda'
  b.brakeLights = !!b.driver && (service > 0 || retarder) && (powered || b.battery > 0)
  const mass = m.mass + b.payload.kg
  const z = comZ(b.model) + b.payload.z
  const throttle =
    powered &&
    !b.doors &&
    b.open === 0 &&
    b.driver &&
    b.branch >= 0 &&
    !retarder &&
    !demand &&
    b.airBar >= C.air.springAt
      ? Math.max(0, h.forward)
      : 0
  const drive = motor(b, throttle, reverse, grade.pitch, up.motor)
  const gear = b.model === 'ikarus' ? dieselDrive(b.v).gear : 0
  const dieselCoast =
    gear > 0 ? D.dieselCoast * (1 + Math.max(0, 4 - gear) * 0.28) : D.dieselCoast
  const regen =
    (retarder
      ? D.retarder
      : powered && !throttle && !service
        ? b.model === 'skoda'
          ? D.coastRegen
          : dieselCoast
        : 0) * Math.min(1, Math.abs(b.v) / D.regenFadeSpeed)
  const hold = stationary(b) && !throttle
  let forward = 0,
    right = 0,
    moment = 0
  const r = -d.yawRate // positive for a right turn in the forward/right plane
  for (const [i, w] of d.wheels.entries()) {
    const axle = i < 2 ? 0 : 1,
      x = wheelX(i) - b.payload.x,
      f = z - wheelZ(b.model, i)
    const c = Math.cos(w.steer),
      s = Math.sin(w.steer)
    // Local contact velocity is vCOM + ω×r, projected into the wheel frame.
    const u = b.v - r * x,
      v = d.side + r * f
    const vx = c * u + s * v,
      vy = c * v - s * u
    const request =
      ((service * (axle ? 1 - D.frontBias : D.frontBias) + (axle ? regen : 0)) *
        m.mass *
        C.wheel.radius) /
      2
    const peak = (D.emergency * m.mass * C.wheel.radius) / 2
    const slip = -w.ratio * Math.sign(vx)
    w.abs =
      b.abs &&
      request > 0 &&
      Math.abs(vx) > A.absMinSpeed &&
      slip > (w.abs ? A.absReapply : A.absRelease)
    if (w.abs && !hold) b.airBar = Math.max(0, b.airBar - 0.055 * dt)
    const target = w.abs ? 0 : request
    const rise = b.abs && w.pressure > 0 && slip > A.absReapply ? A.absFillRate : D.brakeRise
    w.pressure = clamp(
      target,
      Math.max(0, w.pressure - peak * dt * (w.abs ? A.absDumpRate : D.brakeRelease)),
      w.pressure + peak * dt * rise,
    )
    w.drag = 0
    if (hold) continue
    const tyre = solveTyre(w, axle, vx, vy, axle ? drive : 0, w.pressure)
    // Rolling loss is speed-regularised and cannot reverse a creeping vehicle.
    const loss = C.surfaces[w.surface].resistance + (w.deep ? C.road.deepSnowDrag : 0)
    // Ploughing resistance depends on unbroken snow ahead of the tyre.
    // Viscous drag grows with immersion and speed. Both oppose motion
    // independently of axle torque and vanish continuously at zero speed.
    const snow = C.snow
    const loose = Math.max(0, w.depth - w.sink) / snow.shoulderDepth
    const immersed = (w.sink + w.wet * w.depth) / snow.shoulderDepth
    const plough = snow.plough * loose ** 2 * Math.tanh(vx / snow.creep)
    const viscous = snow.viscosity * immersed * Math.tanh(vx / snow.viscousSpeed)
    const wall = snow.lateralDrag * immersed * Math.tanh(vy / snow.creep)
    w.drag = w.load * Math.hypot(plough + viscous, wall)
    const fx = tyre.long - w.load * (loss * clamp(vx, -1, 1) + plough + viscous)
    const fy = tyre.lateral - w.load * wall
    const long = fx * c - fy * s,
      lateral = fx * s + fy * c
    forward += long
    right += lateral
    moment += f * lateral - x * long
  }
  if (hold) {
    halt(b)
    integrateSuspension(b, mass * C.gravity * grade.pitch, mass * C.gravity * grade.roll)
    return
  }
  integrateSuspension(b, forward, right)
  const previous = b.v
  const nextRate = clamp(r + (dt * moment) / (m.yawInertia + b.payload.yaw), -D.spinLimit, D.spinLimit)
  const turn = (dt * (r + nextRate)) / 2
  // Integrate translation in the old inertial frame, then rotate the
  // velocity into the new body frame. A sliding bus keeps its momentum.
  const u = b.v + dt * ((forward - D.aero * b.v * Math.abs(b.v)) / mass - C.gravity * grade.pitch)
  const v = d.side + dt * (right / mass - C.gravity * grade.roll)
  d.yawRate = -nextRate
  b.v = clamp(u * Math.cos(turn) + v * Math.sin(turn), -D.forwardLimit, D.forwardLimit)
  if (reverse && b.v < -D.reverseLimit && previous >= -D.reverseLimit) b.v = -D.reverseLimit
  d.side = clamp(v * Math.cos(turn) - u * Math.sin(turn), -D.lateralLimit, D.lateralLimit)
  if (!throttle && stationary(b)) {
    halt(b)
    return
  }
  b.acc = (b.v - previous) / dt
  const center = world(
    b,
    b.payload.x + dt * v,
    z - dt * clamp(u, reverse ? -D.reverseLimit : -D.forwardLimit, D.forwardLimit),
  )
  b.yaw -= turn
  Object.assign(b, world({ ...center, yaw: b.yaw }, -b.payload.x, -z))
  b.travel += b.v * dt
}
