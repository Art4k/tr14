import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import type { SunLight } from 'three/addons/lights/SunLight.js'
import type { Winter } from './winter.ts'
import { lightCone, type DistrictLights } from './districtLights.ts'
import { turbulence } from './haze.ts'

// View-aligned cells with logarithmic depth. One ray per column integrates
// all 64 slices. The final pixel shader needs only one filtered volume lookup.
const w = 128,
  h = 72,
  d = 64,
  plane = w * h,
  count = plane * d,
  near = 0.28,
  far = 164,
  logRange = Math.log(far / near)
const limit = 48
function volume(name: string) {
  const t = new T.Storage3DTexture(w, h, d)
  t.name = name
  // Only mip zero is written by compute. Implicit LOD at a depth
  // discontinuity would sample an unwritten mip and outline every wire.
  t.generateMipmaps = false
  t.type = T.HalfFloatType
  t.minFilter = t.magFilter = T.LinearFilter
  return t
}
const index = () =>
  N.ivec3(
    N.int(N.instanceIndex).mod(w),
    N.int(N.instanceIndex).div(w).mod(h),
    N.int(N.instanceIndex).div(plane),
  )
const metres = (z: T.Node<'float'>) =>
  z
    .mul(logRange / d)
    .exp()
    .mul(near)
function phase(cosine: T.Node<'float'>) {
  // Henyey-Greenstein phase function for forward scattering wet flakes.
  const g = 0.57
  return N.float((1 - g * g) / (4 * Math.PI)).div(
    N.float(1 + g * g)
      .sub(cosine.mul(2 * g))
      .max(0.01)
      .pow(1.5),
  )
}

