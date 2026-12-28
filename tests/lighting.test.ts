import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { skyRadiance } from '../client/atmosphere.ts'
import { WinterProbes } from '../client/probeVolume.ts'

test('sky radiance stays finite from moonlight through twilight to low winter sun', () => {
  function sample(angle: number) {
    const sky = skyRadiance(angle, 96, 48)
    assert.equal(sky.night, angle <= -10)
    assert(Math.abs(sky.source.length() - 1) < 1e-6)
    const rgba = Array.from(sky.map.image.data!, T.DataUtils.fromHalfFloat)
    assert(rgba.every((value) => Number.isFinite(value) && value >= 0))
    const rgb = rgba.filter((_, i) => i % 4 !== 3)
    return { peak: Math.max(...rgb), total: rgb.reduce((a, b) => a + b), zenith: rgb.slice(-3) }
  }
  const night = sample(-18),
    twilight = sample(-5),
    dawn = sample(2),
    morning = sample(9)
  assert(night.total < twilight.total && twilight.total < dawn.total && dawn.total < morning.total)
  assert(morning.peak > 1 && dawn.peak > 1)
  assert(twilight.zenith[2] > twilight.zenith[0])
})

test('snow bounce stores signed L2 coefficients, with no change as the viewer turns', () => {
  const scene = new T.Scene()
  const probes = new WinterProbes(scene)
  const grid = probes.grid
  assert(scene.children.includes(grid))
  const lamp = {
    x: 0,
    y: 8,
    z: 0,
    color: 0xffddaa,
    kind: 'street' as const,
    intensity: 220,
    distance: 32,
    priority: 1,
  }
  const camera = new T.PerspectiveCamera()
  const ground = () => 0
  probes.update(camera.position, [lamp], ground, false)
  const atlas = grid.texture! as T.Data3DTexture
  const { width, height, depth } = atlas.image
  const data = atlas.image.data as Uint16Array
  assert.deepEqual([width, height, depth], [17, 7, 7 * 19])
  const stride = width * height * 4
  for (let i = 0; i < 7; i++) {
    const start = i * 19 * stride
    assert.deepEqual(data.slice(start, start + stride), data.slice(start + stride, start + 2 * stride))
    const end = start + 19 * stride
    assert.deepEqual(data.slice(end - stride, end), data.slice(end - 2 * stride, end - stride))
  }
  const values = Array.from(data, T.DataUtils.fromHalfFloat)
  assert(values.every(Number.isFinite))
  assert(values.some((x) => x < 0) && values.some((x) => x > 0))
  assert(
    values.slice(4 * 19 * stride).some((x) => x !== 0),
    'missing second-order coefficients',
  )
  const version = atlas.version
  camera.rotation.y = Math.PI
  camera.position.x = 2.9
  probes.update(camera.position, [lamp], ground, false)
  assert.equal(atlas.version, version)
  probes.update(camera.position, [{ ...lamp, x: 14 }], ground, false)
  assert(atlas.version > version, 'replaced off-screen emitter was ignored')
  camera.position.x = 3.1
  probes.update(camera.position, [lamp], ground, false)
  assert.equal(grid.position.x, 6)
  assert(atlas.version > version)
  probes.update(camera.position, [lamp], ground, true)
  assert(
    data.every((x) => x === 0),
    'night fixtures leaked into daylight',
  )
})
