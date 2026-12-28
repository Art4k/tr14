import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { IESLoader } from 'three/addons/loaders/IESLoader.js'
import street from './ies/bega-84659.ies?raw'
import entrance from './ies/bega-50899.ies?raw'
import projector from './ies/bega-50975.ies?raw'

// IESLoader interpolates a 180 x 360 tilt/twist lookup. The catalogue
// includes partial angular ranges. Never extrapolate negative candela
// behind a fixture or past the measured horizontal symmetry plane.
function profile(source: string, halfPlane = false) {
  const map = new IESLoader().parse(source)
  const { width, height, data } = map.image
  if (!data) throw new Error('Empty photometric profile')
  for (let row = 0; row < height; row++) {
    const plane = halfPlane && (row < 90 || row > 270) ? (540 - row) % 360 : row
    for (let i = 0; i < width; i++) {
      const value = T.DataUtils.fromHalfFloat(data[plane * width + i])
      data[row * width + i] =
        i > 90 || !Number.isFinite(value) ? 0 : T.DataUtils.toHalfFloat(Math.max(0, Math.min(1, value)))
    }
  }
  return map
}
export const optics = {
  street: profile(street, true),
  sconce: profile(entrance),
  projector: profile(projector),
}

// Share one sampled binding across all fixtures. The per-profile twist and
// tilt stay independent, including the asymmetric roadway distribution.
const pixels = new Uint16Array(180 * 360 * 4)
for (const [channel, tex] of Object.values(optics).entries()) {
  const data = tex.image.data!
  // The axisymmetric projector comes back as a single 180-texel row.
  for (let i = 0; i < 180 * 360; i++) pixels[4 * i + channel] = data[i % data.length]
}
const atlas = new T.DataTexture(pixels, 180, 360, T.RGBAFormat, T.HalfFloatType)
atlas.wrapT = T.RepeatWrapping
atlas.magFilter = atlas.minFilter = T.LinearFilter
atlas.needsUpdate = true
const distribution = N.texture(atlas)

export class PhotometricLamp extends T.IESSpotLight {
  mainBeam?: T.UniformNode<'float'>
}
class PhotometricNode extends T.IESSpotLightNode {
  getSpotAttenuation(builder: T.NodeBuilder, cosine: T.Node<'float'>) {
    const lamp = this.light as PhotometricLamp
    const xy = (this.getLightCoord(builder) as T.Node<'vec3'>).xy.sub(0.5)
    const twist = N.atan(xy.y, xy.x)
      .div(2 * Math.PI)
      .add(0.5 + 0.5 / 360)
    const tilt = cosine
      .clamp(-1, 1)
      .acos()
      .mul(179 / (180 * Math.PI))
      .add(0.5 / 180)
    const ies = distribution.sample(N.vec2(tilt, twist)).level(N.float(0))
    if (lamp.iesMap === optics.street) return ies.r
    if (lamp.iesMap === optics.sconce) return ies.g
    // Additional dipped-beam shutter with a step on the right, and an
    // unshuttered driving hotspot. Both retain the photometric falloff.
    const x = xy.x.mul(2),
      y = xy.y.mul(2)
    const cutoff = N.smoothstep(-0.035, 0.42, x).mul(0.102).add(0.088)
    const wash = x.pow2().mul(-2.2).sub(y.add(0.12).pow2().mul(5.2)).exp()
    const stripe = x.pow2().mul(-4.4).sub(y.sub(0.039).pow2().mul(34)).exp()
    const dipped = N.mix(wash, stripe, 0.68).mul(
      N.smoothstep(-0.026, 0.026, y.sub(cutoff)).mul(-0.988).add(1),
    )
    const main = x.pow2().mul(-17).sub(y.pow2().mul(62)).exp()
    return ies.b.mul(lamp.mainBeam ? N.mix(dipped, N.mix(wash, main, 0.89), lamp.mainBeam) : dipped)
  }
}
PhotometricLamp.registerNode(PhotometricNode)
