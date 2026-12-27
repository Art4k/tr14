import { fleet } from '../shared/fleet.ts'
import { mail, outpost, capacity } from '../shared/expedition.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, newPlayer, step, action, position, context, goal } from '../shared/game.ts'
import { idle, contact, live } from '../shared/vehicle.ts'
import { site, world, dist, line } from '../shared/route.ts'
function setup() {
  const g = fresh()
  g.phase = 'play'
  const p = (g.players.p = newPlayer('p', 'Rūta', 0))
  const h = idle(),
    tick = (n = 1) => {
      for (let k = 0; k < n; k++) step(g, { p: h }, 1 / 30)
    }
  const a = (key = 'interact', n = 0) => action(g, p, key, n)
  const puzzle = () => {
    a()
    assert.ok(p.puzzle)
    for (const n of p.pattern) a('digit', n)
  }
  return { g, p, h, tick, a, puzzle, b: g.bus }
}
test('inertia and manual pole reset, speed restriction, lamp counterplay and defeat', () => {
  const { g, p, h, tick, b } = setup()
  b.v = 15
  b.z = -639
  b.x = line(639)
  b.power = true
  b.poles = [true, true]
  b.driver = p.id
  g.grid[0] = true
  p.inside = true
  tick(4)
  assert(!b.poles[1])
  assert(b.v > 13)
  assert(!live(b, g.grid))
  b.driver = ''
  p.inside = false
  h.forward = 0
  tick(770)
  assert.equal(g.ghost, null)
  p.lamp = true
  tick(211)
  assert.equal(g.ghost, null)
  p.lamp = false
  tick(12000)
  assert.equal(g.phase, 'lost')
})
for (const [model, branch] of [
  ['skoda', 0],
  ['skoda', 1],
  ['ikarus', 0],
  ['ikarus', 1],
] as const)
  test(model + ' full solo trip with steering assist on branch ' + branch, () => {
    const { g, p, h, tick, a, puzzle, b } = setup()
    b.model = model
    a()
    assert(g.picked)
    a()
    assert(p.inside)
    a()
    assert.equal(b.driver, 'p')
    a('power')
    a('map', branch)
    a('heat')
    a()
    a('exit')
    const back = () => {
      Object.assign(p, world(b, 2.4, fleet[model].doors[0]))
      a()
      a()
      assert.equal(b.driver, 'p')
      a('doors')
      tick(30)
    }
    assert(b.poles.every((up) => up === (model === 'skoda')))
    back()
    const drive = (to: number) => {
      h.forward = 1
      let i = 0
      while (-b.z < to && i++ < 6500) {
        h.forward = b.v > 10.23 ? 0 : 1
        tick()
        if (i % 30 === 0)
          assert.ok(Math.abs(b.x - line(-b.z, branch)) < 2.6, 'drift ' + JSON.stringify(b))
      }
      assert.ok(i < 6500, 'stuck ' + JSON.stringify(b))
      h.forward = 0
      h.brake = true
      tick(132)
      h.brake = false
      assert.ok(b.v === 0)
      a('doors')
      tick(30)
      a()
      a('exit')
      assert(!p.inside)
    }
    for (const i of branch ? [7, 8, 3, 10, 5] : [6, 1, 8, 2, 9, 3, 4, 5]) {
      const s = i >= 6 ? mail[i - 6].s : [0, 416, 960, 1536, 1920, 2240][i]
      drive(s - 10)
      if (i >= 6) {
        Object.assign(p, outpost(i - 6, branch))
        a()
        assert.equal(p.satchel, i - 6)
      } else {
        const o = site(i, branch)
        Object.assign(p, { x: o.x - 1, z: o.z })
        if (i === 1 || i === 4) puzzle()
        else a()
      }
      if (i !== 5) back()
      if (i >= 6) assert(g.post[i - 6])
    }
    assert.equal(g.phase, 'won', goal(g) + context(g, p))
    assert.deepEqual(g.rescued, branch ? [false, true] : [true, true])
    assert.equal(g.post.filter(Boolean).length, 3)
    assert.deepEqual(g.relays, [!branch, !branch])
  })
