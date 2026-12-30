import * as T from 'three/webgpu'
import { attribute, fract, texture, uv, varying, vec2, vec3 } from 'three/tsl'
import { interior, roomLight } from './windowLight.ts'

// Leave 0–63 to the district atlas and 64–127 to its enamel lettering.
// The dedicated sheet has an 8 px bleed around every 512 px tile.
export const columns = 4,
  rows = 6
export const finish27 = {
  precast: 128, // four variations
  balcony: 132, // three variations
  gable: 135,
  limestone: 136,
  patched: 137,
  moss: 138,
  skirt: 139,
  oak: 140,
  notices: 141,
  steel: 142,
  blocks: 143,
  curtains: 144,
  blinds: 145,
  erodedGable: 146,
  tag: 147,
  scrawl: 148,
  fluted: 149,
  joinery: 150,
  glazing: 151,
}
const maps = [new T.Texture(), new T.Texture()]
const [colour, relief] = maps
colour.colorSpace = T.SRGBColorSpace
const concrete = new T.MeshStandardNodeMaterial({ map: colour, normalMap: relief, vertexColors: true })
concrete.name = 'Didlaukio 27 • large panels, repairs and fittings'
concrete.shadowSide = T.DoubleSide
concrete.roughnessNode = texture(relief, uv()).a
// The standard district window has painted mullions. These apertures have
// their own physical sashes. Keep the same household lighting behind them.
const room = attribute('room', 'float')
const local = fract(vec2(uv().x, uv().y.oneMinus()).mul(vec2(columns, rows)))
const radiance = interior(local, varying(roomLight(room)))
const fabric = texture(colour, uv()).g.mul(1.9).oneMinus().clamp(0.28, 1)
concrete.emissiveNode = varying(room).greaterThan(0.5).select(radiance.mul(fabric), vec3(0))
const glass = new T.MeshStandardNodeMaterial({
  transparent: true,
  map: colour,
  normalMap: relief,
  depthWrite: false,
  vertexColors: true,
  roughness: 0.31,
  envMapIntensity: 0.42,
  side: T.DoubleSide,
})
const haze = texture(relief, uv()).a
glass.roughnessNode = haze
glass.opacityNode = haze.mul(0.66).add(0.18)
glass.name = 'Didlaukio 27 • balcony storm glazing'
glass.forceSinglePass = true
export const landmarkMaterials = [concrete, glass]

let ready: Promise<void> | undefined
export function loadDidlaukio() {
  return (ready ??= Promise.all(
    maps.map(async (map, i) => {
      const image = new Image()
      image.src = '/assets/didlaukio27/' + (i ? 'normal-roughness' : 'colour') + '.webp'
      await image.decode()
      map.image = image
      map.anisotropy = 4
      map.needsUpdate = true
    }),
  ).then(() => {}))
}
