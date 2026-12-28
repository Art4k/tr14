import { referenceAttribute, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'

// Reference attributes bind per object, so batches can share a material
// even when their instance buffers are rebuilt during district streaming.
export const placement = referenceAttribute('instanceMatrix', 'mat4') as unknown as Node<'mat4'>
export const instanceOrigin = placement.mul(vec4(0, 0, 0, 1)).xyz
