import { arterial, bridgeRise, cellKey, cells, cellSize, ground } from '../shared/baltGeo.ts'
import { bankEnds, maskStep, noise, plowHeight, plowRow, raster, type Cover } from './baltSnow.ts'

// Rasterise the same plough profiles used by bankLift. Along a street
// the expensive clearance queries only change at blade stations. Sample
// both adjoining tiles' survey legs so the crest crosses cell boundaries.
function banks(grid: Cover) {
  const i = grid.ox / cellSize,
    j = grid.oz / cellSize
  const { segment, side } = raster(i, j, maskStep)
  const heights = new Float32Array(side * side).fill(-1)
  const sand = new Float32Array(side * side)
  for (let u = i - 1; u <= i + 1; u++)
    for (let v = j - 1; v <= j + 1; v++) {
      for (const l of cells.get(cellKey(u, v))?.legs ?? []) {
        const w = l.way,
          half = w[4] / 2
        if (!arterial(w) || bridgeRise(w, l.ax, l.az) || bridgeRise(w, l.bx, l.bz)) continue
        const { start, end } = bankEnds(l)
        const cuts = Math.ceil(l.length / 0.47)
        for (const d of [-1, 1]) {
          const rows: ReturnType<typeof plowRow>[] = []
          const row = (s: number) => (rows[s] ??= plowRow(l, (l.length * s) / cuts, d))
          // Invert the mitred bankPoint transform at the texel centre.
          const ox = -l.dz * d * (half + 1.15),
            oz = l.dx * d * (half + 1.15)
          const radius = 1.95 + (half + 2.7) * Math.max(Math.abs(start), Math.abs(end))
          segment(l.ax + ox, l.az + oz, l.bx + ox, l.bz + oz, radius, (k, _, x, z) => {
            const lateral = l.dx * (z - l.az) - l.dz * (x - l.ax)
            const gap = d * lateral - half
            if (gap < -0.5 || gap > 2.65) return
            const forward = l.dx * (x - l.ax) + l.dz * (z - l.az)
            const t = (cuts * (forward - lateral * start)) / (l.length + lateral * (end - start))
            if (!Number.isFinite(t) || t < 0 || t > cuts) return
            const a = Math.min(cuts - 1, Math.floor(t)),
              f = t - a,
              p = row(a),
              q = row(a + 1)
            const h = p.h + (q.h - p.h) * f
            if (h <= 0.02) return
            const front = p.front + (q.front - p.front) * f
            const width = p.width + (q.width - p.width) * f
            const pos = (gap - front) / width
            if (pos < 0 || pos > 1) return
            const crest = p.crest + (q.crest - p.crest) * f
            const y = plowHeight({ h, front, width, crest }, pos, noise(x * 2.35, z * 2.35))
            if (y <= heights[k]) return
            heights[k] = y
            sand[k] = Math.max(0, 1 - pos / (crest + 0.13)) ** 0.68
          })
        }
      }
    }
  return { heights, sand, side }
}

// A bank and the pavement below it share one indexed, opaque sheet.
// Refine only quads that contain a ridge. Build a fan on the coarser
// side of each change in spacing so every edge has matching vertices.
export function ploughMesh(grid: Cover) {
  const { heights, sand, side } = banks(grid)
  const { n, stride, ox, oz } = grid
  const last = side - 1,
    span = stride / maskStep
  const fine = stride === 4 ? 4 : stride === 1 ? 2 : 1
  const spacing = new Uint8Array(n * n).fill(span)
  const ids = new Int32Array(side * side).fill(-1)
  const points: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    plough: number[] = []
  const baseHeight = grid.height.map(
    (h, k) => ground(ox + (k % (n + 1)) * stride, oz + Math.floor(k / (n + 1)) * stride) + h,
  )
  function vertex(x: number, z: number) {
    const k = x + z * side
    if (ids[k] >= 0) return
    ids[k] = points.length / 3
    // Interpolate on the terrain's original diagonal, including its
    // stitched edges. Subdivision alone never moves the pavement.
    const a = Math.min(n - 1, Math.floor(x / span)),
      b = Math.min(n - 1, Math.floor(z / span))
    const dx = x / span - a,
      dz = z / span - b,
      corner = b * (n + 1) + a
    const lower = dx + dz <= 1
    const origin = lower ? corner : corner + n + 2
    const wx = lower ? dx : 1 - dz,
      wz = lower ? dz : 1 - dx
    const interp = (v: Float32Array, c = 0, s = 1) =>
      v[origin * s + c] * (1 - wx - wz) +
      v[(corner + 1) * s + c] * wx +
      v[(corner + n + 1) * s + c] * wz
    const px = ox + x * maskStep,
      pz = oz + z * maskStep
    const base = interp(baseHeight)
    const crest = ground(px, pz) + heights[k]
    // Polynomial smooth maximum rounds the valley where the snow meets
    // the footpath. The crest profile stays intact beyond the blend band.
    const band = 0.135
    const overlap = Math.max(0, band - Math.abs(crest - base))
    const y = Math.max(base, crest) + (overlap * overlap) / (4 * band)
    const bank = Math.min(1, (y - base) / 0.19)
    const fade = bank * bank * (3 - 2 * bank)
    points.push(px, y, pz)
    uv.push((x + 0.5) / side, (z + 0.5) / side)
    plough.push(bank, sand[k])
    for (let c = 0; c < 3; c++)
      colors.push(interp(grid.color, c, 3) * (1 - fade) + fade * (0.95 - 0.44 * sand[k]))
  }
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const u = x * span,
        v = z * span
      let step = span
      for (let j = 0; j <= span && step === span; j++)
        for (let i = 0; i <= span; i++)
          if (heights[(v + j) * side + u + i] > -0.04) {
            step = fine
            break
          }
      spacing[z * n + x] = step
      for (let j = 0; j <= span; j += step) for (let i = 0; i <= span; i += step) vertex(u + i, v + j)
    }
  // Match even a distant neighbour at the native mask interval.
  for (let k = 0; k <= last; k++) {
    vertex(0, k)
    vertex(last, k)
    vertex(k, 0)
    vertex(k, last)
  }
  function quad(a: number, s: number) {
    const b = a + s * side,
      c = b + s,
      d = a + s
    const half = s / 2
    if (
      s === 1 ||
      (ids[a + half] < 0 && ids[b + half] < 0 && ids[a + half * side] < 0 && ids[d + half * side] < 0)
    ) {
      indices.push(ids[a], ids[b], ids[d], ids[b], ids[c], ids[d])
      return
    }
    const mid = a + half * (1 + side)
    vertex(mid % side, Math.floor(mid / side))
    function edge(start: number, inc: number) {
      let prev = ids[start]
      for (let j = 1; j <= s; j++) {
        const next = ids[start + inc * j]
        if (next >= 0) {
          indices.push(ids[mid], prev, next)
          prev = next
        }
      }
    }
    edge(a, side)
    edge(b, 1)
    edge(c, -side)
    edge(d, -1)
  }
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const step = spacing[z * n + x]
      for (let j = 0; j < span; j += step)
        for (let i = 0; i < span; i += step) quad((z * span + j) * side + x * span + i, step)
    }
  return { points, colors, uv, plough, indices }
}
