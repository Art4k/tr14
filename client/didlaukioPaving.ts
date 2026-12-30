import type { Wall } from './baltBuildings.ts'
import { paving } from '../shared/didlaukio27.ts'
import { finish27 as finish } from './didlaukioMaterials.ts'

type Grade = (x: number, z: number) => number
const { west, east, back, end, lift, flag } = paving
const speckle = (id: number) => {
  const t = Math.sin(id * 728.913 + 72.46) * 4759.8
  return t - Math.floor(t)
}

// The two edges meet at the west corner, sharing a continuous grade.
// Both local frames advance along the walk with rows receding in -d.
export function courtyard(frame: Wall, grade: Grade, lod: 0 | 1 | 2) {
  for (const w of [frame.baseline(west, back, east, back), frame.baseline(west, back, west, end)]) {
    const returnWalk = w.v > 0
    const elevation = (x: number, d: number) => {
      const p = w.at(x, d)
      return grade(p.x, p.z) + lift
    }
    const rows = (paving.back - paving.front) / flag
    for (let i = 0; i < w.width / flag; i++) {
      const x = i * flag
      const base = elevation(x, 0)
      const along = elevation(x + flag, 0) - base
      const across = elevation(x, -rows * flag) - base
      // Thin dirty bed visible through the separated slabs.
      w.patch(finish.skirt, 0x776b59, 1, x, base - 0.037, 0, flag, along, 0, 0, across, -rows * flag)
      for (let j = 0; j < rows; j++) {
        const d = -j * flag
        const seed = i * 31 + j + (returnWalk ? 4700 : 0)
        const n = speckle(seed),
          age = speckle(seed + 47)
        const seam = lod === 2 ? 0.006 + 0.009 * n : 0.003
        const size = flag - seam
        // A 15-by-5 slab strip, continuous over every expansion joint.
        // Offset the return to avoid the same wear on both sides of the corner.
        const column = (i + (returnWalk ? 8 : 0)) % 15
        const tile = finish.pavement + Math.floor(column / 5)
        const u = (column % 5) / 5,
          v = j / rows
        const dirt = age < 0.24 ? 0xd4cdc1 : age < 0.54 ? 0xe1dfd8 : 0xf4f0e9
        const dip = n < 0.065 ? 0.022 : age * 0.006
        const y = elevation(x, d) - dip
        w.patch(
          tile,
          dirt,
          1,
          x + seam / 2,
          y,
          d - seam / 2,
          size,
          along,
          0,
          0,
          across / rows + (n - 0.5) * 0.014,
          -size,
          u,
          v,
          u + 0.2,
          v + 1 / rows,
        )
      }
    }
    // Individual kerbstones with sagged ends, missing concrete and
    // displaced fragments. Lowered crossings lead back to both portals.
    const d = returnWalk ? 0.143 : -rows * flag
    for (let i = 0; i < w.width; i++) {
      const n = speckle(i + 119)
      const broken = n < 0.16
      const cut = 0.28 + 0.32 * speckle(i + 378)
      const pieces = broken
        ? [
            [0, cut],
            [cut + 0.086, 0.98 - cut - 0.086],
          ]
        : [[0, 0.983]]
      for (const [offset, width] of pieces) {
        const x = i + offset
        const drift = offset > 0 ? 0.052 : 0.009 * n
        const face = d + (returnWalk ? 1 : -1) * drift
        const path = w.at(x + width / 2, face)
        const crossing =
          !returnWalk && (Math.abs(path.x + 64.42) < 0.91 || Math.abs(path.x + 87.48) < 0.91)
        const y = elevation(x, face) + 0.01 - (crossing ? 0.035 : 0) - (offset > 0 ? 0.046 : 0.011 * n)
        const dy = elevation(x + width, face) - elevation(x, face) - (broken && !offset ? 0.047 : 0)
        const tint = broken ? 0xb7b0a1 : 0xddd8cd
        w.patch(finish.skirt, tint, 1, x, y, face, width, dy, 0, 0, 0, -0.143, 0, 0.77, 1, 0.94)
        w.patch(finish.skirt, tint, 0.89, x, y - 0.18, face, width, dy, 0, 0, 0.18, 0, 0, 0.35, 1, 0.53)
        w.patch(
          finish.skirt,
          tint,
          0.86,
          x + width,
          y + dy - 0.18,
          face - 0.143,
          -width,
          -dy,
          0,
          0,
          0.18,
          0,
          0,
          0.35,
          1,
          0.53,
        )
        if (lod) {
          w.side(finish.skirt, tint, x, y - 0.18, face - 0.143, -0.143, 0.18)
          w.side(finish.skirt, tint, x + width, y + dy - 0.18, face, 0.143, 0.18)
        }
      }
    }
  }
}
