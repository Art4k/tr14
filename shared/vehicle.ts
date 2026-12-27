import { fleet, dieselDrive, type Model } from './fleet.ts'
import { elevation, grade, clamp, line, heading, sites, world, wireY } from './route.ts'
import { ground, roadOpen, nextRise } from './baltGeo.ts'
import { track, chainage, terminus } from './baltRoute.ts'
import { dist, local } from './route.ts'
import { near, touches } from './obstacles.ts'
import { noUpgrades, type Upgrades } from './career.ts'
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
  doors: true,
  open: 1,
  lights: false,
  cabin: false,
  heat: false,
  wipers: false,
  glass: false, // windscreen heater
  snow: 0, // loose snow on the windscreen, 0 to 1
  frost: 0, // ice on the windscreen, 0 to 1
  horn: 0, // seconds left to sound
  power: false,
  poles: [false, false],
  battery: 86,
  warm: -8,
  body: 100,
  electric: 100,
  trip: 0,
  fault: false,
  damaged: false,
  grace: 0,
})
// 50 km/h. Full power gives a loaded bus about 0.8 m/s² up to 25 km/h and less beyond.
export const topSpeed = 13.9
export type Bus = ReturnType<typeof newBus>
export const idle = () => ({
  forward: 0,
  right: 0,
  yaw: 0,
  sprint: false,
  brake: false,
  reverse: false,
})
export type Input = ReturnType<typeof idle>
export const wired = (b: Bus) => !b.district && b.model === 'skoda'
export const live = (b: Bus, grid: boolean[]) =>
  b.power &&
  (!wired(b) || b.poles.every(Boolean)) &&
  !b.fault &&
  b.trip <= 0 &&
  b.body > 0 &&
  (!wired(b) || grid.every((on, i) => on || -b.z < sites[i ? 4 : 1].s + 2))
function levelAt(b: Bus, x: number, z: number) {
  const pt = world(b, x, z)
  return ground(pt.x, pt.z) + (b.rise > 0 ? (nextRise(pt, b.rise) ?? b.rise) : 0)
}
function roadGrade(b: Bus) {
  const span = fleet[b.model].wheelbase
  return (levelAt(b, 0, -span / 2) - levelAt(b, 0, span / 2)) / span
}
export function attitude(b: Bus) {
  const half = fleet[b.model].wheelbase / 2
  if (b.district)
    return {
      pitch: Math.atan(roadGrade(b)) - clamp(b.acc, -5, 5) * 0.003,
      roll: Math.atan((levelAt(b, 1, 0) - levelAt(b, -1, 0)) / 2) + b.steer * Math.abs(b.v) * 0.009,
      base:
        (levelAt(b, 0, -half) + levelAt(b, 0, half)) * 0.5 +
        0.024 +
        (Math.abs(b.v) > 0.08 ? 0.006 * Math.sin(b.travel * 1.6) : 0),
    }
  const slope = grade(-b.z)
  return {
    pitch: Math.atan(slope * Math.cos(b.yaw)) - clamp(b.acc, -5, 5) * 0.003,
    roll: Math.atan(slope * Math.sin(b.yaw)) + b.steer * Math.abs(b.v) * 0.009,
    base: elevation(-b.z) + (Math.abs(b.v) > 0.08 ? 0.009 * Math.sin(b.travel * 1.6) : 0),
  }
}
// The roof rotates in YXZ order. Express each pivot in world space before
// intersecting its 6.51 m sphere with the actual four-metre wire segments.
export function pivot(b: Bus, i: number) {
  const { pitch, roll, base } = attitude(b)
  const dx = (i ? 1 : -1) * 0.344
  const x = dx * Math.cos(roll) - 3.42 * Math.sin(roll)
  const y = dx * Math.sin(roll) + 3.42 * Math.cos(roll)
  return {
    ...world(b, x, 0.12 * Math.cos(pitch) + y * Math.sin(pitch)),
    y: base + y * Math.cos(pitch) - 0.12 * Math.sin(pitch),
  }
}
export function contact(b: Bus, i: number) {
  const foot = pivot(b, i),
    route = Math.max(b.branch, 0)
  const sample = (s: number) => {
    const start = Math.floor(s / 4) * 4,
      t = (s - start) / 4
    return {
      x: line(start, route) * (1 - t) + line(start + 4, route) * t + (i ? 1 : -1) * 0.31,
      y: (elevation(start) + wireY(start)) * (1 - t) + (elevation(start + 4) + wireY(start + 4)) * t,
      z: -s,
    }
  }
  let far = -foot.z - 7,
    near = -foot.z
  for (let j = 0; j < 16; j++) {
    const s = (far + near) / 2,
      c = sample(s)
    if ((c.x - foot.x) ** 2 + (c.z - foot.z) ** 2 + (c.y - foot.y) ** 2 > 6.51 ** 2) far = s
    else near = s
  }
  const pt = sample((far + near) / 2)
  return { ...pt, reach: Math.abs(foot.x - pt.x) }
}
const wrap = (theta: number) => Math.atan2(Math.sin(theta), Math.cos(theta))

