import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cellSize, district, ground, roadsAt, useDistrict, wardKey } from '../shared/baltGeo.ts'
import { terminus, track } from '../shared/baltRoute.ts'
import { chasePosition, handReach } from '../client/chase.ts'
import { ploughMesh } from '../client/ploughMesh.ts'
import {
  surfaceMask,
  maskStep,
  laneClearance,
  bankLift,
  bankPoint,
  plowRow,
  snowGrid,
  snowLift,
  type Cover,
} from '../client/baltSnow.ts'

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

test('pavement and ploughed shoulders form a single continuous surface at every detail level', () => {
  const border = (tile: ReturnType<typeof ploughMesh>) => {
    const edge: number[][] = []
    for (let k = 0; k < tile.points.length; k += 3)
      if (tile.points[k] === -2 * cellSize)
        edge.push([tile.points[k + 2], tile.points[k + 1], tile.plough[(2 * k) / 3]])
    return edge.sort((a, b) => a[0] - b[0])
  }
  const west = border(ploughMesh(snowGrid(-3, 4, 0.5)))
  assert.equal(west.length, 1 + cellSize / maskStep)
  assert.ok(west.some(([, , weight]) => weight > 0.1))
  for (const stride of [0.5, 1, 4] as const) {
    const tile = ploughMesh(snowGrid(-2, 4, stride))
    const { points: p, indices, plough, colors } = tile
    const n = p.length / 3
    assert.ok(p.every(Number.isFinite) && colors.every(Number.isFinite))
    assert.equal(colors.length, p.length)
    assert.equal(plough.length, 2 * n)
    const east = border(tile)
    assert.equal(east.length, west.length)
    for (const [k, row] of east.entries())
      assert.ok(row.every((x, j) => Math.abs(x - west[k][j]) < 0.0001))
    // Cancel opposed edges. Only the outer perimeter can remain open.
    const edges = new Set<number>()
    let area = 0
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k],
        b = indices[k + 1],
        c = indices[k + 2]
      const up =
        (p[3 * b + 2] - p[3 * a + 2]) * (p[3 * c] - p[3 * a]) -
        (p[3 * c + 2] - p[3 * a + 2]) * (p[3 * b] - p[3 * a])
      assert.ok(up > 0)
      area += up / 2
      for (const [i, j] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        if (edges.delete(j * n + i)) continue
        assert.ok(!edges.has(i * n + j))
        edges.add(i * n + j)
      }
    }
    assert.equal(area, cellSize ** 2)
    assert.equal(edges.size, (4 * cellSize) / maskStep)
    if (stride === 0.5) {
      const sample = (z: number) => {
        const k = p.findIndex((x, k) => k % 3 === 0 && x === -124 && p[k + 2] === z)
        assert.ok(k >= 0)
        return {
          height: p[k + 1] - ground(-124, z),
          weight: plough[(2 * k) / 3],
          grit: plough[(2 * k) / 3 + 1],
        }
      }
      const crest = sample(395.5),
        foot = sample(395)
      assert.ok(crest.height > 0.4 && Math.abs(crest.height - bankLift(-124, 395.5)) < 0.05)
      assert.ok(foot.weight > 0 && foot.weight < crest.weight)
      assert.ok(sample(396).grit > crest.grit)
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

test('footprints, stop paving and slush share a continuous field across streamed tiles', () => {
  const centre = surfaceMask(-2, 4),
    north = surfaceMask(-2, 3),
    east = surfaceMask(-1, 4)
  const { side, data } = centre
  const texel = (p: typeof centre, x: number, z: number) =>
    p.data.subarray(4 * (z * side + x), 4 * (z * side + x + 1))
  assert.equal((side - 1) * maskStep, cellSize)
  for (let n = 0; n < side; n++) {
    assert.deepEqual(texel(centre, n, 0), texel(north, n, side - 1))
    assert.deepEqual(texel(centre, side - 1, n), texel(east, 0, n))
  }
  // From the snowy yard to the stop in front of Didlaukio 27.
  const at = (x: number, z: number, c: number) =>
    data[4 * (((z - 384) / maskStep) * side + (x + 192) / maskStep) + c]
  assert.equal(at(-102, 385, 0), 0)
  assert.equal(at(-100, 385, 0), 255)
  const ramp = Array.from({ length: 7 }, (_, i) => at(-101.75 + i * maskStep, 385, 0))
  assert.ok(ramp.slice(1).every((v, k) => v > ramp[k]))
  assert.equal(at(-100, 388, 1), 255)
  assert.equal(at(-100, 388, 0), 255)
  assert.deepEqual(surfaceMask(-2, 4).data, data)
})

test('crossing roads use a single asphalt surface and agree on the churned junction', () => {
  const legs = roadsAt(-317, 401).filter((l) => Math.hypot(l.ax + 317.3, l.az - 401.11) < 0.01)
  const a = legs.find((l) => l.way[0] === 4926514)!
  const b = legs.find((l) => l.way[0] === 151276966)!
  const cross = (l: typeof a) => laneClearance(l)(-316, 400, 0, 1)
  assert.ok(cross(a).distance > 0 && cross(b).distance < 0)
  assert.ok(cross(a).junction < 0 && cross(b).junction < 0)
  assert.ok(laneClearance(b)(-316, 400, 6.84, 1).distance > 0, 'bridge decks stay separate')
})

test('external camera clears the roof, rear wall and negative road elevations', () => {
  const bus = { x: 0, z: 10, yaw: 0, model: 'skoda' as const, district: false, rise: 0 }
  const camera = chasePosition(bus, 0, 0.5, 0, () => 0)
  assert.ok(camera.z <= 12.93 && camera.y >= 4.2)
  const free = chasePosition({ ...bus, z: -150 }, 0, 0, -4.5, () => -4.5)
  assert.ok(free.y < 0 && free.y > -4.5)
  const eye = { x: 1.48, z: 10, yaw: Math.PI / 2 }
  assert.ok(handReach(bus, eye, false) < 1)
  assert.equal(handReach(bus, { ...eye, x: 0 }, true), 1)
})
