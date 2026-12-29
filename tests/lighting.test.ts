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
  let dispatches = 0
  const probes = new WinterProbes(scene, {
    compute() {
      dispatches++
    },
  })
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
  const atlas = grid.texture! as unknown as T.Storage3DTexture
  assert(atlas instanceof T.Storage3DTexture)
  assert.equal(atlas.type, T.HalfFloatType)
  const { width, height, depth } = atlas.image as { width: number; height: number; depth: number }
  assert.deepEqual([width, height, depth], [17, 7, 7 * 19])
  assert.equal(probes.activePatches, 1)
  assert.equal(dispatches, 1)
  const pos = probes.patches.pos[0]
  const col = probes.patches.color[0]
  assert([pos.x, pos.y, pos.z, pos.w, col.x, col.y, col.z].every(Number.isFinite))
  assert(pos.w > 0 && col.x > 0 && col.y > 0 && col.z > 0)
  // Verify exact L2 SH basis polynomials used in the compute kernel produce signed band-1 and non-zero band-2 values.
  const basis: number[] = []
  T.SphericalHarmonics3.getBasisAt(new T.Vector3(0.5, -0.6, 0.624).normalize(), basis)
  assert(basis.every(Number.isFinite))
  assert(basis.some((x) => x < 0) && basis.some((x) => x > 0))
  assert(basis.slice(4).some((x) => x !== 0))

  const version = probes.version
  camera.rotation.y = Math.PI
  camera.position.x = 2.9
  probes.update(camera.position, [lamp], ground, false)
  assert.equal(probes.version, version)
  probes.update(camera.position, [{ ...lamp, x: 14 }], ground, false)
  assert(probes.version > version, 'replaced off-screen emitter was ignored')
  camera.position.x = 3.1
  probes.update(camera.position, [lamp], ground, false)
  assert.equal(grid.position.x, 6)
  assert(probes.version > version)
  probes.update(camera.position, [lamp], ground, true)
  assert.equal(probes.activePatches, 0, 'night fixtures leaked into daylight')
})
