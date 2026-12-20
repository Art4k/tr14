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

test('stale or malformed commands cannot replace held driving input, even across boarding', () => {
  const box = new Inbox()
  const throttle = { ...idle(), forward: 1 }
  assert.equal(box.push(1, throttle), true)
  for (const seq of [1, 0, -1, '2', 2.4, null, undefined, Number.NaN, Infinity])
    assert.equal(box.push(seq, idle()), false)
  assert.deepEqual(box.take(), [throttle])
  box.push(3, throttle)
  box.clear()
  assert.equal(box.ack, 3)
  assert.equal(box.push(2, throttle), false)
  assert.equal(box.take().length, 0)
  assert.equal(box.push(4, idle()), true)
})

test('retries survive two failed opens, stale sockets and cancelling a pending rejoin', () => {
  const timers: { fn: () => void; ms: number }[] = []
  const sent: object[] = []
  const sockets: ScriptedSocket[] = []
  class ScriptedSocket {
    readyState = 1
    onopen = () => {}
    onclose = (_e: { code: number }) => {}
    onmessage = (_e: { data: string }) => {}
    constructor() {
      sockets.push(this)
    }
    close() {
      this.readyState = 3
    }
    send(data: string) {
      sent.push(JSON.parse(data))
    }
    message(data: object) {
      this.onmessage({ data: JSON.stringify(data) })
    }
    drop() {
      this.close()
      this.onclose({ code: 1006 })
    }
  }
  const old = Object.getOwnPropertyDescriptors(globalThis)
  const mocks = {
    WebSocket: ScriptedSocket,
    location: { protocol: 'http:', host: 'local' },
    sessionStorage: {},
    localStorage: {},
    setTimeout: (fn: () => void, ms: number) => timers.push({ fn, ms }),
  }
  try {
    Object.assign(globalThis, mocks)
    const link = new Link()
    link.connect({ type: 'create' })
    const welcome = { welcome: true, id: 'a', code: 'TEST', token: 'sample', solo: false }
    sockets[0].message(welcome)
    sockets[0].drop()
    for (const [j, ms] of [600, 1200, 2400].entries()) {
      assert.equal(link.retry, true)
      const task = timers.shift()!
      assert.equal(task.ms, ms)
      task.fn()
      sockets[j + 1].onopen()
      assert.deepEqual(sent.at(-1), { type: 'resume', code: 'TEST', token: 'sample' })
      if (j < 2) sockets[j + 1].drop()
    }
    sockets[3].message(welcome)
    sockets[0].message({ error: 'missing' })
    assert.equal(link.retry, false)
    assert.equal(link.id, 'a')
    sockets[3].drop()
    assert.equal(timers[0].ms, 600)
    link.close()
    timers.shift()!.fn()
    assert.equal(sockets.length, 4)
  } finally {
    for (const name of Object.keys(mocks)) {
      if (old[name]) Object.defineProperty(globalThis, name, old[name])
      else Reflect.deleteProperty(globalThis, name)
    }
  }
})
