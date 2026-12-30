// Local surface detail in metres, relative to the district elevation grid.
// Each cell stamps all features touching it, even those owned by neighbours.
import {
  arterial,
  bridgeRise,
  clearedAt,
  gap,
  legPoint,
  roadsAt,
  cellKey,
  cellSize,
  cells,
  district,
  ground,
  inside,
  limits,
  path,
  type Footprint,
  type Leg,
  type Zone,
} from '../shared/baltGeo.ts'
import { clamp } from '../shared/route.ts'
import { accessLength, didlaukioId, paving as flags } from '../shared/didlaukio27.ts'

const smooth = (v: number) => {
  const x = clamp(v, 0, 1)
  return x * x * (3 - 2 * x)
}

export function grain(i: number, j: number) {
  let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801)
  n = Math.imul(n ^ (n >>> 16), 2246822519)
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296
}

export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = smooth(x - i),
    v = smooth(z - j)
  return (
    ((1 - u) * grain(i, j) + u * grain(i + 1, j)) * (1 - v) +
    ((1 - u) * grain(i, j + 1) + u * grain(i + 1, j + 1)) * v
  )
}

// Height of the long winter cover away from shovelled surfaces. The shorter
// ripples run across the wind used by the flake shader (east, slightly south).
export function drift(x: number, z: number) {
  const u = x + z * 0.32,
    v = z - x * 0.32
  const broad = noise(u / 16, v / 11)
  const ripple = noise(u / 2.8 + broad * 1.8, v / 6.3)
  const hill = smooth((noise(u / 7.6, v / 4.8) - 0.43) * 2.05)
  return (
    0.085 +
    0.26 * broad +
    0.14 * ripple +
    0.47 * hill +
    0.036 * Math.sin(u * 1.82 + 5.2 * ripple + broad * 8)
  )
}

type Lot = { home: Footprint; level: number }
type Neighbourhood = { lots: Lot[]; clear: Zone[] }
let source: typeof district | undefined
const neighbourhoods = new Map<number, Neighbourhood>()

function surroundings(i: number, j: number) {
  if (district !== source) {
    source = district
    neighbourhoods.clear()
    function add(p: number[], radius: number, register: (n: Neighbourhood) => void) {
      const [x, z, r, b] = limits(p)
      for (let u = Math.floor((x - radius) / cellSize); u <= Math.floor((r + radius) / cellSize); u++)
        for (
          let v = Math.floor((z - radius) / cellSize);
          v <= Math.floor((b + radius) / cellSize);
          v++
        ) {
          const key = cellKey(u, v)
          if (!neighbourhoods.has(key)) neighbourhoods.set(key, { lots: [], clear: [] })
          register(neighbourhoods.get(key)!)
        }
    }
    for (const home of district.houses) {
      const h: number[] = []
      for (let k = 0; k < home.ring.length; k += 2) h.push(ground(home.ring[k], home.ring[k + 1]))
      h.sort((a, b) => a - b)
      const lot = { home, level: h[h.length >> 1] }
      add(home.ring, 8, (n) => n.lots.push(lot))
    }
    for (const a of district.areas)
      if (['parking', 'pitch', 'apron', 'water', 'works'].includes(a[0]))
        add(a[1], 6, (n) => n.clear.push(a))
  }
  return neighbourhoods.get(cellKey(i, j))
}

