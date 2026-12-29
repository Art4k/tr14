import * as T from 'three/webgpu'
import * as N from 'three/tsl'

// Four 2K scans, one binding. Linear data, not an sRGB image. See
// assets/ground.mjs for the channel layout and contact print bake.
const surfaces = ['snow', 'footsteps', 'paving', 'asphalt'] as const
const size = 2048
const maps = new T.DataArrayTexture(null, size, size, surfaces.length)
export const traffic = new T.Texture()
for (const map of [maps, traffic]) {
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = 8
}

let loading: Promise<void> | undefined
export function loadGround() {
  return (loading ??= load())
}

async function load() {
  const sources = [...surfaces, 'traffic'].map((name) => {
    const image = new Image()
    image.src = '/assets/ground/' + name + '.webp'
    return image
  })
  await Promise.all(sources.map((image) => image.decode()))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  // Copy mode preserves the roughness channel. Source-over would combine
  // it with the previous layer's alpha during the next draw.
  ctx.globalCompositeOperation = 'copy'
  const stride = size * size * 4
  const data = new Uint8Array(surfaces.length * stride)
  for (const [i, name] of surfaces.entries()) {
    const image = sources[i]
    if (image.naturalWidth !== size || image.naturalHeight !== size)
      throw new Error('Invalid surface ' + name)
    ctx.drawImage(image, 0, 0)
    data.set(ctx.getImageData(0, 0, size, size).data, i * stride)
  }
  canvas.width = canvas.height = 0
  maps.image.data = data
  maps.needsUpdate = true
  traffic.image = sources[surfaces.length]
  traffic.needsUpdate = true
}

export function layer(name: (typeof surfaces)[number], uv: T.Node<'vec2'>) {
  const sample = N.texture(maps, uv).depth(N.int(surfaces.indexOf(name)))
  // The green channel is diffuse luminance encoded on an sRGB scale.
  const luminance = sample.g.add(0.055).div(1.055).pow(2.4)
  const detail = N.vec4(sample.r, sample.b, 1, sample.a)
  return { color: N.vec3(luminance), detail }
}

// The texture rows advance along +Z. Positive Y in an OpenGL tangent
// normal points toward the top of the image, i.e. toward -Z here.
export function groundNormal(detail: T.Node<'vec4'>, strength = 1) {
  const xy = detail.xy.mul(2).sub(1)
  const z = N.sqrt(xy.dot(xy).oneMinus().max(0.16))
  const slope = xy.mul(strength).div(z)
  return N.normalViewGeometry
    .add(N.cameraViewMatrix.mul(N.vec4(slope.x, 0, slope.y.negate(), 0)).xyz)
    .normalize()
}
