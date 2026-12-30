// Run from the repository root. See ASSET_LICENSES.md for Concrete032.
// No pixels from the reference photographs are shipped with the game.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const root = 'public/assets/didlaukio27'
mkdirSync(root, { recursive: true })
mkdirSync('.tools/d27', { recursive: true })
const zip = '.tools/d27/Concrete032.zip'
if (!existsSync(zip))
  execFileSync('curl', [
    '--fail',
    '--location',
    '--retry',
    '3',
    '--output',
    zip,
    'https://ambientcg.com/get?file=Concrete032_2K-JPG.zip',
  ])
if (
  createHash('sha256').update(readFileSync(zip)).digest('hex') !==
  'beec292ab3eecd7664ddd3c73ba16590ce0babe9dfbc5f8c0a7e23d3a17df8e4'
)
  throw Error('Review changed Concrete032 archive before baking')
const size = 2048
async function channel(name, mono) {
  const file = execFileSync('unzip', ['-p', zip, 'Concrete032_2K-JPG_' + name + '.jpg'], {
    maxBuffer: 24 << 20,
  })
  const source = sharp(file)
  return (mono ? source.greyscale() : source).raw().toBuffer()
}
const [diffuse, normal, rough, displacement] = await Promise.all([
  channel('Color', true),
  channel('NormalGL', false),
  channel('Roughness', true),
  channel('Displacement', true),
])
const rgb = Buffer.alloc(size * size * 3),
  detail = Buffer.alloc(size * size * 4)
