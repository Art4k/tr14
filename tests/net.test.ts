import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Link } from '../client/net.ts'
import { Inbox } from '../server/inbox.ts'
import { idle } from '../shared/vehicle.ts'
import type { Game } from '../shared/game.ts'
import { wan, cruise, spot, speeds, stutter, type Frame } from './wan.ts'
const bad = { oneWay: 50, jitter: 40, stallEvery: 2500, stall: 200 }
const settled = (f: Frame[]) => f.filter((o) => o.t > 4000)
test('driver and passenger see a steady bus through jitter and stalls', () => {
  const { frames } = wan(Link, bad, {
    seconds: 14,
    setup: cruise,
    keys: (id, t) =>
      id === 'a' ? { forward: t % 4000 < 2500 ? 0.6 : 0, right: 0.08 * Math.sin(t / 700) } : {},
  })
  for (const id of ['a', 'b']) {
    const v = speeds(settled(frames[id]), (f) => f.view.bus)
    assert(stutter(v) < 2, id + ' stutter ' + stutter(v))
    assert(
      Math.min(...v) > 5 && Math.max(...v) < 16,
      id + ' range ' + Math.min(...v) + ' ' + Math.max(...v),
    )
    const times = frames[id].map((f) => f.view.time)
    assert(times.every((t, i) => !i || t >= times[i - 1]))
  }
})
const yard = (g: Game) => {
  g.picked = true
  g.next = 1e9
  g.players.a.x = 9
  g.players.b.x = 11
}
test('own walking responds at once and settles exactly where the server puts it', () => {
  const { frames, g } = wan(Link, bad, {
    seconds: 14,
    setup: yard,
    keys: (id, t) => (id === 'a' && t > 4000 && t < 12000 ? { forward: +(t % 2000 < 1200) } : {}),
  })
  const own = settled(frames.a),
    start = spot(own[0], 'a')
  const moved = own.find((f) => Math.abs(spot(f, 'a').z - start.z) > 0.03)!
  assert(moved.t - 4000 < 60, 'response ' + (moved.t - 4000))
  assert(Math.max(...speeds(own, (f) => spot(f, 'a'))) < 3.3)
  for (const id of ['a', 'b']) {
    const end = spot(frames[id].at(-1)!, 'a')
    assert(Math.hypot(end.x - g.players.a.x, end.z - g.players.a.z) < 0.005, id)
  }
})
test('command queue ignores replays, drains bursts and bounds speed', () => {
  const box = new Inbox()
  for (const n of [1, 2, 3, 2, 1]) box.push(n, idle())
  assert.equal(box.take().length, 2)
  assert.equal(box.ack, 2)
  assert.equal(box.take().length, 1)
  assert.equal(box.take().length, 0)
  let used = 0,
    seq = 3
  for (let tick = 0; tick < 3000; tick++) {
    for (let k = 0; k < 3; k++) box.push(++seq, idle())
    used += box.take().length
  }
  assert(used < 3000 * 1.05 + 40, 'used ' + used)
})
