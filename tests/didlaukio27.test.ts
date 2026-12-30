import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { blockedAt, cellSize, district, ground, nextRise, useDistrict } from '../shared/baltGeo.ts'
import { vestibule, porch, paving } from '../shared/didlaukio27.ts'
import { buildingSurfaces } from '../client/baltBuildings.ts'
import { columns, rows, finish27 } from '../client/didlaukioMaterials.ts'
import { snowGrid, snowLift, surfaceMask, maskStep } from '../client/baltSnow.ts'

const load = (name: string) => JSON.parse(readFileSync('public/baltupiai/' + name + '.json', 'utf8'))
useDistrict(load('map'), load('height'))
const building = district.houses.find((h) => h.address === 'Didlaukio g. 27')!
const snow = [-2, -1].map((i) => snowGrid(i, 3, 0.5))
function winterGrade(x: number, z: number) {
  return ground(x, z) + snowLift(snow[Math.floor(x / cellSize) + 2], x, z)
}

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
    const doors = new Map<number, number>()
    let leaves = 0,
      trash = 0,
      ceramicTags = 0,
      flags = 0,
      sections = new Set<number>(),
      art = 0
    const stormWidths = new Set<number>()
    const tags = new Set<number>()
    let screens = 0,
      endPanels = 0,
      collisions = 0
    // Decode the actual first vertex of each PBR quad in the emitted mesh.
    for (const [offset, material] of t.finishes) {
      if (t.indices[offset + 1] !== t.indices[offset] + 1) continue
      const k = t.indices[offset]
      const tile =
        finish27.precast +
        Math.floor((columns * t.uv[2 * k]) / 65535) +
        columns * Math.floor(rows * (1 - t.uv[2 * k + 1] / 65535))
      const [x, y, z] = t.points.slice(k * 3, k * 3 + 3)
      const height = t.points[3 * (k + 3) + 1] - y
      const width = Math.hypot(t.points[3 * (k + 1)] - x, t.points[3 * (k + 1) + 2] - z)
      if (material === 2) {
        assert.equal(tile, finish27.glazing)
        if (Math.abs(t.normals[3 * k + 2]) > 125) {
          screens++
          stormWidths.add(Math.round(width * 10))
        }
        continue
      }
      if (
        (tile === finish27.verdigris || tile === finish27.burgundy) &&
        Math.abs(height - vestibule.height) < 1e-5 &&
        Math.abs(width - vestibule.leaf) < 1e-5
      ) {
        const open = Math.abs(t.normals[3 * k]) > 125
        if (!open || t.normals[3 * k] > 0) {
          leaves++
          if (open) assert.equal(tile, finish27.burgundy)
          else assert.ok(z > 356.6)
          doors.set(tile, y)
        }
      }
      if (
        (tile === finish27.burgundy || tile === finish27.steel) &&
        Math.abs(width - 0.96) < 1e-5 &&
        Math.abs(height - 2.175) < 1e-5
      ) {
        assert.ok(z > 356.6)
        trash++
      }
      if (tile === finish27.aerosol || tile === finish27.aerosol + 1) {
        assert.ok(x < -98.7 && t.normals[3 * k] < -125)
        art++
      }
      if (tile >= finish27.pavement && tile < finish27.aerosol) {
        assert.ok(Math.abs(y - winterGrade(x, z)) < 0.15)
        assert.ok(t.normals[3 * k + 1] > 125)
        flags++
        sections.add(tile)
      }
      if (tile === finish27.gable || tile === finish27.erodedGable) endPanels++
      const tagged = tile === finish27.ochre || tile === finish27.tag || tile === finish27.scrawl
      if (tagged) {
        tags.add(tile)
        ceramicTags++
      }
      if (
        (!tagged && (tile < finish27.balcony || tile >= finish27.gable)) ||
        Math.abs(t.normals[3 * k + 2]) < 125
      )
        continue
      assert.ok(z > 369.8 || z < 355.6)
      const mid = (x + t.points[3 * (k + 1)]) / 2
      if (y < ground(mid, z) + 3) {
        collisions++
        // Check the underside of the actual cantilever, including the
        // uphill corners where the former median-based slab was buried.
        for (const at of [x, mid, t.points[3 * (k + 1)]]) {
          assert.ok(y - 0.16 - winterGrade(at, z) > 0.94)
        }
        const outward = Math.sign(t.normals[3 * k + 2])
        assert.equal(blockedAt(mid, z - outward * 0.55), true)
        assert.equal(blockedAt(mid, z + outward * 0.55), false)
      }
      levels.set(y, (levels.get(y) ?? 0) + 1)
    }
    assert.equal(doors.size, 2)
    assert.equal(leaves, 4)
    assert.equal(trash, 2)
    assert.equal(tags.size, 3)
    assert.equal(ceramicTags, 3)
    assert.equal(art, 4)
    assert.equal(flags, 650)
    assert.equal(sections.size, 3)
    assert.equal(collisions, 8)
    assert.ok(endPanels >= 36 && screens > 45 && screens < 72 && stormWidths.size >= 4)
    assert.deepEqual([...levels.values()], Array(9).fill(8))
    const floors = [...levels.keys()].sort((a, b) => a - b).map((y) => y - 0.055)
    assert.ok(floors[0] - Math.max(...doors.values()) > 0.85)
    for (let i = 1; i < 9; i++) assert.ok(Math.abs(floors[i] - floors[i - 1] - 2.7) < 1e-6)
    const windows = new Set<number>()
    for (let i = 0; i < t.panes.length; i += 2) {
      const k = t.panes[i] * 3
      const sill = t.points[k + 1]
      const height = t.points[k + 10] - sill
      if (Math.abs(height - 1.5) > 1e-6) continue
      assert.ok(floors.some((f) => Math.abs(sill - f - 0.7) < 1e-6))
      assert.ok(sill - winterGrade(t.points[k], t.points[k + 2]) > 1.75)
      windows.add(sill)
    }
    assert.equal(windows.size, 9)
  }
})