test('concurrent seat, moving aisle, distinct contact points and revival', () => {
  const { p, g, b, tick, a } = setup()
  a()
  a()
  a()
  const q = (g.players.q = newPlayer('q', 'Dalia', 1))
  q.inside = true
  q.z = -3.6
  q.x = 0
  action(g, q, 'interact')
  assert.equal(b.driver, 'p')
  q.inside = true
  q.z = 0.23
  b.doors = false
  b.v = 13
  const start = position(g, q)
  tick(24)
  assert(dist(start, position(g, q)) > 8)
  assert.equal(q.z, 0.23)
  assert(Math.abs(contact(b, 1).x - contact(b, 0).x) > 0.54)
  q.down = 1
  q.health = 0
  q.z = -3.4
  a()
  assert(q.health > 0)
})
test('walking diagonally into the left flank slides along a rotated body', () => {
  const { p, g, h, b, tick } = setup()
  b.yaw = 0.255
  Object.assign(p, world(b, -1.52, -5.27))
  h.yaw = 0
  h.forward = -1
  h.right = 1
  tick(51)
  assert(p.z > -3.48)
  const q = position(g, p)
  assert(q.x < -1.32)
})
test('unpowered line, overspeed and cold dynamics are authoritative', () => {
  const { p, g, h, b, tick, a } = setup()
  a()
  a()
  a()
  b.poles = [true, true]
  b.power = true
  b.doors = false
  b.open = 0
  b.branch = 0
  g.grid[0] = false
  h.forward = 1
  tick(1300)
  assert(-b.z <= 419 && -b.z >= 417)
  assert.equal(b.v, 0)
  assert(!live(b, g.grid))
  const old = b.battery
  a('heat')
  tick(220)
  assert(b.battery < old)
  a('power')
  const m = b.z
  tick(10)
  assert.equal(m, b.z)
})
test('wrong pulse resets puzzle, duplicate inventory transfer cannot mint tools', () => {
  const { p, g, b, a } = setup()
  a()
  b.poles[1] = false
  Object.assign(p, world(b, 0, 6.45))
  a()
  const first = p.pattern[0]
  a('digit', first)
  a('digit', (p.pattern[1] % 4) + 1)
  assert.equal(p.cursor, 0)
  a('cancel')
  while (p.inv.length < capacity - 1) p.inv.push('tea')
  const n = g.store.length
  a('take', 1)
  assert.equal(g.store.length, n)
  p.inside = true
  p.z = 0
  a('take', 0)
  a('take', 0)
  assert.equal(g.store.length, n - 1)
  assert.equal(p.inv.length, capacity)
})
test('windscreen ices and snows over until cleared, horn and cabin light are separate controls', () => {
  const { p, b, tick, a } = setup()
  a('glass')
  assert(!b.glass)
  Object.assign(p, { inside: true, x: 0, z: -3.6 })
  for (const act of ['wipers', 'glass', 'cabin', 'horn', 'heat', 'lights', 'doors']) a(act)
  assert(!b.wipers && !b.glass && !b.cabin && b.horn === 0 && !b.heat && !b.lights && b.doors)
  tick(30 * 100)
  assert(b.snow > 0.9 && b.frost > 0.4)
  const ice = b.frost
  a()
  assert.equal(b.driver, 'p')
  a('wipers')
  tick(60)
  assert(b.snow === 0 && b.frost >= ice)
  a('glass')
  tick(30 * 16)
  assert.equal(b.frost, 0)
  a('cabin')
  assert(b.cabin && !b.lights)
  a('horn')
  assert(b.horn > 0)
  tick(30)
  assert.equal(b.horn, 0)
  b.battery = 0
  tick()
  assert(!b.cabin && !b.glass && !b.wipers)
  a('horn')
  assert.equal(b.horn, 0)
})
