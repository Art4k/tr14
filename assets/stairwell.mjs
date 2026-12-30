// Bake locally served PBR sheets from CC0 ambientCG sources. See ASSET_LICENSES.md.
// No photography of residents, real intercom codes or private notices is included.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const dest = 'public/assets/didlaukio27',
  cache = '.tools/d27/stairs'
for (const path of [dest, cache]) mkdirSync(path, { recursive: true })
const sources = {
  Plaster007: '75c7d96a8e60c4c5073767508e34e88c73677a3641e40bb8aaa0f1d6674391c0',
  PaintedPlaster017: 'bae0380d82b6ccac8943b4980417cb3c9de5c896218339c108056f1dfb8e886c',
  Wood049: '74ec51bcf5ddfc2e9af6205dc5cbcc90ad51c22117e013ff8b1c7258f8ecbc69',
  Metal036: '298a644a2968fd3701e3cf38eb9dd8231d9184320dfe9d631db833c303cd867e',
  Concrete032: 'beec292ab3eecd7664ddd3c73ba16590ce0babe9dfbc5f8c0a7e23d3a17df8e4',
}
const side = 512,
  pad = 6,
  width = side * 4,
  height = side * 6
async function surface(name) {
  const stone = name === 'Concrete032'
  const id = name + (stone ? '_2K-JPG' : '_1K-JPG'),
    zip = stone ? '.tools/d27/Concrete032.zip' : cache + '/' + name + '.zip'
  if (!existsSync(zip))
    execFileSync('curl', [
      '--fail',
      '--retry',
      '3',
      '-L',
      '-o',
      zip,
      'https://ambientcg.com/get?file=' + id + '.zip',
    ])
  if (createHash('sha256').update(readFileSync(zip)).digest('hex') !== sources[name])
    throw Error('Check source ' + id)
  const read = async (n) => {
    const data = execFileSync('unzip', ['-p', zip, id + '_' + n + '.jpg'], { maxBuffer: 24 << 20 })
    const image = sharp(data).resize(512, 512, { fit: 'fill' })
    return (n === 'Roughness' ? image.greyscale() : image.toColourspace('srgb')).raw().toBuffer()
  }
  const [base, normal, rough] = await Promise.all(['Color', 'NormalGL', 'Roughness'].map(read))
  const mean = base.reduce((a, b) => a + b, 0) / base.length
  return { base, normal, rough, mean }
}
const [broken, paint, oak, steel, cement] = await Promise.all(Object.keys(sources).map(surface))
const rgb = Buffer.alloc(width * height * 3),
  detail = Buffer.alloc(width * height * 4)
function hash(x, y) {
  let n = Math.imul(x, 532447) ^ Math.imul(y, 7560011)
  n = Math.imul(n ^ (n >>> 17), 0x6a090931)
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296
}
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j
  return (
    ((1 - u) * hash(i, j) + u * hash(i + 1, j)) * (1 - v) +
    v * ((1 - u) * hash(i, j + 1) + u * hash(i + 1, j + 1))
  )
}
const sat = (a) => Math.min(1, Math.max(0, a))
const byte = (a) => Math.round(sat(a / 255) * 255)
const colours = [
  [173, 184, 114],
  [157, 175, 124],
  [180, 143, 108],
  [168, 139, 112],
  [174, 145, 45],
  [166, 130, 38],
  [110, 142, 138],
  [122, 156, 150],
  [209, 204, 182],
  [137, 137, 126],
  [144, 145, 142],
  [154, 119, 116],
  [164, 121, 76],
  [176, 174, 166],
  [219, 164, 68],
  [80, 72, 61],
  [214, 213, 201],
  [165, 111, 67],
  [165, 131, 86],
  [194, 209, 211],
  [187, 175, 149],
  [125, 89, 55],
  [221, 216, 190],
  [194, 192, 185],
]

// Broken impressions from boots crossing the dusty landing. The atlas spans
// 4.13 x 2.10 m, so measure each partial sole and its lugs in metres.
const soles = [
  [-1.12, 0.18, 0.18],
  [-1.15, 0.61, 0.47],
  [-0.71, 0.7, 1.16],
  [-0.37, 0.96, 1.52],
  [0.07, 0.77, 2.33],
  [-0.01, 0.36, 3.3],
  [0.58, 1.16, -1.02],
  [0.98, 1.11, -0.75],
  [1.32, 0.74, 3.12],
].map(([x, z, angle]) => ({ x, z, c: Math.cos(angle), s: Math.sin(angle) }))
function boot(x, z, grit) {
  for (const foot of soles) {
    const a = x - foot.x,
      b = z - foot.z
    if (Math.abs(a) > 0.18 || Math.abs(b) > 0.18) continue
    const u = Math.abs(a * foot.c - b * foot.s)
    const v = a * foot.s + b * foot.c
    const shape = Math.min(
      Math.hypot(u / 0.057, (v - 0.054) / 0.095),
      Math.hypot(u / 0.048, (v + 0.098) / 0.059),
    )
    const lug = Math.sin((v - u * 0.58) * 265) + grit
    return sat((1 - shape + grit * 0.2) * 6) * (lug > -0.25 ? 1 : 0.28)
  }
  return 0
}

