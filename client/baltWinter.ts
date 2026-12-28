import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { canvas, rng } from './art.ts'
import { sidewalkSnowMat, snowVergeMat, trinkelesMap, parkingAsphalt } from './nature.ts'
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
const wind = windMap()
export const powder = new T.MeshStandardNodeMaterial().copy(snowVergeMat)
powder.normalScale.setScalar(0.82)
const drift = N.texture(wind, N.uv().mul(0.52))
const fluting = N.mix(drift.r, N.texture(wind, N.uv().mul(1.54)).r, 0.46)
const frost = N.mix(
  N.vec3(0.64, 0.74, 0.85),
  N.vec3(1.13, 1.1, 1.04),
  N.smoothstep(0.22, 0.74, fluting),
)
const tint = N.attribute('color', 'vec3')
powder.colorNode = N.materialColor.rgb.mul(frost).mul(drift.g.mul(0.2).add(0.91))
powder.roughnessNode = N.mix(
  N.materialRoughness,
  drift.g.mul(0.14).add(0.24),
  N.smoothstep(0.1, 0.51, tint.b).oneMinus(),
)

// Boot sole relief follows the path. Pavers are sampled in world metres.
export const footSnow = new T.MeshStandardNodeMaterial().copy(sidewalkSnowMat)
const yard = N.positionGeometry.xz,
  pebble = N.texture(wind, yard.mul(0.13))
const dirty = pebble.g
  .mul(0.55)
  .add(N.texture(wind, yard.mul(0.52)).g.mul(0.28))
  .add(pebble.b.mul(0.17))
const track = N.smoothstep(
  0.05,
  0.21,
  N.uv().x.sub(0.51).add(pebble.r.sub(0.5).mul(0.12)).abs(),
).oneMinus()
const shoveled = N.smoothstep(0.5, 0.67, dirty.sub(0.14).add(track.mul(0.18)))
const stones = N.texture(trinkelesMap, yard.mul(0.23)).rgb
footSnow.colorNode = N.mix(
  N.materialColor.rgb,
  stones.mul(N.vec3(0.79, 0.73, 0.68)).add(N.materialColor.rgb.mul(0.34)),
  shoveled,
).mul(N.mix(N.vec3(1), N.vec3(0.84, 0.78, 0.7), track.mul(dirty)))
footSnow.roughnessNode = N.mix(pebble.b.mul(0.13).add(0.81), pebble.g.mul(0.26).add(0.24), shoveled)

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

export const wornYard = new T.MeshStandardNodeMaterial().copy(parkingAsphalt)
const salt = N.texture(wind, N.uv().mul(0.41))
const crust = N.smoothstep(0.34, 0.72, N.mix(salt.g, salt.r, 0.2))
wornYard.colorNode = N.mix(N.materialColor.rgb, N.vec3(0.125, 0.127, 0.13), 0.44).add(
  N.vec3(0.08, 0.091, 0.099).mul(crust),
)
