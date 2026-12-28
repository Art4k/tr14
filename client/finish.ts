import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import { smaa } from 'three/addons/tsl/display/SMAANode.js'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { turbulence } from './haze.ts'
import { pref } from './text.ts'
import { screenPrint } from './edition.ts'
import type { Winter } from './winter.ts'
import { printShader } from './screenPrint.ts'

// One depth sample bounds both headlight lobes and the drifting ground fog.
// getViewPosition handles the different WebGPU and WebGL clip depth ranges.
export function finish(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  winter: Winter,
  root: T.Object3D,
) {
  const pipeline = new T.RenderPipeline(renderer)
  pipeline.outputColorTransform = false
  const scenePass = N.pass(scene, camera)
  const color = scenePass.getTextureNode('output'),
    depth = scenePass.getTextureNode('depth')
  const view = N.getViewPosition(N.screenUV, depth.r, N.uniform(camera.projectionMatrixInverse))
  const toWorld = N.uniform(camera.matrixWorld)
  const direction = toWorld.mul(N.vec4(view.normalize(), 0)).xyz
  const { ground, drift, spacing, bus, mainBeam } = winter.uniforms
  const amount = N.uniform(0),
    mist = N.uniform(0),
    density = N.uniform(0),
    beam = N.uniform(0)
  const ray = bus.mul(N.vec4(direction.mul(view.length()), 0)).xyz
  const origin = toWorld.mul(N.vec4(0, 0, 0, 1))
  const eye = bus.mul(origin).xyz
  const dip = N.mix(0.062, 0.016, mainBeam)
  function shaft(x: T.Node<'float'>) {
    const o = eye.sub(N.vec3(x, 0.82, -5.68))
    const start = N.vec3(o.x, o.y.sub(o.z.mul(dip)), o.z)
    const axis = N.vec3(ray.x, ray.y.sub(ray.z.mul(dip)), ray.z)
    const scale = N.vec3(1, 1.65, 0.16),
      v = axis.mul(scale)
    const t = start
      .add(N.vec3(0, 0, 2.2))
      .mul(scale)
      .dot(v)
      .negate()
      .div(v.dot(v).max(0.00001))
      .saturate()
    const point = start.add(axis.mul(t)),
      extent = point.z.negate().clamp(0, 15)
    const p = point.xy.mul(scale.xy).div(extent.mul(0.16).add(0.11))
    return p
      .dot(p)
      .mul(-1.6)
      .sub(extent.mul(0.35))
      .exp2()
      .mul(N.smoothstep(0, 0.22, extent))
  }
  const beams = shaft(spacing)
    .add(shaft(spacing.negate()))
    .mul(beam)
    .mul(N.mix(1, 1.65, mainBeam))
    .mul(eye.z.greaterThan(-5.7).select(N.float(0.18), 1))
  const low = N.smoothstep(0, 0.42, direction.y).oneMinus()
  const optical = density.mul(view.z.negate().max(0))
  const veil = mist.mul(low.mul(0.86).add(0.14)).mul(optical.pow2().negate().exp().oneMinus())
  function spindrift(i: number) {
    const start = 3.8 + i * 7
    const p = origin.xyz.add(direction.mul(start + 3.5))
    const h = p.y.sub(ground),
      path = p.xz.sub(drift)
    const uv = N.vec2(path.dot(N.vec2(0.42, 0.91)), h.add(path.y.mul(0.14)))
    const noise = N.texture(turbulence, uv.mul(N.vec2(0.011, 0.064))).r
    const gust = N.smoothstep(0.16, 0.85, noise).mul(N.smoothstep(3, 16, h).oneMinus())
    const groundFog = N.smoothstep(0.15, 1.8, h.abs())
      .oneMinus()
      .mul(N.smoothstep(0.35, 0.76, noise))
    return gust
      .mul(0.095)
      .add(groundFog.mul(0.21))
      .mul(N.smoothstep(start, start + 7, view.length()))
  }

  // Compress only the bloom input. A hot specular glint must retain its
  // colour without lighting the entire street through the blur pyramid.
  const luma = N.luminance(color.rgb)
  const excess = luma.sub(1.5).max(0)
  const ceiling = excess.div(excess.mul(0.5).add(1)).add(1.5)
  const glow = bloom(N.vec4(color.rgb.mul(ceiling.div(luma.max(1.5))), 1), 0.39, 0.54, 0.79)
  // Both screen-space effects can reconstruct normals from opaque depth.
  // Three's declarations currently require a normal texture even in that mode.
  const native = renderer.coordinateSystem === T.WebGPUCoordinateSystem
  const gi = native ? ssgi(color, depth, null!, camera) : null
  const contact = native ? null : ao(depth, null!, camera)
  if (gi) {
    gi.useTemporalFiltering = false
    gi.radius.value = 1.6
    gi.aoIntensity.value = 0.65
    gi.giIntensity.value = 1.8
  }
  if (contact) {
    contact.useTemporalFiltering = false
    contact.radius.value = 1.1
  }
  const print = printShader(color)
  const grade = (hdr: T.Node) => N.renderOutput(hdr, T.ACESFilmicToneMapping, T.SRGBColorSpace)
  function film(q: number, day: boolean) {
    let hdr: T.Node<'vec3'> = color.rgb
    if (q >= 2 && !day) {
      if (gi) {
        hdr = hdr.mul(gi.getAONode().mul(0.68).add(0.32)).add(gi.getGINode().rgb.mul(0.42))
      } else if (contact) hdr = hdr.mul(contact.mul(0.5).add(0.5))
    }
    if (q > 0) hdr = hdr.add(N.vec4(glow).rgb)
    if (!day) {
      hdr = N.mix(hdr, N.vec3(0.245, 0.241, 0.246), veil)
      if (q > 0) {
        let fog: T.Node<'float'> = N.float(0)
        for (let i = 0; i < q + 1; i++) fog = fog.add(spindrift(i))
        const scatter = hdr
          .mul(0.6)
          .min(N.vec3(0.24, 0.17, 0.12))
          .add(N.vec3(0.21, 0.226, 0.255))
        hdr = N.mix(hdr, scatter, fog.mul(amount).min(0.53))
      }
      hdr = hdr.add(N.vec3(1, 0.51, 0.19).mul(beams))
    }
    const aa = q >= 2 ? smaa(N.vec4(hdr, 1)) : fxaa(N.vec4(hdr, 1))
    const display = N.vec4(grade(aa))
    if (day) return display
    const l = N.luminance(display.rgb)
    const c = N.mix(N.vec3(l), display.rgb, 0.89).add(
      N.vec3(0.022, 0.021, 0.022).mul(N.smoothstep(0, 0.36, l).oneMinus()),
    )
    const uv = N.screenUV.sub(0.5)
    const grain = N.screenCoordinate.xy
      .dot(N.vec2(0.06711056, 0.00583715))
      .fract()
      .mul(52.9829189)
      .fract()
    return N.vec4(c.mul(uv.dot(uv).mul(-0.145).add(1)).add(grain.sub(0.5).mul(0.014)), 1)
  }

  const variants = new Map<number, T.Node>()
  return (daylight = false) => {
    const ink = screenPrint.value && !daylight,
      q = pref.quality
    const key = ink ? -1 : q + (daylight ? 4 : 0)
    if (!variants.has(key)) variants.set(key, ink ? print : film(q, daylight))
    const output = variants.get(key)!
    if (pipeline.outputNode !== output) {
      if (gi) {
        gi.sliceCount.value = q === 3 ? 4 : 3
        gi.stepCount.value = q === 3 ? 12 : 8
      }
      if (contact) contact.samples.value = q === 3 ? 24 : 12
      pipeline.outputNode = output
      pipeline.needsUpdate = true
    }
    amount.value = winter.amount
    mist.value = winter.mist
    density.value = winter.fog.density
    beam.value = root.visible && winter.uniforms.light.value ? winter.amount * 0.66 : 0
    camera.updateMatrixWorld()
    pipeline.render()
  }
}
