import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUS_PHYSICS_CONFIG as C, type RoadSurface } from '../shared/busPhysicsConfig.ts'
import { advanceChassis } from '../shared/busDynamics.ts'
import { attitude, idle, live, newBus, vehicleStep, type Bus, type Input } from '../shared/vehicle.ts'
import { type RoadProbe, roadHit } from '../shared/winterRoad.ts'
import { noUpgrades } from '../shared/career.ts'
import { action, fresh, newPlayer } from '../shared/game.ts'
import { solveTyre, tyreGain } from '../shared/tyre.ts'
import { copyBus, interpolateBus } from '../client/vehicleSample.ts'
import { readTelemetry, subscribeTelemetry, publishTelemetry } from '../client/telemetry.ts'

const ready = (v = 0): Bus =>
  Object.assign(newBus(), {
    v,
    driver: 'a',
    power: true,
    poles: [true, true],
    doors: false,
    open: 0,
    branch: 0,
    assist: false,
  })
const flat =
  (surface: RoadSurface): RoadProbe =>
  () => ({ height: 0, surface, deep: false })
const up = noUpgrades()
function run(b: Bus, time: number, input: Partial<Input>, road: RoadProbe) {
  const h = { ...idle(), ...input }
  for (let i = 0; i < Math.round(time / C.step); i++) advanceChassis(b, h, true, 0, up, undefined, road)
}

