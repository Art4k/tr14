import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { placement } from './instanceNodes.ts'
import { canvas, rng } from './art.ts'
import {
  sidewalkSnowMat,
  snowVergeMat,
  trinkelesMap,
  trinkelesNormalMap,
  trinkelesRoughMap,
  trodden,
  parkingAsphalt,
} from './nature.ts'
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
      data[k * 4 + 2] = Math.round(255 * r())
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
// Array layers keep independent wrap and mip chains. Two GPU bindings for
// all five PBR surfaces leave room for the shadow maps, fog and snow ruts
// on WebGPU devices with the standard 16 sampled textures per stage.
function groundMaps() {
  const layers = [
    [snowVergeMat.map!, snowVergeMat.normalMap!, snowVergeMat.roughnessMap!],
    [trodden.map!, trodden.normalMap!, trodden.roughnessMap!],
    [trinkelesMap, trinkelesNormalMap, trinkelesRoughMap],
    [parkingAsphalt.map!, parkingAsphalt.normalMap!, parkingAsphalt.roughnessMap!],
    [sidewalkSnowMat.map!, sidewalkSnowMat.normalMap!, sidewalkSnowMat.roughnessMap!],
  ]
  const size = (layers[0][0].image as HTMLCanvasElement).width
  const pitch = size * 4
  const color = new Uint8Array(size * pitch * layers.length)
  const response = new Uint8Array(color.length)
  for (const [layer, [map, normal, rough]] of layers.entries()) {
    const canvas = map.image as HTMLCanvasElement
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, size, size).data
    const slopes = (normal as T.DataTexture).image.data as Uint8Array
    const gloss = (rough as T.DataTexture).image.data as Uint8Array
    // The generators write canvas rows from the top. Flip all three maps
    // together, once, before upload and reuse the spare normal alpha.
    for (let y = 0; y < size; y++) {
      const src = (size - 1 - y) * pitch,
        dst = (layer * size + y) * pitch
      color.set(pixels.subarray(src, src + pitch), dst)
      response.set(slopes.subarray(src, src + pitch), dst)
      for (let k = 3; k < pitch; k += 4) response[dst + k] = gloss[src + k - 2]
    }
  }
  function array(bytes: Uint8Array<ArrayBuffer>) {
    const map = new T.DataArrayTexture(bytes, size, size, layers.length)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.generateMipmaps = true
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const albedo = array(color),
    surface = array(response)
  albedo.colorSpace = T.SRGBColorSpace
  return (index: number, uv: T.Node<'vec2'>) => ({
    color: N.texture(albedo, uv).depth(N.int(index)).rgb,
    detail: N.texture(surface, uv).depth(N.int(index)),
  })
}
function disposeTex(t?: T.Texture | null) {
  if (!t) return
  t.dispose()
  if (typeof HTMLCanvasElement !== 'undefined' && t.image instanceof HTMLCanvasElement) {
    t.image.width = t.image.height = 0
  }
}

let baltSourcesReleased = false
// Baltupiai samples brick paving strictly from the DataArrayTexture. Release
// the standalone Classic paving maps when running Baltupiai-only.
export function releaseBaltGroundSources() {
  if (baltSourcesReleased) return
  baltSourcesReleased = true
  disposeTex(trinkelesMap)
  disposeTex(trinkelesNormalMap)
  disposeTex(trinkelesRoughMap)
}

const layer = groundMaps()
// All 5 layers are now packed inside the DataArrayTextures; free duplicate
// source canvases/textures that have no other consumer.
disposeTex(parkingAsphalt.map)
disposeTex(parkingAsphalt.normalMap)
disposeTex(parkingAsphalt.roughnessMap)
parkingAsphalt.dispose()
disposeTex(sidewalkSnowMat.map)
disposeTex(sidewalkSnowMat.normalMap)
disposeTex(sidewalkSnowMat.roughnessMap)
sidewalkSnowMat.dispose()
disposeTex(trodden.map)
disposeTex(trodden.normalMap)

const metres = N.positionGeometry.xz
const snowUV = metres.div(4.8)
const wind = windMap()
const drift = N.texture(wind, metres.mul(0.11))
const grit = N.texture(wind, metres.mul(0.53))
const fluting = N.mix(drift.r, grit.r, 0.37)
const frost = N.mix(
  N.vec3(0.68, 0.76, 0.85),
  N.vec3(1.13, 1.1, 1.04),
  N.smoothstep(0.22, 0.74, fluting),
)
const tint = N.attribute('color', 'vec3')
// Coherent tongues of snow interspersed with gritty islands of bare paving.
// Constrain the noise so an empty mask cannot expose patches of another layer.
const breakup = drift.g
  .sub(0.5)
  .mul(0.64)
  .add(grit.g.sub(0.5).mul(0.48))
  .add(grit.b.sub(0.5).mul(0.19))
  .clamp(-0.25, 0.25)
function feather(weight: T.Node<'float'>) {
  return N.smoothstep(0.25, 0.75, weight.add(breakup))
}
const { color: snowColor, detail: snow } = layer(0, snowUV)
const powderColor = snowColor.mul(frost).mul(drift.g.mul(0.2).add(0.91))
const { color: prints, detail: tread } = layer(1, snowUV)
const { color: bricks, detail: stones } = layer(2, metres.mul(0.25))
const { color: asphalt, detail: tar } = layer(3, metres.div(6.6))