export function froxels(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  winter: Winter,
  sun: SunLight,
  city: DistrictLights,
  heads: T.SpotLight[],
  vehicle: T.Object3D,
) {
  const medium = volume('Fog / density'),
    source = volume('Fog / source'),
    integral = volume('Fog / optical depth')
  const eye = N.uniform(camera.position),
    world = N.uniform(camera.matrixWorld),
    inverse = N.uniform(camera.projectionMatrixInverse)
  const amount = N.uniform(0),
    solar = N.uniform(new T.Vector3()),
    lightDir = N.uniform(new T.Vector3())
  const positions = Array.from({ length: limit }, () => new T.Vector4())
  const colors = Array.from({ length: limit }, () => new T.Vector4())
  const axes = Array.from({ length: limit }, () => new T.Vector4())
  const cones = N.uniformArray(axes, 'vec4' as const)
  const points = N.uniformArray(positions, 'vec4' as const),
    radiance = N.uniformArray(colors, 'vec4' as const),
    total = N.uniform(0, 'int')
  const { ground, drift, bus, mainBeam, spacing } = winter.uniforms
  const headPower = N.uniform(0)
  // 1. Reconstruct the centre of each froxel and advect extinction in world
  // space. Store eye-relative positions to retain precision far from origin.
  const inject = N.Fn(() => {
    const cell = index(),
      uv = N.vec2(cell.xy).add(0.5).div(N.vec2(w, h))
    const local = N.getViewPosition(uv, N.float(0.5), inverse)
    const v = local.div(local.z.negate()).mul(metres(N.float(cell.z).add(0.5)))
    const delta = world.mul(N.vec4(v, 0)).xyz
    const p = eye.add(delta)
    const noise = N.texture(turbulence, p.xz.sub(drift).mul(0.017).add(p.y.mul(0.013))).level(
      N.float(0),
    ).r
    const low = p.y.sub(ground).max(0).mul(-0.066).exp()
    const extinction = amount.mul(noise.mul(0.97).add(0.52)).mul(low.mul(0.72).add(0.28))
    N.storageTexture3D(medium).store(cell, N.vec4(delta, extinction))
  })().compute(count)
  // 2. Sample the live shadow maps after the main camera has populated them.
  // Read unfiltered texels in compute (the depth textures use comparison samplers in the scene).
  // Same practical split and 10% blend as SunLightShadow.
  const end = Math.min(camera.far, sun.shadow.camera.far)
  const split = (camera.near + end) * 0.25 + Math.sqrt(camera.near * end) * 0.5
  const maps = [sun.shadow, city.street[0].shadow, ...heads.map((light) => light.shadow)]
  const textures = maps.map(() => N.texture(new T.DepthTexture(1, 1)).setSampler(false))
  const matrices = Array.from({ length: 5 }, () => N.uniform(new T.Matrix4()))
  const enabled = N.uniform(new T.Vector4())
  const scatter = N.Fn(() => {
    const cell = index(),
      value = N.texture3DLoad(medium, cell).toVar()
    const relative = value.xyz,
      p = eye.add(relative),
      ray = relative.normalize()
    function visibility(matrix: number, map: number, on: T.Node<'float'>) {
      const clip = matrices[matrix].mul(N.vec4(p, 1))
      const q = clip.xyz.div(clip.w.max(0.001))
      const uv = N.vec2(q.x, q.y.oneMinus())
      const bounds = N.min(uv, uv.oneMinus())
      const withinTile =
        map === 0 ? (matrix === 0 ? uv.x.lessThan(0.5) : uv.x.greaterThan(0.5)) : N.bool(true)
      const valid = withinTile
        .and(N.min(bounds.x, bounds.y).greaterThan(0))
        .and(q.z.greaterThan(0))
        .and(q.z.lessThan(1))
        .and(on.greaterThan(0))
      const depth = textures[map].load(
        N.ivec2(uv.saturate().mul(N.vec2(N.textureSize(textures[map])))),
      ).r
      return valid.and(q.z.sub(0.00055).greaterThan(depth)).select(N.float(0.09), 1)
    }
    const depth = metres(N.float(cell.z).add(0.5))
    const moon = N.mix(
      visibility(0, 0, enabled.x),
      visibility(1, 0, enabled.x),
      N.smoothstep(split * 0.9, split, depth),
    )
    const sum = solar
      .mul(phase(ray.dot(lightDir)))
      .mul(moon)
      .toVar()
    const street = visibility(2, 1, enabled.y)
    N.Loop(total, ({ i }) => {
      const lamp = points.element(i),
        energy = radiance.element(i)
      const delta = lamp.xyz.sub(p)
      const d2 = delta.dot(delta)
      N.If(d2.lessThan(lamp.w), () => {
        const incoming = delta.mul(N.inverseSqrt(d2.max(0.05)))
        // The cone points from fixture to froxel. Use the same angular
        // falloff as the clustered light, including parked headlights.
        const cone = cones.element(i)
        const beam = N.smoothstep(0, 1, incoming.negate().dot(cone.xyz).sub(cone.w))
        const falloff = d2.div(lamp.w).oneMinus().pow2().div(d2.add(1.4))
        const visible = energy.w.greaterThan(0.5).select(street, N.float(1))
        sum.addAssign(
          energy.rgb
            .mul(falloff)
            .mul(beam)
            .mul(phase(ray.dot(incoming)))
            .mul(visible),
        )
      })
    })
    const body = bus.mul(N.vec4(p, 1)).xyz
    const reach = body.z.negate().sub(5.72)
    const beam = reach.max(0.06)
    const y = body.y.sub(0.82).add(beam.mul(N.mix(0.062, 0.016, mainBeam)))
    for (let i = 0; i < 2; i++) {
      const lateral = body.x.sub(spacing.mul(i ? 1 : -1))
      const cone = N.vec2(lateral, y.mul(2.4)).div(beam.mul(0.31).add(0.13))
      const focus = cone
        .dot(cone)
        .negate()
        .exp()
        .mul(N.smoothstep(0, 0.45, reach))
      const cosTheta = bus.mul(N.vec4(ray, 0)).z
      const strength = focus
        .mul(phase(cosTheta))
        .mul(headPower)
        .div(beam.pow2().add(2))
        .mul(visibility(3 + i, 2 + i, i ? enabled.w : enabled.z))
      sum.addAssign(N.vec3(1, 0.7, 0.46).mul(strength))
    }
    N.storageTexture3D(source).store(cell, N.vec4(sum.min(N.vec3(12)), value.w))
  })().compute(count)
  // 3. Analytic Beer-Lambert integral over each variable-length segment.
  const integrate = N.Fn(() => {
    const xy = N.ivec2(N.int(N.instanceIndex).mod(w), N.int(N.instanceIndex).div(w))
    const uv = N.vec2(xy).add(0.5).div(N.vec2(w, h))
    const ray = N.getViewPosition(uv, N.float(0.5), inverse).normalize()
    const transmission = N.float(1).toVar(),
      light = N.vec3(0).toVar()
    N.Loop(d, ({ i }) => {
      const cell = N.ivec3(xy, i)
      const data = N.texture3DLoad(source, cell)
      const step = metres(N.float(i))
        .mul(Math.exp(logRange / d) - 1)
        .div(ray.z.negate().max(0.05))
      const t = step.mul(data.w).negate().exp().toVar()
      light.addAssign(data.rgb.mul(t.oneMinus()).mul(transmission))
      transmission.mulAssign(t)
      N.storageTexture3D(integral).store(cell, N.vec4(light, transmission))
    })
  })().compute(plane)
  let active = false
  scene.onAfterRender = (_renderer, _scene, drawCamera) => {
    if (!active || drawCamera !== camera || !renderer.getMRT()) return
    amount.value = 0.0016 + 0.0065 * winter.amount
    let n = 0
    for (const l of city.weather) {
      if (n === limit) break
      if (l.intensity < 0.2 || !l.visible) continue
      const range = l instanceof T.PointLight || l instanceof T.SpotLight ? l.distance : 10
      positions[n].set(l.position.x, l.position.y, l.position.z, range * range)
      lightCone(l, axes[n])
      const energy = l.intensity * (l instanceof T.IESSpotLight ? 0.36 : 1)
      colors[n].set(
        l.color.r * energy,
        l.color.g * energy,
        l.color.b * energy,
        Number(l === city.street[0]),
      )
      n++
    }
    total.value = n
    lightDir.value.copy(sun.position).normalize()
    solar.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * 0.68)
    headPower.value = vehicle.visible ? heads[0].intensity * 0.34 : 0
    matrices[0].value.copy(sun.shadow.getMatrix(0))
    matrices[1].value.copy(sun.shadow.getMatrix(1))
    for (let i = 0; i < maps.length; i++) {
      const tex = maps[i].map?.depthTexture
      enabled.value.setComponent(i, Number(!!tex))
      if (tex) textures[i].value = tex
      if (i) matrices[i + 1].value.copy(maps[i].matrix)
    }
    renderer.compute(inject)
    renderer.compute(scatter)
    renderer.compute(integrate)
    document.body.dataset.froxels = [w, h, d, n].join(',')
    document.body.dataset.shadowMaps = enabled.value.toArray().join(',')
  }
  return {
    enable(on: boolean) {
      active = on
    },
    sample(depth: T.Node<'float'>, uv: T.Node<'vec2'> = N.screenUV) {
      const z = depth
        .max(near)
        .div(near)
        .log()
        .div(logRange)
        .sub(0.5 / d)
        .saturate()
      return N.texture3D(integral, N.vec3(uv, z)).level(N.float(0))
    },
  }
}
