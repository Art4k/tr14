import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { cellKey, cellSize, cells, ground, inside, limits } from '../shared/baltGeo.ts'
import { near } from '../shared/obstacles.ts'
import { elevation } from '../shared/route.ts'

// Lightweight 256×256 top-down building roof heightfield (1 m/texel, R8Unorm)
// snapped in 24 m steps around the camera. Lets volumetric fog and L2 bounce
// probes cheaply reject lights sitting behind solid apartment blocks.
const size = 256
const span = 256
const snap = 24
const range = 80

export class BuildingHeightfield {
  private readonly data = new Uint8Array(size * size)
  readonly texture: T.DataTexture
  private readonly origin = N.uniform(new T.Vector4(0, 0, 0, span))
  private lastX = Infinity
  private lastZ = Infinity
  private lastDistrict: boolean | null = null

  constructor() {
    this.texture = new T.DataTexture(this.data, size, size, T.RedFormat, T.UnsignedByteType)
    this.texture.name = 'Winter / building heightmap'
    this.texture.generateMipmaps = false
    this.texture.minFilter = this.texture.magFilter = T.LinearFilter
    this.texture.needsUpdate = true
  }

  update(eye: T.Vector3, district: boolean) {
    const cx = snap * Math.round(eye.x / snap)
    const cz = snap * Math.round(eye.z / snap)
    if (cx === this.lastX && cz === this.lastZ && district === this.lastDistrict) return
    this.lastX = cx
    this.lastZ = cz
    this.lastDistrict = district

    const ox = cx - span / 2
    const oz = cz - span / 2
    const minY = (district ? ground(cx, cz) : elevation(-cz)) - 16
    this.origin.value.set(ox, oz, minY, span)

    const buf = this.data
    buf.fill(0)

    const encode = (roofY: number) =>
      Math.max(1, Math.min(255, Math.round(((roofY - minY) / range) * 255)))

    if (district) {
      const i0 = Math.floor((ox - 32) / cellSize)
      const i1 = Math.floor((ox + span + 32) / cellSize)
      const j0 = Math.floor((oz - 32) / cellSize)
      const j1 = Math.floor((oz + span + 32) / cellSize)
      const seen = new Set<string>()
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const cell = cells.get(cellKey(i, j))
          if (!cell) continue
          for (const h of cell.houses) {
            if (seen.has(h.id)) continue
            seen.add(h.id)
            const [minX, minZ, maxX, maxZ] = limits(h.ring)
            if (maxX < ox || minX > ox + span || maxZ < oz || minZ > oz + span) continue
            const base = ground((minX + maxX) * 0.5, (minZ + maxZ) * 0.5)
            const roof = base + Math.max(h.height || 0, (h.levels || 2) * 3.1)
            const val = encode(roof)
            const x0 = Math.max(0, Math.floor(minX - ox))
            const x1 = Math.min(size - 1, Math.ceil(maxX - ox))
            const z0 = Math.max(0, Math.floor(minZ - oz))
            const z1 = Math.min(size - 1, Math.ceil(maxZ - oz))
            for (let tz = z0; tz <= z1; tz++) {
              const wz = oz + tz + 0.5
              const row = tz * size
              for (let tx = x0; tx <= x1; tx++) {
                if (val <= buf[row + tx]) continue
                const wx = ox + tx + 0.5
                if (inside(wx, wz, h.ring) && !h.holes?.some((hole) => inside(wx, wz, hole))) {
                  buf[row + tx] = val
                }
              }
            }
          }
        }
      }
    } else {
      const seen = new Set<object>()
      for (let ds = -192; ds <= 192; ds += 64) {
        for (const o of near(-cz + ds)) {
          if (seen.has(o) || o.h < 3.2 || (o.kind !== 'building' && o.kind !== 'garage' && o.kind !== 'column' && o.kind !== 'kiosk'))
            continue
          seen.add(o)
          const cos = Math.cos(o.yaw)
          const sin = Math.sin(o.yaw)
          const hw = o.w * 0.5
          const hd = o.d * 0.5
          const rx = Math.abs(cos) * hw + Math.abs(sin) * hd
          const rz = Math.abs(sin) * hw + Math.abs(cos) * hd
          if (o.x + rx < ox || o.x - rx > ox + span || o.z + rz < oz || o.z - rz > oz + span)
            continue
          const val = encode(elevation(-o.z) + o.h)
          const x0 = Math.max(0, Math.floor(o.x - rx - ox))
          const x1 = Math.min(size - 1, Math.ceil(o.x + rx - ox))
          const z0 = Math.max(0, Math.floor(o.z - rz - oz))
          const z1 = Math.min(size - 1, Math.ceil(o.z + rz - oz))
          for (let tz = z0; tz <= z1; tz++) {
            const dz = oz + tz + 0.5 - o.z
            const row = tz * size
            for (let tx = x0; tx <= x1; tx++) {
              if (val <= buf[row + tx]) continue
              const dx = ox + tx + 0.5 - o.x
              const lx = dx * cos - dz * sin
              const lz = dx * sin + dz * cos
              if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) buf[row + tx] = val
            }
          }
        }
      }
    }

    this.texture.needsUpdate = true
  }

  // Returns an occlusion factor in [0.12, 1.0] along the segment from a to b.
  occlusion(a: T.Node<'vec3'>, b: T.Node<'vec3'>, steps: 2 | 3 = 3) {
    const map = N.texture(this.texture)
    const origin = this.origin
    const vis = N.float(1).toVar()
    const ts = steps === 2 ? [0.35, 0.7] : [0.25, 0.5, 0.75]
    for (const t of ts) {
      const q = N.mix(a, b, t)
      const uv = q.xz.sub(origin.xy).div(origin.w)
      const insideMap = uv.x
        .greaterThan(0)
        .and(uv.x.lessThan(1))
        .and(uv.y.greaterThan(0))
        .and(uv.y.lessThan(1))
      const raw = map.sample(uv.saturate()).level(N.float(0)).r
      const roofY = origin.z.add(raw.mul(range))
      const blocked = insideMap
        .and(raw.greaterThan(0.005))
        .select(N.smoothstep(roofY.sub(1.8), roofY.sub(0.2), q.y).mix(N.float(0.14), N.float(1.0)), N.float(1.0))
      vis.assign(N.min(vis, blocked))
    }
    return vis
  }
}
