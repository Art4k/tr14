import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { advanceChassis } from '../shared/busDynamics.ts'
import { action, fresh, newPlayer, seatsFor, step } from '../shared/game.ts'
import { noUpgrades } from '../shared/career.ts'
import { updatePayload } from '../shared/payload.ts'
import { snowpack } from '../shared/snowpack.ts'
import {
  attitude,
  bladeSweep,
  idle,
  newBus,
  vehicleStep,
  type Bus,
  type Input,
} from '../shared/vehicle.ts'
import { copyBus, interpolateBus } from '../client/vehicleSample.ts'
import { readTelemetry } from '../client/telemetry.ts'

const up = noUpgrades()
function rig(model: Bus['model'] = 'skoda') {
  const g = fresh()
  g.phase = 'play'
  g.bus = Object.assign(newBus(model), {
    driver: 'a',
    branch: 0,
    power: true,
    poles: [true, true],
    doors: false,
    open: 0,
    assist: false,
  })
  return g
}
function settle(b: Bus, depth = 0, input: Partial<Input> = {}, steps = 300) {
  const ground = () => ({
    height: 0,
    surface: depth ? ('snow' as const) : ('cleared' as const),
    deep: depth > 0.12,
    depth,
  })
  const bed = snowpack()
  for (let i = 0; i < steps; i++)
    advanceChassis(b, { ...idle(), ...input }, true, 0, up, undefined, ground, bed)
  return b.dynamics.wheels
}

for (const model of ['skoda', 'ikarus'] as const) {
  test(model + ' riders shift axle and corner loads, compress springs and leave deeper tracks', () => {
    const m = C.chassis[model]
    const loaded = () => {
      const g = rig(model)
      const seats = seatsFor(model)
      g.riders = seats.flatMap(({ z }, seat) => (z > 1 ? [{ seat, from: 0, to: 2, mood: 1 }] : []))
      updatePayload(g, seats)
      return g.bus
    }
    const b = loaded()
    assert(b.payload.z > 0 && b.payload.yaw > 0)
    const wheels = settle(b)
    const mass = m.mass + b.payload.kg
    const sum = wheels.reduce((f, w) => f + w.load, 0)
    assert(Math.abs(sum - mass * C.gravity) < 1)
    const rear = wheels[2].load + wheels[3].load
    assert(Math.abs(rear / sum - (m.rearFraction + b.payload.z / m.wheelbase)) < 0.0001)
    assert(rear / sum > m.rearFraction && b.dynamics.height < 0)
    const empty = settle(rig(model).bus, 0.24)
    const tracks = settle(loaded(), 0.24)
    assert(tracks[2].sink + tracks[3].sink > empty[2].sink + empty[3].sink)
    const full = rig(model)
    full.riders = seatsFor(model).map((_, seat) => ({ seat, from: 0, to: 2, mood: 1 }))
    updatePayload(full, seatsFor(model))
    const light = rig(model).bus
    settle(light, 0, { forward: 1 }, 240)
    settle(full.bus, 0, { forward: 1 }, 240)
    assert(light.v > full.bus.v && full.bus.v > 0)
  })
}

test('crew crossing the aisle transfers load without teleporting the floor, offline crew leave', () => {
  const g = rig()
  const b = g.bus
  const p = (g.players.a = Object.assign(newPlayer('a', 'driver', 0), {
    inside: true,
    x: -0.65,
    z: -4.46,
  }))
  const q = (g.players.b = Object.assign(newPlayer('b', 'crew', 1), { inside: true, x: -0.84, z: 2 }))
  g.rescued[0] = true
  step(g, {}, C.step)
  assert.equal(readTelemetry(b).payloadKg, C.occupants.kg * 3)
  const distribution = () => {
    const [fl, fr, rl, rr] = settle(b)
    return fl.load + rl.load - (fr.load + rr.load)
  }
  const left = distribution()
  const y = attitude(b).base
  q.x = 0.84
  updatePayload(g, seatsFor(b.model))
  assert(Math.abs(attitude(b).base - y) < 1e-8)
  assert(distribution() < left - 800)
  q.online = false
  p.inside = false
  updatePayload(g, seatsFor(b.model))
  assert.equal(b.payload.kg, C.occupants.kg)
})

test('service valve, doors, compressor governor and spring brakes share a bounded air supply', () => {
  const b = rig().bus
  b.power = false
  const drive = (input: Partial<Input>, steps: number) => {
    for (let i = 0; i < steps; i++) vehicleStep(b, { ...idle(), ...input }, [true, true], C.step, 0)
  }
  drive({ brake: true }, 30)
  const held = b.airBar
  assert(held < C.air.cutOut && b.lineBar === C.air.fullLine && b.brakeLights)
  drive({ brake: true }, 60)
  assert.equal(b.airBar, held)
  drive({}, 20)
  assert.equal(b.lineBar, 0)
  assert(!b.brakeLights)
  b.doors = true
  drive({}, 60)
  assert(b.airBar < held)
  b.doors = false
  for (let i = 0; i < 21; i++) {
    drive({ brake: true }, 20)
    drive({}, 20)
  }
  assert(b.airBar >= 0 && b.airBar < C.air.springAt)
  b.power = true
  drive({ forward: 1 }, 2)
  assert(b.compressor && b.v === 0)
  drive({}, 2800)
  assert.equal(b.airBar, C.air.cutOut)
  assert(!b.compressor)
  drive({ forward: 1 }, 90)
  assert(b.v > 0)
})