// All surface fields use world positions, including a shared sample at the cell boundary.
export function raster(i: number, j: number, stride: number) {
  const ox = i * cellSize,
    oz = j * cellSize,
    n = cellSize / stride,
    side = n + 1
  function visit(
    x: number,
    z: number,
    r: number,
    b: number,
    fn: (k: number, x: number, z: number) => void,
  ) {
    const left = Math.max(0, Math.ceil((x - ox) / stride)),
      right = Math.min(n, Math.floor((r - ox) / stride))
    const top = Math.max(0, Math.ceil((z - oz) / stride)),
      bottom = Math.min(n, Math.floor((b - oz) / stride))
    for (let v = top; v <= bottom; v++)
      for (let u = left; u <= right; u++) fn(v * side + u, ox + stride * u, oz + stride * v)
  }
  function segment(
    x: number,
    z: number,
    r: number,
    b: number,
    radius: number,
    fn: (k: number, d: number, u: number, v: number) => void,
  ) {
    const dx = r - x,
      dz = b - z,
      length = dx * dx + dz * dz
    visit(
      Math.min(x, r) - radius,
      Math.min(z, b) - radius,
      Math.max(x, r) + radius,
      Math.max(z, b) + radius,
      (k, u, v) => {
        const t = length ? clamp(((u - x) * dx + (v - z) * dz) / length, 0, 1) : 0
        const a = u - x - t * dx,
          c = v - z - t * dz
        const d = a * a + c * c
        if (d < radius * radius) fn(k, Math.sqrt(d), u, v)
      },
    )
  }
  function edge(r: number[], radius: number, fn: (k: number, d: number, x: number, z: number) => void) {
    for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2)
      segment(r[b], r[b + 1], r[a], r[a + 1], radius, fn)
  }
  return { visit, segment, edge, side }
}

export function stopPad(x: number, z: number) {
  const road = roadsAt(x, z)
    .filter((l) => arterial(l.way))
    .sort((a, b) => gap(a, x, z) - gap(b, x, z))[0]
  if (!road) return
  const offset = road.dx * (z - road.az) - road.dz * (x - road.ax)
  const side = offset < 0 ? -1 : 1
  const cross = Math.max(2.6, Math.abs(offset) - road.way[4] * 0.5 + 1.52)
  return { road, side, cross }
}

// Linear coverage in RGBA, independent of geometry LOD. Store signed distance
// over a narrow band, leaving the final edge breakup to the fragment shader.
// A max union means overlapping segments never double-darken their joins.
export const maskStep = 0.25
export function surfaceMask(i: number, j: number) {
  const { side, segment, visit, edge } = raster(i, j, maskStep)
  const data = new Uint8Array(side * side * 4)
  const walk = 0,
    paving = 1,
    yard = 2,
    cycle = 3
  const feather = 0.76
  function stamp(k: number, channel: number, d: number) {
    const index = k * 4 + channel
    data[index] = Math.max(data[index], Math.round(255 * clamp(0.5 - d / (2 * feather), 0, 1)))
  }
  let distances: Float32Array | undefined
  for (const { home } of surroundings(i, j)?.lots ?? []) {
    if (home.id !== didlaukioId) continue
    const { west, corner, east, front, back, end } = flags
    visit(west, front, east, end, (k, x, z) => {
      if (z <= back || x <= corner) stamp(k, walk, -1)
    })
    const p = home.entrances ?? []
    for (let k = 0; k < p.length; k += 2)
      segment(p[k], p[k + 1], p[k], p[k + 1] - accessLength, 2.25, (at, d) => {
        stamp(at, walk, d - 1.19)
        stamp(at, paving, d - 0.48)
      })
  }
  for (const [kind, r, , , holes] of surroundings(i, j)?.clear ?? []) {
    if (kind === 'water') continue
    const channel = kind === 'pitch' ? walk : yard
    const [x, z, u, v] = limits(r)
    const contains = (x: number, z: number) => inside(x, z, r) && !holes.some((h) => inside(x, z, h))
    // Only the perimeter needs distances, including the inside of a courtyard.
    const band = (distances ??= new Float32Array(side * side)).fill(feather)
    const nearest = (k: number, d: number) => {
      band[k] = Math.min(band[k], d)
    }
    edge(r, feather, nearest)
    for (const hole of holes) edge(hole, feather, nearest)
    visit(x - feather, z - feather, u + feather, v + feather, (k, x, z) => {
      stamp(k, channel, contains(x, z) ? -band[k] : band[k])
    })
  }
  for (let u = i - 1; u <= i + 1; u++)
    for (let v = j - 1; v <= j + 1; v++) {
      const cell = cells.get(cellKey(u, v))
      if (!cell) continue
      for (const l of cell.legs) {
        const w = l.way
        if (bridgeRise(w, l.ax, l.az) || bridgeRise(w, l.bx, l.bz)) continue
        const channel = w[1] === 'cycleway' ? cycle : path(w) ? walk : yard
        // Extend the dark, salted roadbed just beyond the crowned lanes.
        const half = w[4] / 2 + (arterial(w) ? 0.64 : 0)
        segment(l.ax, l.az, l.bx, l.bz, half + feather, (k, d) => stamp(k, channel, d - half))
      }
      for (const [kind, x, z] of cell.features) {
        if (kind !== 'bus_stop') continue
        const pad = stopPad(x, z)
        if (!pad) continue
        const { road, side, cross } = pad
        const radius = 9.5 + cross
        visit(x - radius, z - radius, x + radius, z + radius, (k, wx, wz) => {
          const along = road.dx * (wx - x) + road.dz * (wz - z)
          const across = side * (road.dx * (wz - z) - road.dz * (wx - x))
          stamp(
            k,
            paving,
            Math.max(Math.abs(along) - 8.5, Math.abs(across - 1.48 + cross / 2) - cross / 2),
          )
        })
      }
    }
  return { data, side }
}

