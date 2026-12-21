import * as T from 'three'
import { V } from './art.ts'
import { asphalt, Batch } from './city.ts'
import {
  courtyardWalkMat,
  flat,
  parkingAsphalt,
  sidewalkSnowMat,
  snowVergeMat,
  snowfield,
  trodden,
} from './nature.ts'
import {
  bridgeRise,
  clearedAt,
  cellSize,
  ground,
  arterial,
  path,
  gap,
  legPoint,
  roadsAt,
  type Leg,
  type Cell,
} from '../shared/baltGeo.ts'

// A separate mesh per material, with all coordinates in metres. The vertical
// order of surfaces resolves shared intersections and footway crossings.
class Surface {
  p: number[] = []
  uv: number[] = []
  rgb: number[] = []
  idx: number[] = []
  vertex(x: number, z: number, y: number, u: number, v: number, tint = 1) {
    this.p.push(x, ground(x, z) + y, z)
    this.uv.push(u, v)
    this.rgb.push(tint, tint, tint)
  }
  grid(nx: number, nz: number, add: (x: number, z: number) => void) {
    const first = this.p.length / 3
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        add(i / nx, j / nz)
        if (i * j) {
          const d = first + j * (nx + 1) + i,
            a = d - nx - 2
          this.idx.push(a, a + 1, d, a, d, d - 1)
        }
      }
  }
  finish(group: T.Group, m: T.Material) {
    if (!this.idx.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    if ((m as T.MeshStandardMaterial).vertexColors)
      g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const o = new T.Mesh(g, m)
    o.receiveShadow = true
    o.userData.dispose = () => g.dispose()
    group.add(o)
  }
}
const red = sidewalkSnowMat.clone()
red.color.setHex(0xcc8875)
const ice = new T.MeshStandardMaterial({
  color: 0x9caebf,
  roughness: 0.34,
  metalness: 0.12,
  map: snowfield.map,
  roughnessMap: trodden.roughnessMap,
  normalMap: snowVergeMat.normalMap,
  normalScale: new T.Vector2(0.17, 0.17),
})
const paint = new T.MeshStandardMaterial({
  roughness: 0.68,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
})
export function tilt(x: number, z: number, yaw: number) {
  const up = new V(
    ground(x - 1, z) - ground(x + 1, z),
    2,
    ground(x, z - 1) - ground(x, z + 1),
  ).normalize()
  return new T.Quaternion()
    .setFromUnitVectors(new V(0, 1, 0), up)
    .multiply(new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw))
}
export function decal(
  B: Batch,
  m: T.Material,
  c: number,
  x: number,
  z: number,
  w: number,
  d: number,
  yaw: number,
  offset = 0.07,
) {
  B.add(flat, m, c, x, ground(x, z) + offset, z, w, 1, d, yaw, tilt(x, z, yaw))
}
export function stripes(B: Batch, l: Leg, s: number) {
  for (let d = -l.way[4] / 2 + 0.62; d < l.way[4] / 2 - 0.26; d += 0.93) {
    const { x, z } = legPoint(l, s, d)
    decal(B, paint, 0xd1cdc0, x, z, 0.46, 3.8, l.yaw, 0.049)
  }
}
function bank(s: Surface, l: Leg, t: number, d: number, step: number) {
  const half = l.way[4] / 2
  const p = legPoint(l, t + step * 0.5, d * (half + 0.3))
  if (clearedAt(p.x, p.z)) return
  if (
    (l.way[0] === 4926514 && d < 0 && p.z >= 317 && p.z <= 389) ||
    Math.hypot(p.x + 318, p.z - 401) < 13
  )
    return
  if (roadsAt(p.x, p.z).some((r) => r.way !== l.way && gap(r, p.x, p.z) < r.way[4] / 2 + 0.36)) return
  // Ridge heights are continuous in world space even at OSM node boundaries.
  s.grid(5, 1, (u, v) => {
    const a = d === 1 ? u : 1 - u
    const { x, z } = legPoint(l, t + step * v, d * (half - 0.13 + a * 1.04))
    const noise = Math.sin(x * 0.94 + z * 0.87) * 0.055 + Math.cos(x * 3.1 - z * 2.7) * 0.034
    const y = [-0.075, 0.085, 0.202, 0.251, 0.162, -0.066][Math.round(5 * a)]
    s.vertex(
      x,
      z,
      y + (y > 0 ? noise * (1 + 0.45 * Math.sin(x * 5.7 + z * 4.2)) : 0),
      x * 0.4,
      z * 0.4,
      0.47 + 0.51 * a + noise,
    )
  })
}
function viaduct(B: Batch, l: Leg) {
  const half = l.way[4] / 2
  const at = (s: number, side: number, h: number) => {
    const p = legPoint(l, s, side)
    return new V(p.x, ground(p.x, p.z) + bridgeRise(l.way, p.x, p.z) + h, p.z)
  }
  const span = l.way[9] === 1
  const n = Math.ceil(l.length / 3.5),
    step = l.length / n
  for (let i = 0; i < n; i++) {
    const t = step * (i + 0.5),
      p = at(t, 0, 0),
      rise = bridgeRise(l.way, p.x, p.z)
    if (rise < 0.025) continue
    const a = at(t - step / 2, 0, 0),
      b = at(t + step / 2, 0, 0)
    const depth = span ? 0.9 : rise + 0.36
    const q = new T.Quaternion().setFromEuler(new T.Euler(Math.atan2(b.y - a.y, step), l.yaw, 0, 'YXZ'))
    B.add(
      slab,
      concrete,
      0xa69f94,
      p.x,
      p.y - 0.04 - depth * 0.5,
      p.z,
      2 * half + 0.32,
      depth,
      step + 0.11,
      l.yaw,
      q,
      true,
    )
    for (const d of [-1, 1]) {
      const x = d * (half + 0.07)
      B.rod(0x575958, at(t, x, -0.18), at(t, x, 0.87), 0.064)
      B.rod(0x968e81, at(t - step / 2, x, 0.38), at(t + step / 2, x, 0.38), 0.136)
      B.rod(0xbabaad, at(t - step / 2, x, 0.85), at(t + step / 2, x, 0.85), 0.071)
    }
  }
  if (span) {
    // End bearings sit on the approach embankments. Keep the centre open.
    const length = Math.hypot(l.way[3][2] - l.way[3][0], l.way[3][3] - l.way[3][1])
    for (const t of [4, length - 4]) {
      if (t < l.offset || t >= l.offset + l.length) continue
      const p = at(t - l.offset, 0, -0.8)
      B.box(0x8e8a82, p.x, p.y - 3.34, p.z, half * 1.76, 6.68, 1.16, l.yaw)
      B.box(0x8a8680, p.x, p.y - 0.25, p.z, half * 2, 0.68, 1.81, l.yaw)
    }
  }
}
const slab = new T.BoxGeometry()
const concrete = new T.MeshStandardMaterial({ roughness: 0.89 })
export function streets(B: Batch, cell: Cell | undefined, i: number, j: number, lod: number) {
  const layers = new Map<T.Material, Surface>()
  function layer(m: T.Material) {
    if (!layers.has(m)) layers.set(m, new Surface())
    return layers.get(m)!
  }
  const base = layer(snowfield)
  base.grid(24, 24, (u, v) => {
    const x = (i + u) * cellSize,
      z = (j + 1 - v) * cellSize
    base.vertex(x, z, -0.052, x / (68 * 4.8), z / (320 * 4.8))
  })
  for (const l of cell?.legs ?? []) {
    const w = l.way,
      walk = path(w),
      main = arterial(w),
      cycle = w[1] === 'cycleway'
    const mat = cycle
      ? red
      : walk
        ? w[1] === 'path'
          ? trodden
          : sidewalkSnowMat
        : main
          ? asphalt.material
          : parkingAsphalt
    const s = layer(mat),
      width = w[4],
      extend = Math.min(width * 0.23, 1.05)
    s.grid(Math.ceil(width / 1.45), Math.ceil(l.length / 1.85), (u, v) => {
      const d = (l.length + 2 * extend) * v - extend,
        { x, z } = legPoint(l, d, (u - 0.5) * width)
      const y = main ? 0.022 : walk ? (cycle ? -0.003 : -0.015) : 0.007
      s.vertex(
        x,
        z,
        y + bridgeRise(w, x, z),
        main ? (u * w[5]) / 2 : walk ? u : x / 5,
        main ? (d + l.offset) / 16 : walk ? (d + l.offset) / 4.8 : z / 5,
      )
    })
    if (bridgeRise(w, l.ax, l.az) || bridgeRise(w, l.bx, l.bz)) {
      viaduct(B, l)
      continue
    }
    if (lod === 0) continue
    if (cycle || (main && w[5] > 1)) {
      const period = cycle ? 3 : 9
      for (let f = (period - (l.offset % period)) % period; f < l.length; f += period) {
        for (let lane = 1; lane < (cycle ? 2 : w[5]); lane++) {
          const a = legPoint(l, f, cycle ? 0 : width * (lane / w[5] - 0.5))
          if (
            roadsAt(a.x, a.z).some(
              (r) => r.way !== w && arterial(r.way) && gap(r, a.x, a.z) < r.way[4] * 0.5 + 1,
            )
          )
            continue
          decal(
            B,
            paint,
            cycle ? 0xe7d8c8 : 0xbcbab1,
            a.x,
            a.z,
            cycle ? 0.085 : 0.103,
            cycle ? 0.97 : 2.73,
            l.yaw,
            cycle ? 0.013 : 0.04,
          )
        }
      }
    }
    if (main) {
      const step = l.length / Math.ceil(l.length / (lod === 2 ? 0.86 : 1.75))
      for (let a = 0; a < l.length - 0.001; a += step) {
        bank(layer(snowVergeMat), l, a, 1, step)
        bank(layer(snowVergeMat), l, a, -1, step)
      }
    }
    if (w[1] === 'steps') {
      const step = l.length / Math.ceil(l.length / 0.39)
      for (let a = 0; a < l.length - 0.001; a += step) {
        const p = legPoint(l, a + step * 0.5)
        B.box(0x958f88, p.x, ground(p.x, p.z) - 0.104, p.z, width, 0.29, step, l.yaw)
      }
    }
    if (w[7]) {
      for (const d of [-0.32, 0.32]) {
        const a = legPoint(l, 0, d),
          b = legPoint(l, l.length, d)
        B.rod(
          0x29211e,
          new V(a.x, ground(a.x, a.z) + 5.7, a.z),
          new V(b.x, ground(b.x, b.z) + 5.7, b.z),
          0.018,
        )
      }
    }
  }
  if (lod && cell?.features.some((m) => m[3] === 36432520)) {
    // Yellow hatch over the Kazlausko mouth, aligned to Kalvarijų.
    const color = 0xd5a64a,
      yaw = 0.668
    function line(u: number, v: number, x: number, z: number) {
      const a = (u + x) * 0.5,
        b = (v + z) * 0.5
      decal(
        B,
        paint,
        color,
        625.83 + a * Math.cos(yaw) + b * Math.sin(yaw),
        1058.91 - a * Math.sin(yaw) + b * Math.cos(yaw),
        0.139,
        Math.hypot(u - x, v - z),
        yaw + Math.atan2(x - u, z - v),
        0.058,
      )
    }
    for (const dir of [-1, 1]) {
      line(-8, dir * 6, 8, dir * 6)
      line(dir * 8, -6, dir * 8, 6)
      for (let d = -12; d <= 12; d += 3) {
        const l = Math.max(-8, d - 6),
          r = Math.min(8, d + 6)
        line(l, dir * (l - d), r, dir * (r - d))
      }
    }
  }
  for (const [kind, x, z, , , detail] of cell?.features ?? []) {
    if (kind !== 'bus_stop') continue
    const road = roadsAt(x, z)
      .filter((l) => arterial(l.way))
      .sort((a, b) => gap(a, x, z) - gap(b, x, z))[0]
    if (!road) continue
    const side = road.dx * (z - road.az) < road.dz * (x - road.ax) ? -1 : 1
    const cross = Math.max(
      2.6,
      Math.abs(road.dx * (z - road.az) - road.dz * (x - road.ax)) - road.way[4] * 0.5 + 1.52,
    )
    const pad = layer(courtyardWalkMat)
    pad.grid(7, 11, (u, v) => {
      const s = (v - 0.5) * 17
      const d = (side === 1 ? u : 1 - u) * cross + 1.48 - cross
      pad.vertex(
        x + s * road.dx - road.dz * d * side,
        z + s * road.dz + road.dx * d * side,
        0.018,
        u * cross * 0.43,
        v * 1.45,
      )
    })
    for (let n = -7; n <= 7; n++) {
      const edge = 1.48 - cross + 0.067,
        ex = x + n * road.dx - road.dz * edge * side,
        ez = z + n * road.dz + road.dx * edge * side
      B.add(
        slab,
        concrete,
        0xaeadab,
        ex,
        ground(ex, ez) - 0.017,
        ez,
        0.15,
        0.166,
        0.984,
        road.yaw,
        tilt(ex, ez, road.yaw),
      )
      if (detail !== 'tactile') continue
      const d = 1.48 - cross + 0.26
      decal(
        B,
        paint,
        0xb7a278,
        x + n * road.dx - road.dz * d * side,
        z + n * road.dz + road.dx * d * side,
        0.24,
        0.98,
        road.yaw,
        0.037,
      )
    }
  }
  for (const [kind, r, , , holes] of cell?.zones ?? []) {
    if (!['apron', 'parking', 'water', 'pitch', 'works'].includes(kind)) continue
    if (lod && kind === 'works') {
      for (let k = 0; k < r.length; k += 2) {
        const x = r[k],
          z = r[k + 1],
          dx = r[(k + 2) % r.length] - x,
          dz = r[(k + 3) % r.length] - z
        const n = Math.ceil(Math.hypot(dx, dz) / 2.4),
          yaw = Math.atan2(dx, dz)
        for (let i = 0; i < n; i++) {
          const a = x + (dx * (i + 0.5)) / n,
            b = z + (dz * (i + 0.5)) / n,
            h = ground(a, b)
          if (roadsAt(a, b).some((l) => gap(l, a, b) < l.way[4] / 2 + 1)) continue
          B.box(
            i % 4 ? 0x667882 : 0x687a80,
            a,
            h + 0.94,
            b,
            0.072,
            2.1,
            Math.hypot(dx, dz) / n - 0.017,
            yaw,
          )
          B.box(0xd3dce2, a, h + 2, b, 0.11, 0.053, Math.hypot(dx, dz) / n, yaw)
        }
      }
    }
    const ring = (p: number[]) =>
      Array.from({ length: p.length / 2 }, (_, i) => new T.Vector2(p[2 * i], p[2 * i + 1]))
    const poly = ring(r),
      voids = holes.map(ring),
      vertices = [...poly, ...voids.flat()]
    const s = layer(kind === 'water' ? ice : kind === 'pitch' ? trodden : parkingAsphalt)
    // Split large triangles against the rolling ground.
    function triangle(a: T.Vector2, b: T.Vector2, c: T.Vector2, depth: number) {
      if (
        depth < 7 &&
        Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) > (kind === 'water' ? 12 : 5)
      ) {
        const ab = a.clone().lerp(b, 0.5),
          ac = a.clone().lerp(c, 0.5),
          bc = b.clone().lerp(c, 0.5)
        triangle(a, ab, ac, depth + 1)
        triangle(ab, b, bc, depth + 1)
        triangle(ac, bc, c, depth + 1)
        triangle(ab, bc, ac, depth + 1)
      } else {
        const k = s.p.length / 3
        for (const v of [a, b, c]) {
          const scale = kind === 'water' ? 38 : 5
          s.vertex(v.x, v.y, kind === 'apron' ? 0.002 : -0.028, v.x / scale, v.y / scale)
        }
        s.idx.push(k, k + 2, k + 1)
      }
    }
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(poly, voids))
      triangle(vertices[a], vertices[b], vertices[c], 0)
  }
  for (const [mat, s] of layers) s.finish(B.group, mat)
}
