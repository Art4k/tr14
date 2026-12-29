import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { relief, slurry, snowNode, type Snowpack } from '../shared/snowpack.ts'
import type { Point } from '../shared/route.ts'

// A moving 48 m window onto the room's sparse, world-anchored snow bed.
// R and G are the cut and berm heights in mm. B is churned water content.
// The two decks use independent halves, so a bus on the bridge cannot
// carve tracks through the street below. Sampling is linear at cell centres.
const n = 384,
  scale = C.snow.cell
const pixels = new Uint8Array(n * n * 2 * 4)
const texture = new T.DataTexture(pixels, n, 2 * n)
texture.magFilter = texture.minFilter = T.LinearFilter
texture.needsUpdate = true
const origin = N.uniform(new T.Vector2())
const active = N.uniform(false)
let current: Snowpack | undefined
let left = 0,
  top = 0

export function updateTracks(bed?: Snowpack, focus?: Point) {
  active.value = !!(bed && bed.cells.size)
  if (!bed || !focus) {
    current = undefined
    return
  }
  const i = Math.round(focus.x / scale),
    j = Math.round(focus.z / scale)
  const rebuild =
    current !== bed || Math.abs(i - left - n / 2) > n / 6 || Math.abs(j - top - n / 2) > n / 6
  if (rebuild) {
    current = bed
    left = i - n / 2
    top = j - n / 2
    origin.value.set(left - 0.5, top - 0.5)
    pixels.fill(0)
  }
  let changed = rebuild
  for (const key of rebuild ? bed.cells.keys() : bed.dirty) {
    const { i, j, upper } = snowNode(key)
    const x = i - left,
      z = j - top
    if (x < 0 || z < 0 || x >= n || z >= n) continue
    const k = 4 * (x + (z + Number(upper) * n) * n)
    const value = bed.cells.get(key) ?? 0
    const mm = Math.round(1000 * relief(value))
    pixels[k] = Math.max(0, -mm)
    pixels[k + 1] = Math.max(0, mm)
    pixels[k + 2] = Math.round(slurry(value) * 255)
    changed = true
  }
  bed.dirty.clear()
  // The common renderer uploads this compact texture as a whole. It does
  // not drain per-texel update ranges, which would accumulate while parked.
  if (changed) texture.needsUpdate = true
}

// Signed relief in metres. Clamp each deck separately so bilinear filtering
// near the moving window boundary never samples the neighbouring level.
export function deformSnow(m: T.MeshStandardNodeMaterial) {
  const deck = N.Fn((builder) =>
    builder.geometry?.hasAttribute('snowDeck') ? N.attribute('snowDeck', 'float') : N.float(0),
  )()
  const coord = N.positionGeometry.xz.div(scale).sub(origin).div(n)
  function read(p: T.Node<'vec2'>) {
    const edge = N.min(p, p.oneMinus())
    const blend = N.smoothstep(0.006, 0.09, N.min(edge.x, edge.y)).mul(active.select(N.float(1), 0))
    return N.texture(texture, N.vec2(p.x, p.y.add(deck).mul(0.5)))
      .level(N.float(0))
      .rgb.mul(blend)
  }
  function height(p: T.Node<'vec2'>) {
    const value = read(p)
    return value.g.sub(value.r).mul(0.255)
  }
  m.positionNode = N.positionGeometry.add(N.vec3(0, height(coord), 0))
  const dx = N.vec2(1 / n, 0),
    dz = N.vec2(0, 1 / n)
  const slope = N.vec3(
    height(coord.sub(dx)).sub(height(coord.add(dx))),
    0,
    height(coord.sub(dz)).sub(height(coord.add(dz))),
  ).div(2 * scale)
  const baseNormal = (m.normalNode as T.Node<'vec3'> | null) ?? N.materialNormal
  m.normalNode = baseNormal.add(N.cameraViewMatrix.mul(N.vec4(slope, 0)).xyz).normalize()

  const rut = read(coord),
    cut = N.smoothstep(0.003, 0.136, rut.r),
    berm = N.smoothstep(0.003, 0.115, rut.g)
  const grain = N.fract(N.sin(coord.mul(1900).floor().dot(N.vec2(12.9898, 78.233))).mul(43758.55))
  const base = (m.colorNode as T.Node<'vec3'> | null) ?? N.materialColor.rgb
  const channel = N.mix(
    base,
    base.mul(0.24).add(N.vec3(0.014, 0.017, 0.021)),
    cut.mul(grain.mul(0.18).add(0.76)),
  )
  const packed = N.mix(channel, N.vec3(0.035, 0.033, 0.031), rut.b.mul(0.72))
  const bank = N.mix(packed, N.vec3(0.49, 0.53, 0.58).mul(grain.mul(0.48).add(0.68)), berm.mul(0.82))
  // Forward scattering in the top layer of loose crystals brightens grazing
  // views. Anchor individual facets in the world and filter them out before
  // they become subpixel. Churned, wet ruts lose the powder response.
  const cell = N.positionWorld.xz.mul(54)
  const detail = N.smoothstep(0.38, 1.3, N.fwidth(cell).length()).oneMinus()
  const seed = cell.floor().dot(N.vec2(0.06711056, 0.00583715)).fract().mul(52.9829189).fract()
  const powder = N.smoothstep(0.17, 0.46, bank.b).mul(rut.b.oneMinus())
  const facets = N.smoothstep(0.94, 1, seed).mul(detail).mul(powder)
  const grazing = N.normalViewGeometry.dot(N.positionViewDirection).abs().oneMinus().pow(3)
  m.colorNode = bank
    .mul(N.vec3(1).add(N.vec3(0.08, 0.13, 0.19).mul(grazing.mul(powder))))
    .mul(facets.mul(0.38).add(1))
  const rough = (m.roughnessNode as T.Node<'float'> | null) ?? N.materialRoughness
  m.roughnessNode = N.mix(
    N.mix(rough, N.float(0.41).sub(rut.b.mul(0.24)), N.max(cut, rut.b)),
    0.89,
    berm,
  )
    .sub(facets.mul(0.37))
    .max(0.09)
}
