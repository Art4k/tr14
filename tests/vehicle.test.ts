import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import {
  BufferGeometry,
  BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  DoubleSide,
  Raycaster,
  Vector3,
} from 'three'
import { fleet } from '../shared/fleet.ts'

for (const model of ['skoda', 'ikarus'] as const)
  test(model + ' retains metre-scale pivots, paint coordinates and the contact atlas', async () => {
    const { doors } = fleet[model]
    await MeshoptDecoder.ready
    const io = new NodeIO()
      .registerExtensions([EXTMeshoptCompression])
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    const scene = (
      await io.read(model === 'ikarus' ? 'public/ikarus.glb' : 'public/1615.glb')
    ).getRoot()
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
    if (model === 'ikarus') {
      pivot('Steering', -0.651, 1.517, -4.833)
      pivot('GearLever', -0.223, 0.895, -4.538)
      for (const s of [-1, 1]) {
        doors.forEach((z, i) => {
          pivot('Door' + i + '_' + s, 1.215, 1.48, z + s * 0.644)
          pivot('Fold' + i + '_' + s, 1.215, 1.48, z + s * 0.322)
        })
        pivot('Wheel0_' + s, 1.05 * s, 0.52, -3.03)
        pivot('Wheel1_' + s, 1.05 * s, 0.52, 2.37)
        pivot('Wiper' + s, 0.672 * s, 1.493, -5.497)
        pivot('Blade' + s, 0.284 * s, 2.079, -5.467)
      }
      // The floor and wheel boxes must not cover the recessed centres of
      // the wheels. Check the first surface visible through each arch.
      const meshes = scene.listNodes().flatMap((node) =>
        node
          .getMesh()!
          .listPrimitives()
          .map((p) => {
            const geo = new BufferGeometry()
            geo.setAttribute(
              'position',
              new BufferAttribute(new Float32Array(p.getAttribute('POSITION')!.getArray()!), 3),
            )
            geo.setIndex(new BufferAttribute(new Uint32Array(p.getIndices()!.getArray()!), 1))
            const mesh = new Mesh(geo, new MeshBasicMaterial({ side: DoubleSide }))
            mesh.matrixWorld.fromArray(node.getWorldMatrix())
            mesh.name = node.getName()
            return mesh
          }),
      )
      for (const s of [-1, 1])
        for (const axle of [0, 1]) {
          const name = 'Wheel' + axle + '_' + s
          const z = nodes.get(name)!.getWorldTranslation()[2]
          for (const [dy, dz] of [
            [0, 0],
            [0.14, 0.12],
            [0.23, 0.04],
            [0.17, 0],
            [0.11, -0.12],
            [-0.19, 0.03],
            [-0.16, 0.119],
          ]) {
            const ray = new Raycaster(new Vector3(2 * s, 0.52 + dy, z + dz), new Vector3(-s, 0, 0))
            assert.equal(ray.intersectObjects(meshes, false)[0]?.object.name, name)
          }
        }
      const panels = nodes
        .get('Shell')!
        .getMesh()!
        .listPrimitives()
        .map((p) => p.getAttribute('POSITION')!)
      for (const [index, span] of [
        [0, 2.5],
        [2, 11],
      ]) {
        const extents =
          Math.max(...panels.map((a) => a.getMax([])[index])) -
          Math.min(...panels.map((a) => a.getMin([])[index]))
        // Include external trim and towing eyes.
        assert.ok(Math.abs(extents - span) < 0.08)
      }
    } else {
      pivot('Steering', -0.651, 1.536, -4.892)
      for (const s of [-1, 1]) {
        doors.forEach((z, i) => pivot('Door' + i + '_' + s, 1.215, 1.54, z + s * 0.598))
        pivot('Wheel0_' + s, 1.05 * s, 0.52, -3)
        pivot('Wheel1_' + s, 1.05 * s, 0.52, 2.42)
        pivot('Wiper' + s, 0.528 * s, 1.467, -5.627)
        pivot('Blade' + s, 0.528 * s + 0.405, 1.955, -5.603)
      }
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
