import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import type { SunLight } from 'three/addons/lights/SunLight.js'
import type { Winter } from './winter.ts'
import type { BuildingHeightfield } from './heightfield.ts'
import { lightCone, type DistrictLights } from './districtLights.ts'
import { turbulence } from './haze.ts'

// View-aligned cells with logarithmic depth. Fused inject+scatter with
// temporal reprojection between two alternating history volumes, followed by
// analytic Beer-Lambert ray marching into one filtered integral volume.
const w = 128,
  h = 72,
  d = 64,
  plane = w * h,
  count = plane * d,
  near = 0.28,
  far = 164,
  logRange = Math.log(far / near)
const limit = 48
const halton16 = Array.from({ length: 16 }, (_, i) => {
  let f = 1,
    r = 0,
    n = i + 1
  while (n > 0) {
    f *= 0.5
    r += f * (n % 2)
    n = Math.floor(n / 2)
  }
  return r
})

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
  buildings?: BuildingHeightfield,
) {
  const historyA = volume('Fog / source A'),
    historyB = volume('Fog / source B'),
    integral = volume('Fog / optical depth')
  const eye = N.uniform(camera.position),
    world = N.uniform(camera.matrixWorld),
    inverse = N.uniform(camera.projectionMatrixInverse)
  const prevViewProj = N.uniform(new T.Matrix4()),
    prevView = N.uniform(new T.Matrix4()),
    jitterZ = N.uniform(0),
    historyWeight = N.uniform(0)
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

  // Read unfiltered texels in compute (the depth textures use comparison samplers in the scene).
  // Same practical split and 10% blend as SunLightShadow.
  const end = Math.min(camera.far, sun.shadow.camera.far)
  const split = (camera.near + end) * 0.25 + Math.sqrt(camera.near * end) * 0.5
  const maps = [sun.shadow, city.street[0].shadow, ...heads.map((light) => light.shadow)]
  const textures = maps.map(() => N.texture(new T.DepthTexture(1, 1)).setSampler(false))
  const matrices = Array.from({ length: 5 }, () => N.uniform(new T.Matrix4()))
  const enabled = N.uniform(new T.Vector4())

  function makePassPair(prevVol: T.Storage3DTexture, currVol: T.Storage3DTexture) {
    // 1. Fused density injection + lighting scatter + temporal reprojection.
    const scatter = N.Fn(() => {
      const cell = index(),
        uv = N.vec2(cell.xy).add(0.5).div(N.vec2(w, h))
      const local = N.getViewPosition(uv, N.float(0.5), inverse)
      const unitView = local.div(local.z.negate())
      const zCenter = N.float(cell.z).add(0.5)
      const zJitter = zCenter.add(jitterZ).clamp(0.05, d - 0.05)
      const depth = metres(zJitter)
      const relative = world.mul(N.vec4(unitView.mul(depth), 0)).xyz
      const p = eye.add(relative),
        ray = relative.normalize()
      const pCenter = eye.add(world.mul(N.vec4(unitView.mul(metres(zCenter)), 0)).xyz)

      const noise = N.texture(turbulence, p.xz.sub(drift).mul(0.017).add(p.y.mul(0.013))).level(
        N.float(0),
      ).r
      const low = p.y.sub(ground).max(0).mul(-0.066).exp()
      const extinction = amount.mul(noise.mul(0.97).add(0.52)).mul(low.mul(0.72).add(0.28))

      function visibility(matrix: number, map: number, on: T.Node<'float'>) {
        const clip = matrices[matrix].mul(N.vec4(p, 1))
        const q = clip.xyz.div(clip.w.max(0.001))
        const suv = N.vec2(q.x, q.y.oneMinus())
        const bounds = N.min(suv, suv.oneMinus())
        const withinTile =
          map === 0 ? (matrix === 0 ? suv.x.lessThan(0.5) : suv.x.greaterThan(0.5)) : N.bool(true)
        const valid = withinTile
          .and(N.min(bounds.x, bounds.y).greaterThan(0))
          .and(q.z.greaterThan(0))
          .and(q.z.lessThan(1))
          .and(on.greaterThan(0))
        const texDepth = textures[map].load(
          N.ivec2(suv.saturate().mul(N.vec2(N.textureSize(textures[map])))),
        ).r
        return valid.and(q.z.sub(0.00055).greaterThan(texDepth)).select(N.float(0.09), 1)
      }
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
          const cone = cones.element(i)
          const beam = N.smoothstep(0, 1, incoming.negate().dot(cone.xyz).sub(cone.w))
          const falloff = d2.div(lamp.w).oneMinus().pow2().div(d2.add(1.4))
          const visible = energy.w.greaterThan(0.5).select(street, N.float(1))
          const wallVis = buildings
            ? d2.greaterThan(16.0).select(buildings.occlusion(p, lamp.xyz, 3), N.float(1))
            : N.float(1)
          sum.addAssign(
            energy.rgb
              .mul(falloff)
              .mul(beam)
              .mul(phase(ray.dot(incoming)))
              .mul(visible)
              .mul(wallVis),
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

      const current = N.vec4(sum.min(N.vec3(12)), extinction)
      const prevClip = prevViewProj.mul(N.vec4(pCenter, 1))
      const prevNDC = prevClip.xy.div(prevClip.w.max(0.0001))
      const prevUV = N.vec2(prevNDC.x.mul(0.5).add(0.5), prevNDC.y.mul(-0.5).add(0.5))
      const prevDepth = prevView.mul(N.vec4(pCenter, 1)).z.negate()
      const prevSlice = prevDepth.max(near).div(near).log().div(logRange)
      const reprojectValid = historyWeight
        .greaterThan(0)
        .and(prevClip.w.greaterThan(0))
        .and(prevUV.x.greaterThan(0))
        .and(prevUV.x.lessThan(1))
        .and(prevUV.y.greaterThan(0))
        .and(prevUV.y.lessThan(1))
        .and(prevDepth.greaterThan(near))
        .and(prevDepth.lessThan(far))
      const prev = N.texture3D(prevVol, N.vec3(prevUV, prevSlice)).level(N.float(0))
      const blended = reprojectValid.select(N.mix(current, prev, historyWeight), current)
      N.storageTexture3D(currVol).store(cell, blended)
    })().compute(count)

    // 2. Analytic Beer-Lambert integral over each variable-length segment.
    const integrate = N.Fn(() => {
      const xy = N.ivec2(N.int(N.instanceIndex).mod(w), N.int(N.instanceIndex).div(w))
      const uv = N.vec2(xy).add(0.5).div(N.vec2(w, h))
      const ray = N.getViewPosition(uv, N.float(0.5), inverse).normalize()
      const transmission = N.float(1).toVar(),
        light = N.vec3(0).toVar()
      N.Loop(d, ({ i }) => {
        const cell = N.ivec3(xy, i)
        const data = N.texture3DLoad(currVol, cell)
        const step = metres(N.float(i))
          .mul(Math.exp(logRange / d) - 1)
          .div(ray.z.negate().max(0.05))
        const t = step.mul(data.w).negate().exp().toVar()
        light.addAssign(data.rgb.mul(t.oneMinus()).mul(transmission))
        transmission.mulAssign(t)
        N.storageTexture3D(integral).store(cell, N.vec4(light, transmission))
      })
    })().compute(plane)

    return { scatter, integrate }
  }

  const passes = [makePassPair(historyB, historyA), makePassPair(historyA, historyB)]
  let active = false,
    frame = 0,
    hasHistory = false,
    lastAmount = -1,
    lastSolar = -1,
    lastHead = -1
  const lastEye = new T.Vector3(),
    lastQuat = new T.Quaternion()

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
    const solarLen = solar.value.length()
    if (
      hasHistory &&
      (lastEye.distanceToSquared(camera.position) > 16 ||
        Math.abs(lastQuat.dot(camera.quaternion)) < 0.96 ||
        Math.abs(amount.value - lastAmount) > 0.0005 ||
        Math.abs(solarLen - lastSolar) > 0.05 ||
        Math.abs(headPower.value - lastHead) > 0.05)
    )
      hasHistory = false
    historyWeight.value = hasHistory ? 0.78 : 0
    jitterZ.value = hasHistory ? (halton16[frame % 16] - 0.5) * 0.7 : 0

    matrices[0].value.copy(sun.shadow.getMatrix(0))
    matrices[1].value.copy(sun.shadow.getMatrix(1))
    for (let i = 0; i < maps.length; i++) {
      const tex = maps[i].map?.depthTexture
      enabled.value.setComponent(i, Number(!!tex))
      if (tex) textures[i].value = tex
      if (i) matrices[i + 1].value.copy(maps[i].matrix)
    }
    const pass = passes[frame & 1]
    renderer.compute(pass.scatter)
    renderer.compute(pass.integrate)

    prevView.value.copy(camera.matrixWorldInverse)
    prevViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    lastEye.copy(camera.position)
    lastQuat.copy(camera.quaternion)
    lastAmount = amount.value
    lastSolar = solarLen
    lastHead = headPower.value
    hasHistory = true
    frame++
    document.body.dataset.froxels = [w, h, d, n].join(',')
    document.body.dataset.shadowMaps = enabled.value.toArray().join(',')
  }
  return {
    enable(on: boolean) {
      active = on
      if (!on) hasHistory = false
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
