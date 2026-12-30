import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { placement } from './instanceNodes.ts'
import { canvas, rng } from './art.ts'
import { groundNormal, layer } from './groundMaps.ts'
import { noise as textureNoise } from './road.ts'

// Packed wind relief and scuffed crust. Use periodic samples at both ends
// so the direction of the small crests survives cell and texture boundaries.
function windMap() {
  const size = 512,
    r = rng(724),
    a = textureNoise(size, size, r)
  const data = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i,
        x = (i / size) * Math.PI * 2,
        z = (j / size) * Math.PI * 2
      const warp = 2.2 * Math.sin(z + x) + 1.2 * Math.cos(x * 3 - z * 2) + a[k] * 1.4
      const d = Math.sin(x * 5 + z + warp) + 0.4 * Math.cos(x * 13 + z * 4 + 2 * warp)
      data[k * 4] = Math.round(128 + 84 * d)
      data[k * 4 + 1] = Math.round(255 * a[k])
      data[k * 4 + 2] = 0
      data[k * 4 + 3] = 255
    }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
const metres = N.positionGeometry.xz
const wind = windMap()
const drift = N.texture(wind, metres.mul(0.11))
const grit = N.texture(wind, metres.mul(0.53))
const fluting = N.mix(drift.r, grit.r, 0.28)
const frost = N.mix(
  N.vec3(0.78, 0.84, 0.93),
  N.vec3(1.05, 1.04, 1.01),
  N.smoothstep(0.22, 0.74, fluting),
)
const breakup = drift.g.sub(0.5).mul(0.72).add(grit.g.sub(0.5).mul(0.61)).clamp(-0.25, 0.25)
function feather(weight: T.Node<'float'>) {
  return N.smoothstep(0.19, 0.81, weight.add(breakup))
}
const snow = layer('snow', metres.div(3.2))
const powderColor = snow.color.mul(frost).mul(drift.g.mul(0.2).add(0.91))
const stones = layer('paving', metres.div(2.5))
const bricks = stones.color.mul(N.vec3(0.78, 0.77, 0.75))
const tar = layer('asphalt', metres.mul(0.42))
const yardSalt = N.smoothstep(0.35, 0.73, drift.g.add(grit.g.mul(0.6)).sub(0.4))
const wheelway = tar.color.mul(0.62).add(N.vec3(0.109, 0.108, 0.104).mul(yardSalt))

// Registered scanned impressions. The unstamped area is neutral, so only
// the soles press into the powder. More snow stays in the joints of paving.
function walked(uv: T.Node<'vec2'>, base: T.Node<'vec3'>, surface: T.Node<'vec4'>) {
  const print = layer('footsteps', uv)
  const pressed = N.smoothstep(0.055, 0.85, print.color.g.oneMinus())
  return {
    color: base.mul(print.color.mul(0.76).add(0.24)),
    detail: N.mix(surface, print.detail, pressed),
  }
}

export const snowfield = new T.MeshStandardNodeMaterial()
snowfield.colorNode = powderColor
snowfield.normalNode = groundNormal(snow.detail, 0.75)
snowfield.roughnessNode = snow.detail.a

// Granular compacted snow in the shaded strip between plinth and pavement.
// Small salt pockets darken the broken faces of the shovel cuts.
export const gardenSnow = new T.MeshStandardNodeMaterial({ vertexColors: true })
// Blend in the vertical projections on steep cuts. A top-down sample
// alone stretches a scattering of grains into long streaks.
const facing = N.normalGeometry.abs()
const grains = N.mix(
  N.texture(wind, metres.mul(1.47)).g,
  N.mix(
    N.texture(wind, N.positionGeometry.xy.mul(1.47)).g,
    N.texture(wind, N.positionGeometry.zy.mul(1.47)).g,
    facing.x.div(facing.z.add(facing.x).max(0.001)),
  ),
  N.smoothstep(0.1, 0.86, facing.y).oneMinus(),
)
const specks = N.smoothstep(0.56, 0.91, grains.add(grit.g.sub(0.5).mul(0.36)))
gardenSnow.colorNode = N.mix(
  powderColor.mul(grains.mul(0.36).add(0.62)),
  N.vec3(0.17, 0.15, 0.12),
  specks.mul(0.54),
)
gardenSnow.normalNode = groundNormal(snow.detail, 1.05)
gardenSnow.roughnessNode = snow.detail.a.max(0.78)

