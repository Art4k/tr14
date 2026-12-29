import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { ApartmentLights, households } from '../client/apartments.ts'
import { facadeRoom, illuminate, updateWindows } from '../client/windowLight.ts'
import { cloudTransmission } from '../client/atmosphere.ts'
import { WinterProbes } from '../client/probeVolume.ts'

function sample(table: ApartmentLights, seconds: number, district = true, day = 0) {
  table.update(seconds, district, day)
  return table.pixels.slice()
}
const bright = (pixels: Uint8Array, i: number) =>
  Math.max(pixels[4 * i], pixels[4 * i + 1], pixels[4 * i + 2])
const lit = (pixels: Uint8Array) =>
  Array.from({ length: 2 * households }, (_, i) => bright(pixels, i) > 18)

test('apartment lights depend on shift time, including late joins, pause and rewind', () => {
  const local = new ApartmentLights()
  const start = sample(local, 0)
  assert.equal(local.update(1 / 144, true, 0), false)
  assert.equal(local.update(1 / 60, true, 0), false)
  for (let t = 1; t < 300; t += 11) local.update(t, true, 0)
  assert.deepEqual(sample(local, 309.12), sample(new ApartmentLights(), 309.12))
  assert.deepEqual(sample(local, 0), start)
  const count = (data: Uint8Array) => lit(data).filter(Boolean).length / (2 * households)
  const fraction = count(start)
  assert(fraction > 0.21 && fraction < 0.35)
  assert(count(sample(local, 3600)) < fraction)
  assert(count(sample(local, 0, false)) < fraction)
  assert.equal(count(sample(local, 0, true, 1)), 0)
})

test('households share activity but use independent switches, decor and lamp colors', () => {
  const local = new ApartmentLights()
  const a = sample(local, 0),
    b = sample(local, 10),
    next = sample(local, 1 / 15)
  const on = lit(a),
    later = lit(b)
  let pairs = 0,
    single = 0,
    warm = 0,
    cool = 0,
    shift = 0
  for (let i = 0; i < on.length; i++) {
    if (i % 2 === 0) {
      if (on[i] && on[i + 1]) pairs++
      if (on[i] !== on[i + 1]) single++
    }
    const j = i * 4
    assert.equal(a[j + 3], b[j + 3])
    assert(Math.abs(bright(a, i) - bright(next, i)) < 65, 'abrupt single-tick flash')
    if (!on[i]) continue
    if (a[j] > a[j + 2]) warm++
    else cool++
    if (later[i] && a[j] > 110 && b[j] > 110 && Math.abs(a[j + 1] / a[j] - b[j + 1] / b[j]) > 0.005)
      shift++
  }
  assert(pairs > households * 0.12 && single > households * 0.15)
  assert(warm > 3 * cool && cool > 100 && shift > 100)
  for (const target of [true, false]) {
    const switches = on.filter((value, i) => value !== target && later[i] === target).length
    assert(switches > 90 && switches < 600)
  }
})

test('a dark room has no spill and lit rooms share the glass color with nearby snow', () => {
  const data = sample(new ApartmentLights(), 42)
  updateWindows(42, true, 0)
  const spot = { x: 1, y: 3, z: 2, color: 0xffffff, intensity: 7.5, priority: 0, distance: 7 }
  assert.equal(illuminate(spot), spot)
  for (let i = 0; i < 512; i++) {
    const light = illuminate({ ...spot, room: i + 1 })
    if (!bright(data, i)) {
      assert.equal(light, undefined)
      continue
    }
    assert(light)
    const rgb = new T.Color(light.color).multiplyScalar(light.intensity / spot.intensity)
    rgb.toArray().forEach((value, k) => assert(Math.abs(value - data[4 * i + k] / 255) < 0.005))
  }
  const building = { x: -27.55, z: -136.12 }
  const bays = Array.from({ length: 8 }, (_, i) => facadeRoom(building, i, 3, 0))
  assert.equal(new Set(bays).size, 8)
  assert.equal(bays[0] + 1, bays[1])
  assert.notEqual(facadeRoom(building, 0, 4, 0), bays[0])
})

test('indirect room light updates while parked, then disappears when switched off', () => {
  const probes = new WinterProbes(new T.Scene())
  const eye = new T.Vector3(),
    ground = () => 0
  const room = {
    kind: 'room' as const,
    room: 1,
    x: 1,
    y: 3,
    z: 1,
    color: 0xffbb77,
    intensity: 6,
    distance: 7,
    priority: 0,
  }
  probes.update(eye, [room], ground, false, 0)
  const atlas = probes.grid.texture! as T.Data3DTexture
  const version = atlas.version
  const data = atlas.image.data!
  assert(data.some(Boolean))
  probes.update(eye, [], ground, false, 0.07)
  assert.equal(atlas.version, version)
  probes.update(eye, [], ground, false, 0.26)
  assert(atlas.version > version && !data.some(Boolean))
})

test('two cloud decks attenuate direct light and wrap seamlessly at negative coordinates', () => {
  const pixels = new Uint8Array(16 * 16)
  const cloud = new T.DataTexture(pixels, 16, 16, T.RedFormat)
  const dir = new T.Vector3(-0.3, 0.8, -0.5).normalize()
  const sample = (t: number, storm: number) => cloudTransmission(cloud, dir, t, storm)
  assert.equal(sample(0, 0), 1)
  pixels.fill(255)
  assert(sample(0, 1) < sample(0, 0) && sample(0, 0) < 0.05)
  for (let i = 0; i < pixels.length; i++) pixels[i] = (i % 16) * 17
  const values = Array.from({ length: 200 }, (_, i) => sample(i * 0.5, 0.38))
  assert(values.every((x) => Number.isFinite(x) && x > 0 && x <= 1))
  assert(Math.max(...values) - Math.min(...values) > 0.1)
  assert.equal(sample(37, 0.38), values[74])
})
