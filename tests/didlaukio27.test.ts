import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { blockedAt, district, ground, nextRise, useDistrict } from '../shared/baltGeo.ts'
import { buildingSurfaces } from '../client/baltBuildings.ts'
import { finish27 } from '../client/didlaukioMaterials.ts'
import { snowGrid, snowLift, surfaceMask, maskStep } from '../client/baltSnow.ts'

const load = (name: string) => JSON.parse(readFileSync('public/baltupiai/' + name + '.json', 'utf8'))
useDistrict(load('map'), load('height'))
const building = district.houses.find((h) => h.address === 'Didlaukio g. 27')!

test('Didlaukio 27 retains its nine floors, 72 households and projecting balconies at every detail level', () => {
  assert.equal(building.year, 1978)
  assert.equal(building.kind, 'apartments')
  assert.equal(building.levels, 9)
  let previous: number[] | undefined
  for (const tier of [0, 1, 2] as const) {
    const t = buildingSurfaces([building], ground, tier)
    assert.equal(t.entrances.length, 2)
    assert.ok(t.points.every(Number.isFinite))
    assert.ok(t.uv.every((c) => Number.isFinite(c) && c >= 0 && c <= 65535))
    const rooms = t.panes.filter((_, k) => k % 2 === 1)
    if (previous) assert.deepEqual(rooms, previous)
    previous = rooms
    assert.equal(new Set(rooms).size, 144)
    assert.equal(new Set(rooms.map((n) => (n - 1) >> 1)).size, 72)
    const levels = new Map<number, number>()
    let entryBoards = 0,
      screens = 0,
      endPanels = 0
    // Decode the actual first vertex of each PBR quad in the emitted mesh.
    for (const [offset, material] of t.finishes) {
      if (t.indices[offset + 1] !== t.indices[offset] + 1) continue
      const k = t.indices[offset]
      if (material === 2) {
        screens++
        continue
      }
      const tile =
        finish27.precast +
        Math.floor(t.uv[2 * k] / 16384) +
        4 * Math.floor((65536 - t.uv[2 * k + 1]) / 16384)
      if (tile === finish27.oak) entryBoards++
      if (tile === finish27.gable) endPanels++
      if (tile < finish27.balcony || tile >= finish27.gable || Math.abs(t.normals[3 * k + 2]) < 125)
        continue
      const [x, y, z] = t.points.slice(k * 3, k * 3 + 3)
      assert.ok(z > 369.8 || z < 355.6)
      const mid = (x + t.points[3 * (k + 1)]) / 2
      if (y < ground(mid, z) + 2) {
        const outward = Math.sign(t.normals[3 * k + 2])
        assert.equal(blockedAt(mid, z - outward * 0.55), true)
        assert.equal(blockedAt(mid, z + outward * 0.55), false)
      }
      levels.set(y, (levels.get(y) ?? 0) + 1)
    }
    assert.equal(entryBoards, 2)
    assert.ok(endPanels >= 36 && screens > 0)
    assert.deepEqual([...levels.values()], Array(9).fill(8))
  }
})

test('both surveyed entrance walks stay clear and climb four solid treads to the timber doors', () => {
  const tile = snowGrid(-1, 3, 0.5)
  const mask = surfaceMask(-1, 3)
  for (const [x, z] of [
    [-86.73, 355.49],
    [-63.67, 355.63],
  ]) {
    let previous = 0
    const heights = new Set<number>()
    for (let i = 160; i >= 6; i--) {
      const p = { x, z: z - i / 20 }
      assert.ok(!blockedAt(x, p.z))
      assert.ok(snowLift(tile, x, p.z) < 0.035)
      const rise = nextRise(p, previous, 0.12)
      assert.ok(rise !== undefined && Math.abs(rise - previous) < 0.2)
      if (rise > 0.08) heights.add(Math.round(1000 * (ground(x, p.z) + rise)))
      previous = rise
    }
    assert.equal(heights.size, 4)
    assert.ok(previous > 0.56 && previous < 0.63)
    const k =
      Math.round((x - tile.ox) / maskStep) + mask.side * Math.round((z - 4 - tile.oz) / maskStep)
    assert.ok(mask.data[k * 4] === 255 && mask.data[k * 4 + 1] > 150)
  }
})

test('the landmark ships two 2K PBR textures with tangent relief and varied roughness', async () => {
  for (const layer of ['colour', 'normal-roughness']) {
    const { data, info } = await sharp('public/assets/didlaukio27/' + layer + '.webp')
      .raw()
      .toBuffer({ resolveWithObject: true })
    assert.equal(info.width, 2048)
    assert.equal(info.height, 2048)
    assert.equal(info.channels, layer === 'colour' ? 3 : 4)
    if (info.channels === 4) {
      const low = [255, 255, 255, 255],
        high = [0, 0, 0, 0]
      for (let k = 0; k < data.length; k += 4 * 43)
        for (let c = 0; c < 4; c++) {
          low[c] = Math.min(low[c], data[k + c])
          high[c] = Math.max(high[c], data[k + c])
        }
      assert.ok(high[0] - low[0] > 50 && high[1] - low[1] > 50)
      assert.ok(low[3] < 100 && high[3] > 200)
    }
  }
})