// Per-cell reference, shared shader. UVs address texel centres on the two
// common borders. All material textures above stay fixed in world space.
export const powder = new T.MeshStandardNodeMaterial({ vertexColors: true })
const mask = N.materialReference('map', 'texture') as unknown as T.Node<'vec4'>
const lane = feather(mask.a)
const lot = feather(mask.b)
const walk = feather(mask.r.max(mask.g).max(mask.a))
const pressure = N.smoothstep(0.5, 1, mask.r)
const clear = N.smoothstep(0.46, 0.77, pressure.mul(0.49).add(mask.g.mul(0.75)).add(breakup.mul(1.47)))
const spill = N.smoothstep(0.34, 0.95, mask.b.add(breakup.mul(1.16)))
export const wheelway = asphalt.mul(0.84).add(N.vec3(0.069, 0.073, 0.079))
const pavement = bricks.mul(N.vec3(0.86, 0.81, 0.74)).add(prints.mul(0.16))
const packed = prints.mul(N.mix(N.vec3(0.89, 0.9, 0.94), N.vec3(0.59, 0.52, 0.43), pressure))
const pathColor = N.mix(
  N.mix(packed, pavement, clear),
  N.mix(prints.mul(0.53), N.vec3(0.39, 0.123, 0.079).mul(grit.g.add(0.46)), 0.78),
  lane,
)
const yardColor = N.mix(packed, wheelway, spill)
powder.colorNode = N.mix(N.mix(powderColor, yardColor, lot), pathColor, walk)
const streetSurface = N.mix(tread, tar, spill)
const footSurface = N.mix(tread, stones, clear.max(lane))
const detail = N.mix(N.mix(snow, streetSurface, lot), footSurface, walk)
const melt = N.smoothstep(0.11, 0.52, tint.b).oneMinus()
powder.roughnessNode = N.mix(detail.a, drift.g.mul(0.14).add(0.27), melt.mul(0.68))
powder.normalNode = N.normalMap(detail.rgb, N.vec2(1.04))

export function groundMaterial(data: Uint8Array<ArrayBuffer>, side: number) {
  const m = powder.clone()
  const map = new T.DataTexture(data, side, side)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  m.map = map
  return m
}

// Classic courtyards use rotated, instanced slabs. Measure their edges
// in metres, so the snow fringe stays the same width on a porch and a lot.
// World-space detail continues across adjoining boxes and tile boundaries.
function yardNormal(detail: T.Node<'vec4'>) {
  const slope = detail.xy.mul(2).sub(1)
  return N.normalViewGeometry
    .add(N.cameraViewMatrix.mul(N.vec4(slope.x, 0, slope.y, 0)).xyz)
    .normalize()
}
function apron(index: number, period: number) {
  const m = new T.MeshStandardNodeMaterial({ envMapIntensity: 1.3 })
  const width = placement.mul(N.vec4(1, 0, 0, 0)).xyz.length()
  const length = placement.mul(N.vec4(0, 0, 1, 0)).xyz.length()
  const size = N.varying(N.vec2(width, length))
  const edge = N.min(N.uv(), N.uv().oneMinus()).mul(size)
  const p = N.positionWorld.xz
  const frost = layer(0, p.div(4.8))
  const worn = layer(index, p.div(period))
  const blotch = N.texture(wind, p.mul(0.31)).g.sub(0.5)
  const settled = N.smoothstep(0.015, 0.54, N.min(edge.x, edge.y).add(blotch.mul(0.84)))
  const exposed = N.normalGeometry.y.greaterThan(0.5).select(settled, 1)
  m.colorNode = N.mix(frost.color, worn.color, exposed)
  const detail = N.mix(frost.detail, worn.detail, exposed)
  m.roughnessNode = detail.a
  m.normalNode = yardNormal(detail)
  return m
}
export const courtyardPaving = apron(2, 4)
export const parkingPad = apron(3, 6.6)
export const entrancePath = apron(1, 4.8)

// The Classic route has a sculpted snow profile. Use its depth to reveal
// paving through the trodden snow without a second, intersecting slab.
export const winterWalk = new T.MeshStandardNodeMaterial({ vertexColors: true })
const walkLayers = N.attribute('cover', 'vec2')
const cover = feather(walkLayers.x)
const loose = feather(walkLayers.y)
const { color: shoe, detail: relief } = layer(4, N.uv())
winterWalk.colorNode = N.mix(bricks, N.mix(shoe, snowColor, loose), cover)
winterWalk.roughnessNode = N.mix(stones.a, N.mix(relief.a, snow.a, loose), cover)
winterWalk.normalNode = N.mix(
  yardNormal(stones),
  N.mix(N.normalMap(relief.rgb, N.vec2(1.28)), yardNormal(snow), loose),
  cover,
).normalize()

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

export const grittedSnow = new T.MeshStandardNodeMaterial().copy(snowVergeMat)
const grains = N.texture(wind, N.uv().mul(1.57))
const exposed = N.smoothstep(0.27, 0.9, tint.b.add(grains.g.sub(0.5).mul(0.65))).oneMinus()
const gravel = N.smoothstep(0.45, 0.83, N.mix(grains.g, grains.b, 0.3))
grittedSnow.colorNode = N.mix(
  N.materialColor.rgb,
  N.vec3(0.07, 0.053, 0.041).add(N.vec3(0.16, 0.104, 0.082).mul(gravel)),
  exposed.mul(gravel.mul(0.58).add(0.38)),
)
