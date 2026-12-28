import { instanceOrigin, placement } from './instanceNodes.ts'
import * as N from 'three/tsl'
import { screenPrint } from './edition.ts'
import * as T from 'three/webgpu'
import { rng } from './art.ts'
import { noise } from './road.ts'

// Vertical light shafts and steam share a small seamless noise texture. The
// horizontal axis follows each camera, including both rearward views.
const n = 128
const field = noise(n, n, rng(282))
export const turbulence = new T.DataTexture(
  Uint8Array.from(field, (v) => Math.round(v * 255)),
  n,
  n,
  T.RedFormat,
)
turbulence.wrapS = turbulence.wrapT = T.RepeatWrapping
turbulence.magFilter = turbulence.minFilter = T.LinearFilter
turbulence.needsUpdate = true
export const veil = new T.PlaneGeometry()
export const airTime = N.uniform(0),
  airWind = N.uniform(0)
export const air = new T.MeshBasicNodeMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  side: T.DoubleSide,
  forceSinglePass: true,
  fog: false,
})
const view = N.cameraPosition.xz.sub(instanceOrigin.xz)
const axis = N.vec2(view.y, view.x.negate()).div(view.length().max(0.01))
const offset = placement.mul(N.vec4(N.positionGeometry, 0))
const point = instanceOrigin.add(N.vec3(axis.x.mul(offset.x), offset.y, axis.y.mul(offset.x)))
air.vertexNode = N.cameraProjectionMatrix.mul(N.cameraViewMatrix.mul(N.vec4(point, 1)))
const distance = N.varying(view.length())
const shaft = N.varying(placement.mul(N.vec4(0, 1, 0, 0)).y).greaterThanEqual(5)
const phase = N.varying(instanceOrigin.x.mul(0.32).add(instanceOrigin.z.mul(0.07)))
const tint = N.varying(N.referenceAttribute('instanceColor', 'vec3') as unknown as T.Node<'vec3'>)
const y = N.uv().y,
  x = N.uv().x.sub(0.5),
  depth = y.oneMinus()
const width = depth.mul(0.32).add(0.055)
const dust = N.texture(
  turbulence,
  N.vec2(x.mul(0.27).add(airTime.mul(0.08)).add(phase), y.mul(0.43).add(airTime.mul(0.1))),
).r
const lobe = x
  .div(width)
  .pow2()
  .mul(-2.8)
  .exp()
  .mul(N.smoothstep(0, 0.032, depth))
  .mul(y)
  .mul(airWind.mul(0.14).add(0.2))
  .mul(dust.mul(0.88).add(0.56))
const px = N.screenCoordinate.xy
const cell = N.vec2(px.x.add(px.y), px.x.sub(px.y)).div(6).fract().sub(0.5)
const dots = N.smoothstep(0, 0.13, cell.length().sub(y.mul(0.48))).oneMinus()
const cone = N.smoothstep(0.63, 0.76, x.abs().div(width))
  .oneMinus()
  .mul(dots)
  .mul(N.smoothstep(0.04, 0.11, depth))
  .mul(N.smoothstep(0.28, 0.92, y))
  .mul(0.52)
const shaftAlpha = screenPrint
  .select(cone, lobe)
  .mul(N.smoothstep(1, 6, distance))
  .mul(N.smoothstep(19, 76, distance).oneMinus())

const a = N.texture(turbulence, N.vec2(x.mul(0.39).add(phase), y.mul(0.38).sub(airTime.mul(0.11)))).r
const curl = airTime.mul(1.14).add(phase).add(y.mul(4)).sin().mul(0.055)
const steamX = x.sub(curl.add(airWind.mul(0.22)).mul(y)).sub(a.sub(0.5).mul(y.mul(0.35).add(0.07)))
const b = N.texture(
  turbulence,
  N.vec2(steamX.mul(0.42), y.mul(0.48).sub(airTime.mul(0.14)).add(phase)),
).r
const steam = steamX
  .div(y.mul(0.21).add(0.057))
  .pow2()
  .mul(-2.7)
  .exp()
  .mul(N.smoothstep(0, 0.08, y))
  .mul(N.smoothstep(0.11, 0.98, y).oneMinus())
  .mul(N.smoothstep(0.21, 0.82, N.mix(a, b, 0.6)))
  .mul(0.24)
  .mul(N.smoothstep(12, 38, distance).oneMinus())
const alpha = shaft.select(shaftAlpha, steam).mul(N.smoothstep(0.36, 0.495, x.abs()).oneMinus())
air.fragmentNode = N.vec4(screenPrint.and(shaft).select(N.vec3(1, 0.51, 0.03), tint), alpha)