test('high beam is driver-only, draws more battery, switches back to dipped, and clears on lights off', () => {
  const g = rig()
  const p = (g.players.a = newPlayer('a', 'driver', 0))
  const q = (g.players.b = newPlayer('b', 'crew', 1))
  p.inside = q.inside = true
  const b = g.bus
  b.power = false
  action(g, q, 'beam')
  assert(!b.highBeam && !b.lights)
  action(g, p, 'beam')
  assert(b.highBeam && b.lights)
  const high = copyBus(b)
  action(g, p, 'beam')
  assert(!b.highBeam && b.lights)
  for (const bus of [b, high]) vehicleStep(bus, idle(), [true, true], 0.2, 0)
  assert(high.battery < b.battery)
  action(g, p, 'beam')
  action(g, p, 'lights')
  assert(!b.lights && !b.highBeam)
})

test('heat and ice affect wiping, interrupted cycles park and interpolation crosses phase zero', () => {
  const b = rig().bus
  b.frost = 0.85
  b.snow = 1
  b.wipers = true
  const dry = copyBus(b)
  dry.frost = 0
  for (const v of [b, dry]) vehicleStep(v, idle(), [true, true], 0.2, 0.7)
  assert(b.snow > 0 && b.wipePhase > 0 && b.wipePhase < dry.wipePhase)
  b.wipers = false
  b.glass = true
  for (let i = 0; i < 180; i++) vehicleStep(b, idle(), [true, true], C.step, 0.7)
  assert(b.frost < 0.85 && b.water > 0 && b.glassHeat > 0)
  assert.equal(b.wipePhase, 0)
  assert.equal(
    bladeSweep(interpolateBus({ ...b, wipePhase: 0.99 }, { ...b, wipePhase: 0.01 }, 0.5).wipePhase),
    0,
  )
})

test('loaded bus, air and glass follow the same fixed clock at 30, 60 and 144 Hz', () => {
  const results = [30, 60, 144].map((hz) => {
    const g = rig()
    g.rescued = [true, true]
    updatePayload(g, seatsFor('skoda'))
    const b = g.bus
    b.wipers = b.glass = true
    b.frost = 0.62
    for (let i = 0; i < hz * 6; i++)
      vehicleStep(b, { ...idle(), forward: i < hz * 4 ? 1 : -1 }, [true, true], 1 / hz, 0.59)
    assert(Math.abs(b.dynamics.remainder) < 1e-10)
    b.dynamics.remainder = 0
    return b
  })
  for (const b of results.slice(1)) assert.deepEqual(b, results[0])
})

test('turn signals are driver-only, auto-cancel after a turn, and hazard stays on', () => {
  const g = rig()
  const p = (g.players.a = newPlayer('a', 'driver', 0))
  const q = (g.players.b = newPlayer('b', 'crew', 1))
  p.inside = q.inside = true
  const b = g.bus
  action(g, q, 'signalLeft')
  assert.equal(b.signal, 0)
  action(g, p, 'signalLeft')
  assert.equal(b.signal, -1)
  b.steer = -0.35
  vehicleStep(b, idle(), [true, true], C.step, 0)
  assert.equal(b.signal, -1)
  assert.equal(b.signalArmed, true)
  b.steer = 0.02
  vehicleStep(b, idle(), [true, true], C.step, 0)
  assert.equal(b.signal, 0)
  action(g, p, 'hazard')
  assert.equal(b.signal, 2)
  b.steer = 0.4
  vehicleStep(b, idle(), [true, true], C.step, 0)
  b.steer = 0
  vehicleStep(b, idle(), [true, true], C.step, 0)
  assert.equal(b.signal, 2)
})

test('Ikarus coolant warms while running and cools when switched off, ABS vents air', () => {
  const b = rig('ikarus').bus
  const startTemp = b.coolant
  for (let i = 0; i < 600; i++) vehicleStep(b, { ...idle(), forward: 1 }, [true, true], C.step, 0)
  assert(b.coolant > startTemp + 15)
  const warmTemp = b.coolant
  b.power = false
  for (let i = 0; i < 600; i++) vehicleStep(b, idle(), [true, true], C.step, 0)
  assert(b.coolant < warmTemp)

  const iceBus = rig().bus
  iceBus.v = 11
  iceBus.power = false
  const airBefore = iceBus.airBar
  const iceRoad = () => ({ height: 0, surface: 'ice' as const, deep: false })
  for (let i = 0; i < 120; i++)
    advanceChassis(iceBus, { ...idle(), brake: true }, false, 0, up, undefined, iceRoad)
  assert(iceBus.airBar < airBefore - 0.1)
})
