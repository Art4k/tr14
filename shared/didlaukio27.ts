// Exterior dimensions for the renderer and the authoritative collision grid.
// Each frontage runs in the survey's clockwise order, with +d pointing out.
export const didlaukioId = 'w58924786'
export const projection = 1.22
export const accessLength = 8.1

// Vilnius municipal survey, 1-464LI series, pp. 30–31 and 124–125.
// Dimensions describe the structural openings, before the frame goes in.
export const panelBlock = {
  pitch: 2.7,
  sill: 0.7,
  opening: 1.5,
  narrow: 1.5,
  wide: 2.3,
  parapet: 0.58,
  slab: 0.18,
}

// Keep one level floor across both stairwells. A median-only solution
// buries the uphill apartments on long blocks. Allow space at that end
// for the cellar window, lintel and slab even on the sloping game DEM.
export function panelSection(low: number, high: number, storeys: number, exposedPlinth: number) {
  const base = Math.max((low + high) / 2 + exposedPlinth, high + 1.02) + panelBlock.slab
  const roof = base + storeys * panelBlock.pitch + panelBlock.parapet
  return { base, roof }
}

// Two contiguous walks in world space. Rows of half-metre concrete flags
// follow the terrain. Use their nominal height for walking, ignoring chips.
export const paving = {
  west: -101.5,
  corner: -99,
  east: -51.5,
  front: 352,
  back: 354.5,
  end: 369.5,
  lift: 0.103,
  flag: 0.5,
}
export function pavedAt(x: number, z: number) {
  return (
    x >= paving.west &&
    x <= paving.east &&
    z >= paving.front &&
    z <= (x <= paving.corner ? paving.end : paving.back)
  )
}

// Winter estimates from the courtyard views. Metres east, south and
// trunk radius. The path passes on the street side of all five stems.
export const gardenTrees = [
  [-79.1, 355.08, 0.091],
  [-76.41, 355.38, 0.125],
  [-74.22, 355.04, 0.115],
  [-71.75, 355.22, 0.093],
  [-54.18, 355.13, 0.087],
] as const

// Inward recesses along the courtyard (-Z) face. Horizontals in this
// section run right as viewed from the yard, relative to each survey node.
export const vestibule = {
  left: -1.96,
  pier: -0.62,
  main: -0.46,
  right: 1.96,
  inset: 1.23,
  leaf: 1.04,
  height: 2.21,
  run: 0.31,
  step: 0.158,
  landing: 0.86,
  platform: 1.19,
  handrail: 1.79,
  hall: 0.83,
}
export function porch(x: number, z: number, grade: (x: number, z: number) => number) {
  const west = x < -75
  const count = west ? 2 : 4
  const nose = vestibule.landing + (count - 1) * vestibule.run
  const bottom = grade(x - (vestibule.main + vestibule.right) / 2, z - nose) + paving.lift
  return { x, z, west, count, nose, bottom, sill: bottom + count * vestibule.step }
}

// Preserve the survey ring for roofs and foundations. Only the collision
// outline follows the door reveals and the open leaves into the lobbies.
export function recessRing(ring: number[], entries: ReturnType<typeof porch>[]) {
  const result: number[] = []
  const { left, pier, main, right, inset, leaf, hall } = vestibule
  for (let k = 0; k < ring.length; k += 2) {
    const x = ring[k],
      z = ring[k + 1]
    const entry = entries.find((e) => e.x === x && e.z === z)
    if (!entry) {
      result.push(x, z)
      continue
    }
    const point = (s: number, depth: number) => result.push(x - s, z + depth)
    point(left, 0)
    point(left, inset)
    point(pier, inset)
    point(pier, 0)
    point(main, 0)
    point(main, inset)
    {
      const hinge = (main + right) / 2 + leaf
      point(hinge - leaf, inset)
      point(hinge - leaf, inset + hall)
      point(hinge - 0.045, inset + hall)
      point(hinge - 0.045, inset - leaf)
      point(hinge, inset - leaf)
      point(hinge, inset)
    }
    point(right, inset)
    point(right, 0)
  }
  return result
}

export function frontage(x: number, direction: number, width: number) {
  const street = direction > 0
  const pieces = street || width > 14 ? 2 : 1
  const span = width / pieces
  const balconies: { left: number; width: number; flat: number }[] = []
  const bays: {
    left: number
    width: number
    flat: number
    room: number
    door: boolean
    narrow: boolean
  }[] = []
  for (let i = 0; i < pieces; i++) {
    const inner = !street && pieces === 2
    const mirror = street ? i === 1 : inner ? i === 0 : x < -75
    const at = (s: number, w: number) => i * span + (mirror ? span - s - w : s)
    const flat = street ? i * 2 : inner ? 5 + i : x < -75 ? 7 : 4
    function bay(s: number, w: number, id: number, room: number, door = false, narrow = false) {
      bays.push({ left: at(s, w), width: w, flat: id, room, door, narrow })
    }
    function stack(s: number, w: number, id: number) {
      balconies.push({ left: at(s + 0.09, w - 0.18), width: w - 0.18, flat: id })
    }
    if (street) {
      const end = 4.05,
        middle = 4.43,
        unit = (span - middle - end) / 4
      bay(0, end, flat, 0, true)
      for (let j = 0; j < 4; j++)
        bay(end + j * unit, unit, flat + (j >> 1), j < 2 ? 1 : 0, false, j === 1 || j === 2)
      bay(span - middle, middle, flat + 1, 1, true)
      stack(0, end, flat)
      stack(span - middle, middle, flat + 1)
    } else {
      // The balcony return lands on the concrete pier between the door
      // panel and the smaller window. Keep the entire shutter outside it.
      const wide = 3.04,
        narrow = 1.91
      const end = wide + narrow
      bay(0, wide, flat, 0)
      bay(wide, narrow, flat, 1, false, true)
      bay(end, span - end, flat, 1, true)
      // Overlap the solid pier by 9 cm. This leaves 11.5 cm to the
      // adjacent 1.50 m opening and clears its projecting shutter box.
      stack(end - 0.18, span - end + 0.18, flat)
    }
  }
  return { bays, balconies }
}
