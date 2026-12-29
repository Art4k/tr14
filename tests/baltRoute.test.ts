import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ground,
  clearedAt,
  nextRise,
  blockedAt,
  roadOpen,
  district,
  useDistrict,
} from '../shared/baltGeo.ts'
import { track, haltsAt, chainage, terminus, forkDistance } from '../shared/baltRoute.ts'
import { world, dist, local, sites, type Point } from '../shared/route.ts'
import { districtSpawn, action, context, step, fresh, newPlayer, phoneAt } from '../shared/game.ts'
import { idle, attitude } from '../shared/vehicle.ts'
import { buy, prepare, settle, traffic } from '../shared/career.ts'
import { coord, metresTo, placeName } from '../shared/expedition.ts'
const data = (name: string) => JSON.parse(readFileSync('public/baltupiai/' + name + '.json', 'utf8'))
useDistrict(data('map'), data('height'))
test('the depot workshop and payphone work at the Baltupiai departure stop', () => {
  const g = fresh()
  districtSpawn(g)
  const p = (g.players.a = newPlayer('a', 'Ūla', 0))
  districtSpawn(g, p)
  g.phase = 'play'
  g.career.cash = 1000
  assert.equal(haltsAt(0)[0].name, 'Didlaukio st.')
  assert.equal(placeName(0, 0, true), 'Didlaukio St.')
  assert.equal(placeName(5, 0, true), 'Mykolas Romeris University')
  assert(ground(p.x, p.z) >= 158 && ground(p.x, p.z) > ground(track(-480, 0).x, track(-480, 0).z) + 10)
  assert(!blockedAt(p.x, p.z))
  for (let id = 1; id < 12; id++) assert(metresTo(g, id) > 0)
  assert(buy(g.career, g, 'heat'))
  assert.equal(g.career.up.heat, 1)
  assert.equal(context(g, p), 'kit')
  action(g, p, 'interact')
  assert(!buy(g.career, g, 'heat'))
  Object.assign(p, phoneAt(g))
  assert.equal(context(g, p), 'call')
  action(g, p, 'interact')
  step(g, {}, 1 / 30)
  assert.equal(context(g, p), 'hangup')
  p.x += 3
  step(g, {}, 1 / 30)
  assert(!p.call)
})
test('a saved bus on the old approach still has its case beside the door', () => {
  const g = fresh()
  districtSpawn(g)
  Object.assign(g.bus, track(-480, 0))
  const p = (g.players.a = newPlayer('a', 'Driver', 0))
  districtSpawn(g, p)
  g.phase = 'play'
  assert.equal(context(g, p), 'kit')
  action(g, p, 'interact')
  assert(g.picked)
  assert.equal(context(g, p), 'enter')
})
test('passengers pay for the distance to the chosen Baltupiai terminus', () => {
  for (const branch of [0, 1]) {
    const g = fresh()
    districtSpawn(g)
    const stops = haltsAt(branch).slice(1)
    const s = stops.at(-1)!.s
    Object.assign(g.bus, track(s, branch), { branch, s, open: 1, doors: true })
    g.time = 10
    g.riders = [{ from: 0, to: stops.length - 1, seat: 0, mood: 0.5 }]
    traffic(g, 1, [], 1)
    assert.equal(g.carried, 1)
    assert.equal(g.fares, Math.round(8 + 0.02 * (s - stops[0].s)))
  }
})
test('LKS grid, source anchors, collision and stop sides', () => {
  const junction = district.points.find((m) => m[3] === 32339618)!
  assert.deepEqual(junction.slice(1, 3), [-317.3, 401.11])
  assert(Math.abs(ground(-317.3, 401.11) - 160) < 2)
  assert(blockedAt(-249, 450))
  assert(!blockedAt(-317.3, 401.11))
  assert(blockedAt(1265, 0))
  assert.equal(district.houses.find((h) => h.address === 'Didlaukio g. 17')?.levels, 13)
  for (const name of ['Kalvarijų g.', 'J. Kazlausko g.', 'Didlaukio g.', 'Baltupio g.', 'Ateities g.'])
    assert(
      district.ways.some((w) => w[2] === name),
      name,
    )
  assert.deepEqual(track(forkDistance() - 10, 0), track(forkDistance() - 10, 1))
  for (const b of [0, 1]) {
    for (const mark of haltsAt(b)) {
      const p = track(mark.s, b),
        q = local(p, mark.platform)
      assert(q.x > 1.3 && Math.abs(q.z + 4.57) < 0.08, mark.name)
      assert(!blockedAt(mark.x, mark.z), mark.name)
      assert(clearedAt(mark.platform.x, mark.platform.z))
    }
    for (let s = 0; s < terminus(b); s += 0.25) {
      const p = track(s, b)
      assert(roadOpen(p), 'blocked at ' + s)
      if (s % 50 === 0) assert(Math.abs(chainage(p, b) - s) < 0.02)
    }
  }
})

