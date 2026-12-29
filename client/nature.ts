import { atmosphere } from './atmosphere.ts'
import { turbulence } from './haze.ts'
import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { canvas, fade, rng } from './art.ts'
import { noise } from './road.ts'
export function buildNormalFromHeight(field: Float32Array, w: number, h: number, strength: number) {
  const buf = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w
    const y0 = y * w
    const yp = ((y + 1) % h) * w
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w
      const xp = (x + 1) % w
      const dx = (field[y0 + xp] - field[y0 + xm]) * strength
      const dy = (field[yp + x] - field[ym + x]) * strength
      const inv = 1 / Math.hypot(dx, dy, 1)
      const i = (y0 + x) * 4
      buf[i] = Math.max(0, Math.min(255, (-dx * inv * 0.5 + 0.5) * 255))
      buf[i + 1] = Math.max(0, Math.min(255, (dy * inv * 0.5 + 0.5) * 255))
      buf[i + 2] = Math.max(0, Math.min(255, (inv * 0.5 + 0.5) * 255))
      buf[i + 3] = 255
    }
  }
  const tex = new T.DataTexture(buf, w, h)
  tex.flipY = true // Match the albedo canvas and its upward UV axis.
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

export function buildGrayTexture(field: Float32Array, w: number, h: number) {
  const buf = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(field[i] * 255)))
    buf[i * 4] = v
    buf[i * 4 + 1] = v
    buf[i * 4 + 2] = v
    buf[i * 4 + 3] = 255
  }
  const tex = new T.DataTexture(buf, w, h)
  tex.flipY = true // Match the albedo canvas and its upward UV axis.
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

// Shared weathered Soviet concrete material (1024x1024 full PBR for depot walls, retaining walls, bridge piers, plinths).
// Features formwork seams, tie-rod dimples, pebble aggregate pitting, spalled edges, damp mossy splashback & runoff stains.
const wcSize = 1024
const wcNoise = noise(wcSize, wcSize, rng(613))
const wcHeight = new Float32Array(wcSize * wcSize)
const wcRough = new Float32Array(wcSize * wcSize)
const wcMap = canvas(wcSize, wcSize, (g) => {
  const r = rng(617)
  const img = g.createImageData(wcSize, wcSize)
  for (let y = 0; y < wcSize; y++) {
    const py = y % 512
    const baseMoss = T.MathUtils.smoothstep(y / wcSize, 0.78, 1.0)
    for (let x = 0; x < wcSize; x++) {
      const px = x % 512
      const i = y * wcSize + x
      const n = wcNoise[i] - 0.5
      const grit = (r() - 0.5) * 18
      let lum = 112 + n * 42 + grit
      let hVal = 0.58 + n * 0.28 + grit * 0.006
      let rVal = 0.87 + n * 0.07 + (r() - 0.5) * 0.04
      // Recessed precast formwork panel seam groove & spalled chamfer
      const edge = Math.min(px, 511 - px, py, 511 - py)
      if (edge < 5) {
        lum -= 46
        hVal = 0.12
        rVal = 0.95
      } else if (edge < 12) {
        lum += 12
        hVal = 0.68
      }
      // Fine pebble aggregate pitting
      if (r() < 0.022) {
        lum -= 22
        hVal -= 0.18
      }
      wcHeight[i] = Math.max(0, Math.min(1, hVal))
      wcRough[i] = Math.max(0.85, Math.min(0.95, rVal))
      const mr = (lum + 2) * (1 - baseMoss * 0.22) + 48 * baseMoss * 0.22
      const mg = lum * (1 - baseMoss * 0.16) + 56 * baseMoss * 0.16
      const mb = (lum - 4) * (1 - baseMoss * 0.28) + 42 * baseMoss * 0.28
      img.data.set(
        [
          Math.max(0, Math.min(255, mr)),
          Math.max(0, Math.min(255, mg)),
          Math.max(0, Math.min(255, mb)),
          255,
        ],
        i * 4,
      )
    }
  }
  g.putImageData(img, 0, 0)
  // Formwork tie-rod dimples
  for (const ty of [96, 416, 608, 928])
    for (const tx of [96, 416, 608, 928]) {
      g.fillStyle = 'rgba(28,28,30,0.72)'
      g.beginPath()
      g.arc(tx, ty, 6, 0, Math.PI * 2)
      g.fill()
      for (let dy = -6; dy <= 6; dy++)
        for (let dx = -6; dx <= 6; dx++)
          if (dx * dx + dy * dy <= 36) wcHeight[(ty + dy) * wcSize + (tx + dx)] = 0.14
    }
  // Dark water-runoff staining beneath horizontal seams & spalled edges (2 fixed fillStyle passes, 0 gradients)
  const streaks = Array.from({ length: 260 }, () => ({
    x: r() * wcSize,
    y: r() < 0.5 ? 0 : 512,
    len: 60 + r() * 260,
    w: 2 + r() * 9,
  }))
  g.fillStyle = 'rgba(22,20,18,0.28)'
  for (const s of streaks) g.fillRect(s.x, s.y, s.w, s.len * 0.45)
  g.fillStyle = 'rgba(22,20,18,0.12)'
  for (const s of streaks) g.fillRect(s.x, s.y + s.len * 0.42, s.w, s.len * 0.58)
})
wcMap.wrapS = wcMap.wrapT = T.RepeatWrapping
wcMap.anisotropy = 8
const wcNormal = buildNormalFromHeight(wcHeight, wcSize, wcSize, 4.4)
const wcRoughTex = buildGrayTexture(wcRough, wcSize, wcSize)