test('the 60 Hz clock produces the same bus motion at 30, 60 and 144 frames per second', () => {
  const results = [30, 60, 144].map((hz) => {
    const b = ready()
    for (let i = 0; i < hz * 6; i++)
      vehicleStep(
        b,
        {
          ...idle(),
          forward: i < hz * 4 ? 1 : 0,
          brake: i >= hz * 5,
          right: i >= hz * 3 && i < hz * 4 ? 0.21 : 0,
        },
        [true, true],
        1 / hz,
        0.24,
      )
    return b
  })
  for (const b of results.slice(1)) {
    assert(Math.abs(b.dynamics.remainder) < 1e-10)
    b.dynamics.remainder = 0
    assert.deepEqual(b, results[0])
  }
  assert(results[0].x > 0 && results[0].z < -10)
})
test('suspension carries static weight, transfers load under braking, power and cornering', () => {
  const b = ready(9),
    road = flat('cleared')
  run(b, C.step, {}, road)
  const [fl, fr, rl, rr] = b.dynamics.wheels
  const load = fl.load + fr.load + rl.load + rr.load
  assert(Math.abs(load - C.chassis.skoda.mass * C.gravity) < 1)
  assert(rl.load > fl.load)
  run(b, 0.55, { brake: true }, road)
  assert(fl.load > rl.load && attitude(b).pitch < -0.005)
  const c = ready()
  run(c, 0.65, { forward: 1 }, road)
  assert(
    attitude(c).pitch > 0.002 && c.dynamics.wheels[2].load > (load * C.chassis.skoda.rearFraction) / 2,
  )
  const d = ready(9)
  run(d, 0.8, { right: 0.7 }, road)
  assert(d.dynamics.wheels[0].load > d.dynamics.wheels[1].load && attitude(d).roll > 0)
  const e = ready()
  run(e, C.step, {}, (x, z) => ({ height: x < 0 && z < 0 ? -0.4 : 0, surface: 'snow', deep: false }))
  assert(e.dynamics.wheels[0].load === 0)
})
test('Ackermann steering reaches 45° at the inside wheel and unwinds on release', () => {
  const b = ready()
  run(b, 3, { right: 1 }, flat('cleared'))
  const [l, r] = b.dynamics.wheels
  assert(Math.abs(r.steer - C.steering.innerLock) < 0.001 && r.steer > l.steer)
  const axes = C.chassis.skoda.wheelbase * (1 / Math.tan(l.steer) - 1 / Math.tan(r.steer))
  assert(Math.abs(axes - 2 * C.wheel.halfTrack) < 1e-6)
  run(b, 2, {}, flat('cleared'))
  assert(Math.abs(b.steer) < 0.001)
})
test('smooth peak and combined-slip ellipse under lateral scrub and wheelspin', () => {
  const curve = (q: number) => q * tyreGain(q * q)
  assert(curve(0.5) < curve(1) && curve(1) > curve(2) && curve(8) > 0)
  assert(Math.abs(curve(1.001) - curve(0.999)) < 0.00001)
  const w = ready().dynamics.wheels[2]
  w.mu = 0.4
  w.load = 32500
  w.omega = 10 / C.wheel.radius
  const pure = solveTyre(w, 1, 10, 1.3, 0, 0)
  w.omega = 30 / C.wheel.radius
  const combined = solveTyre(w, 1, 10, 1.3, 13000, 0)
  assert(Math.abs(combined.lateral) < Math.abs(pure.lateral) * 0.2)
  assert(Math.hypot(combined.long, combined.lateral / C.tyre.lateralGrip) <= w.mu * w.load)
})
test('different road samples on each side cause yaw toward the higher grip when braking', () => {
  const b = ready(12)
  run(b, 0.6, { brake: true }, (x) => ({ height: 0, surface: x < 0 ? 'cleared' : 'ice', deep: false }))
  assert.deepEqual(
    b.dynamics.wheels.map((w) => w.surface),
    ['cleared', 'ice', 'cleared', 'ice'],
  )
  assert(b.yaw > 0 && b.dynamics.yawRate > 0)
  const sample = (x: number, z: number) => roadHit({ x, z }, false, 0, 0).surface
  assert.equal(sample(-1, 0), 'cleared')
  assert.equal(sample(0, 0), 'snow')
  assert.equal(sample(0.45, 0), 'slush')
  assert.equal(sample(0, -1100), 'ice')
})
test('ABS cycles, restores authority on ice and shortens the locked-wheel stop', () => {
  const stop = (surface: RoadSurface, abs: boolean) => {
    const b = ready(12)
    b.abs = abs
    let cycles = 0,
      locked = 0
    for (let i = 0; i < 1000 && b.v > 0; i++) {
      const w = b.dynamics.wheels[0],
        pulsing = w.abs
      run(b, C.step, { brake: true }, flat(surface))
      if (w.abs && !pulsing) cycles++
      if (w.omega === 0 && b.v > 3) locked++
    }
    assert.equal(b.v, 0)
    return { distance: -b.z, cycles, locked }
  }
  const ice = stop('ice', true),
    lock = stop('ice', false)
  assert(ice.cycles > 3 && ice.locked < lock.locked && lock.cycles === 0)
  assert(ice.distance < lock.distance && ice.distance > stop('cleared', true).distance * 3)
  const a = ready(12),
    b = ready(12)
  b.abs = false
  for (const bus of [a, b]) run(bus, 2, { brake: true, right: 1 }, flat('ice'))
  assert(Math.abs(a.yaw) > Math.abs(b.yaw) * 2)
})
test('RWD can spin on ice, TCS cuts torque, and rear retarder can yaw the trolleybus', () => {
  const a = ready(),
    b = ready()
  b.tcs = false
  for (const bus of [a, b]) run(bus, 1, { forward: 1 }, flat('ice'))
  assert(b.dynamics.wheels[2].omega > a.dynamics.wheels[2].omega * 2)
  assert(b.dynamics.wheels[2].ratio > 1 && Math.abs(b.dynamics.wheels[0].ratio) < 0.1)
  assert(a.dynamics.powerScale < 1)
  const c = ready(11)
  c.abs = false
  run(c, 2, { retarder: true, right: 0.65 }, flat('ice'))
  assert.equal(c.dynamics.wheels[0].pressure, 0)
  assert(c.dynamics.wheels[2].pressure > 0)
  run(c, 8, { retarder: true }, flat('ice'))
  assert(Math.abs(c.yaw) > Math.PI)
})
test('parked brakes hold a slope and a dewire leaves momentum and service brakes', () => {
  const b = ready()
  run(b, 20, { brake: true }, (x, z) => ({ height: x * 0.05 - z * 0.09, surface: 'ice', deep: false }))
  assert.deepEqual([b.x, b.z, b.yaw, b.v, b.dynamics.side], [0, 0, 0, 0, 0])
  assert(b.dynamics.wheels.every((w) => w.omega === 0))
  const c = ready(7)
  c.x = C.catenary.reach + 0.1
  vehicleStep(c, { ...idle(), forward: 1 }, [true, true], C.step, 0)
  assert(!live(c, [true, true]) && c.v > 6.9)
  for (let i = 0; i < 250; i++) vehicleStep(c, { ...idle(), brake: true }, [true, true], C.step, 0)
  assert.equal(c.v, 0)
})
test('only the driver sets aids and telemetry cannot mutate nested snapshot state', () => {
  const g = fresh()
  g.phase = 'play'
  g.bus = ready()
  const p = (g.players.a = newPlayer('a', 'A', 0)),
    q = (g.players.b = newPlayer('b', 'B', 1))
  p.inside = q.inside = true
  for (const k of ['abs', 'tcs'] as const) {
    action(g, q, k, 2)
    assert(g.bus[k])
    action(g, p, k, 2)
    assert(!g.bus[k])
  }
  const before = structuredClone(g.bus),
    b = copyBus(g.bus)
  run(b, 0.2, { forward: 1 }, flat('ice'))
  const mid = interpolateBus(g.bus, b, 0.5)
  assert(mid.z < 0 && mid.z > b.z)
  assert.deepEqual(g.bus, before)
  let count = 0
  const unsubscribe = subscribeTelemetry((t) => {
    count++
    assert(Object.isFrozen(t.wheels[0]))
  })
  publishTelemetry(b)
  unsubscribe()
  publishTelemetry(b)
  assert.equal(count, 1)
  const t = readTelemetry(b)
  assert(Object.isFrozen(t) && Object.isFrozen(t.wheels) && t.wheels.length === 4)
  assert(t.speedKmh > 0 && t.wheels[3].rpm > 0)
})

