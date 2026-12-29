import * as N from 'three/tsl'
import * as T from 'three/webgpu'
import { groundNormal, layer, traffic } from './groundMaps.ts'
import { rng } from './art.ts'
import { curb } from '../shared/obstacles.ts'

// Seamless multi-octave noise across 16 m road tiles.
export function noise(w: number, h: number, random: () => number) {
  const field = new Float32Array(w * h)
  for (const [nx, ny, weight] of [
    [16, 12, 0.43],
    [47, 30, 0.28],
    [114, 144, 0.18],
    [300, 312, 0.11],
  ]) {
    const sample = Float32Array.from({ length: nx * ny }, random)
    for (let y = 0; y < h; y++) {
      const v = (y / h) * ny,
        a = Math.floor(v),
        b = (a + 1) % ny
      for (let x = 0; x < w; x++) {
        const u = (x / w) * nx,
          i = Math.floor(u),
          j = (i + 1) % nx
        const top = sample[a * nx + i] * (1 - u + i) + sample[a * nx + j] * (u - i)
        const bottom = sample[b * nx + i] * (1 - u + i) + sample[b * nx + j] * (u - i)
        field[y * w + x] += weight * (top * (1 - v + a) + bottom * (v - a))
      }
    }
  }
  return field
}

// Shallow ridge and wheel grooves in the remaining dusting on Classic streets.
// dx is lateral offset from road centerline (-curb .. +curb), s is distance along route in metres.
export function roadSnowProfile(dx: number, s: number) {
  // Flat depot apron (s < 12), ramping organically into packed snow road
  const snowZone = T.MathUtils.smoothstep(s, 6, 18)
  // Gentle natural organic sway of the carved tire ruts along the street
  const swayR = 0.13 * Math.sin(s * 0.055) + 0.06 * Math.cos(s * 0.14 + 0.7)
  const swayL = 0.12 * Math.sin(s * 0.052 + 0.9) - 0.05 * Math.cos(s * 0.13)

  // Wheel paths swept clear of deposited snow in both lanes (realistic European vehicle track gauge)
  const gR1 = Math.exp(-((dx - (0.64 + swayR)) ** 2) / 0.115)
  const gR2 = Math.exp(-((dx - (2.06 + swayR)) ** 2) / 0.135)
  const gL1 = Math.exp(-((dx - (-0.64 + swayL)) ** 2) / 0.115)
  const gL2 = Math.exp(-((dx - (-2.06 + swayL)) ** 2) / 0.135)
  const groove = Math.min(1, Math.max(gR1, gR2, gL1, gL2) * 1.18)

  // Lumpy packed winter snow undulations (multi-octave FBM so packed snow is NEVER flat!)
  const fbm =
    0.5 +
    0.26 * Math.sin(dx * 2.1 + s * 0.42) * Math.cos(dx * 1.3 - s * 0.29) +
    0.16 * Math.sin(dx * 4.4 - s * 0.95 + 1.1) +
    0.1 * Math.cos(dx * 7.8 + s * 1.85)

  // Raised center snow spine & between-wheel packed snow berms, dipping gently at the gutter so the
  // full 16-20 cm vertical concrete curb face (and broken chunks/joints) remain crisply visible!
  const centerCrown = Math.exp(-(dx * dx) / 0.34) * 0.048
  const midBerm = Math.exp(-((Math.abs(dx) - 1.35) ** 2) / 0.22) * 0.036
  const gutterShoulder = Math.exp(-((Math.abs(dx) - 2.68) ** 2) / 0.14) * 0.032
  const curbDrop = T.MathUtils.smoothstep(Math.abs(dx), curb - 0.36, curb)
  // Slight pushed-up slush/snow lips right on the edges of the deep tire grooves!
  const rutShoulder = Math.max(0, groove * (1 - groove) * 4.0) * 0.026

  const snowDepth =
    (0.052 + centerCrown + midBerm + gutterShoulder + 0.048 * fbm + rutShoulder) *
    (1 - groove * 0.9) *
    (1 - curbDrop * 0.72)
  const y = 0.008 + 0.32 * snowDepth * snowZone
  const snowCover = T.MathUtils.clamp(
    (1 - groove * 1.12) * snowZone + (fbm - 0.5) * 0.24 * snowZone - curbDrop * 0.35,
    0,
    1,
  )
  return { y, groove: groove * snowZone, snowCover, fbm }
}

