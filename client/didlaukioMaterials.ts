import * as T from 'three/webgpu'
import { texture, uv } from 'three/tsl'

// Leave 0–63 to the district atlas and 64–127 to its enamel lettering.
// The dedicated 4×4 sheet has a padded edge around every 512 px tile.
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
  glazing: 144,
}
const maps = [new T.Texture(), new T.Texture()]
const [colour, relief] = maps
colour.colorSpace = T.SRGBColorSpace
const concrete = new T.MeshStandardNodeMaterial({ map: colour, normalMap: relief, vertexColors: true })
concrete.name = 'Didlaukio 27 • large panels, repairs and fittings'
concrete.shadowSide = T.DoubleSide
concrete.roughnessNode = texture(relief, uv()).a
const glass = new T.MeshStandardNodeMaterial({
  transparent: true,
  opacity: 0.39,
  depthWrite: false,
  vertexColors: true,
  roughness: 0.31,
  envMapIntensity: 0.42,
  side: T.DoubleSide,
})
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
