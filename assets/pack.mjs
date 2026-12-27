import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptEncoder } from 'meshoptimizer'
import { dedup, weld, reorder, prune } from '@gltf-transform/functions'
await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const filename = process.argv[2] || 'public/1615.glb'
const doc = await io.read(filename)
// Paint maps are assigned by the browser. Preserve their UV set even though
// only the separate contact atlas is referenced by the exported materials.
await doc.transform(
  dedup(),
  weld(),
  reorder({ encoder: MeshoptEncoder }),
  prune({ keepAttributes: true }),
)
for (const mesh of doc.getRoot().listMeshes()) {
  for (const p of mesh.listPrimitives()) {
    if (filename.endsWith('/crew.glb')) {
      if (!p.getAttribute('COLOR_0')) throw Error('Missing tints on ' + mesh.getName())
      continue
    }
    const material = p.getMaterial()
    if (!p.getAttribute('TEXCOORD_0')) throw Error('Missing paint UVs on ' + mesh.getName())
    if (
      material.getName() !== 'Glass' &&
      (!p.getAttribute('TEXCOORD_1') || material.getOcclusionTextureInfo()?.getTexCoord() !== 1)
    )
      throw Error('Missing contact atlas on ' + mesh.getName())
  }
}
doc
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
await io.write(filename, doc)