export type Cover = ReturnType<typeof snowGrid>

export function snowGrid(i: number, j: number, stride: 0.5 | 1 | 2 | 4) {
  const n = cellSize / stride,
    side = n + 1,
    count = side * side
  const ox = i * cellSize,
    oz = j * cellSize
  const cover = new Float32Array(count).fill(1)
  const recess = new Float32Array(count)
  const pile = new Float32Array(count)
  const soil = new Float32Array(count)
  const terrace = new Float32Array(count)
  const wall = new Float32Array(count).fill(9)
  const height = new Float32Array(count)
  const color = new Float32Array(count * 3)
  const lots = surroundings(i, j)
  // Shared boundary samples are always four metres apart. The inner vertices
  // have a smaller clearance footprint where there is more tessellation.
  const pad = (k: number) => {
    const x = k % side,
      z = (k / side) | 0
    return x === 0 || z === 0 || x === n || z === n ? 3.2 : stride * 0.78
  }
  const { visit, segment, edge } = raster(i, j, stride)
  function trim(k: number, gap: number) {
    cover[k] = Math.min(cover[k], smooth((gap - pad(k)) / 1.3))
  }
  function road(l: Leg) {
    const half = l.way[4] * 0.5
    const foot = path(l.way)
    const raised = arterial(l.way)
    segment(l.ax, l.az, l.bx, l.bz, half + 5, (k, d) => {
      const edge = d - half
      trim(k, edge)
      if (raised) recess[k] = Math.max(recess[k], 0.058 * smooth(1 - edge / 1.4))
      soil[k] = Math.max(soil[k], (foot ? 0.52 : 0.72) * smooth((2.35 - edge) * 0.63))
      // Churned snow left just outside a shovelled footpath.
      if (foot) pile[k] = Math.max(pile[k], 0.13 * smooth(1 - Math.abs(edge - 1.42) * 0.79))
    })
  }
  for (const [kind, r, , , holes] of lots?.clear ?? []) {
    const [x, z, u, v] = limits(r)
    visit(x, z, u, v, (k, x, z) => {
      if (inside(x, z, r) && !holes.some((h) => inside(x, z, h))) {
        cover[k] = 0
        if (kind === 'water') recess[k] = 0.058
      }
    })
    edge(r, 5, trim)
    for (const hole of holes) edge(hole, 5, trim)
  }
  for (const { home, level } of lots?.lots ?? []) {
    // A cut on the uphill side and a shallow bench on the downhill side.
    // The lip falls away into the original grade before the road or path.
    const foundation = (k: number, d: number, x: number, z: number) => {
      if (d >= wall[k]) return
      wall[k] = d
      const rise = clamp(level - ground(x, z), -0.31, 0.82)
      terrace[k] = rise * 0.86 * smooth((7.3 - d) * 0.62)
    }
    edge(home.ring, 7.3, foundation)
    for (const hole of home.holes ?? []) edge(hole, 7.3, foundation)
    if (home.id === didlaukioId) {
      // The pavement carries its own patchy, compacted snow. Lower the
      // drift mesh under both legs, including the seam between sectors.
      const { west, corner, east, front, back, end } = flags
      visit(west - 3, front - 3, east + 3, end + 3, (k, x, z) => {
        const d = Math.max(west - x, x - east, front - z, z - end, Math.min(x - corner, z - back))
        // Cut back the old coarse ridge below the new shovelled kerb.
        const kerb = z < front && x >= west && x <= east
        cover[k] = Math.min(cover[k], smooth((d - (kerb ? 1.48 : 0.42)) * 0.7))
        soil[k] = Math.max(soil[k], 0.87 * smooth(1 - d * 0.68))
      })
    }
    const p = home.entrances ?? []
    for (let a = 0; a < p.length; a += 2) {
      const length = home.id === didlaukioId ? accessLength : 0
      segment(p[a], p[a + 1], p[a], p[a + 1] - length, 4, (k, d) => {
        cover[k] = Math.min(cover[k], smooth((d - (length ? 2.15 : 1.95)) * 0.6))
        soil[k] = Math.max(soil[k], 0.91 * smooth((4 - d) * 0.49))
      })
    }
  }
  for (let u = i - 1; u <= i + 1; u++)
    for (let v = j - 1; v <= j + 1; v++) {
      const c = cells.get(cellKey(u, v))
      if (!c) continue
      for (const l of c.legs) road(l)
      for (const [kind, x, z, id] of c.features) {
        if (x < ox - 17 || x > ox + cellSize + 17 || z < oz - 17 || z > oz + cellSize + 17) continue
        if (
          kind === 'bus_stop' ||
          kind === 'parcel_locker' ||
          kind === 'crossing' ||
          kind === 'signal_crossing'
        ) {
          const r = kind === 'bus_stop' ? 10 : kind === 'parcel_locker' ? 1.5 : 2
          segment(x, z, x, z, r + 5, (k, d) => trim(k, d - r))
        } else if (
          ['tree', 'spruce', 'fir', 'grove', 'sapling', 'willow', 'street_lamp', 'model_lamp'].includes(
            kind,
          )
        ) {
          const size = grain(id, 51)
          segment(x + 0.68, z + 0.2, x + 0.68, z + 0.2, 3.8, (k, d, a, b) => {
            const drift = smooth(1 - d / (1.9 + 1.9 * size))
            pile[k] = Math.max(pile[k], drift * (0.17 + 0.32 * size))
            soil[k] = Math.max(soil[k], 0.95 * smooth(1 - ((x - a) ** 2 + (z - b) ** 2) * 0.42))
          })
        }
      }
    }
  for (let b = 0; b <= n; b++)
    for (let a = 0; a <= n; a++) {
      const k = b * side + a,
        x = ox + a * stride,
        z = oz + b * stride
      const heat = smooth((2.58 - wall[k]) * 0.61)
      const melt = Math.max(heat, soil[k] * 0.8)
      const depth = cover[k] ? drift(x, z) + pile[k] : 0
      const relief = depth * (1 - heat * 0.98) + terrace[k] * smooth((wall[k] - 1.15) * 0.54)
      height[k] = -(0.012 + recess[k]) * (1 - cover[k]) + cover[k] * relief
      const light = 0.7 + depth * 0.56 + noise(x * 0.45, z * 0.45) * 0.17
      color[3 * k] = light * (1 - 0.79 * melt)
      color[3 * k + 1] = light * (1 - 0.85 * melt)
      color[3 * k + 2] = light * (1 - 0.9 * melt)
    }
  // Match the triangles along a lower detail neighbour, including on a grade.
  const span = 4 / stride
  function stitch(k: number, step: number, x: number, z: number, dx: number, dz: number) {
    const end = k + span * step
    const a = height[k] + ground(x, z),
      b = height[end] + ground(x + 4 * dx, z + 4 * dz)
    for (let s = 1; s < span; s++) {
      const u = s / span
      height[k + s * step] = a * (1 - u) + b * u - ground(x + 4 * u * dx, z + 4 * u * dz)
      for (let channel = 0; channel < 3; channel++)
        color[3 * (k + s * step) + channel] =
          color[3 * k + channel] * (1 - u) + color[3 * end + channel] * u
    }
  }
  if (span > 1)
    for (let k = 0; k < n; k += span) {
      for (const q of [0, n]) {
        stitch(q * side + k, 1, ox + k * stride, oz + q * stride, 1, 0)
        stitch(k * side + q, side, ox + q * stride, oz + k * stride, 0, 1)
      }
    }
  return { height, color, n, stride, ox, oz }
}