function tile(n) {
  const y0 = (n >> 2) * side,
    x0 = (n % 4) * side
  const relief = new Float32Array(side * side)
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const index = j * side + i,
        k = (y0 + j) * width + x0 + i
      const x = i + n * 718,
        y = j + n * 419,
        u = i / side,
        v = j / side
      const grain = hash(x, y) - 0.5
      const grit = noise(x / 3, y / 3) - 0.5
      const cloud = noise(x / 69, y / 69) - 0.5
      const patches =
        cloud +
        (noise(x / 26, y / 26) - 0.5) * 0.45 +
        (noise(x / 8, y / 8) - 0.5) * 0.24 +
        grit * 0.17 +
        grain * 0.061
      const wear = sat((patches - 0.42) * 15)
      const edge = Math.min(u, v, 1 - u, 1 - v)
      let src = paint,
        color = colours[n],
        rough = 150,
        bump = 0.56,
        h = grain * 0.06
      let tone = 1 + cloud * 0.047 + grit * 0.024 + grain * 0.027
      if (n <= 8 || n === 16) {
        const lower = n < 8
        const drip = noise(x / 6, y / 108) * 0.38 + noise(x / 23, y / 161) * 0.62
        const damp = lower ? v : 1 - v
        const tide = sat((damp - 0.78 + 0.21 * patches + 0.31 * (drip - 0.43)) * 5.3)
        const damage =
          lower && n % 2 === 1 ? sat(1.17 - Math.hypot((u - 0.44) * 4, (v - 0.88) * 3.35)) * 0.88 : 0
        const mask = patches + tide * 0.27 + (lower ? 0.075 : -0.037) + damage
        const chip = sat((mask - 0.49) * 83)
        const lift = sat(1 - Math.abs(mask - 0.468) * 22)
        const hair = Math.abs(0.52 + 0.34 * Math.sin(y * 0.013) + 0.085 * patches - u)
        const crack = hair < 0.0026 && cloud > 0.04
        src = chip > 0.48 ? broken : paint
        if (chip > 0.42) color = lower ? [163, 159, 146] : [118, 108, 91]
        // Nicotine, water runs and a dark rim at the edge of loose paint.
        const stain = sat((drip + patches * 0.35 + damp * 0.32 - 0.87) * 6)
        const rim = sat(1 - Math.abs(mask - 0.499) * 45)
        tone +=
          patches * 0.19 -
          tide * 0.36 -
          stain * 0.24 -
          rim * 0.38 +
          lift * 0.088 -
          (crack ? 0.42 : 0) +
          grain * 0.106 -
          0.064
        rough = (lower ? 114 : 202) + chip * 64 + tide * 20
        h += -chip * 1.52 + lift * 0.44 + grit * 0.11 - (crack ? 0.51 : 0)
        bump = chip ? 1.13 : 0.73
      } else if (n <= 10) {
        src = cement
        const line =
          n === 9 ? Math.min(Math.abs(((u * 4) % 1) - 0.5), Math.abs(((v * 4) % 1) - 0.5)) : 1
        const seam = sat((0.017 - line + grit * 0.007) * 124)
        const tread = n === 10
        const X = u * 4.13 - 1.94,
          Z = v * 2.1
        const path = tread
          ? Math.abs(u - 0.51) * 2.48
          : Math.min(
              Math.abs(Math.hypot(X + 0.58, Z) - 0.72) * 2.2,
              Math.hypot((X - 0.55) * 0.58, (Z - 0.95) * 2.55),
            )
        const traffic = sat(1.09 - path + 0.31 * patches)
        const scuff = noise(x / 2.7, y / 24) - 0.5
        const dust = sat(0.52 - traffic * 0.84 + patches * 1.37 + grit * 0.57 + grain * 0.47)
        const track = tread ? traffic * sat((scuff + patches - 0.22) * 3) : boot(X, Z, grit)
        const mud = sat((noise(x / 14, y / 17) + grit * 0.41 - 0.73) * 6)
        const edgeDirt = tread ? sat((Math.abs(u - 0.5) - 0.36) * 8) : sat(1 - edge * 9)
        const chips = sat((grit * 0.47 + grain + patches * 0.12 - 0.52) * 11)
        const lip = tread ? sat((v - 0.82 + grit * 0.08) * 6) : 0
        color = [126 + 55 * dust, 124 + 51 * dust, 119 + 42 * dust]
        tone +=
          patches * 0.3 +
          scuff * 0.13 +
          grain * 0.24 +
          grit * 0.17 -
          mud * 0.31 -
          seam * 0.49 -
          edgeDirt * 0.34 -
          lip * 0.23 -
          track * (0.46 + grain * 0.46) +
          chips * (cloud > 0 ? 0.49 : -0.78)
        h +=
          grain * 0.24 +
          grit * 0.19 -
          seam * 1.36 -
          lip * wear * 1.42 +
          chips * 0.81 +
          dust * 0.28 -
          track * 0.17
        rough = 197 + dust * 35 - traffic * 76 + seam * 34 + track * 41
        bump = 1.39 - traffic * 0.54
      } else if (n === 11) {
        // West entrance risers. Boots have worn through the old rose paint
        // along the walking line. Keep the concrete grain under both finishes.
        src = cement
        // Six 80 px rows with 4 px of bleed above and below each 72 px face.
        const row = Math.max(0, Math.min(5, Math.floor((j - 16) / 80)))
        const down = sat((j - 20 - row * 80) / 72)
        const traffic = sat(1.14 - Math.abs(u - 0.5 + 0.06 * Math.sin(row * 2.4)) * 2.65)
        const scrape = noise(x / 23, y / 6) - 0.5
        const lip = sat(1 - 11 * Math.min(down, 1 - down) + grit * 0.55)
        const abrasion = traffic * 0.34 + patches * 0.37 + scrape * 0.54 + grain * 0.15 + lip * 0.53
        const bare = sat((abrasion - 0.16) * 14)
        const scuff = sat((scrape + grit * 0.4 - 0.24) * 6)
        color = color.map((value, channel) => value + (colours[10][channel] - value) * bare)
        tone += grit * 0.14 + grain * 0.19 - scuff * 0.24 - traffic * 0.08 - lip * 0.18
        h += grit * 0.15 - bare * 0.57 - scuff * 0.19
        rough = 148 + bare * 56 + scuff * 17
        bump = 0.75 + bare * 0.44
      } else if (n === 12) {
        src = oak
        rough = 107 + wear * 28
        bump = 0.84
        const kick = sat((v + patches * 0.18 - 0.82) * 6)
        const scratch = sat((noise(x / 27, y / 1.4) + grit * 0.42 - 0.77) * 5)
        tone +=
          patches * 0.16 -
          0.28 * sat(1 - edge * 16) -
          kick * 0.38 +
          scratch * (0.13 + kick * 0.45) -
          0.12
        h -= scratch * kick * 0.23
        rough += kick * 58
      } else if (n === 13 || n === 14) {
        src = steel
        // A scab of oxide surrounded by a thin, darker rim of pitted steel.
        const erosion = patches + 0.21 * grain + (n === 13 ? 0.28 : 0.12) * sat(1 - edge * 9)
        const nick = sat((erosion - (n === 13 ? 0.29 : 0.34)) * 16)
        const rust = sat((erosion - 0.39) * 13)
        if (nick > 0.2) color = [82 + 113 * rust, 61 + 38 * rust, 47 + 4 * rust]
        tone += 0.21 * cloud - 0.07 + (grit * 0.43 + grain * 0.65) * nick
        h -= nick * 0.86 - rust * (0.33 + grain * 0.62)
        rough = (n === 14 ? 141 : 113) + 99 * nick
      } else if (n === 15 || n === 17 || n === 18) {
        const yarn = Math.sin(x * 1.33) * Math.cos(y * 1.68)
        h += grain * 0.48 + yarn * 0.34
        tone += grain * 0.36 + yarn * 0.22 + cloud * 0.23
        if (n === 17 && Math.abs(edge - 0.058) < 0.013) tone *= 0.43
        rough = 224
      } else if (n === 19) {
        tone += grain * 0.17 + cloud * 0.12
        h += grain * 0.43
        rough = 138
      } else if (n === 23) {
        src = cement
        tone += 0.17 * patches
        rough = 210
      }
      // Oak grain runs up the doors. Rotate the tangent normals with the image.
      const a = n === 12 ? (511 - i) * side + j : ((j + 53 * n) % side) * side + ((i + 147 * n) % side)
      for (let c = 0; c < 3; c++) {
        const texture = src.base[a * 3 + c] / src.mean
        const weight = src === oak ? 0.74 : src === cement ? 0.62 : 0.83
        rgb[k * 3 + c] = byte(color[c] * tone * (1 + weight * (texture - 1)))
      }
      const nx = src.normal[3 * a] - 128,
        ny = src.normal[3 * a + 1] - 128
      detail[4 * k] = byte(128 + bump * (n === 12 ? -ny : nx))
      detail[4 * k + 1] = byte(128 + bump * (n === 12 ? nx : ny))
      detail[4 * k + 3] = byte(rough + (src.rough[a] - 159) * 0.52 + patches * 22)
      relief[index] = h
    }
  // Combine scan normals with the physical lip along each paint flake.
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const a = j * side + i,
        k = ((j + y0) * width + i + x0) * 4
      const dx = relief[a + (i < 511 ? 1 : 0)] - relief[a - (i > 0 ? 1 : 0)]
      const dy = relief[a + (j < 511 ? 512 : 0)] - relief[a - (j > 0 ? 512 : 0)]
      const x = (detail[k] - 128) / 127 - dx * 0.51,
        y = (detail[k + 1] - 128) / 127 + dy * 0.51
      const l = 127 / Math.hypot(x, y, 1)
      detail[k] = byte(128 + l * x)
      detail[k + 1] = byte(128 + l * y)
      detail[k + 2] = byte(128 + l)
    }
}
for (let n = 0; n < colours.length; n++) tile(n)

