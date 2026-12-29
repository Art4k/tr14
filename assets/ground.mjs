// Repack the CC0 ambientCG sources listed in ASSET_LICENSES.md.
// Run from the project root with node assets/ground.mjs. Only the WebP
// files are served. The JPG sources stay in the local build cache.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const cache = '.tools/ground'
const output = 'public/assets/ground'
mkdirSync(cache, { recursive: true })
mkdirSync(output, { recursive: true })
const hashes = {
  Asphalt004: 'eccbe055788146ee9d3d23cbdc9b08ad5c8d01425b48100b62162f791e57759a',
  Footsteps001: '9c14d0fd8ac3c855a0330a68a2e4518c90eb0a12c38e0eb1f66a2abb080a3d35',
  PavingStones036: '4890692b3c365830c7f9c718b16a0e18931dfd6ae2ac33a1a84ea65653457e2e',
  Snow001: '874329cdfdafb7465a5f670808fd422bd95445e5487defc6f44079542a1cb108',
}
const size = 2048
async function scan(name) {
  const zip = `${cache}/${name}.zip`,
    stem = name + '_2K-JPG'
  if (!existsSync(zip))
    execFileSync('curl', [
      '--fail',
      '--location',
      '--retry',
      '3',
      '--output',
      zip,
      'https://ambientcg.com/get?file=' + stem + '.zip',
    ])
  if (createHash('sha256').update(readFileSync(zip)).digest('hex') !== hashes[name])
    throw new Error('Review changed ambientCG source before repacking ' + name)
  async function map(suffix) {
    const file = execFileSync('unzip', ['-p', zip, stem + '_' + suffix + '.jpg'], {
      maxBuffer: 24 << 20,
    })
    const { info, data } = await sharp(file)
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })
    if (
      info.width !== size ||
      info.height !== (name === 'Footsteps001' ? 512 : size) ||
      info.channels !== 3
    )
      throw new Error('Unexpected image dimensions ' + name + ' ' + suffix)
    return data
  }
  return Promise.all(
    ['Color', 'NormalGL', 'Displacement', ...(name === 'Footsteps001' ? [] : ['Roughness'])].map(map),
  )
}

// These materials are close to neutral. Store the base luminance in green
// for WebP detail, tangent X/Y in red/blue and a dry roughness in alpha.
// The shader reconstructs positive Z and grades the material in linear RGB.
const byte = (v) => Math.min(255, Math.max(0, Math.round(v)))
const rough = (v) => byte(4 * Math.round(v / 4))
async function write(name, data) {
  await sharp(data, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 94, smartSubsample: true, effort: 5 })
    .toFile(`${output}/${name}.webp`)
}
async function tile(name, id, shine, strength) {
  const [color, normal, height, matte] = await scan(id)
  const data = Buffer.alloc(size * size * 4)
  for (let p = 0, k = 0; p < data.length; p += 4, k += 3) {
    const gray = color[k] * 0.26 + color[k + 1] * 0.61 + color[k + 2] * 0.13
    // Keep fine aggregate and dark recessed joints without the green moss
    // hue from the summer scan. The chip relief stays in register with it.
    const recess = Math.max(0, 124 - height[k])
    const value =
      name === 'paving' ? gray - 0.44 * recess : name === 'asphalt' ? gray - 0.11 * recess : gray
    data[p] = byte(128 + (normal[k] - 128) * strength)
    data[p + 1] = byte(value)
    data[p + 2] = byte(128 + (normal[k + 1] - 128) * strength)
    data[p + 3] = rough(Math.max(198, Math.min(251, shine + (matte[k] - 144) * 0.27)))
  }
  await write(name, data)
}
await tile('snow', 'Snow001', 236, 0.84)
await tile('paving', 'PavingStones036', 217, 0.94)
await tile('asphalt', 'Asphalt004', 227, 0.66)