// A single sheet from asphalt shoulder to pavement. 'plough' carries
// how much the bank rises through the snow and the dirt on its road face.
export const powder = new T.MeshStandardNodeMaterial({ vertexColors: true })
const mask = N.materialReference('map', 'texture') as unknown as T.Node<'vec4'>
const plough = N.attribute('plough', 'vec2')
const raised = N.smoothstep(0.02, 0.92, plough.x)
const muck = plough.y.mul(raised)
const lane = feather(mask.a)
const lot = feather(mask.b)
const walk = feather(mask.r.max(mask.g).max(mask.a))
const pressure = N.smoothstep(0.5, 1, mask.r)
const clear = N.smoothstep(0.45, 0.83, pressure.mul(0.48).add(mask.g.mul(0.78)).add(breakup.mul(1.51)))
const spill = N.smoothstep(0.34, 0.95, mask.b.add(breakup.mul(1.16)))
const steps = walked(metres.div(4.8), powderColor, snow.detail)
const packed = steps.color.mul(N.mix(N.vec3(0.93, 0.94, 0.97), N.vec3(0.73, 0.69, 0.63), pressure))
const pathColor = N.mix(
  N.mix(packed, bricks.mul(0.89).add(steps.color.mul(0.11)), clear),
  N.mix(powderColor.mul(0.53), N.vec3(0.39, 0.123, 0.079).mul(grit.g.add(0.46)), 0.78),
  lane,
)
const yardColor = N.mix(powderColor, wheelway, spill)
const yard = N.mix(snow.detail, tar.detail, spill)
const foot = N.mix(steps.detail, stones.detail, clear.max(lane))
const detail = N.mix(N.mix(yard, foot, walk), snow.detail, raised)
const gravel = N.mix(N.vec3(0.17, 0.13, 0.092), N.vec3(0.48, 0.4, 0.31), grit.g)
const bank = N.mix(powderColor.mul(grit.g.mul(0.22).add(0.85)), gravel, muck)
powder.colorNode = N.mix(N.mix(N.mix(powderColor, yardColor, lot), pathColor, walk), bank, raised)
powder.roughnessNode = detail.a.max(0.79)
powder.normalNode = groundNormal(detail, 0.97)

export function groundMaterial(data: Uint8Array<ArrayBuffer>, side: number) {
  const m = powder.clone()
  const map = new T.DataTexture(data, side, side)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  m.map = map
  return m
}

// Instanced courtyard slabs are local to the building. Project their
// finish in world metres and measure the soft snow edge in slab space.
function apron(name: 'paving' | 'asphalt' | 'footsteps', period: number) {
  const m = new T.MeshStandardNodeMaterial()
  const width = placement.mul(N.vec4(1, 0, 0, 0)).xyz.length()
  const length = placement.mul(N.vec4(0, 0, 1, 0)).xyz.length()
  const edge = N.min(N.uv(), N.uv().oneMinus()).mul(N.varying(N.vec2(width, length)))
  const p = N.positionWorld.xz
  const frost = layer('snow', p.div(3.2))
  const worn =
    name === 'footsteps' ? walked(p.div(period), frost.color, frost.detail) : layer(name, p.div(period))
  const blotch = N.texture(wind, p.mul(0.31)).g.sub(0.5)
  const settled = N.smoothstep(0.015, 0.54, N.min(edge.x, edge.y).add(blotch.mul(0.84)))
  const exposed = N.normalGeometry.y.greaterThan(0.5).select(settled, 1)
  m.colorNode = N.mix(frost.color, worn.color.mul(name === 'asphalt' ? 0.55 : 0.83), exposed)
  const detail = N.mix(frost.detail, worn.detail, exposed)
  m.roughnessNode = detail.a
  m.normalNode = groundNormal(detail)
  return m
}
export const courtyardPaving = apron('paving', 2.5)
export const parkingPad = apron('asphalt', 2.38)
export const entrancePath = apron('footsteps', 4.8)
export const paving = new T.MeshStandardNodeMaterial({ vertexColors: true, side: T.DoubleSide })
paving.colorNode = bricks
paving.roughnessNode = stones.detail.a
paving.normalNode = groundNormal(stones.detail)

export const winterWalk = new T.MeshStandardNodeMaterial({ vertexColors: true })
const walkLayers = N.attribute('cover', 'vec2')
const cover = feather(walkLayers.x)
const loose = feather(walkLayers.y)
const classicSteps = walked(N.uv(), powderColor, snow.detail)
winterWalk.colorNode = N.mix(bricks, N.mix(classicSteps.color, powderColor, loose), cover)
const finish = N.mix(stones.detail, N.mix(classicSteps.detail, snow.detail, loose), cover)
winterWalk.roughnessNode = finish.a
winterWalk.normalNode = groundNormal(finish)

