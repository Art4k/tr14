import test from 'node:test'
import assert from 'node:assert/strict'
import { newPlayer, action, step, context, walk, fresh, target } from '../shared/game.ts'
import {
  mail,
  delivered,
  gridBasis,
  outpost,
  quota,
  destination,
  capacity,
} from '../shared/expedition.ts'
import { elevation, grade, world, site, sites, line, heading, dist, wireY } from '../shared/route.ts'
import { crossing } from '../shared/obstacles.ts'
import { idle, contact, newBus, pivot } from '../shared/vehicle.ts'
function session() {
  const g = fresh()
  const p = (g.players.a = newPlayer('a', 'Ūla', 0))
  const q = (g.players.b = newPlayer('b', 'Jonas', 1))
  g.phase = 'play'
  action(g, p, 'interact')
  return { g, p, q, b: g.bus }
}
test('all six side streets can be walked both ways and either wire loop reaches its post box', () => {
  for (const r of [0, 1])
    for (const [i, m] of mail.entries()) {
      const { g, p, b } = session()
      assert(crossing(m.s))
      b.branch = r
      const side = Math.sign(m.dx),
        road = line(m.s, r)
      Object.assign(p, { x: road + side * 2, z: -m.s })
      for (const direction of [side, -side]) {
        const targetX = direction === side ? road + m.dx : road + side * 2
        for (let n = 0; n < 460 && Math.abs(p.x - targetX) > 0.15; n++)
          walk(g, p, { ...idle(), right: direction }, 1 / 30)
        assert(Math.abs(p.x - targetX) < 0.2, m.label + ' ' + r + ' ' + p.x + ' expected ' + targetX)
        if (direction === side) {
          assert.equal(context(g, p), 'collect')
          action(g, p, 'interact')
          assert.equal(p.satchel, i)
        }
      }
    }
})
test('a walker can reach the front of a mailbox but cannot pass through a shop from behind', () => {
  const { g, p } = session()
  for (const i of mail.keys()) {
    const box = outpost(i, 0)
    Object.assign(p, box, { z: box.z + 5.1 })
    for (let n = 0; n < 36; n++) walk(g, p, { ...idle(), forward: 1 }, 1 / 30)
    assert(p.z >= box.z + 4.58 && p.z < box.z + 4.7, mail[i].label)
    assert.notEqual(context(g, p), 'collect')
    Object.assign(p, box)
    assert.equal(context(g, p), 'collect')
  }
})
test('concurrent collection is exclusive and loads only on boarding', () => {
  const { g, p, q, b } = session()
  b.power = true
  action(g, q, 'mark', 7)
  assert.deepEqual(target(g, p), outpost(1, 0))
  action(g, p, 'interact')
  assert.equal(delivered(g), 0)
  Object.assign(p, outpost(1, 0), { inside: false })
  Object.assign(q, p, { id: 'b', inv: [] })
  action(g, p, 'interact')
  action(g, q, 'interact')
  assert.equal(p.satchel, 1)
  assert.equal(q.satchel, -1)
  assert.notEqual(destination(g), 7)
  assert.equal(delivered(g), 0)
  Object.assign(p, outpost(2, 0))
  action(g, p, 'interact')
  assert.equal(p.satchel, 1)
  Object.assign(p, world(b, 2.4, -4.57))
  action(g, p, 'interact')
  assert.equal(delivered(g), 1)
  assert.equal(p.satchel, -1)
  assert.equal(p.inv.at(-1), mail[1].reward)
  Object.assign(q, outpost(1, 0))
  assert.notEqual(context(g, q), 'collect')
})
test('shelter checks proximity, delivery, rescue and the rest of the crew', () => {
  const { g, p, q, b } = session()
  Object.assign(p, site(5), { x: site(5).x - 1.42 })
  Object.assign(b, { x: line(2240), z: -2240 })
  Object.assign(q, { inside: true, x: 0, z: 0 })
  action(g, p, 'interact')
  assert.equal(g.phase, 'play')
  g.post.fill(true, 0, quota)
  action(g, p, 'interact')
  assert.equal(g.phase, 'play')
  g.rescued[1] = true
  q.inside = false
  action(g, p, 'interact')
  assert.equal(g.phase, 'play')
  q.inside = true
  action(g, p, 'interact')
  assert.equal(g.phase, 'won')
})
test('sharing, locker limits, a cooked meal and radio scan are authoritative', () => {
  const { g, p, q, b } = session()
  const basis = gridBasis(g, p, 'give')
  q.x += 7
  assert.notEqual(gridBasis(g, p, 'give'), basis)
  action(g, p, 'give', 0)
  assert.equal(q.inv.length, 2)
  q.x = p.x
  action(g, p, 'give', 0)
  assert.equal(q.inv.length, 3)
  assert(!p.inv.includes('food'))
  p.inside = q.inside = true
  action(g, q, 'cook')
  assert.equal(q.inv.length, 3)
  b.warm = 10
  b.heat = true
  p.temp = 31
  p.energy = 1
  q.energy = 5
  action(g, q, 'cook')
  assert.equal(q.inv.length, 1)
  assert.equal(p.temp, 37)
  assert.equal(p.energy, 100)
  assert.equal(q.energy, 100)
  p.inv = Array(capacity).fill('cell')
  p.z = 0
  const prev = g.store.length
  action(g, p, 'take', 0)
  assert.equal(g.store.length, prev)
  p.inv[0] = 'radio'
  action(g, p, 'use', 0)
  assert.equal(p.signal, 18)
  assert.equal(p.inv.length, capacity)
})
test('company slows exposure, squalls have advance warning, food enables sprint again', () => {
  const { g, p, q } = session()
  g.next = 0
  step(g, {}, 1 / 30)
  assert.equal(g.event, 'warning')
  const together = 36.8 - p.temp
  q.x += 10
  const before = p.temp
  step(g, {}, 1 / 30)
  assert(before - p.temp > together)
  for (let i = 0; i < 450; i++) step(g, {}, 1 / 30)
  assert.equal(g.event, 'gust')
  p.energy = 0
  const input = { ...idle(), sprint: true, right: 1 }
  const start = p.x
  walk(g, p, input, 1 / 30)
  const slow = p.x - start
  action(g, p, 'use', 0)
  const next = p.x
  walk(g, p, input, 1 / 30)
  assert(p.x - next > slow * 1.5)
})
test('real grades keep collectors on each sagging wire and platforms level', () => {
  let max = -Infinity,
    min = Infinity
  for (const branch of [0, 1])
    for (let s = 0; s <= 2240; s += 2) {
      max = Math.max(max, elevation(s))
      min = Math.min(min, elevation(s))
      assert(Math.abs(grade(s)) < 0.082)
      const b = { ...newBus(), branch, z: -s, x: line(s, branch), yaw: heading(s, branch) }
      for (const side of [0, 1]) {
        const c = contact(b, side)
        assert(Math.abs(c.y - elevation(-c.z) - wireY(-c.z)) < 0.02)
        const foot = pivot(b, side)
        assert(Math.abs(Math.hypot(dist(c, foot), c.y - foot.y) - 6.51) < 0.001)
      }
    }
  assert(max - min > 16)
  for (const { s } of sites) assert.equal(elevation(s - 6), elevation(s + 6))
  assert.equal(elevation(1840), 0)
})
