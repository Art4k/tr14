import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { doors } from '../shared/route.ts'

test('packed 1615 retains metre-scale pivots, paint coordinates and the contact atlas', async () => {
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const scene = (await io.read('public/1615.glb')).getRoot()
  const nodes = new Map(scene.listNodes().map((node) => [node.getName(), node]))
  function pivot(name: string, ...expected: number[]) {
    const node = nodes.get(name)
    assert.ok(node?.getMesh(), name)
    const actual = node!.getWorldTranslation()
    assert.ok(
      expected.every((n, i) => Math.abs(n - actual[i]) < 0.0001),
      name,
    )
  }
  pivot('Steering', -0.651, 1.536, -4.892)
  for (const s of [-1, 1]) {
    doors.forEach((z, i) => pivot('Door' + i + '_' + s, 1.215, 1.54, z + s * 0.598))
    pivot('Wheel0_' + s, 1.05 * s, 0.52, -3)
    pivot('Wheel1_' + s, 1.05 * s, 0.52, 2.42)
    pivot('Wiper' + s, 0.528 * s, 1.467, -5.627)
    pivot('Blade' + s, 0.528 * s + 0.405, 1.955, -5.603)
  }
  for (const name of [
    'Shell',
    'Cab',
    'Seats',
    'Windows',
    'Fascia',
    'Roof',
    'Wear',
    'Mirrors',
    'Saloon',
    'Chassis',
  ]) {
    pivot(name, 0, 0, 0)
    for (const primitive of nodes.get(name)!.getMesh()!.listPrimitives()) {
      const material = primitive.getMaterial()!
      assert.ok(primitive.getAttribute('TEXCOORD_0'), name)
      if (material.getName() === 'Glass') continue
      assert.equal(material.getOcclusionTextureInfo()?.getTexCoord(), 1, name)
      assert.ok(primitive.getAttribute('TEXCOORD_1'), name)
      assert.deepEqual(material.getOcclusionTexture()?.getSize(), [2048, 2048])
    }
  }
})
