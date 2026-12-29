import * as T from 'three/webgpu'
import { LightProbeGrid } from 'three/addons/lighting/LightProbeGrid.js'
import type { LightSpot } from './districtLights.ts'

// A world-snapped radiance volume. The street survey already gives us the
// emitting fixtures and receiving ground, so integrate diffuse patches into
// the grid directly, without six scene renders per probe at every block.
const nx = 17,
  ny = 7,
  nz = 17,
  spacing = 6,
  layer = 4
const slice = nx * ny,
  volume = slice * (nz + 2)
export class WinterProbes {
  readonly grid = new LightProbeGrid(nx * spacing, ny * layer, nz * spacing, nx, ny, nz)
  private atlas = new Uint16Array(volume * 7 * 4)
  private coefficients = new Float32Array(nx * ny * nz * 27)
  private last = ''
  private lastStatic = ''
  private lastTime = -1
  constructor(scene: T.Scene) {
    const tex = new T.Data3DTexture(this.atlas, nx, ny, 7 * (nz + 2))
    tex.type = T.HalfFloatType
    tex.magFilter = tex.minFilter = T.LinearFilter
    tex.name = 'Baltupiai / L2 irradiance'
    tex.needsUpdate = true
    this.grid.texture = tex
    scene.add(this.grid)
  }

  update(
    eye: T.Vector3,
    lamps: LightSpot[],
    height: (x: number, z: number) => number,
    daylight: boolean,
    seconds = 0,
  ) {
    const x = spacing * Math.round(eye.x / spacing),
      z = spacing * Math.round(eye.z / spacing)
    const y = layer * Math.round((height(x, z) + 7) / layer)
    // Rank can change on every step. Keep the sum order-independent, but
    // invalidate if a streaming boundary swaps two same-size sets of lights.
    let fingerprint = 0,
      dynamic = 0
    if (!daylight)
      for (const lamp of lamps) {
        if (lamp.kind === 'headlamp') continue
        const cell =
          Math.imul(Math.round(lamp.x * 100), 73856093) ^ Math.imul(Math.round(lamp.z * 100), 19349663)
        const hash = Math.imul(cell ^ lamp.color, Math.round(lamp.y * 100 + lamp.intensity * 1000))
        if (lamp.room) dynamic = (dynamic + hash) | 0
        else fingerprint = (fingerprint + hash) | 0
      }
    const fixed = [x, y, z, fingerprint, daylight].join('/')
    const key = fixed + '/' + dynamic
    if (key === this.last) return
    // Rebuild immediately for travel and streaming. Small variations in
    // room color only need a fresh indirect bounce four times a second.
    if (fixed === this.lastStatic && seconds > this.lastTime && seconds - this.lastTime < 0.25) return
    this.lastTime = seconds
    this.lastStatic = fixed
    this.last = key
    const grid = this.grid
    grid.position.set(x, y, z)
    grid.updateBoundingBox()
    const pos = new T.Vector3(),
      dir = new T.Vector3(),
      rgb = new T.Color(),
      basis: number[] = []
    const c = this.coefficients
    c.fill(0)
    for (const light of lamps) {
      if (daylight || light.kind === 'headlamp') continue
      const floor = height(light.x, light.z)
      const h = Math.max(1, light.y - floor)
      const wall = light.kind === 'room' || light.kind === 'shop'
      // The bounce patch subtends a finite solid angle. Use a larger patch
      // for a road lantern, and project lit windows onto the facing snow.
      const radius = wall ? 2.1 : Math.min(5, h * 0.68)
      const offset = wall ? Math.min(5, h * 0.5) : 0
      const px = light.x - Math.sin(light.yaw ?? 0) * offset,
        pz = light.z - Math.cos(light.yaw ?? 0) * offset
      // Match the quartic range cutoff of the direct fixtures. An upper
      // storey can light the facing wall without reaching street snow.
      const distance2 = h * h + offset * offset
      const range = Math.max(0, 1 - (distance2 / (light.distance * light.distance)) ** 2)
      if (!range) continue
      const patch = new T.Vector3(px, floor + 0.12, pz)
      const power =
        (light.intensity * radius * radius * 0.27 * range * range) / (distance2 + radius * radius)
      rgb.setHex(light.color)
      const ix = Math.round((px - x) / spacing) + (nx - 1) / 2,
        iz = Math.round((pz - z) / spacing) + (nz - 1) / 2
      for (let k = Math.max(0, iz - 4); k <= Math.min(nz - 1, iz + 4); k++)
        for (let i = Math.max(0, ix - 4); i <= Math.min(nx - 1, ix + 4); i++)
          for (let j = 0; j < ny; j++) {
            grid.getProbePosition(i, j, k, pos)
            dir.subVectors(patch, pos)
            // Continue smoothly through the terrain instead of lighting the
            // underside of the ground when a lamp falls between two probe layers.
            dir.y = Math.min(-0.4, dir.y)
            const d2 = dir.lengthSq()
            if (d2 >= 24 * 24) continue
            dir.normalize()
            const energy = (power * -dir.y * (1 - d2 / 576) ** 2) / (d2 + radius * radius)
            T.SphericalHarmonics3.getBasisAt(dir, basis)
            let a = (i + nx * (j + ny * k)) * 27
            for (let l = 0; l < 9; l++) {
              const w = energy * basis[l]
              c[a++] += w * rgb.r
              c[a++] += w * rgb.g
              c[a++] += w * rgb.b
            }
          }
    }
    // LightProbeGridNode reads nine RGB coefficients from seven RGBA slabs
    // with an extra slice at each end for trilinear filtering.
    for (let i = 0; i < nx * ny * nz; i++)
      for (let n = 0; n < 27; n++) {
        const index = (Math.floor(n / 4) * volume + slice + i) * 4 + (n % 4)
        this.atlas[index] = T.DataUtils.toHalfFloat(c[27 * i + n])
      }
    for (let slab = 0; slab < 7; slab++) {
      const start = slab * volume * 4,
        stride = slice * 4
      this.atlas.copyWithin(start, start + stride, start + 2 * stride)
      this.atlas.copyWithin(start + (nz + 1) * stride, start + nz * stride, start + (nz + 1) * stride)
    }
    grid.texture!.needsUpdate = true
  }
}
