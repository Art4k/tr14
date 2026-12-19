import { clamp, line, heading, sites, world, wireY } from './route.ts'
import { near, touches } from './obstacles.ts'
export const newBus = () => ({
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
export const live = (b: Bus, grid: boolean[]) =>
  b.power &&
  b.poles.every(Boolean) &&
  !b.fault &&
  b.trip <= 0 &&
  b.body > 0 &&
  grid.every((on, i) => on || -b.z < sites[i ? 4 : 1].s + 2)
export function contact(b: Bus, i: number) {
  const foot = world(b, (i ? 1 : -1) * 0.344, 0.12)
  let s = -foot.z - 6
  const route = Math.max(b.branch, 0)
  for (let k = 0; k < 4; k++) {
    const dx = line(s, route) + (i ? 1 : -1) * 0.31 - foot.x
    s = -foot.z - Math.sqrt(Math.max(0, 6.51 ** 2 - (wireY(s) - 3.42) ** 2 - dx ** 2))
  }
  const lo = Math.floor(s / 4) * 4,
    t = (s - lo) / 4
  const x = (1 - t) * line(lo, route) + t * line(lo + 4, route) + (i ? 1 : -1) * 0.31
  return { x, z: -s, y: (1 - t) * wireY(lo) + t * wireY(lo + 4), reach: Math.abs(foot.x - x) }
}
export function vehicleStep(b: Bus, h: Input, grid: boolean[], dt: number, storm: number) {
  const s = -b.z,
    route = Math.max(0, b.branch)
  const error = b.x - line(s, route),
    yaw = heading(s, route)
  b.grace = Math.max(0, b.grace - Math.abs(b.v) * dt)
  b.trip = Math.max(0, b.trip - dt)
  b.open = clamp(b.open + dt * (b.doors ? 1.57 : -1.57), 0, 1)
  const ice = (s > 1090 && s < 1190) || (s > 1740 && s < 1810)
  const grip = (ice ? 0.5 : 0.91) - storm * 0.21
  const active = live(b, grid)
  const throttle =
    active && b.open === 0 && !b.doors && b.branch >= 0 && b.driver ? Math.max(0, h.forward) : 0
  const reverse = h.reverse && b.v < 0.15
  const stop = h.brake || h.forward < 0 || b.doors || !b.driver
  const steerTarget = clamp(
    (b.assist ? clamp((b.yaw - yaw) * 1.8 - error * 0.093, -0.47, 0.47) : 0) + h.right * 0.51,
    -0.55,
    0.55,
  )
  b.steer += (steerTarget - b.steer) * dt * 3.1
  const prev = b.v,
    from = { x: b.x, z: b.z, yaw: b.yaw }
  const traction = throttle * Math.min(0.85, 6 / Math.max(1, Math.abs(b.v))) * (reverse ? -1 : 1)
  const friction = stop ? (h.brake ? 5.25 : 3.71) * grip : throttle ? 0.089 : active ? 0.57 : 0.21
  b.v = clamp(b.v + dt * traction, -2.8, topSpeed)
  b.v = Math.sign(b.v) * Math.max(0, Math.abs(b.v) - friction * dt)
  b.acc = (b.v - prev) / dt
  b.yaw -= ((b.v * Math.tan(b.steer)) / 5.42) * dt * grip
  b.yaw = clamp(b.yaw, -1.05, 1.05)
  b.x -= Math.sin(b.yaw) * b.v * dt
  b.z -= Math.cos(b.yaw) * b.v * dt
  b.travel += b.v * dt
  const ns = -b.z,
    lat = b.x - line(ns, route)
  if (Math.abs(lat) > 4.47) {
    b.body = Math.max(0, b.body - Math.abs(b.v) * 1.6)
    b.v = 0
    b.x = line(ns, route) + Math.sign(lat) * 4.36
    b.yaw = heading(ns, route)
  }
  if (b.grace <= 0 && Math.abs(lat) > 2.57 && b.poles.every(Boolean) && Math.abs(b.v) > 1)
    b.poles[lat > 0 ? 0 : 1] = false
  for (const gate of [640, 1280]) {
    if (s < gate && ns >= gate && b.v > 11.1) {
      b.poles[1] = false
      b.trip = 3
      b.electric = Math.max(0, b.electric - 13)
    }
  }
  if (s < 1408 && ns >= 1408 && !b.damaged) {
    b.damaged = true
    b.fault = true
    b.electric = 43
  }
  for (let i = 0; i < 2; i++)
    if (!grid[i] && ns >= sites[i ? 4 : 1].s + 3) {
      b.z = -sites[i ? 4 : 1].s - 3
      b.v = 0
      b.yaw = heading(-b.z, route)
      b.x = line(-b.z, route)
    }
  if (b.z > 8 || b.z < -2244) {
    b.z = clamp(b.z, -2244, 8)
    b.v = 0
  }
  b.battery = clamp(
    b.battery +
      dt *
        (active
          ? 0.51
          : -(
              (b.lights ? 0.09 : 0) +
              (b.cabin ? 0.03 : 0) +
              (b.heat ? 0.27 : 0) +
              (b.glass ? 0.18 : 0) +
              (b.wipers ? 0.03 : 0)
            )),
    0,
    100,
  )
  // Parked cars and street furniture stop the bus where it was before the step.
  const solid = near(-b.z)
  const hit = (at: typeof from) => solid.some((o) => touches({ ...at, w: 2.5, d: 11.3 }, o))
  if (hit(b) && !hit(from)) {
    if (Math.abs(prev) > 0.8) b.body = Math.max(0, b.body - Math.abs(prev) * 1.6)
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
    ((b.heat ? (b.doors ? 2 : 23) : b.doors ? -23 : -7) - b.warm) * dt * (b.doors ? 0.041 : 0.022)
}