// Follow the same triangle diagonal as Surface.grid. The walking camera
// settles a few centimetres into loose snow. Vehicle physics stay on the DEM.
export function snowLift(tile: Cover, x: number, z: number) {
  const u = clamp((x - tile.ox) / tile.stride, 0, tile.n),
    v = clamp((z - tile.oz) / tile.stride, 0, tile.n)
  const a = Math.min(Math.floor(u), tile.n - 1),
    b = Math.min(Math.floor(v), tile.n - 1)
  const side = tile.n + 1,
    k = b * side + a,
    dx = u - a,
    dz = v - b,
    h = tile.height
  const depth =
    dx + dz <= 1
      ? h[k] * (1 - dx - dz) + h[k + 1] * dx + h[k + side] * dz
      : h[k + side + 1] * (dx + dz - 1) + h[k + side] * (1 - dx) + h[k + 1] * (1 - dz)
  return Math.max(0, depth)
}

// Bus turns cut across the mapped kerb line at the three major junctions.
// Leave the same openings in the concrete kerbs, snow and walking surface.
export function openKerb(l: Leg, d: number, x: number, z: number) {
  return (
    (l.way[0] === 4926514 && d < 0 && z >= 317 && z <= 389) || // parking bay
    clearedAt(x, z) ||
    Math.hypot(x + 318, z - 401) < 13 || // Didlaukio / Baltupio
    Math.hypot(x - 460.5, z - 559.57) < 14 || // Kalvarijų / Didlaukio
    Math.hypot(x + 501, z + 465) < 13 // west turn on Ateities
  )
}