// Footsteps001 is a 4:1 strip of four different sole impressions.
// Lay out overlapping walks in a 4.8 m periodic tile. Wrap each rotated
// stamp (including its normals) across the edges so there is no square seam.
const [color, normal, height] = await scan('Footsteps001')
const steps = Buffer.alloc(size * size * 4)
for (let i = 0; i < steps.length; i += 4) steps.set([128, 255, 128, 236], i)
let seed = 573
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
function imprint(cx, cy, angle, scale, index, pressure) {
  const co = Math.cos(angle),
    si = Math.sin(angle)
  const r = Math.ceil(366 * scale)
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const u = Math.round(256 + (co * x + si * y) / scale),
        v = Math.round(256 + (co * y - si * x) / scale)
      if (u < 0 || u >= 512 || v < 0 || v >= 512) continue
      const k = 3 * (v * size + u + 512 * index)
      const depth = (255 - height[k]) / 255
      if (depth < 0.028) continue
      const dst = 4 * (((cy + y + size) % size) * size + ((cx + x + size) % size))
      const darkness = pressure * (0.66 * depth + (235 - color[k]) / 185)
      const light = byte(255 * (1 - darkness))
      if (light >= steps[dst + 1]) continue
      const nx = normal[k] - 128,
        ny = normal[k + 1] - 128
      steps[dst] = byte(128 + pressure * (nx * co + ny * si))
      steps[dst + 1] = light
      steps[dst + 2] = byte(128 + pressure * (ny * co - nx * si))
      steps[dst + 3] = rough(236 - depth * pressure * 35)
    }
}
for (const [x, z, angle, count, pressure] of [
  [0.46, 0, 1.56, 8, 1],
  [0.59, 0, 4.78, 9, 0.86],
  [0.22, 0, 1.35, 8, 0.78],
  [0.85, 0, 4.87, 8, 0.7],
  [0, 0.12, 0.08, 8, 0.74],
  [0, 0.42, 3.35, 9, 0.92],
  [0, 0.69, 0.2, 8, 0.8],
  [0, 0.88, 2.95, 8, 0.73],
  [0.33, 0.55, 0.78, 11, 0.82],
  [0.68, 0.27, 2.35, 11, 0.88],
]) {
  const stride = size / (count * Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))))
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1
    const t = (i + random() * 0.16) * stride
    const off = side * (31 + random() * 26) + 24 * Math.cos(i)
    const cx = Math.round(x * size + Math.cos(angle) * t - Math.sin(angle) * off)
    const cy = Math.round(z * size + Math.sin(angle) * t + Math.cos(angle) * off)
    imprint(
      (cx + size * 2) % size,
      (cy + size * 2) % size,
      angle + side * 0.12 + (random() - 0.5) * 0.24,
      0.39 + random() * 0.11,
      i % 4,
      pressure * (0.65 + 0.35 * random()),
    )
  }
}
await write('footsteps', steps)

// One 3.2 × 24 metre lane. Red measures swept snow, green is the salt
// left by drying brine and blue records the most recent tread blocks.
// Integer periods in the travel direction keep all three fields tileable.
async function traffic() {
  const width = 768,
    height = 4096,
    pixels = Buffer.alloc(width * height * 3)
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
  const edge = (x, a, b) => smooth((x - a) / (b - a))
  const cycle = (x) => Math.abs(x - Math.round(x))
  const tau = Math.PI * 2
  for (let y = 0; y < height; y++) {
    const t = y / height,
      angle = t * tau
    const sway = Math.sin(angle) * 0.061 + Math.sin(3 * angle) * 0.036
    // Different gauges for a saloon, a heavy rear twin, and an older
    // wandering car path. Stagger block spacing and wear independently.
    const trails = []
    for (const side of [-1, 1]) {
      const car = sway + side * 0.731
      const truck = side * 0.931 + 0.086 * Math.cos(2 * angle + 0.6)
      const older = side * 0.76 + 0.215 * Math.cos(angle + 1.6) + 0.065 * Math.sin(angle * 5)
      trails.push(
        [truck + side * 0.123, 0.102, 0.79, 1, 218],
        [truck - side * 0.123, 0.104, 0.87, 1, 218],
        [older, 0.103, 0.63 + 0.15 * Math.sin(2 * angle), 2, 301],
        [car, 0.113, 1, 0, 350],
      )
    }
    for (let x = 0; x < width; x++) {
      const dx = (x / width - 0.5) * 3.2
      let wear = 0,
        salt = 0,
        tread = 0
      for (const [at, radius, load, pattern, count] of trails) {
        const d = dx - at,
          u = d / radius,
          a = Math.abs(u)
        if (a > 4.5) continue
        const pass = load * edge(a, 3.8, 0.66)
        wear = Math.max(wear, pass)
        salt = Math.max(
          salt,
          load *
            edge(a, 0.86, 1.19) *
            edge(a, 3.1, 1.12) *
            (0.55 + 0.45 * Math.cos(23 * a + Math.sin(angle * 7))),
        )
        if (a > 1) continue
        const rib =
          pattern === 0
            ? cycle(t * count - 0.88 * a)
            : pattern === 1
              ? cycle(t * count + Math.floor(u * 2) * 0.47 + u * 0.31)
              : cycle(t * count + u * 0.39)
        const grooves = cycle(u * (pattern === 1 ? 2 : 2.6))
        const block = edge(rib, 0.1, 0.22) * edge(grooves, 0.048, 0.12) * edge(a, 1, 0.88)
        tread = Math.max(tread, load * block)
      }
      const p = 3 * (y * width + x)
      pixels[p] = byte(255 * wear)
      pixels[p + 1] = byte(255 * salt)
      pixels[p + 2] = byte(255 * tread)
    }
  }
  await sharp(pixels, { raw: { width, height, channels: 3 } })
    .webp({ quality: 96, smartSubsample: true })
    .toFile(output + '/traffic.webp')
}
await traffic()