// A feathered brine fringe, milky ice crystals and branching hairline fractures
// surround a smoother centre. Instanced quads follow the local road grade.
function thawMaterial(frozen: boolean) {
  const size = 384,
    r = rng(frozen ? 861 : 413),
    values = textureNoise(size, size, r)
  const rough = new Uint8Array(size * size * 4)
  const surface = canvas(size, size, (g) => {
    const pix = g.createImageData(size, size)
    for (let i = 0; i < values.length; i++) {
      const x = ((i % size) * 2) / size - 1,
        y = (Math.floor(i / size) * 2) / size - 1
      const angle = Math.atan2(y, x)
      const irregular =
        0.07 * Math.sin(5 * angle + 0.3) +
        0.08 * Math.sin(3 * angle + 1.4) +
        0.04 * Math.sin(9 * angle + 2)
      const edge = Math.hypot(x, y) + irregular + 0.65 * (values[i] - 0.5)
      const rim = T.MathUtils.smoothstep(edge, 0.4, 0.81)
      const frost = frozen ? Math.min(1, rim * 0.68 + Math.max(0, values[i] - 0.56) * 1.8) : 0
      const grit = (r() - 0.5) * (7 + rim * 59)
      const shade = (values[i] - 0.5) * 51 + grit
      const c = frozen
        ? [72 + 112 * frost, 87 + 106 * frost, 99 + 105 * frost]
        : [52 + 61 * rim, 49 + 55 * rim, 46 + 49 * rim]
      for (let j = 0; j < 3; j++) pix.data[i * 4 + j] = c[j] + shade
      pix.data[i * 4 + 3] =
        255 * (1 - T.MathUtils.smoothstep(edge, 0.52, 0.82)) * (frozen ? 0.88 : 0.72)
      rough[i * 4 + 1] = Math.round(255 * (0.14 + rim * 0.45 + values[i] * 0.1))
      // Pack the slopes around trapped air and brine in the free channels.
      // The canvas and data texture share the same flipped UV convention.
      const slope = (step: number) =>
        Math.round(
          255 *
            T.MathUtils.clamp(
              0.5 +
                2 *
                  (values[(i - step + values.length) % values.length] -
                    values[(i + step) % values.length]),
              0,
              1,
            ),
        )
      rough[i * 4] = slope(1)
      rough[i * 4 + 2] = slope(size)
      rough[i * 4 + 3] = Math.round(frost * 255)
    }
    g.putImageData(pix, 0, 0)
    if (!frozen) return
    g.globalCompositeOperation = 'source-atop'
    function crack(x: number, y: number, angle: number, n: number, width: number) {
      g.strokeStyle = 'rgba(218,237,245,0.54)'
      g.lineWidth = width
      g.beginPath()
      g.moveTo(x, y)
      for (let i = 0; i < n; i++) {
        const d = angle + (r() - 0.5) * 0.95
        x += Math.cos(d) * 9
        y += Math.sin(d) * 9
        g.lineTo(x, y)
      }
      g.stroke()
      if (width > 0.6) crack(x, y, angle + 0.89, 6, width * 0.57)
    }
    for (let j = 0; j < 6; j++)
      crack(143, 174, (j * Math.PI) / 3 + r() * 0.4, 7 + Math.floor(r() * 11), 0.78)
  })
  const sheen = new T.DataTexture(rough, size, size)
  sheen.flipY = true
  sheen.magFilter = T.LinearFilter
  sheen.minFilter = T.LinearMipmapLinearFilter
  sheen.generateMipmaps = true
  sheen.needsUpdate = true
  // Solid ice writes its dielectric surface into the main MRT. Keep liquid
  // brine translucent so the road shows through the shallower meltwater.
  const mat = new T.MeshStandardNodeMaterial({
    map: surface,
    metalness: 0,
    envMapIntensity: frozen ? 1.7 : 1.35,
    transparent: !frozen,
    depthWrite: frozen,
    alphaTest: frozen ? 0.23 : 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const micro = N.texture(sheen)
  const tilt = micro.rb.sub(0.5).mul(frozen ? 0.19 : 0.06)
  const perturbation = N.cameraViewMatrix.mul(N.vec4(tilt.x, 0, tilt.y, 0)).xyz
  mat.normalNode = N.normalViewGeometry.add(perturbation).normalize()
  const frost = micro.a
  const rim = N.smoothstep(0.26, 0.84, N.texture(surface).a).oneMinus()
  mat.roughnessNode = micro.g.mul(0.64).add(frost.mul(0.22)).add(rim.mul(0.18)).min(0.94)
  if (frozen) {
    const grazing = N.normalViewGeometry.dot(N.positionViewDirection).abs().oneMinus().pow2()
    const bubbles = frost.mul(0.17).add(grazing.mul(0.12)).add(rim.mul(0.34))
    mat.colorNode = N.vec4(
      N.mix(N.texture(surface).rgb, N.vec3(0.52, 0.61, 0.72), bubbles),
      N.texture(surface).a,
    )
  }
  return mat
}
export const glaze = thawMaterial(true)
export const brine = thawMaterial(false)
