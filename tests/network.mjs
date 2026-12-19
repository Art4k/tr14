import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
const url = (process.env.BASE || 'http://127.0.0.1:1615').replace('http', 'ws') + '/room'
const clients = []
async function join(data) {
  const ws = new WebSocket(url),
    c = { ws, count: 0, send: (m) => ws.send(JSON.stringify(m)) }
  clients.push(c)
  await once(ws, 'open')
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString())
    if (m.state) {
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
async function run() {
  const first = await join({ type: 'create', name: 'A' }),
    code = first.code
  const team = [
    first,
    ...(await Promise.all(['B', 'C', 'D'].map((name) => join({ type: 'join', code, name })))),
  ]
  assert.equal((await join({ type: 'join', code })).error, 'locked')
  assert.equal((await join({ type: 'resume', code, token: 'invalid' })).error, 'missing')
  team[1].send({ type: 'start' })
  await delay(165)
  assert.equal(first.g.phase, 'lobby')
  team.forEach((c) => c.send({ type: 'ready' }))
  await delay(155)
  first.send({ type: 'start' })
  await delay(170)
  assert(team.every((c) => c.g.phase === 'play' && Object.keys(c.g.players).length === 4))
  team.forEach((c) => {
    act(c, 'power')
    c.send({ type: 'input', forward: 'NaN', right: 8, yaw: {} })
    c.send({ type: 'state', bus: { v: 90 }, phase: 'won' })
  })
  await delay(155)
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
  first.ws.close()
  await delay(260)
  assert.notEqual(team[1].host, first.id)
  const re = await join({ type: 'resume', code, token: first.token })
  assert.equal(re.id, first.id)
  await delay(160)
  assert(re.g.store.includes('key'))
  assert(re.g.players[first.id].online)
  console.log(
    'Capacity, private resume, validation, authority, shared kit, host succession and reconnect passed',
  )
}
try {
  await run()
} finally {
  for (const c of clients) c.ws.close()
}