const relief = new Float32Array(size * size)
const sat = (x) => Math.min(1, Math.max(0, x))
const byte = (x) => Math.round(sat(x / 255) * 255)
const grain = (x, y) => {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)
  n = Math.imul(n ^ (n >>> 16), 2246822507)
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296
}
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j
  return (
    ((1 - u) * grain(i, j) + u * grain(i + 1, j)) * (1 - v) +
    ((1 - u) * grain(i, j + 1) + u * grain(i + 1, j + 1)) * v
  )
}
// The colour of each painted surface is modulated in linear light by the
// mesh tints. Leave a small guard region for oblique and mipmapped sampling.
const paint = [
  [194, 185, 170],
  [189, 183, 170],
  [197, 190, 173],
  [193, 184, 170],
  [158, 85, 58],
  [149, 75, 49],
  [168, 95, 67],
  [120, 49, 32],
  [222, 220, 211],
  [193, 184, 161],
  [142, 136, 116],
  [119, 116, 105],
  [108, 67, 41],
  [37, 62, 86],
  [113, 108, 97],
  [114, 133, 135],
]
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    const k = y * size + x,
      tile = (x >> 9) + 4 * (y >> 9)
    const u = sat(((x % 512) - 8) / 496),
      v = sat(((y % 512) - 8) / 496)
    const edge = Math.min(u, v, 1 - u, 1 - v)
    const [r, g, b] = paint[tile]
    let h = 0,
      roughness = 212,
      strength = 0.46
    const cloud = noise(x / 34, y / 31) - 0.5
    const stone = diffuse[k] - 77,
      pit = (176 - displacement[k]) / 160
    const grit = grain(x, y) - 0.5
    const stain = noise(x / 4, y / 90) * 0.45 + noise(x / 30, y / 210) * 0.55
    let tone = stone * 1.32 + cloud * 13 + grit * 10
    let rust = 0,
      moss = 0
    if (tile < 4 || tile === 7) {
      // Caulk, dark expansion gaps and bleed below the top edge of each precast panel.
      const joint = sat((0.006 - edge) * 410),
        reveal = sat((0.014 - edge) * 165)
      h -= reveal * 3.4
      tone -= reveal * 29 + ((1 - v) ** 8 + Math.exp(-v * 15)) * (stain * 53)
      tone += (tile === 7 ? 111 : -15) * joint
      const trickle = sat((stain + pit * 0.2 - 0.44) * 2.6)
      tone -= trickle * (20 + 12 * cloud) * sat((0.46 - v) * 4)
    } else if (tile < 7) {
      // Irregular flaking paint exposing the aggregate on the balcony lip.
      const worn = sat(
        (pit + 0.38 * cloud + sat((0.21 - Math.min(v, 1 - v)) * 7) * 0.24 + grit * 0.16 - 0.414) * 11,
      )
      h -= worn * 2.7
      tone += worn * 88 - (stain - 0.4) * 34 - sat((v - 0.89) * 12) * 30
      rust = worn * -48
      roughness = 188 + 24 * worn
    } else if (tile <= 11) {
      const damp = sat(1.7 * pit + stain + 0.65 * cloud - 0.7 + (tile === 10 ? 0.34 : 0))
      moss = tile === 10 ? damp : tile === 9 ? damp * sat(2 * v - 0.3) * 0.8 : 0
      tone += tile === 8 ? -stone * 0.55 : stone * 0.66
      tone -= damp * 27 + moss * 42
      if (tile === 11 || tile === 9) {
        tone -= v * v * 42
        const seam = sat((0.004 - Math.min(u, 1 - u, Math.abs(v - 0.5))) * 480)
        tone -= seam * 52
        h -= seam * 3
        if (tile === 9) {
          // Water tracks from the leaking pipe. Hairline fractures follow
          // the joint for a short distance, then break diagonally across it.
          const drip = sat(1.2 - 10 * Math.abs(u - 0.768 + 0.023 * cloud) + 0.4 * grit)
          const algae = drip * sat(2.4 * v - 0.22 + cloud + 1.5 * pit)
          tone -= algae * 75
          moss += 0.9 * algae
          const crack = Math.abs(u - 0.825 + v * 0.32 - 0.064 * cloud - 0.012 * noise(x / 6, y / 5))
          const breach = sat((0.005 - crack) * 350) * sat((v - 0.18) * 5) * sat((0.72 - v) * 8)
          h -= 3 * breach
          tone -= 72 * breach
        }
      }
    } else if (tile === 12) {
      // Vertical timber boards, darker below the lintel and bleached by splashback.
      const s = u * 14,
        groove = sat((0.052 - Math.abs(s - Math.round(s))) * 28)
      const grainU = x + 3 * noise(x / 27, y / 140)
      const weather = sat((v - 0.43 + cloud * 0.26 + grit * 0.13) * 2)
      tone =
        34 * (grain(Math.floor(s), 41) - 0.5) +
        22 * (noise(grainU / 2, y / 126) - 0.5) +
        stone * 0.73 +
        grit * 12
      tone += weather * 54 - 62 * groove - 54 * (1 - v) ** 3 - 25 * sat(1 - 11 * edge)
      rust = 12 - weather * 24
      h = -groove * 3 + weather * grit
      roughness = 158 + weather * 55
      strength = 0.12
    } else if (tile === 13 || tile === 14) {
      roughness = 136 + stain * 35
      const oxide = sat((pit + grit * 0.12 + sat(0.13 - edge) * 3 - 0.36) * 9)
      rust = oxide * 52
      tone = stone * 0.83 + 16 * cloud + grit * 9 - oxide * 11
      strength = 0.18
    } else {
      const gap = (t) => Math.abs(t - Math.round(t))
      const joint = sat((0.055 - Math.min(gap(u * 9), gap(v * 5))) * 28)
      h = -3 * joint + Math.cos(u * 162) * 0.34
      tone =
        12 * Math.sin(u * 162) +
        stone * 0.53 +
        grain(Math.floor(u * 9), Math.floor(v * 5)) * 34 -
        55 * joint
      roughness = 91 + 100 * joint
      strength = 0.12
    }
    rgb[k * 3] = byte(r + tone + rust - 14 * moss)
    rgb[k * 3 + 1] = byte(g + tone + 10 * moss)
    rgb[k * 3 + 2] = byte(b + tone - rust * 0.5 - 24 * moss)
    relief[k] = h
    detail[4 * k] = byte(128 + (normal[k * 3] - 128) * strength)
    detail[4 * k + 1] = byte(128 + (normal[k * 3 + 1] - 128) * strength)
    detail[4 * k + 3] = byte(4 * Math.round((roughness + (rough[k] - 176) * 0.39) / 4))
  }
// Combine the local height gradients with the OpenGL tangent-space normal.
for (let k = 0; k < relief.length; k++) {
  const dx = detail[4 * k] - 128 + (relief[k - 1] - relief[k + 1] || 0) * 19
  const dy = detail[4 * k + 1] - 128 + (relief[k + size] - relief[k - size] || 0) * 19
  const gain = 127 / Math.hypot(dx, dy, 127)
  detail[4 * k] = byte(128 + dx * gain)
  detail[4 * k + 1] = byte(128 + dy * gain)
  detail[4 * k + 2] = byte(128 + 127 * gain)
}
for (const [name, data, channels] of [
  ['colour', rgb, 3],
  ['normal-roughness', detail, 4],
]) {
  await sharp(data, { raw: { width: size, height: size, channels } })
    .webp({ quality: 91, smartSubsample: true, effort: 5 })
    .toFile(root + '/' + name + '.webp')
}
