import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { applySnapshotDelta } from '../shared/snapshot.ts'
const url = (process.env.BASE || 'http://127.0.0.1:1615').replace('http', 'ws') + '/room'
const clients = []
async function join(data) {
  const ws = new WebSocket(url),
    c = { ws, count: 0, snow: new Map(), send: (m) => ws.send(JSON.stringify(m)) }
  clients.push(c)
  await once(ws, 'open')
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString())
    if (m.state) {
      if (m.freshSnow) c.snow.clear()
      for (let k = 0; k < m.snow.length; k += 2) {
        const key = m.snow[k],
          value = m.snow[k + 1]
        if (value) c.snow.set(key, value)
        else c.snow.delete(key)
      }
      c.count++
      c.host = m.host
      c.g = m.state
      c.tickMs = m.tickMs
      c.ack = m.ack[c.id]
      c.size = raw.length
    } else Object.assign(c, m)
  })
  c.send(data)
  await once(ws, 'message')
  return c
}
const act = (c, key, n = 0) => c.send({ type: 'act', key, n })
// Wait for snapshots, since route initialization on a loaded host can span
// multiple ticks. Fail if even one member never receives the transition.
async function untilState(test, label) {
  const end = Date.now() + 5000
  while (!test()) {
    if (Date.now() > end) assert.fail('Timeout waiting for ' + label)
    await delay(25)
  }
}
async function run() {
  const model = process.env.IKARUS ? 'ikarus' : 'skoda'
  const first = await join({ type: 'create', name: 'A', model, district: !!process.env.DISTRICT }),
    code = first.code
  const team = [
    first,
    ...(await Promise.all(
      ['B', 'C', 'D'].map((name) =>
        join({ type: 'join', code, name, model: model === 'ikarus' ? 'skoda' : 'ikarus' }),
      ),
    )),
  ]
  assert.equal((await join({ type: 'join', code })).error, 'locked')
  assert.equal((await join({ type: 'resume', code, token: 'invalid' })).error, 'missing')
  team[1].send({ type: 'start' })
  await delay(165)
  assert.equal(first.g.phase, 'lobby')
  team.forEach((c) => c.send({ type: 'ready' }))
  await untilState(
    () =>
      team.every(
        (c) =>
          Object.values(c.g.players).length === 4 && Object.values(c.g.players).every((p) => p.ready),
      ),
    'ready crew',
  )
  first.send({ type: 'start' })
  await untilState(
    () => team.every((c) => c.g.phase === 'play' && Object.keys(c.g.players).length === 4),
    'four-player shift',
  )
  assert(team.every((c) => c.g.bus.model === model))
  assert(team.every((c) => c.g.bus.district === !!process.env.DISTRICT))
  assert.equal(new Set(Object.values(first.g.players).map((p) => p.look)).size, 4)
  assert.equal(first.g.players[first.id].look, 0)
  team.forEach((c) => {
    act(c, 'punch', 15)
    act(c, 'power')
    c.send({ type: 'input', forward: 'NaN', right: 8, yaw: {} })
    c.send({ type: 'state', bus: { v: 90, model: 'unknown' }, phase: 'won' })
  })
  await delay(155)
  assert.equal(first.g.bus.model, model)
  assert(!first.g.bus.power && first.g.phase === 'play' && first.g.bus.v === 0)
  act(first, 'interact')
  await delay(128)
  act(first, 'interact')
  const bytes = first.ws._socket.bytesRead,
    since = Date.now()
  for (let n = 0; n < 100; n++) {
    for (const c of team)
      c.send({ type: 'input', seq: n + 1, forward: 0, right: 0, yaw: Math.sin(n * 0.1) })
    if (n % 12 === 0) team.forEach((c) => act(c, 'lamp'))
    await delay(33)
  }
  const rate = (first.ws._socket.bytesRead - bytes) / (Date.now() - since)
  await delay(250)
  assert(team.every((c) => c.ack === 100))
  console.log('Snapshot', first.size, 'bytes as JSON,', rate.toFixed(1), 'kB/s on the wire')
  assert(team.every((c) => c.count > 39 && c.g.players[first.id].inside && c.g.picked))
  console.log(
    'Snapshots in four independent clients',
    team.map((c) => c.count),
    'tick EWMA',
    first.tickMs,
  )
  assert(Object.values(first.g.players).every((p) => p.marks === '0'.repeat(20)))
  act(first, 'punch', 15)
  act(first, 'punch', 16)
  await untilState(() => team.every((c) => c.g.players[first.id].marks[15] === '1'), 'shared punch')
  assert(team.every((c) => c.g.players[first.id].marks[16] === '0'))
  assert(team.slice(1).every((c) => c.g.players[c.id].marks === '0'.repeat(20)))
  const pack = first.g.players[first.id].inv
  act(first, 'use', 0)
  first.send({ type: 'act', key: 'use', n: 0, basis: 'food,food' })
  first.send({ type: 'input', seq: 97, forward: 1, right: 0, yaw: 3 })
  await delay(120)
  assert.equal(first.ack, 100)
  assert.deepEqual(first.g.players[first.id].inv, pack)
  first.send({ type: 'act', key: 'use', n: 0, basis: pack.join() })
  first.send({ type: 'act', key: 'use', n: 0, basis: pack.join() })
  await delay(150)
  assert.deepEqual(first.g.players[first.id].inv, pack.slice(1))
  console.log('Replayed movement and stale grid actions rejected')
  first.ws.close()
  await delay(260)
  assert.notEqual(team[1].host, first.id)
  const re = await join({ type: 'resume', code, token: first.token })
  assert.equal(re.id, first.id)
  await delay(160)
  assert.deepEqual(re.g.players[first.id].inv, pack.slice(1))
  assert(re.g.players[first.id].online)
  assert.equal(re.g.bus.model, model)
  assert.equal(re.g.players[first.id].look, 0)
  assert.equal(re.g.players[first.id].marks[15], '1')
  console.log(
    'Capacity, private resume, validation, authority, shared kit, host succession and reconnect passed',
  )
  if (process.env.SNOW) {
    const peers = [re, ...team.slice(1)]
    act(re, 'interact')
    act(re, 'power')
    act(re, 'doors')
    act(re, 'beam')
    act(re, 'glass')
    act(re, 'wipers')
    await untilState(() => re.g.bus.driver === re.id && !re.g.bus.open, 'driver')
    const systems = ({ g: { bus: b } }) =>
      b.highBeam && b.lights && b.glassHeat > 0 && b.wipers && b.payload.kg > 0
    await untilState(() => peers.every(systems), 'shared passenger load, beams and glass')
    const air = re.g.bus.airBar
    const began = Date.now(),
      bytes = re.ws._socket.bytesRead
    let seq = 0
    while ((re.g.bus.district ? re.g.bus.s : -re.g.bus.z) < 30 && seq < 420) {
      re.send({ type: 'input', seq: ++seq, forward: 1, right: 0, yaw: 0 })
      await delay(33)
    }
    const rate = (re.ws._socket.bytesRead - bytes) / (Date.now() - began)
    re.send({ type: 'input', seq: ++seq, forward: 0, brake: true, right: 0, yaw: 0 })
    await untilState(
      () => peers.every((c) => c.g.bus.brakeLights && c.g.bus.airBar < air),
      'shared brake lights and reservoir pressure',
    )
    await untilState(() => peers.every((c) => c.g.bus.v === 0 && c.snow.size > 400), 'tracks')
    await delay(1300)
    for (const other of peers.slice(1)) assert.deepEqual(other.snow, re.snow)
    const passenger = peers.at(-1)
    passenger.ws.close()
    await delay(250)
    const returned = await join({ type: 'resume', code, token: passenger.token })
    await untilState(() => returned.count > 1, 'restored bed')
    assert.deepEqual(returned.snow, re.snow)
    assert(systems(returned))
    assert.equal(returned.g.bus.payload.kg, re.g.bus.payload.kg)
    assert.equal(returned.g.bus.airBar, re.g.bus.airBar)
    console.log(
      'Matching snow cells after driving and reconnect',
      re.snow.size,
      rate.toFixed(1),
      'kB/s',
    )
  }
  if (process.env.OUTAGE) {
    const observer = team[1]
    const before = [...re.g.store]
    re.ws.close()
    const deadline = Date.now() + 60000
    while (observer.g.players[first.id].online && Date.now() < deadline) await delay(50)
    assert(!observer.g.players[first.id].online)
    const left = observer.g.time
    while (observer.g.time < left + 46 && Date.now() < deadline) {
      if (observer.g.time < left + 44) {
        assert.deepEqual(observer.g.store, before)
        assert.deepEqual(observer.g.players[first.id].inv, pack.slice(1))
      }
      await delay(250)
    }
    assert.deepEqual(observer.g.store, [...before, ...pack.slice(1)])
    const late = await join({ type: 'resume', code, token: first.token })
    await once(late.ws, 'message')
    assert.equal(late.id, first.id)
    assert.deepEqual(late.g.players[first.id].inv, [])
    assert.equal(late.g.players[first.id].marks[15], '1')
    assert.deepEqual(late.g.store, observer.g.store)
    console.log(
      'After 45 seconds offline supplies moved to the locker exactly once, including on late resume',
    )
  }
  await verifyDeltaClient()
}
async function verifyDeltaClient() {
  const ws = new WebSocket(url)
  clients.push({ ws })
  await once(ws, 'open')
  let state,
    fullBytes = 0,
    deltaBytes = 0,
    deltas = 0,
    welcomedDelta = false
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString())
    if (m.welcome) {
      welcomedDelta = m.delta === true
      return
    }
    if (m.state) {
      state = m.state
      fullBytes = raw.length
    } else if (m.delta && state) {
      state = applySnapshotDelta(state, m.delta)
      deltaBytes += raw.length
      deltas++
    }
  })
  ws.send(JSON.stringify({ type: 'create', solo: true, name: 'Delta', delta: true, district: !!process.env.DISTRICT }))
  await untilState(() => welcomedDelta && deltas >= 12, 'live delta snapshots')
  const avgDelta = deltaBytes / deltas
  assert(state.phase === 'play' && state.time > 0 && state.bus)
  assert(
    avgDelta < fullBytes * 0.45,
    `expected delta (${avgDelta.toFixed(0)} B) < 45% of full (${fullBytes} B)`,
  )
  console.log(
    `Delta sync live: baseline ${fullBytes} B, avg delta ${avgDelta.toFixed(0)} B (${((1 - avgDelta / fullBytes) * 100).toFixed(1)}% smaller)`,
  )
}
try {
  await run()
} finally {
  for (const c of clients) c.ws.close()
}