test('flat and balcony sashes retain different physical profiles and vent lights through LOD changes', () => {
  let baseline: string[] | undefined
  for (const tier of [0, 1, 2] as const) {
    const t = buildingSurfaces([building], ground, tier)
    const inner = new Set<number>(),
      outer = new Set<number>()
    const profiles: string[] = []
    let vents = 0
    for (let i = 0; i < t.indices.length; i += 3) {
      const k = t.indices[i]
      if (t.indices[i + 1] !== k + 1 || Math.abs(t.normals[3 * k + 2]) < 125) continue
      const width = Math.round(
        1000 *
          Math.hypot(t.points[3 * k + 3] - t.points[3 * k], t.points[3 * k + 5] - t.points[3 * k + 2]),
      )
      const height = Math.round(1000 * (t.points[3 * k + 10] - t.points[3 * k + 1]))
      if (height === 48 && width > 300) vents++
      // Outer jambs run the full height of the opening. The shorter
      // mullions, handles and seals must not count as separate profiles.
      if (width < 30 || width > 90 || (height !== 1500 && height !== 1524)) continue
      const at = k * 3
      // The short sides get additional end posts only at close range.
      // Compare just the front edges of the two surveyed balcony rows.
      const z = t.points[at + 2]
      if (height === 1524 && z > 355.6 && z < 369.8) continue
      profiles.push([width, height, ...t.colours.slice(at, at + 3)].join('/'))
      if (height === 1500) inner.add(width)
      else outer.add(width)
    }
    assert.ok(vents > 12)
    assert.ok(inner.size >= 3 && outer.size >= 6)
    if (baseline) assert.deepEqual(profiles, baseline)
    baseline = profiles
  }
})

test('swept courtyard approaches climb the correct landings and stop at the four recessed doors', () => {
  const tile = snowGrid(-1, 3, 0.5)
  const mask = surfaceMask(-1, 3)
  for (const [x, z] of [
    [-86.73, 355.49],
    [-63.67, 355.63],
  ]) {
    const entry = porch(x, z, ground)
    let previous = 0
    const heights = new Set<number>()
    for (let i = 160; i >= -16; i--) {
      const p = { x: x - 0.22, z: z - i / 20 }
      assert.ok(!blockedAt(p.x, p.z))
      assert.ok(snowLift(tile, p.x, p.z) < 0.035)
      const rise = nextRise(p, previous, 0.12)
      assert.ok(rise !== undefined && Math.abs(rise - previous) < 0.2)
      if (rise > paving.lift) heights.add(Math.round(1000 * (ground(p.x, p.z) + rise)))
      previous = rise
    }
    assert.equal(heights.size, entry.west ? 2 : 4)
    assert.ok(heights.has(Math.round(1000 * entry.sill)))
    // Cross the shared landing to the smaller bay. Neither wall nor
    // door can be passed, including when a sector has not been loaded.
    for (let i = 0; i <= 26; i++) {
      const p = { x: x + i / 20, z: z - 0.58 }
      assert.equal(blockedAt(p.x, p.z), false)
      const rise = nextRise(p, previous, 0.12)!
      assert.ok(Math.abs(ground(p.x, p.z) + rise - entry.sill) < 1e-6)
      previous = rise
    }
    assert.ok(!blockedAt(x + 1.29, z + 0.69))
    assert.ok(blockedAt(x + 1.29, z + 1.09))
    assert.ok(blockedAt(x + 0.54, z + 0.52))
    assert.ok(blockedAt(x - 0.21, z + 1.09))
    assert.equal(blockedAt(x - 1.23, z + 1.46), !entry.west)
    assert.ok(blockedAt(x - 1.23, z + 2.06))
    assert.ok(blockedAt(x - 1.79, z + 0.64))
    if (!entry.west) assert.ok(blockedAt(x - 1.79, z - 1.06))
    const k =
      Math.round((x - tile.ox) / maskStep) + mask.side * Math.round((z - 4 - tile.oz) / maskStep)
    assert.ok(mask.data[k * 4] === 255 && mask.data[k * 4 + 1] > 150)
  }
})

test('the flagstones join around the west corner and meet the snow on both sides of the sector boundary', () => {
  for (const [x, z] of [
    [-100, 368],
    [-100, 354],
    [-96.01, 353],
    [-95.99, 353],
    [-72, 352.5],
    [-53, 354],
  ]) {
    assert.equal(nextRise({ x, z }, 0), paving.lift)
    assert.ok(winterGrade(x, z) - ground(x, z) < 0.036)
  }
  assert.equal(nextRise({ x: -74, z: 351.6 }, paving.lift), 0)
})

test('the 32 exterior finishes have tangent relief and varied roughness', async () => {
  for (const layer of ['colour', 'normal-roughness']) {
    const { data, info } = await sharp('public/assets/didlaukio27/' + layer + '.webp')
      .raw()
      .toBuffer({ resolveWithObject: true })
    assert.equal(info.width, 2048)
    assert.equal(info.height, 4096)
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
