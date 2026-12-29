import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { LightProbeGrid } from 'three/addons/lighting/LightProbeGrid.js'
import type { LightSpot } from './districtLights.ts'
import type { BuildingHeightfield } from './heightfield.ts'

// A world-snapped radiance volume integrated on the GPU by a WebGPU compute
// kernel directly into a Storage3DTexture, eliminating CPU SH packing and
// PCIe Data3DTexture uploads.
const nx = 17,
  ny = 7,
  nz = 17,
  spacing = 6,
  layer = 4,
  probeCount = nx * ny * nz,
  maxPatches = 256

export class WinterProbes {
  readonly grid = new LightProbeGrid(nx * spacing, ny * layer, nz * spacing, nx, ny, nz)
  version = 0
  activePatches = 0
  private last = ''
  private lastStatic = ''
  private lastTime = -1
  private readonly patchPosData = Array.from({ length: maxPatches }, () => new T.Vector4())
  private readonly patchColData = Array.from({ length: maxPatches }, () => new T.Vector4())
  readonly patches = { pos: this.patchPosData, color: this.patchColData }
  private readonly patchCount = N.uniform(0, 'int')
  private readonly gridOrigin = N.uniform(new T.Vector3())
  private readonly bake: T.ComputeNode

  constructor(
    scene: T.Scene,
    private renderer: Pick<T.WebGPURenderer, 'compute'>,
    buildings?: BuildingHeightfield,
  ) {
    const tex = new T.Storage3DTexture(nx, ny, 7 * (nz + 2))
    tex.type = T.HalfFloatType
    tex.generateMipmaps = false
    tex.magFilter = tex.minFilter = T.LinearFilter
    tex.name = 'Baltupiai / L2 irradiance'
    this.grid.texture = tex as unknown as T.Data3DTexture
    scene.add(this.grid)

    const patchPos = N.uniformArray(this.patchPosData, 'vec4' as const)
    const patchCol = N.uniformArray(this.patchColData, 'vec4' as const)
    const origin = this.gridOrigin
    const count = this.patchCount

    this.bake = N.Fn(() => {
      const idx = N.int(N.instanceIndex)
      const i = idx.mod(nx)
      const j = idx.div(nx).mod(ny)
      const k = idx.div(nx * ny)
      const pos = origin.add(
        N.vec3(N.float(i).mul(spacing), N.float(j).mul(layer), N.float(k).mul(spacing)),
      )

      const c0 = N.vec3(0).toVar(),
        c1 = N.vec3(0).toVar(),
        c2 = N.vec3(0).toVar(),
        c3 = N.vec3(0).toVar(),
        c4 = N.vec3(0).toVar(),
        c5 = N.vec3(0).toVar(),
        c6 = N.vec3(0).toVar(),
        c7 = N.vec3(0).toVar(),
        c8 = N.vec3(0).toVar()

      N.Loop(count, ({ i: n }) => {
        const patch = patchPos.element(n)
        const raw = patch.xyz.sub(pos)
        // Continue smoothly through the terrain instead of lighting the
        // underside of the ground when a lamp falls between two probe layers.
        const dy = N.min(-0.4, raw.y)
        const dir = N.vec3(raw.x, dy, raw.z)
        const d2 = dir.dot(dir)
        N.If(d2.lessThan(576.0), () => {
          const d = dir.mul(N.inverseSqrt(d2.max(0.0001)))
          const t = N.float(1.0).sub(d2.div(576.0))
          const wallVis = buildings
            ? d2.greaterThan(25.0).select(buildings.occlusion(pos, patch.xyz, 2), N.float(1))
            : N.float(1)
          const energy = d.y.negate().mul(t.mul(t)).mul(wallVis).div(d2.add(patch.w))
          const col = patchCol.element(n).rgb.mul(energy)
          const dx = d.x,
            dyN = d.y,
            dz = d.z
          // Exact L2 basis matching SphericalHarmonics3.getBasisAt.
          c0.addAssign(col.mul(0.282095))
          c1.addAssign(col.mul(dyN.mul(0.488603)))
          c2.addAssign(col.mul(dz.mul(0.488603)))
          c3.addAssign(col.mul(dx.mul(0.488603)))
          c4.addAssign(col.mul(dx.mul(dyN).mul(1.092548)))
          c5.addAssign(col.mul(dyN.mul(dz).mul(1.092548)))
          c6.addAssign(col.mul(dz.mul(dz).mul(3.0).sub(1.0).mul(0.315392)))
          c7.addAssign(col.mul(dx.mul(dz).mul(1.092548)))
          c8.addAssign(col.mul(dx.mul(dx).sub(dyN.mul(dyN)).mul(0.546274)))
        })
      })

      // Pack 9 RGB L2 SH coefficients into 7 RGBA slabs with 1 padding slice
      // at each Z boundary (matching LightProbeGridNode.evaluateGridIrradiance).
      const slabs = [
        N.vec4(c0, c1.x),
        N.vec4(c1.yz, c2.xy),
        N.vec4(c2.z, c3),
        N.vec4(c4, c5.x),
        N.vec4(c5.yz, c6.xy),
        N.vec4(c6.z, c7),
        N.vec4(c8, 0.0),
      ]
      const stride = nz + 2
      for (let slab = 0; slab < 7; slab++) {
        const base = slab * stride
        const value = slabs[slab]
        N.storageTexture3D(tex).store(N.ivec3(i, j, k.add(base + 1)), value)
        N.If(k.equal(0), () => {
          N.storageTexture3D(tex).store(N.ivec3(i, j, base), value)
        })
        N.If(k.equal(nz - 1), () => {
          N.storageTexture3D(tex).store(N.ivec3(i, j, base + nz + 1), value)
        })
      }
    })().compute(probeCount)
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
    if (
      this.last !== '' &&
      fixed === this.lastStatic &&
      seconds > this.lastTime &&
      seconds - this.lastTime < 0.25
    )
      return
    this.lastTime = seconds
    this.lastStatic = fixed
    this.last = key

    const grid = this.grid
    grid.position.set(x, y, z)
    grid.updateBoundingBox()
    grid.getProbePosition(0, 0, 0, this.gridOrigin.value)

    const rgb = new T.Color()
    let n = 0
    if (!daylight) {
      for (const light of lamps) {
        if (n >= maxPatches) break
        if (light.kind === 'headlamp') continue
        const floor = height(light.x, light.z)
        const h = Math.max(1, light.y - floor)
        const wall = light.kind === 'room' || light.kind === 'shop'
        // The bounce patch subtends a finite solid angle. Use a larger patch
        // for a road lantern, and project lit windows onto the facing snow.
        const radius = wall ? 2.1 : Math.min(5, h * 0.68)
        const offset = wall ? Math.min(5, h * 0.5) : 0
        const px = light.x - Math.sin(light.yaw ?? 0) * offset,
          pz = light.z - Math.cos(light.yaw ?? 0) * offset
        // Match the quartic range cutoff of the direct fixtures.
        const distance2 = h * h + offset * offset
        const range = Math.max(0, 1 - (distance2 / (light.distance * light.distance)) ** 2)
        if (!range) continue
        const r2 = radius * radius
        const power = (light.intensity * r2 * 0.27 * range * range) / (distance2 + r2)
        rgb.setHex(light.color)
        this.patchPosData[n].set(px, floor + 0.12, pz, r2)
        this.patchColData[n].set(rgb.r * power, rgb.g * power, rgb.b * power, 0)
        n++
      }
    }
    this.activePatches = n
    this.patchCount.value = n
    this.version++
    this.renderer.compute(this.bake)
  }
}
