import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { ApartmentLights, households, side } from './apartments.ts'
import { instanceOrigin } from './instanceNodes.ts'
import type { LightSpot } from './districtLights.ts'

const windows = new ApartmentLights()
const table = new T.DataTexture(windows.pixels, side, side)
table.name = 'Apartment radiance'
export function updateWindows(time: number, district: boolean, daylight: number) {
  if (windows.update(time, district, daylight)) table.needsUpdate = true
}

// Read the same linear RGB as the material. Normalize before converting to
// the light pool's sRGB color, carrying brightness separately as power.
const tint = new T.Color()
export function illuminate(s: LightSpot) {
  if (!s.room) return s
  const k = 4 * (s.room - 1)
  const data = windows.pixels
  const peak = Math.max(data[k], data[k + 1], data[k + 2])
  if (!peak) return
  const color = tint.setRGB(data[k] / peak, data[k + 1] / peak, data[k + 2] / peak).getHex()
  return { ...s, color, intensity: (s.intensity * peak) / 255 }
}

export function roomLight(index: T.Node<'float'>) {
  const id = index.round().sub(1).max(0)
  return N.textureLoad(table, N.ivec2(N.int(id.mod(side)), N.int(id.div(side))))
}

// Integer address per instance and facade. Adjacent columns share a
// household. Keep the arithmetic exact in f32, including at negative Z.
const salt = { x: 29, z: 71, face: 1999, floor: 191, pair: 67 }
export function facadeRoom(
  origin: { x: number; z: number },
  column: number,
  floor: number,
  face: number,
) {
  const block = Math.abs(Math.round(origin.x) * salt.x + Math.round(origin.z) * salt.z)
  const id = block + face * salt.face + floor * salt.floor + Math.floor(column / 2) * salt.pair
  return (id % households) * 2 + (column % 2) + 1
}
export function facadeLight(column: T.Node<'float'>, floor: T.Node<'float'>, face: T.Node<'float'>) {
  const block = N.varying(instanceOrigin.xz.round().dot(N.vec2(salt.x, salt.z)).abs())
  const id = block
    .add(face.mul(salt.face))
    .add(floor.mul(salt.floor))
    .add(column.div(2).floor().mul(salt.pair))
  return roomLight(id.mod(households).mul(2).add(column.mod(2)).add(1))
}

// Trace the view from the pane to the first interior wall in a shallow
// room. The lamp pool and shadow of a cupboard move behind fixed curtains
// and mullions, without adding interior geometry or an extra draw pass.
export function interior(pane: T.Node<'vec2'>, light: T.Node<'vec4'>) {
  const n = N.normalWorldGeometry
  const tangent = N.vec3(n.z, 0, n.x.negate())
  const ray = N.positionWorld.sub(N.cameraPosition).normalize()
  const cosine = ray.dot(n).abs().max(0.08)
  const slope = N.vec2(ray.dot(tangent), ray.y.negate()).div(cosine)
  const p = pane.sub(0.5)
  const exit = N.vec2(1.03, 0.81).sub(p.mul(slope.sign())).div(slope.abs().max(0.001))
  const back = light.a.mul(0.5).add(1.15)
  const depth = N.min(back, N.min(exit.x, exit.y))
  const hit = p.add(slope.mul(depth))
  const wall = N.smoothstep(back.sub(0.045), back, depth)
  const lamp = N.vec2(hit.x.sub(light.a.mul(1.18).sub(0.59)), hit.y.add(0.36))
  const pool = lamp.dot(lamp).mul(-3.2).exp()
  const edge = N.smoothstep(0.39, 0.43, hit.x.mul(light.a.greaterThan(0.5).select(1, -1)))
  const cabinet = edge.mul(N.smoothstep(-0.15, -0.11, hit.y)).mul(wall)
  const room = pool
    .mul(0.92)
    .add(0.72)
    .add(wall.mul(0.26))
    .sub(cabinet.mul(0.6))
    .mul(N.smoothstep(0.14, 0.81, hit.y).mul(-0.63).add(1))
  const pleats = p.x.mul(92).add(light.a.mul(16)).cos().mul(0.13).add(0.47)
  const drapes = N.smoothstep(light.a.mul(0.18).add(0.19), light.a.mul(0.18).add(0.23), p.x.abs())
  const visible = N.mix(room, pleats, drapes)
  const distance = N.positionWorld.distance(N.cameraPosition)
  const detail = N.mix(visible, N.float(0.8), N.smoothstep(30, 78, distance))
  const transmission = cosine.oneMinus().pow(5).oneMinus()
  return light.rgb.mul(detail).mul(transmission).mul(pane.y.mul(-0.54).add(1.19)).mul(2.35)
}
