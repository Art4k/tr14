import { cells, district, ground, useDistrict } from '../shared/baltGeo.ts'
import { buildingSurfaces } from '../client/baltBuildings.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { NodeIO, type Mesh } from '@gltf-transform/core'
import {
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRDracoMeshCompression,
  KHRMaterialsEmissiveStrength,
} from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { Vector3 } from 'three'

// Weld only positions for topology. UV and paint seams legitimately split
// vertex indices. Exported normals are checked on the original vertices.
function checkMesh(mesh: Mesh, name: string) {
  const ids = new Map<string, number>(),
    parents: number[] = []
  const triangles = new Set<string>()
  const edges = new Map<string, { first: number; balance: number }>()
  const volumes: number[] = []
  const point = (v: Vector3) => {
    const key = v
      .toArray()
      .map((x) => Math.round(x * 1e5))
      .join(',')
    let i = ids.get(key)
    if (i === undefined) {
      i = ids.size
      ids.set(key, i)
      parents.push(i)
      volumes.push(0)
    }
    return i
  }
  const root = (i: number): number => (parents[i] === i ? i : (parents[i] = root(parents[i])))
  function edge(a: number, b: number) {
    const first = Math.min(a, b)
    const key = first + ',' + Math.max(a, b)
    const entry = edges.get(key) ?? { first, balance: 0 }
    entry.balance += a < b ? 1 : -1
    edges.set(key, entry)
    const u = root(a),
      v = root(b)
    parents[Math.max(u, v)] = Math.min(u, v)
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    normal = new Vector3(),
    average = new Vector3()
  for (const primitive of mesh.listPrimitives()) {
    const idx = primitive.getIndices()!.getArray()!
    const pos = primitive.getAttribute('POSITION')!.getArray()!
    const norm = primitive.getAttribute('NORMAL')?.getArray()
    for (let i = 0; i < idx.length; i += 3) {
      const x = idx[i] * 3,
        y = idx[i + 1] * 3,
        z = idx[i + 2] * 3
      a.fromArray(pos, x)
      b.fromArray(pos, y)
      c.fromArray(pos, z)
      const u = point(a),
        v = point(b),
        w = point(c)
      normal.crossVectors(b.sub(a), c.sub(a))
      if (!(normal.lengthSq() > 1e-22) || u === v || v === w || w === u)
        assert.fail(name + ' collapsed triangle ' + i / 3)
      const key = [u, v, w].sort((a, b) => a - b).join(',')
      if (triangles.has(key)) assert.fail(name + ' duplicate triangle ' + i / 3)
      triangles.add(key)
      edge(u, v)
      edge(v, w)
      edge(w, u)
      // Signed volume of the tetrahedron from the origin to this face.
      volumes[u] += normal.dot(a) / 6
      if (norm) {
        average.fromArray(norm, x).add(b.fromArray(norm, y)).add(c.fromArray(norm, z)).normalize()
        if (normal.normalize().dot(average) < -0.1) assert.fail(name + ' reversed normal ' + i / 3)
      }
    }
  }
  // Open sheets (glass, body panels) have no meaningful inside or volume.
  const open = new Set<number>()
  for (const { first, balance } of edges.values()) if (balance !== 0) open.add(root(first))
  const sums = new Map<number, number>()
  volumes.forEach((v, i) => {
    const k = root(i)
    sums.set(k, (sums.get(k) ?? 0) + v)
  })
  for (const [k, v] of sums) if (!open.has(k)) assert.ok(v >= -1e-10, name + ' inside-out shell ' + k)
}

test('exported fleet, crew and scenery have consistent, non-overlapping triangle skins', async () => {
  await MeshoptDecoder.ready
  // Use the game’s own browser decoder and WASM without a second Draco version.
  const decoder = runInNewContext(
    readFileSync('public/draco/draco_wasm_wrapper.js', 'utf8') + ';DracoDecoderModule',
    { console, TextDecoder },
  )
  const io = new NodeIO()
    .registerExtensions([
      EXTMeshoptCompression,
      EXTTextureWebP,
      KHRDracoMeshCompression,
      KHRMaterialsEmissiveStrength,
    ])
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'draco3d.decoder': await decoder({ wasmBinary: readFileSync('public/draco/draco_decoder.wasm') }),
    })
  for (const folder of ['public', 'public/assets']) {
    for (const file of readdirSync(folder).filter((s) => s.endsWith('.glb'))) {
      const doc = await io.read(folder + '/' + file)
      for (const mesh of doc.getRoot().listMeshes()) checkMesh(mesh, file + ' ' + mesh.getName())
    }
  }
})

// These footprints include paired apartment blocks, a junction on a longer
// party wall, and two nearly collinear roof outlines at large coordinates.
test('district walls and roofs survive conversion to GPU precision at every detail level', () => {
  const load = (name: string) => JSON.parse(readFileSync('public/baltupiai/' + name + '.json', 'utf8'))
  useDistrict(load('map'), load('height'))
  const examples = new Set([
    'w58924786',
    'w53550052',
    'w227342034',
    'w211963684',
    'w211963697',
    'w131620850',
    'w1110801283',
  ])
  const sample = district.houses.filter((h) => examples.has(h.id))
  assert.equal(sample.length, examples.size)
  const batches = process.env.FULL_DISTRICT ? [...cells.values()].map((c) => c.houses) : [sample]
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3()
  for (const lod of [0, 1, 2] as const) {
    for (const houses of batches) {
      const { points, normals, indices } = buildingSurfaces(houses, ground, lod)
      const pos = new Float32Array(points)
      const ids = new Map<string, number>(),
        seen = new Set<string>()
      const vertices = new Uint32Array(pos.length / 3)
      for (let i = 0; i < vertices.length; i++) {
        const key = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]].join(',')
        if (!ids.has(key)) ids.set(key, ids.size)
        vertices[i] = ids.get(key)!
      }
      for (let i = 0; i < indices.length; i += 3) {
        const u = indices[i],
          v = indices[i + 1],
          w = indices[i + 2]
        a.fromArray(pos, u * 3)
        b.fromArray(pos, v * 3).sub(a)
        c.fromArray(pos, w * 3).sub(a)
        n.fromArray(normals, u * 3)
        if (!(n.dot(b.cross(c)) > 0)) assert.fail('Incorrect winding at ' + a.toArray())
        const key = [vertices[u], vertices[v], vertices[w]].sort((x, y) => x - y).join(',')
        if (seen.has(key)) assert.fail('Coincident building faces at ' + a.toArray())
        seen.add(key)
      }
    }
  }
})
