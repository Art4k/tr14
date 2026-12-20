import test from 'node:test'
import assert from 'node:assert/strict'
import { action, context, fresh, newPlayer, phone, seats, step } from '../shared/game.ts'
import { idle, newBus, vehicleStep } from '../shared/vehicle.ts'
import { mailQuota } from '../shared/expedition.ts'
import { line } from '../shared/route.ts'
import {
  buy,
  chill,
  fare,
  halts,
  newCareer,
  noUpgrades,
  payout,
  prepare,
  rank,
  settle,
  traffic,
} from '../shared/career.ts'

const stopAt = (g: ReturnType<typeof fresh>, s: number) => {
  const b = g.bus
  b.z = -s
  b.x = line(s, b.branch)
  b.v = 0
  b.open = 1
  b.doors = true
}

test('people board at a halt with open doors, ride and pay more for a warm trip', () => {
  const g = fresh()
  g.phase = 'play'
  g.waiting = halts.map(() => 2)
  stopAt(g, halts[0])
  g.time = 10
  for (let i = 0; i < 6; i++) {
    g.time += 1
    traffic(g, 1, [], seats.length)
  }
  assert.equal(g.riders.length, 2)
  assert.equal(g.waiting[0], 0)
  assert(g.riders.every((r) => r.to > 0))
  // Closed doors keep everyone inside.
  for (const r of g.riders) r.to = 1
  stopAt(g, halts[1])
  g.bus.open = 0
  traffic(g, 1, [], seats.length)
  assert.equal(g.riders.length, 2)
  g.bus.open = 1
  g.riders[0].mood = 0.9
  g.riders[1].mood = 0.1
  for (let i = 0; i < 4; i++) {
    g.time += 1
    traffic(g, 1, [], seats.length)
  }
  assert.equal(g.carried, 2)
  assert.equal(g.fares, fare(0, 1, 0.9) + fare(0, 1, 0.1))
  assert(fare(0, 1, 0.9) > fare(0, 1, 0.5) && fare(0, 1, 0.5) > fare(0, 1, 0.1))
})

test('passengers never take a seat a crew member holds', () => {
  const g = fresh()
  g.waiting = halts.map(() => 5)
  stopAt(g, halts[2])
  const taken = seats.map((_, i) => i).filter((i) => i !== 4)
  for (let i = 0; i < 5; i++) {
    g.time += 1
    traffic(g, 1, taken, seats.length)
  }
  assert.deepEqual(
    g.riders.map((r) => r.seat),
    [4],
  )
})

test('a shift pays into the career and a win unlocks a harder night', () => {
  const c = newCareer(),
    g = fresh()
  g.night = 1
  g.phase = 'won'
  g.fares = 37
  g.post = [true, true, true, false, false, false]
  g.rescued = [true, false]
  g.time = 600
  const lines = Object.fromEntries(payout(g))
  assert.equal(lines.mail, 90)
  assert.equal(lines.rescue, 60)
  assert.equal(lines.fares, 37)
  assert.equal(lines.safe, 40)
  settle(c, g)
  assert.equal(c.night, 2)
  assert(c.unlocked && c.cash > 300 && c.cash === c.earned)
  assert.equal(rank(c.earned), 1)
  // A lost shift still pays half for mail, but no night is unlocked.
  const lost = fresh()
  lost.night = 2
  lost.phase = 'lost'
  lost.post = [true, false, false, false, false, false]
  const before = c.cash
  settle(c, lost)
  assert.equal(c.cash - before, 15)
  assert.equal(c.night, 2)
  assert.equal(mailQuota({ ...fresh(), night: 5 }), 5)
  assert(chill(8) > chill(1))
})

test('upgrades cost tickets, stop at level three and only fit at the depot', () => {
  const c = newCareer(),
    g = fresh()
  g.phase = 'play'
  assert(!buy(c, g, 'heat'))
  c.cash = 5000
  assert(!buy(c, g, 'nonsense'))
  assert(buy(c, g, 'heat') && buy(c, g, 'heat') && buy(c, g, 'heat'))
  assert(!buy(c, g, 'heat'))
  assert.equal(c.up.heat, 3)
  assert.equal(c.cash, 5000 - 60 - 150 - 320)
  g.picked = true
  assert(!buy(c, g, 'tyres'))
  g.phase = 'won'
  assert(buy(c, g, 'tyres'))
})

test('upgrades change how 1615 drives, heats and holds its poles', () => {
  const run = (up = noUpgrades()) => {
    const b = newBus()
    b.heat = true
    Object.assign(b, {
      power: true,
      poles: b.poles.map(() => true),
      fault: false,
      trip: 0,
      driver: 'a',
      branch: 0,
      doors: false,
      open: 0,
    })
    b.warm = 0
    const h = { ...idle(), forward: 1 }
    for (let i = 0; i < 300; i++) vehicleStep(b, h, [true, true, true, true, true, true], 1 / 30, 0, up)
    return b
  }
  const base = run(),
    best = run({ ...noUpgrades(), motor: 3, heat: 3 })
  assert(best.v > base.v)
  assert(best.warm > base.warm)
})

test('later nights are colder and leave fewer spare supplies', () => {
  const easy = fresh(),
    hard = fresh()
  hard.night = 7
  prepare(easy)
  prepare(hard)
  const count = (g: typeof easy) => g.loot.reduce((a, l) => a + l.length, 0)
  assert(count(hard) < count(easy))
  assert(hard.waiting.reduce((a, b) => a + b, 0) > easy.waiting.reduce((a, b) => a + b, 0))
})

test('the career rides in the snapshot without its secret key', () => {
  const g = fresh()
  g.players.a = newPlayer('a', 'Ūla', 0)
  g.phase = 'play'
  step(g, {}, 1 / 30, {})
  const json = JSON.stringify(g)
  assert(json.includes('"career"'))
  assert(!/[0-9a-f]{48}/.test(json))
})

test('the depot payphone rings while someone holds the receiver and stops when they walk off', () => {
  const g = fresh()
  const p = (g.players.a = newPlayer('a', 'Ūla', 0))
  g.phase = 'play'
  Object.assign(p, { x: phone.x - 0.8, z: phone.z })
  assert.equal(context(g, p), 'call')
  action(g, p, 'interact')
  assert(p.call)
  assert.equal(context(g, p), 'hangup')
  step(g, {}, 1 / 30, {})
  assert(p.call)
  p.x -= 3
  step(g, {}, 1 / 30, {})
  assert(!p.call)
})
