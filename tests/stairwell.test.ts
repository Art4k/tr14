import { Mesh, MeshBasicMaterial, Raycaster, DoubleSide } from 'three'
import sharp from 'sharp'
import { debris } from '../client/stairDebris.ts'
import { finish, Parts } from '../client/stairMesh.ts'
import { storey } from '../client/stairStorey.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ground,
  useDistrict,
  stairwells,
  stepView,
  shelteredAt,
  nearRadiator,
} from '../shared/baltGeo.ts'
import { flight, stairs, stairSurface } from '../shared/didlaukioStairs.ts'
import { walk, fresh, districtSpawn, newPlayer } from '../shared/game.ts'
import { idle } from '../shared/vehicle.ts'
import { together } from '../shared/expedition.ts'

const load = (name: string) => JSON.parse(readFileSync('public/baltupiai/' + name + '.json', 'utf8'))
useDistrict(load('map'), load('height'))

test('both surveyed porches connect to nine common floor levels and eight half landings', () => {
  assert.equal(stairwells.length, 2)
  assert.equal(stairwells[0].base, stairwells[1].base)
  assert.ok(Math.abs(stairwells[0].base - 159.994) < 0.002)
  for (const c of stairwells) {
    let h = c.sill
    for (let i = 0; i < 17; i++) {
      const f = flight(c, i)
      assert.ok(Math.abs(h - f.bottom) < 1e-6)
      assert.ok(f.rise >= 0.15 && f.rise < 0.195)
      h += f.rise * f.n
      assert.ok(Math.abs(h - c.base - (stairs.pitch * i) / 2) < 1e-6)
    }
  }
})

test('walk from the street up both stairwells and back, touching every landing and testing both guards', () => {
  for (const c of stairwells)
    for (const hz of [30, 60, 144]) {
      const g = fresh()
      districtSpawn(g)
      const p = (g.players.a = newPlayer('a', 'Vilnius', 0))
      districtSpawn(g, p)
      Object.assign(p, { x: c.x - 1.24, z: c.z - 4.1, rise: 0 })
      const y = () => ground(p.x, p.z) + p.rise
      function drive(x: number, d: number, block = false) {
        const tx = c.x + x,
          tz = c.z + d
        let ticks = 0
        while (Math.hypot(tx - p.x, tz - p.z) > 0.001 && ticks++ < hz * 5) {
          const dx = tx - p.x,
            dz = tz - p.z
          const reach = Math.max(Math.hypot(dx, dz), 3.11 / hz)
          const old = y(),
            ox = p.x,
            oz = p.z
          walk(g, p, { ...idle(), yaw: 0, right: dx / reach, forward: -dz / reach }, 1 / hz)
          assert.ok(Math.abs(y() - old) < 0.237)
          assert.ok(Math.abs(stepView(p, p.rise)) <= 0.101)
          if (ox === p.x && oz === p.z) break
        }
        assert.equal(
          Math.hypot(tx - p.x, tz - p.z) > 0.002,
          block,
          JSON.stringify({ west: c.west, hz, x, d, at: [p.x - c.x, p.z - c.z, y()] }),
        )
      }
      const check = (i: number) => assert.ok(Math.abs(y() - c.base - i * 1.35) < 1e-5)
      drive(-1.24, 0.966)
      drive(-1.24, 0.979)
      drive(-1.24, 1.68)
      assert.equal(shelteredAt(p, p.rise), c)
      drive(-1.24, 5.25)
      for (let i = 0; i < 8; i++) {
        check(i * 2)
        drive(0.06, 5.25)
        drive(0.06, 3.33)
        drive(-1.24, 3.33, true)
        drive(0.06, 1.47)
        check(i * 2 + 1)
        assert.equal(nearRadiator(c, p), i < 3)
        drive(-1.24, 1.47)
        drive(-1.24, 3.33)
        drive(0.06, 3.33, true)
        drive(-1.24, 5.25)
      }
      check(16)
      drive(0.06, 5.25)
      drive(0.06, 3, true)
      assert.ok(p.z >= c.z + stairs.far + stairs.radius)
      drive(-1.24, 5.25)
      const q = (g.players.b = { ...p, id: 'b', rise: p.rise - 2.7 })
      assert.deepEqual(together(g, p), [])
      q.rise = p.rise
      assert.deepEqual(together(g, p), [q])
      for (let i = 7; i >= 0; i--) {
        drive(-1.24, 1.47)
        check(i * 2 + 1)
        assert.equal(nearRadiator(c, p), i < 3)
        drive(0.06, 1.47)
        drive(0.06, 5.25)
        check(i * 2)
        drive(-1.24, 5.25)
      }
      drive(-1.24, 1.72)
      drive(-1.24, -4.1)
      assert.equal(p.rise, 0)
      assert.equal(shelteredAt(p, p.rise), undefined)
    }
})