// Numbered plates, a faded cork board, and painted landing numerals.
// Poster and flyer texts are fictional. Both language variants share a sheet.
const text = (x, y, s, t, c = '#26231e') =>
  `<text x="${x}" y="${y}" font-family="DejaVu Sans" font-size="${s}" font-weight="bold" text-anchor="middle" fill="${c}">${t}</text>`
function page(x, y, w, h, r, title, caption) {
  let body = ''
  for (let i = 0; i < 12; i++)
    body += `<rect x="11" y="${44 + (i * (h - 58)) / 12}" width="${(w - 22) * (0.4 + 0.59 * hash(i, y))}" height="2" fill="#62544e" opacity=".66"/>`
  return `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="3" y="5" width="${w}" height="${h}" fill="#292322" opacity=".51"/><rect width="${w}" height="${h}" fill="#dfd5b9"/>${text(w / 2, 20, 12, title)}${text(w / 2, 34, 10, caption)}${body}<circle cx="${w / 2}" cy="6" r="4" fill="#9b3930"/></g>`
}
let numbers = '',
  levels = ''
for (let i = 0; i < 72; i++) {
  const x = (i % 8) * 64,
    y = (i >> 3) * 56
  numbers += `<g transform="translate(${x} ${y})"><rect x="2" y="5" width="60" height="46" rx="3" fill="${i % 4 ? '#dfd1af' : '#2c3935'}"/>${text(32, 39, 32, i + 1, i % 4 ? '#28211d' : '#eddfb3')}<circle cx="6" cy="27" r="2"/><circle cx="58" cy="27" r="2"/></g>`
}
for (let i = 0; i < 9; i++) {
  const x = (i % 3) * 170,
    y = Math.floor(i / 3) * 170
  levels += `<g transform="translate(${x} ${y}) rotate(${(i % 3) - 1})"><rect width="170" height="170" fill="#254749"/>${text(85, 133, 132, i + 1, '#eee1bc')}</g>`
}
const notices =
  page(24, 30, 219, 264, -2, 'GYVENTOJAMS', 'RESIDENTS') +
  page(296, 28, 173, 196, 5, 'LIFTAS', 'LIFT') +
  page(224, 246, 152, 232, -4, 'SKELBIMAI', 'NOTICES') +
  page(32, 314, 145, 164, 4, 'SUSIRINKIMAS', 'MEETING') +
  page(356, 269, 138, 121, 7, 'RADINIAI', 'LOST &amp; FOUND')
const overlays = [numbers, notices, levels].map((s, i) => ({
  input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${s}</svg>`),
  left: i * side,
  top: 5 * side,
}))
const bake = (data, channels) => sharp(data, { raw: { width, height, channels } })
await bake(rgb, 3)
  .composite(overlays)
  .removeAlpha()
  .webp({ quality: 92, effort: 5 })
  .toFile(dest + '/stairs-colour.webp')
await bake(detail, 4)
  .webp({ quality: 94, alphaQuality: 96, effort: 5 })
  .toFile(dest + '/stairs-normal-roughness.webp')
console.log('Baked', width, height, 'with', pad, 'px UV margin')