// Traffic is mapped in lane coordinates. Aggregate, powder and the
// irregular edges of the salt stains stay anchored to the survey in metres.
export function road() {
  const grit = new T.DataTexture(new Uint8Array(512 * 512 * 4), 512, 512)
  const field = noise(512, 512, rng(423))
  const pixels = grit.image.data as Uint8Array
  for (let i = 0; i < field.length; i++) {
    pixels[i * 4] = Math.round(field[i] * 255)
    pixels[i * 4 + 1] = Math.round(field[(i + 91317) % field.length] * 255)
    pixels[i * 4 + 3] = 255
  }
  grit.wrapS = grit.wrapT = T.RepeatWrapping
  grit.minFilter = T.LinearMipmapLinearFilter
  grit.magFilter = T.LinearFilter
  grit.generateMipmaps = true
  grit.needsUpdate = true

  const mat = new T.MeshStandardNodeMaterial({ vertexColors: true, metalness: 0, envMapIntensity: 0.6 })
  const p = N.positionGeometry.xz
  const roadbed = layer('asphalt', p.mul(0.42))
  const powder = layer('snow', p.mul(0.32))
  const broad = N.texture(grit, p.mul(0.034))
  const dust = N.texture(grit, p.mul(0.28))
  const edge = N.Fn((builder) =>
    builder.geometry?.hasAttribute('shoulder') ? N.attribute('shoulder', 'vec4') : N.vec4(10),
  )()
  mat.maskNode = edge.x.greaterThanEqual(0)
  const gutter = N.smoothstep(0.04, 0.84, edge.x.add(dust.r.sub(0.5).mul(0.56))).oneMinus()
  const junction = N.smoothstep(0.25, 2.1, edge.y.add(broad.g.sub(0.5).mul(0.8))).oneMinus()

  function passage(uv: T.Node<'vec2'>) {
    // One UV unit covers two lanes and 16 m. A 24 m contact sequence
    // shifts between adjacent lanes. Disturb it slowly to break repetition.
    const u = uv.x.mul(2)
    // Change phase across the strip between lanes. A floor here
    // produces a large implicit texture derivative and a dotted mip seam.
    const phase = N.smoothstep(-0.2, 0.2, N.sin(u.mul(Math.PI)))
    const v = uv.y.mul(16 / 24).add(phase.mul(0.411))
    const offset = N.sin(uv.y.mul(2.91)).mul(0.032).add(broad.r.sub(0.5).mul(0.07))
    const traces = N.texture(traffic, N.vec2(u.add(offset), v))
    const streak = N.texture(grit, N.vec2(u.mul(2.6), uv.y.mul(0.34))).r
    return N.vec4(traces.rgb, streak)
  }
  const along = passage(N.uv())
  const cross = passage(edge.zw)
  const swept = N.max(along.r, cross.r.mul(junction))
  const blocks = N.max(along.b, cross.b.mul(junction))
  const saltEdge = N.max(along.g, cross.g.mul(junction))
  const streak = N.mix(along.a, N.min(along.a, cross.a), junction)

  // Thin, broken powder between wheels. Dried brine settles in the
  // aggregate, leaving pale wavy rims alongside swept tracks.
  const aggregate = roadbed.color.g
  // Road crowns and parking entrances dry unevenly. Vary coverage
  // across the street as well as along the swept lanes.
  const powderBreak = N.texture(grit, p.mul(0.85)).g
  const gaps = broad.r
    .sub(0.5)
    .mul(0.9)
    .add(dust.g.sub(0.5).mul(0.73))
    .add(streak.sub(0.5).mul(0.33))
    .add(powderBreak.sub(0.5).mul(0.41))
  const sweptSnow = gaps
    .add(swept.oneMinus().mul(0.41))
    .sub(blocks.mul(0.14))
    .sub(junction.mul(0.26))
    .add(gutter.mul(0.2).mul(junction.oneMinus()))
  const snow = N.smoothstep(0.27, 0.77, sweptSnow)
  const residue = N.smoothstep(
    0.27,
    0.71,
    streak.mul(0.54).add(dust.r.mul(0.54)).sub(aggregate.mul(0.58)),
  )
  const tide = N.smoothstep(0.005, 0.09, dust.r.add(aggregate.mul(0.4)).sub(0.49).abs()).oneMinus()
  const salt = residue.mul(
    saltEdge.mul(0.52).add(swept.oneMinus().mul(0.12)).add(tide.mul(0.11)).add(0.1),
  )
  const base = roadbed.color
    .sub(0.2)
    .mul(0.83)
    .add(0.096)
    .max(0.026)
    .mul(N.vec3(0.93, 0.95, 1))
    .mul(broad.g.mul(0.69).add(0.64))
  const dry = N.mix(base, N.vec3(0.45, 0.45, 0.43), salt)
  const trail = blocks.mul(streak.mul(0.5).add(0.4)).add(swept.mul(0.16))
  const exposed = dry.mul(trail.mul(-0.52).add(1))
  const crust = powder.color.mul(N.vec3(0.64, 0.67, 0.71)).mul(dust.r.mul(0.4).add(0.66))
  const lane = N.mix(exposed, crust, snow.mul(0.76))
  // Where no raised kerb covers the join, match the gritty roadbed
  // in the terrain pass. Turning traffic sweeps through the junction.
  const margin = N.smoothstep(0.02, 0.54, edge.x.add(dust.g.sub(0.5).mul(0.36)))
    .oneMinus()
    .mul(junction.oneMinus())
  mat.colorNode = N.mix(lane, roadbed.color.mul(0.27).add(0.014), margin)
  const detail = N.mix(roadbed.detail, powder.detail, snow.mul(margin.oneMinus()))
  mat.normalNode = groundNormal(detail, 0.64)
  // Matte even at grazing angles, above the screen-space reflection cutoff.
  mat.roughnessNode = detail.a.add(salt.mul(0.08)).clamp(0.8, 0.98)
  return mat
}