// Mitre the ends of the bank on bends. Each side of the turn uses the same
// bisector, so the outside of a curve doesn't expose the back of the mesh.
const mitres = new WeakMap<Leg, { start: number; end: number }>()
export function bankEnds(l: Leg) {
  const cached = mitres.get(l)
  if (cached) return cached
  function join(x: number, z: number, start: boolean) {
    for (const other of roadsAt(x, z)) {
      if (other.way !== l.way || other === l) continue
      const gap = start ? l.offset - other.offset - other.length : other.offset - l.offset - l.length
      if (Math.abs(gap) > 0.0001) continue
      const dot = l.dx * other.dx + l.dz * other.dz
      if (dot < 0.6) break
      const shear = (l.dz * other.dx - l.dx * other.dz) / (1 + dot)
      // Avoid folding a very short segment back on itself.
      if (Math.abs(shear) * (l.way[4] + 6) < Math.min(l.length, other.length)) return shear
    }
    return 0
  }
  const ends = { start: join(l.ax, l.az, true), end: join(l.bx, l.bz, false) }
  mitres.set(l, ends)
  return ends
}
export function bankPoint(l: Leg, t: number, side: number) {
  const { start, end } = bankEnds(l)
  return legPoint(l, t + side * (start + ((end - start) * t) / l.length), side)
}

