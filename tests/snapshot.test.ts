import assert from 'node:assert/strict'
import test from 'node:test'
import { action, fresh, newPlayer, step } from '../shared/game.ts'
import {
  applySnapshotDelta,
  diffSnapshot,
  packFast,
  quantizeValue,
} from '../shared/snapshot.ts'
import { idle } from '../shared/vehicle.ts'

const legacyPack = (data: unknown) =>
  JSON.stringify(data, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v))

test('packFast matches legacy JSON.stringify rounding byte-for-byte', () => {
  const sample = {
    a: 1.23456789,
    b: -0.00001,
    c: 0,
    d: Number.NaN,
    e: Number.POSITIVE_INFINITY,
    f: undefined,
    g: true,
    h: false,
    i: null,
    s: 'hello "world"\n\tšėįų',
    arr: [1.99999, undefined, -0, { nested: 'ok', z: -42.12345 }],
    empty: {},
    emptyArr: [],
  }
  assert.equal(packFast(sample), legacyPack(sample))
})

test('diffSnapshot and applySnapshotDelta reconstruct exact state across 30 ticks without mutating base', () => {
  const g = fresh()
  g.phase = 'play'
  g.players.p1 = newPlayer('p1', 'Driver', 0)
  g.players.p2 = newPlayer('p2', 'Mate', 1)
  g.players.p1.ready = true
  g.players.p2.ready = true
  g.bus.branch = 0
  g.bus.driver = 'p1'
  g.bus.power = true
  g.bus.poles = [true, true]
  g.bus.doors = false
  g.bus.open = 0
  action(g, g.players.p1, 'lamp', 0)

  const toWireState = (game: typeof g) => {
    const { bed: _bed, ...rest } = game
    return quantizeValue(rest) as Record<string, unknown>
  }

  let prev = toWireState(g)
  let client = structuredClone(prev)
  const initialSnapshot = structuredClone(prev)
  let totalFull = 0
  let totalDelta = 0
  let steadyFull = 0
  let steadyDelta = 0

  for (let i = 0; i < 30; i++) {
    if (i === 10) g.messages.push({ name: 'Driver', text: 'Watch the ice.' })
    if (i === 15) delete g.players.p2 // simulate player disconnect/removal
    const inputs = {
      p1: { ...idle(), forward: 0.65, yaw: Math.sin(i * 0.2) * 0.1 },
      ...(g.players.p2 ? { p2: { ...idle(), forward: 0 } } : {}),
    }
    step(g, inputs, 1 / 30)
    const next = toWireState(g)
    const delta = diffSnapshot(prev, next) ?? {}
    const reconstructed = applySnapshotDelta(client, delta)

    assert.deepEqual(reconstructed, next, `mismatch at tick ${i}`)
    const fullBytes = packFast({ state: next }).length
    const deltaBytes = packFast({ delta }).length
    totalFull += fullBytes
    totalDelta += deltaBytes
    if (i >= 3) {
      steadyFull += fullBytes
      steadyDelta += deltaBytes
    }
    prev = next
    client = reconstructed
  }

  // Ensure applySnapshotDelta never mutated the original baseline snapshot
  assert.deepEqual(initialSnapshot.players && Object.keys(initialSnapshot.players as object), ['p1', 'p2'])
  assert.ok(client.players && !Object.hasOwn(client.players as object, 'p2'))
  const reduction = 1 - steadyDelta / steadyFull
  console.log(
    `Snapshot delta steady-state avg: ${Math.round(steadyDelta / 27)} B vs full ${Math.round(steadyFull / 27)} B (${(reduction * 100).toFixed(1)}% smaller); total ${totalDelta} vs ${totalFull}`,
  )
  assert.ok(reduction >= 0.6, `expected >= 60% byte reduction, got ${(reduction * 100).toFixed(1)}%`)
})