test('the 18 rendered batches have finite attributes, matching tread heights and closed shafts', () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  for (const core of stairwells) {
    const meshes = Array.from({ length: stairs.floors }, (_, level) => {
      const geo = storey(core, level)
      for (const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite))
      assert.ok(geo.getAttribute('uv').array.every((n) => n > 0 && n < 1))
      const y = core.base + level * stairs.pitch
      assert.equal(stairSurface(core, 1.3, stairs.far - 0.15, y), undefined)
      assert.equal(stairSurface(core, 0, stairs.rear - 0.01, y), undefined)
      assert.equal(stairSurface(core, 0, stairs.far + 0.66, y), y)
      return new Mesh(geo, mat)
    })
    for (let i = 0; i < 2 * stairs.floors - 1; i++) {
      const f = flight(core, i)
      for (let j = 0; j < f.n; j++) {
        const d = f.d + (j + 0.5) * f.run
        const x = (f.x + f.end) / 2
        const surface = stairSurface(core, x, d, f.bottom + f.rise * j)!
        const y = surface - core.base
        ray.ray.origin.set(x, y + 0.32, d)
        const hit = ray.intersectObject(meshes[Math.max(0, Math.floor((i - 1) / 2))])[0]
        // The centre of each worn step is dished by 6–12 mm.
        assert.ok(
          hit && Math.abs(y - hit.point.y - 0.009) < 0.0031,
          JSON.stringify({ i, j, d, y, hit: hit?.point }),
        )
      }
    }
    for (const mesh of meshes) mesh.geometry.dispose()
  }
  mat.dispose()
})

test('only the opal bulb inside each landing cage has an emissive finish', () => {
  for (const core of stairwells) {
    for (let f = 0; f < stairs.floors; f++) {
      const batch = storey(core, f)
      const pos = batch.getAttribute('position')
      const surface = batch.getAttribute('finish')
      let glowing = 0
      for (let i = 0; i < surface.count; i++) {
        if (surface.getY(i) === 0) continue
        assert.equal(surface.getY(i), 1)
        const height = pos.getY(i) - f * stairs.pitch
        assert.ok(height > 2.26 && height < 2.44)
        assert.ok(Math.hypot(pos.getX(i) + 0.311, pos.getZ(i) - stairs.far - 0.494) < 0.1)
        glowing++
      }
      assert.ok(glowing > 0)
      batch.dispose()
    }
  }
})

test('loose items stay put when the district reloads and vary between landings', () => {
  const layouts = new Set<string>()
  for (const core of stairwells) {
    for (let f = 0; f < stairs.floors; f++) {
      function layout() {
        const p = new Parts()
        debris(p, core, f)
        const g = p.geometry()
        const points = g.getAttribute('position')
        const result = []
        for (let i = 0; i < points.count; i++) {
          const x = points.getX(i),
            z = points.getZ(i)
          assert.ok(x > stairs.west && x < stairs.east)
          assert.ok(z > stairs.front && z < stairs.rear)
          result.push(x, z)
        }
        g.dispose()
        return result.join(',')
      }
      const first = layout()
      assert.equal(first, layout())
      layouts.add(first)
    }
  }
  assert.equal(layouts.size, stairs.floors * stairwells.length)
})

test('interior colour and normal atlases align and roughness survives the WebP bake', async () => {
  const read = (name: string) => sharp('public/assets/didlaukio27/stairs-' + name + '.webp')
  for (const name of ['colour', 'normal-roughness']) {
    const m = await read(name).metadata()
    assert.deepEqual([m.width, m.height], [2048, 3072])
  }
  const image = read('normal-roughness')
  const { data, info } = await image.resize(256, 384).raw().toBuffer({ resolveWithObject: true })
  assert.equal(info.channels, 4)
  const rough = data.filter((_, k) => k % 4 === 3)
  assert.ok(Math.max(...rough) - Math.min(...rough) > 82)
})

test('mirrored treads have continuous grain and each west entrance riser has its own worn strip', async () => {
  const mesh = storey(stairwells[0], 0)
  const pos = mesh.getAttribute('position'),
    uv = mesh.getAttribute('uv')
  const seen = new Map<string, number>()
  const rows = new Set<number>()
  let joins = 0
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * 2048,
      v = (1 - uv.getY(i)) * 3072
    const tile = 4 * Math.floor(v / 512) + Math.floor(u / 512)
    if (tile === finish.pink) rows.add(Math.floor(((v % 512) - 16) / 80))
    if (tile !== finish.tread) continue
    // Adjacent strips duplicate the shared corner because their normals differ.
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(',')
    if (seen.has(key)) {
      assert.equal(u, seen.get(key))
      joins++
    }
    seen.set(key, u)
  }
  mesh.dispose()
  assert.ok(joins > 0)
  assert.deepEqual([...rows].sort(), [0, 1, 2, 3, 4, 5])
  const image = sharp('public/assets/didlaukio27/stairs-colour.webp')
  const patch = await image
    .extract({ left: 1536, top: 1024, width: 512, height: 512 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { channels } = await sharp(patch.data, { raw: patch.info }).stats()
  // Saturated pink made each riser look like a bright band under warm lamps.
  assert.ok(channels[0].mean - channels[1].mean < 35)
})
