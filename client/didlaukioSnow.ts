import { pavedAt, paving } from '../shared/didlaukio27.ts'
import { noise } from './baltSnow.ts'

function ramp(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
}

// Two shovel lines. The garden gets soft drifts, the street gets short,
// broken heaps with gaps at the lowered kerbs. Heights are above grade.
export function gardenDepth(x: number, z: number) {
  if (x < paving.west || x > paving.east || z < 350.35 || z > 356.7) return 0
  // Taper both piles below the paving before the clear central strip.
  const bed = z > 353
  const shoulder = bed ? ramp((z - 353.8) * 2.2) : ramp((352.7 - z) * 2.5)
  if (!shoulder) return 0
  const start = bed ? paving.corner : paving.west
  const entrance = Math.min(Math.abs(x + 86.73), Math.abs(x + 63.67))
  const access = ramp((entrance - 2.04) / 0.82) * ramp(Math.min(x - start, paving.east - x) / 0.94)
  if (!access) return 0
  const ridge = noise(x * 0.68, bed ? 13 : 7)
  const chips = noise(x * 4.5, z * 5) - 0.5
  const heap = noise(x * 1.35, z * 2.35) - 0.5
  const centre = (bed ? 355.34 : 351.63) + (ridge - 0.5) * 0.46 + heap * 0.13
  const crest = bed ? 0.18 + 0.5 * noise(x * 0.37, 8) : 0.16 + 0.39 * noise(x * 0.52, 4)
  const width = bed ? 0.94 + 0.61 * crest : 0.43 + crest * 0.9
  const shape = ramp(1.11 - Math.abs(z - centre) / width + chips * 0.14 + heap * 0.21)
  // Soft shelf to the foundation, with less snow under the projecting bays.
  const shelf = bed ? ramp((z - 354.25) * 2) * ramp((356.7 - z) * 2.1) * (0.175 + heap * 0.08) : 0
  const exposed = bed ? 1 : ramp((ridge - 0.13) * 2.4)
  const crown = Math.max(0, crest + heap * 0.26 + chips * 0.098 - (bed ? 0.11 : 0))
  return (
    access *
    shoulder *
    (shelf + shape * exposed * crown) *
    ramp((z - 350.35) * 4) *
    ramp((356.7 - z) * 4)
  )
}

export function gardenCover(x: number, z: number) {
  const height = gardenDepth(x, z)
  // The walker is already raised by the thickness of the paving.
  return height && pavedAt(x, z) ? Math.max(0, height - paving.lift) : height
}