test('mixed-surface endurance run stays finite across crests, slides, full lock and torque cuts', () => {
  let seed = 119
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const surface: RoadSurface[] = ['cleared', 'snow', 'slush', 'ice']
  const probe: RoadProbe = (x, z) => ({
    height: 0.24 * Math.sin(z * 0.36) + 0.18 * Math.cos(x * 0.45),
    surface: surface[Math.floor(Math.abs(x * 0.35 + z * 0.13)) % surface.length],
    deep: x > 1 && z < 0,
  })
  for (const model of ['skoda', 'ikarus'] as const) {
    const b = ready(10)
    b.model = model
    for (let leg = 0; leg < 500; leg++) {
      b.abs = next() > 0.5
      b.tcs = next() > 0.5
      const input = {
        ...idle(),
        forward: next() > 0.23 ? 1 : -1,
        right: next() * 2 - 1,
        reverse: next() < 0.1,
        brake: next() < 0.12,
        retarder: next() < 0.08,
      }
      for (let i = 0; i < 60; i++) {
        advanceChassis(b, input, true, next(), up, undefined, probe)
        const d = b.dynamics
        assert(
          [b.x, b.z, b.yaw, b.acc, d.height, d.rollRate, d.pitchRate, d.heaveRate].every(
            Number.isFinite,
          ),
        )
        assert(
          Math.abs(b.v) <= C.drivetrain.forwardLimit && Math.abs(d.side) <= C.drivetrain.lateralLimit,
        )
        assert(
          Math.abs(d.yawRate) <= C.drivetrain.spinLimit && Math.abs(d.roll) <= C.suspension.maxSlope,
        )
        for (const w of d.wheels) {
          assert(w.load >= 0 && w.load <= C.suspension.maxLoad && w.usage <= 1)
          assert(
            Math.abs(w.omega) <= C.wheel.maxOmega &&
              Number.isFinite(w.ratio) &&
              Number.isFinite(w.angle),
          )
        }
      }
    }
  }
})
test('invalid input samples cannot poison the fixed step clock or wheel state', () => {
  const b = ready()
  for (const dt of [0, -1, NaN, Infinity, C.step, 12])
    vehicleStep(b, { ...idle(), forward: NaN, right: Infinity }, [true, true], dt, NaN)
  assert.equal(b.v, 0)
  assert(b.dynamics.wheels.every((w) => Number.isFinite(w.load) && Number.isFinite(w.mu)))
  assert(Number.isFinite(b.dynamics.remainder) && Number.isFinite(b.steer))
})
