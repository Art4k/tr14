import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cellSize, district, ground, roadsAt, useDistrict, wardKey } from '../shared/baltGeo.ts'
import { terminus, track } from '../shared/baltRoute.ts'
import { bankLift, bankPoint, plowRow, snowGrid, snowLift, type Cover } from '../client/baltSnow.ts'

const load = (name: string) => JSON.parse(readFileSync('public/baltupiai/' + name + '.json', 'utf8'))
useDistrict(load('map'), load('height'))

test('Baltupiai yards keep the hill and accumulate repeatable wind drifts', () => {
  assert.ok(ground(64, 409) - ground(158, 462) > 6)
  const tile = snowGrid(-4, 4, 1)
  assert.deepEqual(tile, snowGrid(-4, 4, 1))
  assert.ok(Math.max(...tile.height) > 0.6)
  assert.ok(tile.height.filter((h) => h > 0.18).length > 500)
  assert.ok(tile.color.every(Number.isFinite))
  const grate = snowGrid(-4, 2, 1)
  assert.equal(snowLift(grate, -354.3, 258.8) + bankLift(-354.3, 258.8), 0)
})

test('snow joins at the same elevation across detailed and distant tiles', () => {
  const fine = snowGrid(-4, 4, 1)
  for (const stride of [2, 4] as const) {
    const east = snowGrid(-3, 4, stride),
      south = snowGrid(-4, 5, stride)
    const surface = (g: Cover, i: number, j: number) =>
      g.height[j * (g.n + 1) + i] + ground(g.ox + i * g.stride, g.oz + j * g.stride)
    for (let k = 0; k < cellSize; k++) {
      const index = Math.floor(k / stride),
        t = k / stride - index
      const x = surface(east, 0, index) * (1 - t) + surface(east, 0, index + 1) * t
      const z = surface(south, index, 0) * (1 - t) + surface(south, index + 1, 0) * t
      assert.ok(Math.abs(surface(fine, fine.n, k) - x) < 0.00001)
      assert.ok(Math.abs(surface(fine, k, fine.n) - z) < 0.00001)
    }
  }
})

test('both sides of the Didlaukio bend share a continuous bank profile', () => {
  const legs = roadsAt(97.97, 416.34).filter((l) => l.way[0] === 151276966)
  const a = legs.find((l) => Math.abs(l.bx - 97.97) < 0.01)!
  const b = legs.find((l) => Math.abs(l.ax - 97.97) < 0.01)!
  for (const side of [-1, 1]) {
    const end = plowRow(a, a.length, side)
    const start = plowRow(b, 0, side)
    assert.ok(Math.abs(end.h - start.h) < 0.00001)
    for (const t of [0, end.crest, 1]) {
      const offset = side * (a.way[4] / 2 + end.front + end.width * t)
      const p = bankPoint(a, a.length, offset)
      const q = bankPoint(b, 0, offset)
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.00001)
    }
  }
})

test('plows leave both guided routes and mapped stops clear', () => {
  const tiles = new Map<number, Cover>()
  function clear(x: number, z: number) {
    const key = wardKey(x, z)
    let tile = tiles.get(key)
    if (!tile) {
      tile = snowGrid(Math.floor(x / cellSize), Math.floor(z / cellSize), 1)
      tiles.set(key, tile)
    }
    assert.equal(snowLift(tile, x, z) + bankLift(x, z), 0, 'snow at ' + x + ', ' + z)
  }
  for (const branch of [0, 1]) {
    for (let s = 0; s <= terminus(branch); s += 0.5) {
      const p = track(s, branch)
      clear(p.x, p.z)
    }
  }
  for (const [kind, x, z] of district.points) if (kind === 'bus_stop') clear(x, z)
  assert.ok(bankLift(100, 422) > 0.1, 'bank on the Didlaukio shoulder')
})
