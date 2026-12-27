import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fleet, modelOf, dieselDrive } from '../shared/fleet.ts'
import { fresh, newPlayer, action, context, seatsFor } from '../shared/game.ts'
import { buy } from '../shared/career.ts'
import { idle, live, newBus, vehicleStep, topSpeed } from '../shared/vehicle.ts'
import { heading, line } from '../shared/route.ts'

test('existing rooms and unknown identifiers use the original trolleybus', () => {
  assert.equal(newBus().model, 'skoda')
  for (const name of [undefined, null, 'constructor', {}, 'unknown'])
    assert.equal(modelOf(name), 'skoda')
  assert.equal(modelOf('ikarus'), 'ikarus')
  assert.equal(seatsFor('skoda').length, 16)
  const seats = seatsFor('ikarus')
  assert.equal(new Set(seats.map((s) => s.x + ',' + s.z)).size, 22)
})

test('all three Ikarus stairs allow boarding and leaving on the kerb side', () => {
  const g = fresh()
  g.phase = 'play'
  g.picked = true
  g.bus = newBus('ikarus')
  const p = newPlayer('one', 'Rūta', 0)
  g.players[p.id] = p
  for (const z of fleet.ikarus.doors) {
    p.x = 2.3
    p.z = z
    assert.equal(context(g, p), 'enter')
    action(g, p, 'interact')
    assert(p.inside)
    g.bus.doors = false
    action(g, p, 'exit')
    assert(p.inside)
    g.bus.doors = true
    action(g, p, 'exit')
    assert(!p.inside && p.x > 1.25)
    assert.equal(p.z, z)
  }
})

test('diesel is independent of poles and grid gates on the classic route', () => {
  const grid = [false, false]
  const bus = { ...newBus('ikarus'), power: true, driver: 'one', branch: 0, open: 0, doors: false }
  assert(live(bus, grid))
  assert(!live({ ...bus, model: 'skoda' }, grid))
  for (const s of [639.9, 1279.9]) {
    Object.assign(bus, { z: -s, x: line(s, 0), yaw: heading(s, 0), v: 12 })
    vehicleStep(bus, { ...idle(), forward: 1 }, grid, 1 / 30, 0)
    assert(-bus.z > s + 0.1 && bus.v > 11)
    assert.equal(bus.trip, 0)
    assert.equal(bus.electric, 100)
    assert.deepEqual(bus.poles, [false, false])
  }
})

test('diesel pulls through six ratios, steers, stops and reverses with closed doors', () => {
  const bus = { ...newBus('ikarus'), driver: 'one', branch: 0, power: true }
  const keys = { ...idle(), forward: 1 }
  const gears = new Set<number>()
  function drive(frames: number) {
    for (let i = 0; i < frames; i++) {
      vehicleStep(bus, keys, [true, true], 1 / 30, 0)
      const { gear, rpm } = dieselDrive(bus.v)
      gears.add(gear)
      assert(rpm >= 640 && rpm <= 2100 && bus.v <= topSpeed)
    }
  }
  drive(60)
  assert.equal(bus.v, 0)
  bus.doors = false
  drive(15)
  assert.equal(bus.v, 0)
  drive(720)
  assert.deepEqual([...gears], [1, 2, 3, 4, 5, 6])
  keys.brake = true
  keys.forward = 0
  drive(140)
  assert.equal(bus.v, 0)
  keys.brake = false
  keys.forward = 1
  keys.reverse = true
  keys.right = 1
  drive(40)
  assert(bus.steer > 0 && bus.v < 0 && gears.has(-1))
  assert.equal(bus.body, 100)
})

test('the diesel depot cannot spend tickets on pole catchers', () => {
  const g = fresh()
  g.bus = newBus('ikarus')
  g.career.cash = 200
  assert.equal(buy(g.career, g, 'poles'), false)
  assert.equal(g.career.cash, 200)
  assert.equal(buy(g.career, g, 'motor'), true)
  assert.equal(g.career.cash, 90)
})
