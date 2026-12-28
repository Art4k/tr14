import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { canvas, rng } from './art.ts'
import { noise } from './road.ts'
import { river } from '../shared/obstacles.ts'

// The bank lanterns and their reflected streaks share a phase in world metres.
export const spacing = 14
export const centre = (river[0] + river[1]) / 2
export const current = N.uniform(0)
export function riverSurface() {
  const random = rng(618)
  const w = 1024,
    h = 512
  const flow = noise(w, h, random)
  const map = canvas(w, h, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    // Keep an open channel, with fragmented shelves of ice along the quieter edges.
    for (let i = 0; i < 870; i++) {
      const side = random() < 0.5 ? -1 : 1,
        u = random() * w
      const v = h * 0.5 + side * h * (0.5 - random() ** 3 * 0.47)
      const reach = Math.abs(v / h - 0.5)
      const size = 2 + random() ** 3 * (5 + reach * 83)
      const bright = 130 + random() * 84
      g.fillStyle = 'rgb(' + bright + ',0,0)'
      g.beginPath()
      for (let j = 0; j < 9; j++) {
        const a = (j * 2 * Math.PI) / 9
        const d = size * (0.43 + 0.75 * random())
        g.lineTo(u + 1.6 * d * Math.cos(a), v + d * Math.sin(a))
      }
      g.closePath()
      g.fill()
      g.strokeStyle = '#fc0000'
      g.lineWidth = 0.9
      g.stroke()
    }
    const pixels = g.getImageData(0, 0, w, h)
    for (let i = 0; i < flow.length; i++) {
      const j = i * 4
      pixels.data[j + 1] = flow[i] * 255
      pixels.data[j + 2] = random() * 255
    }
    g.putImageData(pixels, 0, 0)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.NoColorSpace
  const mat = new T.MeshBasicNodeMaterial({ fog: false })
  const p = N.positionWorld.xz
  const uv = N.vec2(p.x.div(137), p.y.add(centre).div(84).add(0.5))
  const ripples = p.mul(N.vec2(0.033, 0.19))
  const choppy = N.texture(map, ripples.sub(N.vec2(0.013, 0.019).mul(current))).g.sub(0.5)
  const small = N.texture(map, ripples.mul(1.77).sub(N.vec2(0.024, 0).mul(current))).g.sub(0.5)
  const ice = N.texture(map, uv.add(N.texture(map, uv.mul(6)).gb.mul(N.vec2(0.007, 0.009))))
  const ray = N.cameraPosition.sub(N.positionWorld),
    eye = ray.normalize()
  const grazing = eye.y.oneMinus().max(0).pow(3)
  const water = N.vec3(0.011, 0.026, 0.041).mul(
    grazing.mul(1.6).add(0.51).add(choppy).add(small.mul(0.43)),
  )
  // Intersect the reflected view direction with the row of embankment lights.
  const bank = eye.z.greaterThan(0).select(N.float(2 - river[1]), -river[0] - 2)
  const reach = bank.sub(p.y).abs().div(eye.z.abs().max(0.1))
  const hit = p.x.sub(reach.mul(eye.x)).add(choppy.mul(4.2)).add(small.mul(2.9))
  const gap = hit.div(spacing).add(0.5).fract().sub(0.5).abs().mul(spacing)
  const shimmer = gap
    .mul(-1.35)
    .sub(reach.mul(eye.y).sub(7.5).add(small.mul(13)).abs().mul(0.36))
    .exp()
  const streaks = N.vec3(0.94, 0.44, 0.109).mul(shimmer).mul(ice.b.add(0.26))
  const snow = N.vec3(0.125, 0.179, 0.235)
    .mul(ice.r)
    .mul(ice.g.add(0.28).add(ice.b.mul(0.46)))
  const color = N.mix(water.add(streaks), snow, N.smoothstep(0.19, 0.62, ice.r))
  mat.fragmentNode = N.vec4(
    N.mix(
      N.vec3(0.045, 0.067, 0.103),
      color,
      ray
        .dot(ray)
        .mul(-0.022 * 0.022)
        .exp(),
    ),
    1,
  )
  const mesh = new T.Mesh(new T.PlaneGeometry(660, 84), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, -4.3, -centre)
  return mesh
}