// Fictional auxiliary traction for 1615 on the unwired streets. With no
// steering input the guide follows the surveyed lane. Steering remains
// available to leave it. Reacquire gradually within one lane width.
function districtMotion(b: Bus, h: Input, dt: number, grip: number, body: number) {
  if (!b.v) return
  const route = b.branch
  const p = track(b.s, route)
  const guide =
    b.assist && Math.abs(h.right) < 0.02 && dist(p, b) < 3.25 && Math.abs(wrap(b.yaw - p.yaw)) < 0.8
  let next: { x: number; z: number; yaw: number }
  const end = terminus(route)
  let s = b.s
  if (guide) {
    const target = track(b.s + Math.max(8, Math.abs(b.v) * 1.8), route)
    const bend = Math.abs(wrap(target.yaw - p.yaw))
    const speed = Math.max(3.2, topSpeed / (1 + 3.1 * bend))
    if (b.v > speed) b.v = Math.max(speed, b.v - 3.8 * dt)
    s = clamp(b.s + b.v * dt, 0, end)
    const t = track(s, route)
    const f = Math.min(1, Math.abs(b.v) * dt * 0.48)
    const offset = local(p, b).x * (1 - f)
    next = { ...world(t, offset, 0), yaw: t.yaw + wrap(b.yaw - p.yaw) * (1 - f) }
    if (s === 0 || s === end) b.v = 0
  } else {
    const yaw = b.yaw - (b.v * Math.tan(b.steer) * dt * grip) / fleet[b.model].wheelbase
    next = { ...world({ ...b, yaw }, 0, -b.v * dt), yaw }
    s = chainage(next, route)
  }
  const rise = nextRise(next, b.rise, 1.22)
  if (rise === undefined || !roadOpen(next)) {
    if (Math.abs(b.v) > 0.8) b.body = Math.max(0, b.body - Math.abs(b.v) * 1.6 * (1 - 0.2 * body))
    b.v = 0
    return
  }
  b.travel += b.v * dt
  Object.assign(b, next, { s, rise })
}
export function vehicleStep(
  b: Bus,
  h: Input,
  grid: boolean[],
  dt: number,
  storm: number,
  up: Upgrades = noUpgrades(),
) {
  const s = b.district ? b.s : -b.z,
    route = Math.max(0, b.branch)
  const course = b.district ? track(s, route) : undefined
  const error = course ? local(course, b).x : b.x - line(s, route),
    yaw = course ? track(s + 5, route).yaw : heading(s, route)
  b.grace = Math.max(0, b.grace - Math.abs(b.v) * dt)
  b.trip = Math.max(0, b.trip - dt)
  b.open = clamp(b.open + dt * (b.doors ? 1.57 : -1.57), 0, 1)
  const ice = (s > 1090 && s < 1190) || (s > 1740 && s < 1810)
  // Winter tyres bite on ice and lose less in a storm.
  const grip =
    (ice ? 0.5 + 0.1 * up.tyres : 0.91 + 0.02 * up.tyres) - storm * 0.21 * (1 - 0.2 * up.tyres)
  const active = live(b, grid)
  const throttle =
    active && b.open === 0 && !b.doors && b.branch >= 0 && b.driver ? Math.max(0, h.forward) : 0
  const reverse = h.reverse && b.v < 0.15
  const stop = h.brake || h.forward < 0 || b.doors || !b.driver
  const steerTarget = clamp(
    (b.assist ? clamp(wrap(b.yaw - yaw) * 1.8 - error * 0.093, -0.47, 0.47) : 0) + h.right * 0.51,
    -0.55,
    0.55,
  )
  b.steer += (steerTarget - b.steer) * dt * 3.1
  const prev = b.v,
    from = { x: b.x, z: b.z, yaw: b.yaw }
  const motor = 1 + 0.12 * up.motor
  let push = Math.min(0.85, 6 / Math.max(1, Math.abs(b.v)))
  if (b.model === 'ikarus') {
    // Torque peaks near 1300 rpm and tails off on approach to each shift.
    const { rpm, gear } = dieselDrive(b.v)
    const torque = 1 - 0.19 * ((rpm - 1300) / 800) ** 2
    push = Math.min(1.055, 9.7 / Math.max(1, Math.abs(b.v))) * torque
    if (gear > 0 && rpm > 1990) push *= 0.68
  }
  const traction = throttle * motor * push * (reverse ? -1 : 1)
  const friction = stop ? (h.brake ? 5.25 : 3.71) * grip : throttle ? 0.089 : active ? 0.57 : 0.21
  // Gradient resistance while moving. The automatic hold prevents rolling at rest.
  const incline =
    (b.district ? roadGrade(b) : grade(s) * Math.cos(b.yaw)) * 2.1 * Math.min(1, Math.abs(b.v) / 4)
  b.v = clamp(b.v + dt * (traction - incline), -2.8, topSpeed)
  b.v = Math.sign(b.v) * Math.max(0, Math.abs(b.v) - friction * dt)
  b.acc = (b.v - prev) / dt
  if (b.district) {
    districtMotion(b, h, dt, grip, up.body)
  } else {
    b.yaw -= ((b.v * Math.tan(b.steer)) / fleet[b.model].wheelbase) * dt * grip
    b.yaw = clamp(b.yaw, -1.05, 1.05)
    b.x -= Math.sin(b.yaw) * b.v * dt
    b.z -= Math.cos(b.yaw) * b.v * dt
    b.travel += b.v * dt
    const ns = -b.z,
      lat = b.x - line(ns, route)
    if (Math.abs(lat) > 4.47) {
      b.body = Math.max(0, b.body - Math.abs(b.v) * 1.6 * (1 - 0.2 * up.body))
      b.v = 0
      b.x = line(ns, route) + Math.sign(lat) * 4.36
      b.yaw = heading(ns, route)
    }
    if (
      wired(b) &&
      b.grace <= 0 &&
      Math.abs(lat) > 2.57 + 0.35 * up.poles &&
      b.poles.every(Boolean) &&
      Math.abs(b.v) > 1
    )
      b.poles[lat > 0 ? 0 : 1] = false
    for (const gate of [640, 1280]) {
      if (wired(b) && s < gate && ns >= gate && b.v > 11.1 + 0.9 * up.poles) {
        b.poles[1] = false
        b.trip = 3
        b.electric = Math.max(0, b.electric - 13)
      }
    }
    for (let i = 0; i < 2; i++)
      if (wired(b) && !grid[i] && ns >= sites[i ? 4 : 1].s + 3) {
        b.z = -sites[i ? 4 : 1].s - 3
        b.v = 0
        b.yaw = heading(-b.z, route)
        b.x = line(-b.z, route)
      }
    if (b.z > 8 || b.z < -2244) {
      b.z = clamp(b.z, -2244, 8)
      b.v = 0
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
            ((b.lights ? 0.09 : 0) +
              (b.cabin ? 0.03 : 0) +
              (b.heat ? 0.27 : 0) +
              (b.glass ? 0.18 : 0) +
              (b.wipers ? 0.03 : 0))),
    0,
    100,
  )
  // Parked cars and street furniture stop the bus where it was before the step.
  const solid = b.district ? [] : near(-b.z)
  const hit = ({ x, z, yaw }: typeof from) => {
    const box = { x, z, yaw, w: 2.5, d: fleet[b.model].length }
    return solid.some((o) => touches(box, o))
  }
  if (hit(b) && !hit(from)) {
    if (Math.abs(prev) > 0.8) b.body = Math.max(0, b.body - Math.abs(prev) * 1.6 * (1 - 0.2 * up.body))
    Object.assign(b, from)
    b.v = 0
  }
  if (b.battery <= 0 && !active) b.lights = b.cabin = b.heat = b.glass = b.wipers = false
  b.horn = Math.max(0, b.horn - dt)
  b.snow = clamp(b.snow + dt * (b.wipers ? -0.7 : 0.012 + storm * 0.05), 0, 1)
  b.frost = clamp(
    b.frost + dt * (b.glass ? -0.07 : (0.004 + storm * 0.01) * (b.warm > 10 ? 0.4 : 1)),
    0,
    1,
  )
  b.warm +=
    ((b.heat ? (b.doors ? 2 : 23 + 4 * up.heat) : b.doors ? -23 : -7) - b.warm) *
    dt *
    (b.doors ? 0.041 : 0.022 * (b.heat ? 1 + 0.4 * up.heat : 1))
}
