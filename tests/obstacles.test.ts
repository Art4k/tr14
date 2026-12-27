import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, newPlayer, step, action, position, type Player } from '../shared/game.ts'
import { idle, topSpeed } from '../shared/vehicle.ts'
import { line, heading, site, world, local, dist } from '../shared/route.ts'
import { blocked, crossing, near, obstacles, river, touches, type Box } from '../shared/obstacles.ts'
const every = () => {
  const out: [number, Box][] = []
  for (let j = 0; j < 36; j++)
    for (const b of j >= 10 && j < 20 ? [0, 1] : [0]) for (const o of obstacles(j, b)) out.push([b, o])
  return out
}
function bus(s: number, branch = 0) {
  const g = fresh()
  g.phase = 'play'
  g.next = 1e9
  g.grid = [true, true]
  const p = (g.players.p = newPlayer('p', 'Rūta', 0))
  Object.assign(p, { inside: true, x: -0.651, z: -4.457 })
  Object.assign(g.bus, { driver: 'p', power: true, poles: [true, true], branch, doors: false, open: 0 })
  Object.assign(g.bus, { z: -s, x: line(s, branch), yaw: heading(s, branch), damaged: true })
  return { g, p, b: g.bus }
}
test('the lane is free along both lines and every stop can be reached on foot', () => {
  for (const branch of [0, 1])
    for (let s = 0; s <= 2244; s++) {
      const at = { x: line(s, branch), z: -s, yaw: heading(s, branch), w: 2.5, d: 11.3 }
      const o = near(s).find((o) => touches(at, o))
      assert(!o, branch + ' ' + s + ' ' + JSON.stringify(o))
    }
  for (let i = 0; i < 6; i++)
    for (const x of [-4.34, -3, -1]) {
      const o = site(i)
      assert(!blocked(near(-o.z), { x: o.x + x, z: o.z }), 'stop ' + i)
    }
})
test('the way from the road into every stop building is open', () => {
  for (const branch of [0, 1])
    for (let i = 0; i < 6; i++)
      for (const dz of [-0.4, -0.1, 0, 0.2, 0.4]) {
        const { g, p, b } = bus(i ? 130 : 600, branch)
        b.driver = ''
        const o = site(i, branch)
        Object.assign(p, { inside: false, x: o.x - 7.5, z: o.z + dz })
        for (let k = 0; k < 120; k++) step(g, { p: { ...idle(), right: 1 } }, 1 / 30)
        // The crate inside may stop the last step.
        assert(p.x > o.x - 1, [branch, i, dz, p.x - o.x].join(' '))
      }
})
test('nobody walks through a building, car, wall or tree, from any side', () => {
  const { g, p, b } = bus(0)
  b.driver = ''
  p.inside = false
  let tried = 0
  const kinds = new Set<string>()
  for (const [branch, o] of every())
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      b.branch = branch
      const from = world(o, dx * (o.w / 2 + 0.5), dz * (o.d / 2 + 0.5))
      if (Math.abs(from.x - line(-from.z, branch)) > 16 || blocked(near(-from.z), from)) continue
      Object.assign(p, from)
      const h = { ...idle(), forward: 1, yaw: Math.atan2(p.x - o.x, p.z - o.z) }
      let moved = 0
      for (let k = 0; k < 240; k++) {
        const old = { x: p.x, z: p.z }
        g.time = 10
        step(g, { p: h }, 1 / 30)
        p.temp = 37
        // Each probe starts with a fed, mobile walker, even after thousands of earlier probes.
        p.energy = 100
        assert(!p.down)
        moved += dist(old, p)
        const q = local(o, p)
        assert(Math.abs(q.x) >= o.w / 2 || Math.abs(q.z) >= o.d / 2, o.kind + JSON.stringify(p))
      }
      tried++
      if (moved > 0.1) kinds.add(o.kind)
    }
  assert(tried > 300, 'tried ' + tried)
  for (const k of ['car', 'garage', 'wall', 'tree', 'pole', 'fence', 'bench']) assert(kinds.has(k), k)
})
test('a parked car stops and damages the bus, which can back away', () => {
  const [, car] = every().find(
    ([, o]) => o.kind === 'car' && o.z < -100 && Math.abs(o.x - line(-o.z)) < 6,
  )!
  const { g, b } = bus(-car.z - 14)
  b.assist = false
  Object.assign(b, world(car, -car.side * 0.9, 12), { yaw: car.yaw })
  b.v = 9
  const h = { ...idle(), forward: 1 }
  for (let k = 0; k < 90 && b.v; k++) {
    step(g, { p: h }, 1 / 30)
    assert(!touches({ ...b, w: 2.5, d: 11.3 }, car))
  }
  assert(b.body < 92, 'body ' + b.body)
  // Leaving the lane also cost a collector. The crew realigns it before backing up.
  assert(!b.poles.every(Boolean))
  Object.assign(b, { poles: [true, true], grace: 20 })
  // The parked car can face either way. Measure reverse motion along the
  // bus axis and require increasing clearance without a heading reset.
  const stopped = { x: b.x, z: b.z, yaw: b.yaw }
  for (let k = 0; k < 150; k++) step(g, { p: { ...h, reverse: true } }, 1 / 30)
  assert(local(stopped, b).z > 1)
  assert(dist(b, car) > dist(stopped, car) + 1)
})
test('the bus gathers speed gently and tops out at 50 km/h', () => {
  const { g, b } = bus(130)
  const at: number[] = []
  for (let k = 0; k < 900; k++) {
    step(g, { p: { ...idle(), forward: 1 } }, 1 / 30)
    at.push(b.v)
  }
  assert(at[149] < 4.2, '5 s ' + at[149])
  assert(Math.max(...at) <= topSpeed && Math.max(...at) > 13)
  assert.equal(b.body, 100)
})
test('several people fit beside the driver while only the driver works the switches, the partition stays shut', () => {
  const { g, b, p } = bus(130)
  b.v = 5
  const crew: Player[] = ['q', 'r'].map((id, i) => {
    const q = (g.players[id] = newPlayer(id, id, i + 1))
    return Object.assign(q, { inside: true, x: 0, z: -3.2 + i * 0.5 })
  })
  const go = (right: number, forward: number, n: number) => {
    const h = { ...idle(), right, forward }
    for (let k = 0; k < n; k++) step(g, { p: idle(), q: h, r: h }, 1 / 30)
  }
  go(0, 1, 60)
  assert(crew.every((q) => q.z > -3.7))
  go(1, 0, 20)
  go(0, 1, 60)
  go(-1, 0, 40)
  for (const q of crew) assert(q.z < -4.5 && q.x < 0, JSON.stringify(q))
  assert(dist(position(g, crew[0]), position(g, p)) < 0.8)
  b.v = 0
  for (const act of ['power', 'lights', 'cabin', 'heat', 'wipers', 'glass', 'horn', 'assist', 'doors']) {
    action(g, crew[0], act)
    action(g, crew[1], act)
  }
  assert(b.power && !b.lights && !b.cabin && !b.heat && !b.wipers && !b.glass && b.horn === 0 && b.assist && !b.doors)
  action(g, crew[0], 'exit')
  assert(!b.doors)
  const outsider = (g.players.s = newPlayer('s', 's', 3))
  Object.assign(outsider, world(b, 2.4, -4.57), { inside: false })
  action(g, outsider, 'interact')
  assert(!b.doors)
  action(g, p, 'lights')
  action(g, p, 'horn')
  action(g, p, 'heat')
  action(g, p, 'cabin')
  action(g, p, 'wipers')
  action(g, p, 'glass')
  action(g, p, 'doors')
  assert(b.lights && b.horn > 0 && b.heat && b.cabin && b.wipers && b.glass && b.doors && b.driver === 'p')
  b.doors = false
  b.driver = ''
  action(g, outsider, 'interact')
  assert(b.doors)
  b.driver = 'p'
  b.doors = false
  b.v = 5
  go(0, -1, 60)
  assert(crew.every((q) => q.z < -4))
})
test('side streets stay open and nobody can step down to the river', () => {
  let streets = 0
  for (let s = 0; s < 2240; s += 32)
    if (crossing(s))
      for (const branch of s > 640 && s < 1280 ? [0, 1] : [0]) {
        streets++
        const street = { x: line(s, branch), z: -s, yaw: 0, w: 100, d: 8.4 }
        for (const o of near(s))
          if (o.kind !== 'car' && o.kind !== 'pole') assert(!touches(street, o), s + JSON.stringify(o))
      }
  assert(streets > 10)
  const { g, p, b } = bus(130)
  b.driver = ''
  for (const from of [river[0] - 12, river[0] + 40, river[1] + 12])
    for (const x of [-16.5, -11, -5, 5, 11, 16.5])
      for (let k = 0; k < 16; k++) {
        if (from === river[0] + 40 && Math.abs(x) > 6) continue
        Object.assign(p, { inside: false, x: line(from) + x, z: -from })
        for (let n = 0; n < 400; n++) {
          g.time = 10
          p.temp = 37
          p.energy = 100
          step(g, { p: { ...idle(), forward: 1, yaw: (k * Math.PI) / 8 } }, 1 / 30)
          const s = -p.z
          if (s > river[0] + 3 && s < river[1] - 3)
            assert(Math.abs(p.x - line(s)) < 9.35, [from, x, k, p.x - line(s), s].join(' '))
        }
      }
})