test('Geležinio Vilko carries traffic above the junction without lifting Ateities', () => {
  const deck = { x: -570, z: -418 }
  assert.equal(nextRise(deck, 0), 0)
  assert.equal(nextRise(deck, 6.8), 6.84)
  assert.equal(nextRise({ x: -500, z: -418 }, 6.84), undefined)
})

test('inferred storeys stay separate, the pond has a level ice surface and stops keep their tags', () => {
  const pond = district.areas.filter((a) => a[2] === 'r4543071')
  assert(pond.length > 1)
  for (const [, r] of pond) {
    for (let i = 0; i < r.length; i += 2) assert(Math.abs(ground(r[i], r[i + 1]) - 130) < 0.001)
  }
  assert.equal(district.points.filter((m) => m[0] === 'bus_stop' && m[5] === 'open').length, 6)
  assert.equal(district.points.filter((m) => m[0] === 'bus_stop' && m[5] === 'tactile').length, 14)
  assert(district.houses.some((h) => h.estimatedLevels))
  assert(!district.houses.some((h) => h.estimatedLevels && (h.levels || h.height)))
})

// Find a collision-free walking trace to a parcel/stop without moving the
// player. Exercise real controls in both directions along the trace below.
function trace(start: Point, to: Point, vehicle: ReturnType<typeof track>) {
  const grid = 0.65,
    key = (i: number, j: number) => i * 10000 + j
  const queue = new Map<number, { i: number; j: number; prev: number; p: Point }>()
  const pending = new Map<number, number>()
  queue.set(0, { i: 0, j: 0, prev: 0, p: { x: start.x, z: start.z } })
  pending.set(0, 0)
  while (pending.size && queue.size < 60000) {
    let best = Infinity,
      at = 0
    for (const [k, d] of pending)
      if (d < best) {
        best = d
        at = k
      }
    pending.delete(at)
    const a = queue.get(at)!
    if (dist(a.p, to) < 1.9) {
      const route = [a.p]
      while (at) {
        at = queue.get(at)!.prev
        route.unshift(queue.get(at)!.p)
      }
      return route
    }
    for (const [di, dj] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      const i = a.i + di,
        j = a.j + dj,
        k = key(i, j)
      if (queue.has(k)) continue
      const p = { x: start.x + i * grid, z: start.z + j * grid }
      // A parked bus can be oblique to the walking grid. Two clear nodes
      // can straddle a corner of the body. Check the segment in both
      // directions with room for the 6 cm walking tolerance.
      const crossesBus = [0, 0.25, 0.5, 0.75, 1].some((t) => {
        const q = local(vehicle, { x: a.p.x + (p.x - a.p.x) * t, z: a.p.z + (p.z - a.p.z) * t })
        return Math.abs(q.x) < 1.55 && Math.abs(q.z) < 5.88
      })
      if (
        crossesBus ||
        blockedAt(p.x, p.z, 0.33) ||
        blockedAt((p.x + a.p.x) / 2, (p.z + a.p.z) / 2, 0.33)
      )
        continue
      queue.set(k, { i, j, p, prev: at })
      pending.set(k, dist(p, to))
    }
  }
  throw Error('unreachable ' + JSON.stringify(to))
}
for (const model of ['skoda', 'ikarus'] as const)
  for (const branch of [0, 1])
    test(model + ' district shift with real inputs, stops, return trips and ending ' + branch, (t) => {
      // Keep the squall timings deterministic without suppressing the director.
      let seed = 615 + branch
      t.mock.method(
        Math,
        'random',
        () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      )
      const g = fresh(),
        b = g.bus,
        p = newPlayer('x', 'Dalia', 0)
      b.model = model
      districtSpawn(g)
      districtSpawn(g, p)
      g.players.x = p
      g.phase = 'play'
      prepare(g)
      const use = (what: string) => {
        assert.equal(context(g, p), what, 'expected ' + what + ' at ' + b.s + ' got ' + context(g, p))
        action(g, p, 'interact')
      }
      use('kit')
      use('enter')
      use('drive')
      action(g, p, 'map', branch)
      for (const key of ['power', 'heat', 'glass', 'wipers']) action(g, p, key)
      assert.equal(b.branch, branch)
      const drive = (goal: number) => {
        action(g, p, 'doors')
        for (let j = 0; j < 18000; j++) {
          const delta = goal - b.s
          const brake = delta < 0.4 + (b.v * b.v) / 6.5
          step(g, { x: { ...idle(), brake, forward: brake ? 0 : 1 } }, 1 / 30)
          if (Math.abs(b.v) < 0.03 && delta < 0.5) break
          if (g.phase !== 'play' || b.body < 100 || j === 17999)
            assert.fail('stalled ' + [b.s, goal, b.body, b.v, g.reason])
        }
        assert(Number.isFinite(attitude(b).pitch))
        action(g, p, 'doors')
        for (let j = 0; j < 90; j++) step(g, { x: idle() }, 1 / 30)
      }
      const go = (pt: Point) => {
        for (let j = 0; j < 18 && dist(p, pt) > 0.06; j++) {
          const dx = pt.x - p.x,
            dz = pt.z - p.z
          if (p.temp < 33.7 && p.inv.includes('tea')) action(g, p, 'use', p.inv.indexOf('tea'))
          if (p.energy < 31 && p.inv.includes('food')) action(g, p, 'use', p.inv.indexOf('food'))
          step(
            g,
            {
              x: {
                ...idle(),
                yaw: 0,
                right: Math.sign(dx) * Math.min(1, Math.abs(dx) * 9.64),
                forward: -Math.sign(dz) * Math.min(1, Math.abs(dz) * 9.64),
              },
            },
            1 / 30,
          )
        }
        assert(dist(p, pt) < 0.08, 'walk to ' + [pt.x, pt.z])
      }
      for (const id of [8, 9, 10, 1, 6, 2, 7, 3, 11, 4, 5]) {
        const target = coord(id, branch, true)
        drive(b.s + metresTo(g, id))
        use('stand')
        action(g, p, 'exit')
        assert(!p.inside)
        const path = trace(p, target, b)
        for (const pt of path) go(pt)
        if (id === 5) {
          use('evacuate')
          assert.equal(g.phase, 'won')
          assert(g.carried > 0)
          settle(g.career, g)
          assert.equal(g.career.night, 2)
          assert.equal(Object.fromEntries(g.career.last).fares, g.fares)
          break
        }
        if (id >= sites.length) use('collect')
        else if (id === 2 || id === 3) use('rescue')
        else {
          use('grid')
          for (const digit of p.pattern) action(g, p, 'digit', digit)
          assert(g.relays[id === 1 ? 0 : 1])
        }
        for (const pt of path.reverse()) go(pt)
        if (context(g, p) === 'search') go(world(b, 1.58, -3.04))
        use('enter')
        use('drive')
        if (!p.coat && p.inv.includes('coat')) action(g, p, 'use', p.inv.indexOf('coat'))
        if (id >= sites.length) assert(g.post[id - sites.length])
      }
    })