// Roads that cross at grade have one owner at each point. Prefer the
// wider way, with the survey id as a stable tiebreaker. Measure against
// the same mitred ends as the road mesh, never across bridge levels.
export function laneClearance(l: Leg) {
  const w = l.way
  const mx = (l.ax + l.bx) / 2,
    mz = (l.az + l.bz) / 2
  const candidates = roadsAt(mx, mz).filter((r) => {
    const a = r.way
    return a !== w && arterial(a) && gap(r, mx, mz) <= (l.length + w[4] + a[4]) / 2 + 2
  })
  return (x: number, z: number, rise: number, side: number) => {
    let distance = w[4] / 2 - Math.abs(side)
    let junction = 10
    let transverse: Leg | undefined,
      nearest = Infinity
    for (const r of candidates) {
      const offset = r.dx * (z - r.az) - r.dz * (x - r.ax)
      const edge = Math.abs(offset) - r.way[4] / 2
      if (edge > Math.max(junction, distance) || Math.abs(bridgeRise(r.way, x, z) - rise) > 0.34)
        continue
      const { start, end } = bankEnds(r)
      const along = r.dx * (x - r.ax) + r.dz * (z - r.az)
      const gap = Math.max(edge, offset * start - along, along - r.length - offset * end)
      if (r.way[4] > w[4] || (r.way[4] === w[4] && r.way[0] < w[0])) distance = Math.min(distance, gap)
      // Project the intersecting street's ruts through the junction.
      // Select by distance to the finite segment so the continuation
      // beyond a shared endpoint does not win over the actual lane.
      if (gap < nearest && Math.abs(r.dx * l.dz - r.dz * l.dx) > 0.5) {
        nearest = gap
        transverse = r
      }
      // Cover both sides of the seam with the same world-space slush.
      junction = Math.min(junction, gap)
    }
    return { distance, junction, transverse }
  }
}

// A station samples both the clearance and the blade profile. Shared stations
// use the same height on each side of a joint, including the cut at a drain.
export function plowRow(l: Leg, t: number, d: number) {
  const half = l.way[4] * 0.5
  const p = bankPoint(l, t, d * (half + 0.3))
  const { x, z } = p
  let space = 2.45
  for (const other of roadsAt(x, z)) {
    if (other.way !== l.way) space = Math.min(space, gap(other, x, z) - other.way[4] * 0.5 + 0.24)
  }
  const along = (l.offset + t + l.way[0]) % 37
  const cut = d === 1 ? smooth(Math.min(along, 37 - along) / 2.12) : 1
  const long = noise(x * 0.105, z * 0.105),
    lump = noise(x * 0.41, z * 0.41),
    churn = noise(x * 1.6, z * 1.6)
  const open = openKerb(l, d, x, z)
  const scale = open ? 0 : smooth((space - 0.49) * 0.87) * (0.27 + 0.73 * cut)
  const h =
    scale * (0.15 + 0.56 * long + 0.28 * lump + 0.13 * churn) * smooth((long + 0.3 * lump) * 2.65)
  const front = -0.22 + 0.26 * (1 - cut) + 0.27 * (churn - 0.52) + 0.23 * (0.4 - long)
  const width = Math.max(0.56, Math.min(space - front, 1.22 + long * 1.04 + lump * 0.31))
  return { front, width, crest: 0.28 + 0.25 * lump + 0.07 * churn, h }
}

export function plowHeight(row: ReturnType<typeof plowRow>, a: number, chip: number) {
  const shape = a < row.crest ? a / row.crest : (1 - a) / (1 - row.crest)
  const y = Math.pow(Math.max(0, shape), a < row.crest ? 0.69 : 1.04)
  return -0.106 + y * (row.h * (0.85 + 0.36 * chip) + 0.09)
}

export function bankLift(x: number, z: number) {
  let lift = 0
  for (const l of roadsAt(x, z)) {
    if (!arterial(l.way) || bridgeRise(l.way, x, z)) continue
    const u = l.dx * (z - l.az) - l.dz * (x - l.ax)
    const dist = Math.abs(u) - l.way[4] / 2
    if (dist < -0.48 || dist > 2.65) continue
    const { start, end } = bankEnds(l)
    const forward = l.dx * (x - l.ax) + l.dz * (z - l.az)
    const t = (forward - u * start) / (1 + (u * (end - start)) / l.length)
    if (t < 0 || t > l.length) continue
    const profile = plowRow(l, t, Math.sign(u))
    const a = (dist - profile.front) / profile.width
    if (a > 0 && a < 1) lift = Math.max(lift, plowHeight(profile, a, noise(x * 2.35, z * 2.35)))
  }
  return lift
}
