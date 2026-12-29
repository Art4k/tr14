import {
  abs,
  asin,
  attribute,
  cameraWorldMatrix,
  clamp,
  dot,
  equirectUV,
  float,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  normalView,
  normalize,
  positionGeometry,
  positionViewDirection,
  reflect,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import * as T from 'three/webgpu'
import { bladeSweep, type Bus } from '../shared/vehicle.ts'
export function windscreen(root: T.Object3D, envMap: T.Texture, diesel = false) {
  // Snow and ice on the two raked front panes. The wipers only reach the area their blades sweep.
  const ice = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    fog: false,
  })
  const snowLevel = uniform(0),
    rimIce = uniform(0),
    light = uniform(0),
    sweep = uniform(0)
  const water = uniform(0),
    heat = uniform(0),
    clock = uniform(0)
  const at = positionGeometry.xy,
    pane = attribute('pane', 'float')
  const hash = (p: T.Node<'vec2'>) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))
  const noise = (p: T.Node<'vec2'>) => {
    const i = floor(p),
      f = smoothstep(0, 1, fract(p))
    return mix(
      mix(hash(i), hash(i.add(vec2(1, 0))), f.x),
      mix(hash(i.add(vec2(0, 1))), hash(i.add(1)), f.x),
      f.y,
    )
  }
  // Invert the crank used by the physical pantographs. Snow is cleared
  // only behind the moving edge on the first outbound stroke.
  const u = at.x.sub(pane.mul(diesel ? 0.672 : 0.528))
  const y = at.y
    .sub(diesel ? 1.493 : 1.467)
    .sub(sqrt(max(0, float(diesel ? 0.494 : 0.402).sub(u.mul(u)))))
  const x = diesel ? u.mul(pane) : u
  const path = diesel
    ? asin(clamp(x.div(0.703), -1, 1))
        .add(0.585)
        .div(1.214)
    : float(0.693)
        .sub(asin(clamp(x.div(0.634), -1, 1)))
        .div(1.323)
  const swept = smoothstep(-0.39, -0.36, x)
    .mul(smoothstep(0.39, 0.42, x).oneMinus())
    .mul(smoothstep(-0.335, -0.31, y))
    .mul(smoothstep(0.335, 0.36, y).oneMinus())
  const wiped = swept.mul(smoothstep(sweep.sub(0.008), sweep.add(0.008), path).oneMinus())
  const warm = heat.mul(smoothstep(0, 0.82, uv().y.add(abs(uv().x.sub(0.5)).mul(0.49))).oneMinus())
  const fine = noise(at.mul(95)),
    grain = mix(noise(at.mul(47)), noise(at.mul(21)), 0.6)
  const level = mix(max(snowLevel, warm.oneMinus().mul(0.32)), snowLevel, swept).mul(wiped.oneMinus())
  const flakes = smoothstep(level.oneMinus(), float(1.25).sub(level), mix(grain, fine, 0.25)).mul(
    min(1, level.mul(3)),
  )
  const e = min(uv(), uv().oneMinus()).mul(vec2(1.02, 1.35))
  const edge = min(1, min(e.x, e.y).mul(2))
  const ferns = noise(at.mul(vec2(13, 9)).add(noise(at.mul(34)).mul(2.6)))
  const rime = smoothstep(
    0,
    0.45,
    rimIce.mul(1.75).sub(edge.mul(0.8)).sub(ferns.mul(0.5)).sub(warm.mul(0.47)),
  ).mul(fine.mul(0.2).add(0.8))
  const tint = mix(vec3(0.5, 0.59, 0.68), vec3(0.72, 0.77, 0.8), fine).mul(light.mul(0.13).add(0.085))
  const lane = at.x.mul(65)
  const speed = hash(vec2(floor(lane), 2))
    .pow(4)
    .mul(1.6)
    .add(0.12)
  const cell = vec2(lane, at.y.mul(43).add(clock.mul(speed)))
  const seed = hash(floor(cell))
  const drop = fract(cell)
    .sub(0.5)
    .add(
      vec2(seed, fract(seed.mul(37)))
        .sub(0.5)
        .mul(0.47),
    )
  const size = mix(0.055, 0.185, fract(seed.mul(17)))
  const bead = smoothstep(size.sub(0.04), size.add(0.04), length(drop)).oneMinus().mul(step(0.6, seed))
  const streak = swept
    .mul(noise(vec2(path.mul(2), y.mul(260))))
    .mul(smoothstep(0, 0.2, abs(path.sub(sweep))).oneMinus())
  const film = min(1, water.mul(3)).mul(bead.mul(wiped.mul(0.78).oneMinus()).add(streak.mul(0.29)))

  // Perturb droplet normals across curved bead domes + wiper streaks so
  // meltwater beads bend and reflect the winter sky and warm amber lamps.
  const beadNormal = drop.div(max(0.04, size)).mul(bead.mul(0.85))
  const streakNormal = vec2(streak.mul(0.16), streak.mul(-0.08))
  const perturbation = beadNormal.add(streakNormal)
  const nrm = normalize(normalView.add(vec3(perturbation.x, perturbation.y, 0.0)))
  const reflView = reflect(positionViewDirection.negate(), nrm)
  const reflWorld = normalize(cameraWorldMatrix.mul(vec4(reflView, 0)).xyz)
  const envRefl = texture(envMap, equirectUV(reflWorld)).rgb
  const fresnel = clamp(dot(nrm, positionViewDirection)).oneMinus().pow(3)
  const lampRim = vec3(1.0, 0.78, 0.52)
    .mul(smoothstep(size.negate(), size, drop.y).mul(0.75).add(0.25))
    .mul(bead.mul(fresnel.mul(0.9).add(0.25)))
  const dropColor = envRefl.mul(1.85).add(lampRim.mul(0.52)).add(vec3(0.12, 0.14, 0.16))

  const cover = max(flakes.mul(0.86), rime.mul(0.93))
  // Subtle warm interior saloon reflection on dark clear glass when cabin lamps are on.
  const interiorRefl = vec3(0.36, 0.27, 0.17).mul(
    light.mul(fresnel.mul(0.55).add(0.08)).mul(cover.oneMinus()),
  )
  const baseColor = mix(tint, dropColor, film).add(interiorRefl)
  const alpha = max(max(cover, film.mul(0.56)), light.mul(fresnel.mul(0.22).add(0.03)).mul(cover.oneMinus()))
  ice.outputNode = vec4(baseColor, alpha)
  const panes = [-1, 1].map((s) => {
    const geo = new T.PlaneGeometry(diesel ? 1.13 : 1.03, diesel ? 1.278 : 1.35, diesel ? 16 : 1),
      at = geo.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      const x = at.getX(i) + s * 0.59
      if (diesel)
        at.setXYZ(
          i,
          x,
          y + 2.268,
          -5.393 + y * 0.067 + 0.026 * x * x + 0.134 * Math.max(0, (Math.abs(x) - 1.015) / 0.202) ** 2,
        )
      else at.setXYZ(i, at.getX(i) + s * 0.542, y + 2.239, -5.52 + y * 0.061)
    }
    geo.setAttribute('pane', new T.Float32BufferAttribute(new Float32Array(at.count).fill(s), 1))
    const m = new T.Mesh(geo, ice)
    m.renderOrder = 1
    m.visible = false
    root.add(m)
    return m
  })
  return (snow: number, frost: number, cabin: boolean, visible: boolean, bus?: Bus, time = 0) => {
    panes.forEach((m) => (m.visible = visible))
    snowLevel.value = snow
    rimIce.value = frost
    light.value = +cabin
    sweep.value = bladeSweep(bus?.wipePhase ?? 0)
    heat.value = bus?.glassHeat ?? 0
    water.value = bus?.water ?? 0
    clock.value = time
  }
}
