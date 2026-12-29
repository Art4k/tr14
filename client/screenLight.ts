import { reflectionProbe } from './reflectionProbe.ts'
import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { sss } from 'three/addons/tsl/display/SSSNode.js'
import { ssr } from 'three/addons/tsl/display/SSRNode.js'

// Three half-float attachments (24 B/pixel), plus the pass's hardware depth.
// Alpha holds roughness and metalness respectively. Zero-alpha overlays leave
// both surface buffers intact so a passing flake cannot replace the road normal.
export function screenLight(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  sun: T.DirectionalLight,
  vehicle: T.Object3D,
) {
  const probe = reflectionProbe(renderer, scene, camera, vehicle)
  const pass = N.pass(scene, camera)
  pass.name = 'Winter / main'
  const surface = (node: T.Node<'vec4'>) =>
    N.Fn((builder) => {
      if (builder.material?.transparent && !builder.material.depthWrite) return N.vec4(0)
      return node
    })()
  const normal = N.Fn((builder) => {
    const standard = builder.material instanceof T.MeshStandardNodeMaterial
    return N.vec4(
      builder.geometry?.hasAttribute('normal') ? N.normalView : N.vec3(0, 0, 1),
      standard ? N.roughness : N.float(1),
    )
  })()
  const buffers = N.mrt({
    output: N.output,
    normal: surface(normal),
    velocity: surface(
      N.Fn((builder) =>
        N.vec4(
          N.velocity,
          N.velocityViewZ,
          builder.material instanceof T.MeshStandardNodeMaterial ? N.metalness : N.float(0),
        ),
      )(),
    ),
  })
  for (const name of ['normal', 'velocity']) {
    buffers.setBlendMode(name, new T.BlendMode(T.MaterialBlending))
    const tex = pass.getTexture(name)
    tex.minFilter = tex.magFilter = T.NearestFilter
  }
  buffers.setClearColor('normal', new T.Color(0, 0, 1), 1)
  pass.setMRT(buffers)
  const color = pass.getTextureNode('output'),
    depth = pass.getTextureNode('depth')
  const normals = pass.getTextureNode('normal'),
    motion = pass.getTextureNode('velocity')
  const rough = normals.w,
    metal = motion.w
  const view = N.getViewPosition(N.screenUV, depth.r, N.uniform(camera.projectionMatrixInverse))
  const gi = ssgi(color, depth, normals, camera)
  gi.useTemporalFiltering = true
  gi.resolutionScale = 0.5
  gi.radius.value = 3.6
  gi.aoIntensity.value = 0.52
  gi.giIntensity.value = 2.1
  const crevice = ao(depth, normals, camera)
  crevice.useTemporalFiltering = true
  crevice.resolutionScale = 0.5
  crevice.radius.value = 0.38
  crevice.thickness.value = 0.13
  const contact = sss(depth, camera, sun)
  contact.useTemporalFiltering = true
  contact.resolutionScale = 0.5
  contact.maxDistance.value = 0.84
  contact.thickness.value = 0.075
  contact.shadowIntensity.value = 0.31
  // Local AO attenuates the short-scale gaps. Combine by taking the stronger
  // obscurance rather than multiplying two estimates of the same missing light.
  const visibility = N.min(gi.getAONode().mix(1, 0.43), crevice.mix(1, 0.38))
  // Feed last frame's resolved HDR lighting and indirect GI back using the
  // velocity buffer. Reject disocclusions in metres, not non-linear depth.
  const history = new T.RenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  history.texture.name = 'Winter / reflected radiance and eye distance'
  const giHistory = new T.RenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  giHistory.texture.name = 'Winter / indirect lighting history'
  const previous = N.texture(history.texture)
  const prevIndirect = N.texture(giHistory.texture)
  const valid = N.uniform(false)
  const filterStep = N.uniform(2)
  const distance = view.z.negate()
  const uv = N.screenUV.sub(motion.xy.mul(N.vec2(0.5, -0.5)))
  const old = previous.sample(uv)
  const consistent = old.a.sub(distance.add(motion.z)).abs().lessThan(distance.mul(0.012).add(0.065))
  const inside = N.min(uv, uv.oneMinus())
  const reuse = valid.and(consistent).and(N.min(inside.x, inside.y).greaterThan(0))

  // Depth-aware bilateral spatial reconstruction paired with clamped temporal
  // accumulation for half-res SSGI, GTAO, and contact shadows.
  const bounce = gi.getGINode()
  const occluder = contact.getTextureNode()
  const indirect = N.rtt(
    N.Fn(() => {
      const center = N.vec4(bounce.rgb, visibility.mul(occluder.r))
      const sum = center.mul(2).toVar()
      const divisor = N.float(2).toVar()
      const lo = center.toVar()
      const hi = center.toVar()
      for (const [x, y] of [
        [-1, 0],
        [1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const coord = N.screenUV.add(N.vec2(x, y).mul(filterStep).div(N.screenSize))
        const delta = depth.sample(coord).r.sub(depth.r).abs().mul(view.z.abs())
        const w = N.smoothstep(0.0004, 0.0025, delta).oneMinus()
        const tap = N.vec4(bounce.sample(coord).rgb, visibility.mul(occluder.sample(coord).r))
        sum.addAssign(tap.mul(w))
        divisor.addAssign(w)
        lo.assign(N.min(lo, tap))
        hi.assign(N.max(hi, tap))
      }
      const filtered = sum.div(divisor)
      const clampedOld = prevIndirect
        .sample(uv)
        .clamp(lo.mul(0.9).sub(0.02), hi.mul(1.1).add(0.02))
      return N.mix(filtered, clampedOld, reuse.select(N.float(0.76), 0))
    })(),
    null,
    null,
    { depthBuffer: false },
  )
  const diffuse = color.rgb.mul(indirect.a).add(indirect.rgb.mul(0.73))
  const incident = N.rtt(
    N.vec4(N.mix(diffuse, old.rgb.min(diffuse.mul(1.7).add(0.24)), reuse.select(N.float(0.54), 0)), 1),
    null,
    null,
    { depthBuffer: false },
  )
  const reflection = ssr(
    incident,
    depth,
    N.sample((coord) => normals.sample(coord).xyz),
    {
      camera,
      roughnessNode: rough,
      metalnessNode: metal,
      reflectNonMetals: true,
      binaryRefine: true,
    },
  )
  reflection.maxDistance.value = 38
  reflection.thickness.value = 0.15
  reflection.quality.value = 0.56
  reflection.blurQuality = 2
  // Mirror SSR returns premultiplied hit radiance. Keep the environment term
  // of the physical material at misses, and fall back near screen boundaries.
  const edge = N.min(N.screenUV, N.screenUV.oneMinus())
  const fade = N.smoothstep(0.01, 0.09, N.min(edge.x, edge.y))
  const fresnel = normals.xyz.dot(view.normalize().negate()).saturate().oneMinus().pow(5)
  const f0 = N.mix(N.float(0.036), 0.72, metal)
  // Broaden the roughness envelope so damp winter tarmac catches soft sodium light streaks.
  const weight = N.mix(f0, N.float(0.92), fresnel).mul(N.smoothstep(0.14, 0.72, rough).oneMinus())
  const shine = reflection.getTextureNode()
  const roughShine = shine.sample(N.screenUV).level(rough.pow2().mul(4))
  const environment = probe.sample(view, normals.xyz, rough)
  const miss = roughShine.a.mul(fade).oneMinus().saturate()
  const fallback = miss.mul(environment.inside)
  const coverage = miss.oneMinus().add(fallback)
  const radiance = roughShine.rgb.mul(fade).add(environment.radiance.min(N.vec3(5)).mul(fallback))
  const resolved = N.rtt(
    N.vec4(diffuse.mul(weight.mul(0.44).mul(coverage).oneMinus()).add(radiance.mul(weight)), distance),
    null,
    null,
    { depthBuffer: false },
  )
  const last = new T.Vector3(),
    facing = new T.Quaternion()
  let continuous = false
  return {
    color,
    view,
    lit: resolved.rgb,
    // Inspect the exact textures the game uses. No second view of the city.
    buffers(fog: (depth: T.Node<'float'>, uv: T.Node<'vec2'>) => T.Node<'vec4'>) {
      const tiles = N.screenUV.mul(3),
        cell = tiles.floor(),
        coord = tiles.fract()
      const a = normals.sample(coord),
        b = motion.sample(coord)
      const metres = N.getViewPosition(
        coord,
        depth.sample(coord).r,
        N.uniform(camera.projectionMatrixInverse),
      ).z.negate()
      const row = (x: T.Node<'vec3'>, y: T.Node<'vec3'>, z: T.Node<'vec3'>) =>
        cell.x.lessThan(1).select(x, cell.x.lessThan(2).select(y, z))
      const geometry = row(
        a.xyz.mul(0.5).add(0.5),
        N.vec3(a.w, b.w, b.xy.length().mul(10)),
        N.vec3(metres.div(120)),
      )
      const indirectTile = row(
        gi.getGINode().sample(coord).rgb.mul(6).max(N.vec3(0)).sqrt(),
        N.vec3(contact.getTextureNode().sample(coord).r.sub(0.69).div(0.31)),
        N.vec3(crevice.getTextureNode().sample(coord).r),
      )
      const optical = row(
        shine.sample(coord).level(a.w.pow2().mul(4)).rgb.max(N.vec3(0)).sqrt(),
        N.vec3(resolved.sample(coord).a, previous.sample(coord).a, 0).div(120),
        fog(metres, coord).rgb.mul(4).sqrt(),
      )
      return N.vec4(
        cell.y.lessThan(1).select(geometry, cell.y.lessThan(2).select(indirectTile, optical)),
        1,
      )
    },
    begin(q: number, active: boolean, seconds: number) {
      const scale = q === 3 ? 0.65 : 0.5
      gi.resolutionScale = crevice.resolutionScale = contact.resolutionScale = scale
      filterStep.value = q === 3 ? 1.5 : 2
      gi.sliceCount.value = 2
      gi.stepCount.value = q === 3 ? 10 : 8
      crevice.samples.value = q === 3 ? 16 : 10
      contact.quality.value = q === 3 ? 0.7 : 0.45
      reflection.resolutionScale = q === 3 ? 0.85 : 0.65
      const { width, height } = renderer.domElement
      const changed = history.width !== width || history.height !== height
      valid.value =
        continuous &&
        !changed &&
        last.distanceToSquared(camera.position) < 9 &&
        Math.abs(facing.dot(camera.quaternion)) > 0.96
      continuous = active
      probe.update(active, seconds)
      if (!active) return
      if (changed) {
        history.setSize(width, height)
        giHistory.setSize(width, height)
      }
      last.copy(camera.position)
      facing.copy(camera.quaternion)
    },
    end() {
      if (continuous) {
        renderer.copyTextureToTexture(resolved.value, history.texture)
        renderer.copyTextureToTexture(indirect.value, giHistory.texture)
      }
    },
  }
}