export const weatheredConcreteMat = new T.MeshStandardMaterial({
  map: wcMap,
  normalMap: wcNormal,
  normalScale: new T.Vector2(1.4, 1.4),
  roughnessMap: wcRoughTex,
  roughness: 1.0,
  metalness: 0.0,
  envMapIntensity: 0.65,
})

// Realistic procedural volumetric Baltic winter night skybox:
// - Deep desaturated navy-charcoal zenith (#070b14) blending seamlessly into #0b101b exponential mist
// - Two parallax-drifting 3D-perspective-projected dark overcast cloud decks
// - Subtle cold moonlight (#3a5075) & restrained Vilnius sodium urban skyglow on low cloud bellies
export function sky() {
  const uniforms = {
    uTime: N.uniform(0),
    uStorm: N.uniform(0.38),
    uFogColor: N.uniform(new T.Color(0x0b101b)),
    uMoonDir: N.uniform(atmosphere().source),
  }
  const { uTime: time, uStorm: storm, uFogColor: fog, uMoonDir: moon } = uniforms
  const mat = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false })
  // Ignore camera translation and pin the sphere just inside the far plane.
  const clip = N.cameraProjectionMatrix.mul(N.cameraViewMatrix.mul(N.vec4(N.positionGeometry, 0)))
  mat.vertexNode = N.vec4(clip.xy, clip.w.mul(0.999995), clip.w)
  const d = N.positionGeometry.normalize(),
    elevation = d.y.max(0)
  const field = (at: T.Node<'vec2'>) => N.texture(turbulence, at).r
  const patch = d.xz.div(elevation.add(0.22))
  const drift = N.vec2(0.011, 0.006).mul(time).mul(storm.mul(0.45).add(1))
  const high = field(patch.mul(0.51).add(drift.mul(0.47)))
  const low = patch.mul(N.vec2(0.44, 0.67)).add(drift).add(high.mul(0.22))
  const raw = N.mix(field(low), field(low.mul(2.65).sub(drift)), 0.18)
  const cover = N.smoothstep(0.28, 0.76, raw.add(storm.mul(0.08)))
  const shade = raw
    .sub(field(low.add(moon.xz.mul(0.14))))
    .mul(2.8)
    .add(0.45)
    .saturate()
  const alignment = d.dot(moon).max(0)
  const transmission = cover.mul(2.6).add(high.mul(0.75)).add(storm.mul(0.55)).negate().exp()
  const halo = alignment
    .pow(4.5)
    .mul(0.012)
    .add(N.smoothstep(0.9945, 0.9994, alignment).mul(0.1))
    .mul(transmission)
  const silver = alignment.pow(14).mul(0.028).mul(shade).mul(cover.oneMinus())
  const moonlight = N.vec3(0.24, 0.36, 0.56).mul(halo.add(silver))
  // Light from the district reflects off the underside of the storm front.
  const sodium = N.vec3(0.026, 0.014, 0.006)
    .mul(elevation.mul(-3.1).exp().mul(0.66).add(0.34))
    .mul(d.z.mul(-0.28).add(0.72))
    .mul(cover)
    .mul(storm.mul(0.28).add(0.88))
  const clouds = N.mix(N.vec3(0.0095, 0.0145, 0.0255), N.vec3(0.0028, 0.0044, 0.0086), cover).mul(
    shade.mul(0.26).add(0.86),
  )
  const sky = clouds
    .add(sodium)
    .add(moonlight)
    .add(fog.rgb.mul(cover.mul(0.49).add(0.23)).mul(elevation.mul(-0.72).add(1)))
  const horizon = fog.rgb.mul(N.smoothstep(0, 0.32, d.y.negate()).mul(-0.55).add(1))
  const atmosphereLight = N.texture(atmosphere().map, N.equirectUV(d)).rgb
  const cloudLight = atmosphereLight
    .mul(0.39)
    .add(N.vec3(0.23, 0.265, 0.31).mul(shade.mul(0.6).add(0.52)))
  const overcast = cover.mul(0.67).add(storm.mul(0.31)).saturate()
  const scattered = atmosphere().night
    ? sky.add(atmosphereLight.mul(transmission))
    : N.mix(atmosphereLight, cloudLight, overcast).mul(
        T.MathUtils.smoothstep(atmosphere().elevation, -8, 6) * 1.99 + 0.21,
      )
  const natural = N.mix(scattered, horizon, elevation.mul(storm.mul(-3).sub(7.2)).exp())
  mat.outputNode = N.vec4(natural, 1)

  const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 28), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 999
  mesh.userData.skyUniforms = uniforms
  return mesh
}

// Soft elliptical contact shade grounding objects cleanly without boxy outlines.
export const flat = new T.PlaneGeometry().rotateX(-Math.PI / 2)
export const shade = new T.MeshBasicMaterial({
  color: 0x050912,
  transparent: true,
  opacity: 0.44,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -8,
  map: canvas(128, 128, (g) => {
    const img = g.createImageData(128, 128)
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const dx = (x - 63.5) / 63.5,
          dy = (y - 63.5) / 63.5
        const r = Math.hypot(dx, dy)
        const a = Math.pow(Math.max(0, 1 - T.MathUtils.smoothstep(r, 0.35, 1.0)), 1.6)
        img.data.set([255, 255, 255, Math.round(255 * a)], (y * 128 + x) * 4)
      }
    g.putImageData(img, 0, 0)
  }),
})

// Warm ground light pools for distant streetlamps, apartment entrances, and kiosks.
function light(far: boolean) {
  const mat = new T.MeshBasicNodeMaterial({
    map: fade(),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -12,
  })
  const away = N.positionView.length()
  mat.opacityNode = N.smoothstep(86, 168, away)
    .oneMinus()
    .mul(far ? N.smoothstep(34, 62, away).mul(0.46) : 0.42)
  return mat
}
export const pool = light(true),
  spill = light(false)
