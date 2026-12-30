import { panelBlock, panelSection, porch, vestibule } from './didlaukio27.ts'

// Inward from each street entrance. x is east (+X), d is depth (+Z).
// The two cores share floor elevations even though their porches do not.
export const stairs = {
  west: -1.94,
  east: 2.19,
  front: 0.67,
  rear: 6.56,
  near: vestibule.inset + vestibule.hall,
  far: 4.46,
  split: -0.667,
  lift: 0.62,
  floors: 9,
  pitch: panelBlock.pitch,
  count: 8,
  slab: 0.14,
  radius: 0.245,
}
type Grade = (x: number, z: number) => number
export function stairCore(entry: ReturnType<typeof porch>, ring: number[], grade: Grade) {
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < ring.length; i += 2) {
    const y = grade(ring[i], ring[i + 1])
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  const { base } = panelSection(low, high, stairs.floors, 163 / 115)
  return { ...entry, base, firstSteps: Math.round((base - entry.sill) / 0.175) }
}
export type StairCore = ReturnType<typeof stairCore>

// Indexed from the entrance flight. Odd flights climb towards the windows.
// Both the rendered treads and the walking surface use these endpoints.
export function flight(core: StairCore, i: number) {
  const { pitch, near, far, west, split, lift, count } = stairs
  const outbound = i % 2 === 1
  const bottom = i === 0 ? core.sill : core.base + ((i - 1) * pitch) / 2
  const n = i === 0 ? core.firstSteps : count
  return {
    x: outbound ? split : west,
    end: outbound ? lift : split,
    d: outbound ? far : near,
    run: ((outbound ? -1 : 1) * (far - near)) / n,
    bottom,
    n,
    rise: (core.base + (i * pitch) / 2 - bottom) / n,
  }
}

// Four homes share each full landing, with consecutive numbers per core.
export const firstFlat = (core: StairCore, f: number) => 1 + f * 4 + (core.west ? 0 : 36)
export const kitchenLit = (n: number) => [1, 4, 9].includes((n * 37) % 13)

export function storage(west: boolean, floor: number) {
  // One side of the intermediate landing, clear of the return flight.
  return (floor + (west ? 0 : 3)) % 5
}

// A player can stand on nine different surfaces at the same map point.
// Select the nearest viable flight using absolute foot height, never the
// floor number supplied by a client. Exterior walls remain solid for traffic.
export function stairSurface(core: StairCore, x: number, d: number, previousY: number, smooth = false) {
  const { near, far, rear, front, west, east, split, lift, pitch, radius: r, floors } = stairs
  const first = previousY < core.base - 0.31
  if (x < west + r || x > east - r || d < front + r || d > rear - r) return
  const floor = Math.round((previousY - core.base) / pitch)
  if (d >= far) {
    if (floor < 0 || floor >= floors) return
    if (
      d < far + r &&
      (Math.abs(x - split) < r + 0.058 || x > lift - r || (floor === floors - 1 && x > split))
    )
      return
    // Radiator riser and projecting call box beside the lift.
    if (d < far + 0.38 && x > lift - 0.12) return
    return core.base + floor * pitch
  }
  if (d < near) {
    if (first) {
      const hinge = -(vestibule.main + vestibule.right) / 2
      if (x < hinge - vestibule.leaf + 0.045 + r || x > hinge - r) return
      return core.sill
    }
    const half = Math.round((previousY - core.base) / pitch - 0.5)
    if (half < 0 || half >= floors - 1) return
    if (d > near - r && Math.abs(x - split) < r + 0.058) return
    if (x > lift - r && d > near - r) return
    if (x > 1.19 - r && (d > 1.59 - r || storage(core.west, half) !== 0)) return
    if (d < front + 0.18 + r && x < 0.44) return
    return core.base + (half + 0.5) * pitch
  }
  if (Math.abs(x - split) < r + 0.058 || x > lift - r) return
  const outbound = x > split
  if (first && (outbound || x > -0.75 - r || x < -1.79 + r)) return
  // Centres of same-direction flights are a full storey apart.
  const t = (d - near) / (far - near)
  const fraction = outbound ? 1 - t : t
  const i = outbound
    ? 2 * Math.round((previousY - core.base) / pitch - fraction / 2) + 1
    : 2 * Math.round((previousY - core.base) / pitch + (1 - fraction) / 2)
  if (i < 0 || i > 2 * (floors - 1)) return
  const f = flight(core, i)
  const step = smooth
    ? Math.min(f.n, fraction * f.n + 0.5)
    : Math.min(f.n, 1 + Math.floor(fraction * f.n))
  return f.bottom + step * f.rise
}
