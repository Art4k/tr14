// Run from the repository root. See ASSET_LICENSES.md for Concrete032.
// No pixels from the reference photographs are shipped with the game.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { bootTreads, gablePaint } from './didlaukioPaint.mjs'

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
const size = 2048,
  height = 4096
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
const rgb = Buffer.alloc(size * height * 3),
  detail = Buffer.alloc(size * height * 4)
const relief = new Float32Array(size * height)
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
// Two hand-drawn, fictional marks. Bake into the plaster so their pigment
// wears through wherever the substrate has crumbled. No overlapping decals.
const tags = await Promise.all(
  [
    'M65 252 Q122 95 153 126 T117 254 L149 233 Q222 129 208 172 L180 266 Q213 235 244 154 L211 273 Q257 166 293 143 Q322 144 290 211 L246 207 Q250 293 340 187 L332 147 L355 243 L402 136 M72 278 Q250 226 433 263 L255 267 M376 116 L402 80 L410 115 L440 89 L422 127 Z M90 122 L78 99 M104 114 L104 88 M112 254 L109 309 M334 258 L332 311',
    'M61 159 Q241 70 180 171 L77 262 Q55 280 211 231 M123 117 L117 277 M177 226 Q243 191 251 158 Q254 127 216 163 Q140 268 238 218 L283 125 L242 259 L303 172 Q363 100 284 238 L339 187 Q319 235 369 227 L449 141 M368 131 L404 221 M53 291 Q200 243 423 258 M125 275 L123 300 M395 258 L394 308 M77 127 Q57 95 129 73 Q189 57 173 83 Z',
  ].map(async (d, i) => {
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <path d="${d}" transform="rotate(${i ? 4 : -5},256,210)" fill="none" stroke="white" stroke-width="${i ? 7 : 10}" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`)
    return Promise.all([0.85, 5].map((s) => sharp(mask).blur(s).extractChannel(3).raw().toBuffer()))
  }),
)
const [art, [tread, pressed]] = await Promise.all([gablePaint(), bootTreads()])
const paint = [
  [194, 185, 170],
  [189, 183, 170],
  [197, 190, 173],
  [193, 184, 170],
  [158, 85, 58],
  [149, 75, 49],
  [168, 95, 67],
  [156, 88, 65],
  [197, 194, 183],
  [193, 184, 161],
  [142, 136, 116],
  [143, 137, 125],
  [108, 67, 41],
  [171, 98, 71],
  [157, 153, 143],
  [114, 133, 135],
  [46, 54, 60], // curtains, slatted blind, delaminated end panel
  [49, 56, 61],
  [165, 92, 63],
  [161, 88, 65], // tagged courtyard tiles
  [166, 93, 66],
  [191, 183, 166], // folded sheet, flaked joinery, balcony glass
  [220, 207, 183],
  [212, 225, 238],
  [89, 117, 112], // faded green and oxblood steel
  [102, 55, 47],
  [221, 220, 211], // limewash
  [138, 135, 125], // exposed, snow-dusted and tracked flags
  [146, 143, 134],
  [148, 144, 133],
  [158, 88, 64], // two halves of the ground floor west gable
  [158, 88, 64],
]
for (let y = 0; y < height; y++)
  for (let x = 0; x < size; x++) {
    const k = y * size + x,
      tile = (x >> 9) + 4 * (y >> 9)
    const u = sat(((x % 512) - 8) / 496),
      v = sat(((y % 512) - 8) / 496)
    const edge = Math.min(u, v, 1 - u, 1 - v)
    // Repeat the source grain for the extra rows of fittings.
    const scan = k % (size * size)
    let [r, g, b] = paint[tile]
    let h = 0,
      roughness = 212,
      strength = 0.46
    const cloud = noise(x / 34, y / 31) - 0.5
    const stone = diffuse[scan] - 77,
      pit = (176 - displacement[scan]) / 160
    const grit = grain(x, y) - 0.5
    const stain = noise(x / 4, y / 90) * 0.45 + noise(x / 30, y / 210) * 0.55
    let tone = stone * 1.32 + cloud * 13 + grit * 10
    let rust = 0,
      moss = 0
    // Multi-scale freeze/thaw spalling, from whole patches down to
    // individual flecks. Paint loss changes the base colour, height and
    // roughness together. Concentrate damage by joints and under flashings.
    const rim = sat(1 - 5 * edge)
    const erosion =
      (noise(x / 93, y / 71) - 0.5) * 0.63 +
      cloud * 0.52 +
      (noise(x / 10, y / 9) - 0.5) * 0.31 +
      (noise(x / 3, y / 3) - 0.5) * 0.18 +
      grit * 0.12 +
      pit * 0.36
    const peel = (threshold, depth = 2.2) => {
      const breach = erosion + rim * 0.18 - threshold
      const exposed = sat(breach * 22)
      const chalk = sat(1 - Math.abs(breach + 0.009) * 23)
      const aggregate = 144 + 40 * cloud + grit * 35
      r += (aggregate + 8 - r) * exposed
      g += (aggregate + 4 - g) * exposed
      b += (aggregate - 7 - b) * exposed
      tone += chalk * 20 - 25 * sat(1 - Math.abs(breach - 0.034) * 40)
      h -= exposed * depth
      strength += 0.32 * exposed
      roughness += (228 - roughness) * exposed
    }
    if (tile < 4 || tile === 7 || tile === 18) {
      // Caulk, dark expansion gaps and bleed below the top edge of each precast panel.
      const joint = sat((0.006 - edge) * 410),
        reveal = sat((0.014 - edge) * 165)
      h -= reveal * 3.4
      tone -= reveal * 29 + ((1 - v) ** 8 + Math.exp(-v * 15)) * (stain * 34)
      tone += (tile >= 7 ? 54 : 7) * joint
      const trickle = sat((stain + pit * 0.2 - 0.44) * 2.6)
      tone -= trickle * (23 + 15 * cloud) * sat((0.57 - v) * 3)
      tone += cloud * 18 - 4 - 15 * rim * stain
      peel(tile === 18 ? 0.26 : tile === 7 ? 0.49 : 0.48 + tile * 0.045)
      const split = Math.abs(
        u - 0.24 - 0.3 * v + 0.09 * cloud + 0.05 * noise(x / 18, y / 11) + 0.011 * noise(x / 4, y / 3),
      )
      const crack = sat((0.004 - split) * 520) * sat(1.7 - v * 3.6)
      if (tile === 2 || tile === 18) {
        tone -= crack * 78
        h -= crack * 2
      }
    } else if (tile < 7 || tile === 13 || tile === 19 || tile === 20) {
      // Square ceramics. Detachment follows entire tile boundaries, while
      // fine chips cross the edge and reveal a coarse grey adhesive bed.
      const tx = u * 74,
        ty = v * 17,
        i = Math.floor(tx),
        j = Math.floor(ty)
      const mortar = sat(
        (0.082 - Math.min(Math.abs(tx - Math.round(tx)), Math.abs(ty - Math.round(ty)))) * 16,
      )
      const field = noise(i / 6 + tile * 19, j / 5) + 0.4 * noise(i / 3, j / 3) + 0.22 * grain(i, j)
      const lost =
        tile === 4 &&
        j > 6 &&
        j < 15 &&
        i > 4 &&
        i < 52 &&
        Math.abs(11 - j + 2 * Math.cos(i / 6)) < 1.6 + noise(i / 8, 5) * 2.1
      const broken = lost || field > (tile === 5 ? 1.39 : tile === 6 ? 1.25 : 1.33) - 0.07 * rim
      if (broken) {
        r = 157
        g = 153
        b = 144
        tone = stone * 1.6 + grit * 46 + cloud * 27 - 18 * stain
        h = -3.3 + grit * 1.5
        roughness = 227
      } else {
        const shade = grain(i + tile * 97, j)
        h = -1.42 * mortar + shade * 0.4
        tone = stone * 0.47 + cloud * 14 + (shade - 0.5) * 26 + grit * 8 + 23 * mortar - 21 * stain
        roughness = 145 + shade * 30 + 43 * mortar
        strength = 0.16
      }
      tone -= sat(1 - v * 4) * 36 * stain + 27 * sat((v - 0.91) * 12)
      rust = sat((stain - 0.68) * 5) * sat(1 - v * 1.7) * 29
      if (tile === 13 || tile >= 19) {
        const [core, mist] = tags[tile === 19 ? 0 : 1]
        const scale = tile === 19 ? 0.34 : 0.61,
          local = (u - (tile === 19 ? 0.6 : 0.25)) / scale
        const at = (y % 512) * 512 + Math.floor(local * 511)
        if (local > 0 && local < 1) {
          const ink =
            sat((core[at] * 0.64 + mist[at] * 1.12) / 255 + (grit * mist[at]) / 280) *
            (broken ? 0.28 : 0.89)
          const accent = tile === 19 ? [196, 216, 103] : tile === 20 ? [219, 210, 207] : [212, 166, 68]
          r += (accent[0] - r) * ink
          g += (accent[1] - g) * ink
          b += (accent[2] - b) * ink
          roughness -= 24 * ink
        }
      }
    } else if (tile <= 11) {
      const damp = sat(1.7 * pit + stain + 0.65 * cloud - 0.7 + (tile === 10 ? 0.34 : 0))
      moss = tile === 10 ? damp : tile === 9 ? damp * sat(2 * v - 0.3) * 0.8 : 0
      tone += tile === 8 ? cloud * 39 - 29 * stain * rim - 16 * stain : stone * 0.66
      tone -= damp * 27 + moss * 42
      if (tile === 8) peel(0.39)
      if (tile === 11 || tile === 9) {
        tone -= v * v * 42
        const seam = sat((0.004 - Math.min(u, 1 - u)) * 480)
        tone -= seam * 52
        h -= seam * 3
        if (tile !== 9) {
          const water = sat(2.4 * v + 0.37 * cloud + erosion * 0.4 - 0.75)
          const wash = sat(0.8 - Math.abs(v + 0.12 * cloud + 0.08 * erosion - 0.43) * 9)
          moss += water * damp * 0.59
          tone += 34 * wash - 33 * water - stain * 23
          peel(0.43 - water * 0.23, 3.8)
          // Washed stone chips embedded in the plinth.
          tone += grit * 47 + 12
          h += grit * 1.5
        } else {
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
    } else if (tile === 14) {
      roughness = 136 + stain * 35
      const oxide = sat((pit + grit * 0.12 + sat(0.13 - edge) * 2 - 0.64) * 9)
      rust = oxide * 52
      tone = stone * 0.83 + 16 * cloud + grit * 9 - oxide * 11
      strength = 0.18
    } else if (tile === 15) {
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
    } else if (tile === 16 || tile === 17) {
      // Fabric sits behind the glass. Its folds attenuate the room shader,
      // but never perturb the window's reflection normal.
      const fold = 0.5 + 0.5 * Math.cos(u * 119 + 2 * noise(x / 51, y / 245))
      const hem = sat((Math.abs(u - 0.44) - 0.25 - 0.09 * v + 0.03 * cloud) * 125)
      const slat = 0.5 + 0.5 * Math.cos(v * 233 + u * 2)
      const voile = (0.5 + 0.5 * Math.cos(u * 746 + 4 * fold)) * (0.5 + 0.5 * Math.sin(v * 495))
      const veil =
        tile === 16 ? hem * (25 + 47 * fold + 19 * voile) : sat((0.71 - v) * 100) * (39 + slat * 23)
      const lace = (0.5 + 0.5 * Math.sin(80 * v + Math.sin(122 * u) * 3)) * voile
      tone = veil + (tile === 16 ? lace * 31 * hem : 0) + 18 - 34 * v + 5 * grit + 6 * stain
      roughness = 94 + 23 * stain + 13 * rim
      strength = 0
    } else if (tile === 21) {
      const rib = Math.sin(2 * Math.PI * 32 * u)
      tone += 32 * rib - 48 * stain * v - 26 * rim
      h = rib * 2.7
      rust = sat(stain + v - 1.42) * 95
      roughness = 132 + rust
      strength = 0.09
    } else if (tile === 22) {
      const bare = sat((erosion + rim * 0.28 - 0.32) * 14)
      const fibres = noise(x / 2, y / 74)
      tone = 13 * cloud + 26 * fibres - 77 * bare - 47 * rim - 24 * stain
      h = -bare * 1.6 + fibres * 0.42
      rust = bare * 27
      strength = 0.19
      roughness = 148 + bare * 78
    } else if (tile === 23) {
      // Frost gathers against a cold sash and along the bottom of the pane.
      const fog = sat((0.135 - edge + 0.026 * cloud + erosion * 0.09 + 0.073 * v ** 5) * 8)
      const condensation = sat(stain * 1.4 - 0.32 + fog * 0.85)
      tone = cloud * 17 + fog * 19 - condensation * 32
      strength = fog * 0.15
      roughness = 32 + condensation * 42 + fog * 87
      h = fog * grit * 0.23
    } else if (tile <= 25) {
      // Iron oxide breaks through the folded hem, spots where paint
      // blistered and a few fine scratches dragged across the steel.
      const wear = sat((v + 0.12 * cloud + 0.06 * grit - 0.84) * 9)
      const chip = sat((erosion + 0.37 * wear + 0.24 * rim - 0.54) * 18)
      const key = sat(1 - 320 * Math.abs(v - 0.61 + u * 0.26 + cloud * 0.023)) * sat((0.44 - u) * 7)
      tone = cloud * 13 + grit * 11 + stone * 0.31 - stain * 18 - 14 * rim + key * 25 + 15 * wear
      const steel = grain(x, 51) * 31 + 16 * cloud
      r += (114 + steel - r) * chip
      g += (62 + steel - g) * chip
      b += (31 + steel - b) * chip
      strength = 0.06 + chip * 0.4
      h = -1.28 * chip - key
      roughness = 116 + stain * 24 + chip * 75
    } else if (tile === 26) {
      const mould = sat((v + 0.12 * cloud + erosion * 0.19 - 0.76) * 6)
      tone = stone * 0.67 + grit * 12 + 21 * cloud - 18 * rim - 28 * stain * (1 - v) ** 3 - 102 * mould
      moss = mould * 0.17
      peel(0.63 - 0.19 * mould)
    } else if (tile <= 29) {
      // 25 half-metre flags per swatch. Chipped joints, hairline
      // fissures, salt and moist slush all alter the tangent normals.
      const a = (u * 5) % 1,
        bv = (v * 5) % 1,
        border = Math.min(a, 1 - a, bv, 1 - bv)
      const fracture = Math.abs(
        a - 0.78 + bv * 0.44 - 0.24 * cloud - 0.068 * noise(x / 7, y / 6) - 0.024 * grit,
      )
      const crack =
        grain(Math.floor(5 * u) + tile, Math.floor(5 * v)) < 0.13 ? sat((0.016 - fracture) * 120) : 0
      const chip = sat((0.025 + 0.071 * erosion - 0.012 * grit - border) * 54)
      const dirt = sat(0.31 + cloud * 0.64 + pit + chip * 0.5 + 0.21 * grit)
      const px = (x % 512) + (tile - 27) * 496,
        py = y % 512
      const at = py * 1504 + px
      const boot = tread[at] / 255
      const rimIce = pressed[at] / 255
      // The broad drift field loops after 15 flags. The narrower ridge
      // at either edge survives shovelling and the centre turns to slush.
      const turn = (2 * Math.PI * px) / 1488
      const ridge = (2 * v - 1) ** 4
      const field =
        0.11 * Math.cos(3 * turn + v * 5) + 0.085 * Math.sin(5 * turn - v * 8) + 0.14 * Math.sin(turn)
      const powder = field + 0.32 * ridge + 0.081 + erosion * 0.52 + 0.21 * cloud + 0.076 * grit
      const snow = sat(powder * 4.4) * (1 - 0.8 * boot - 0.1 * rimIce)
      tone = stone * 1.36 + grit * 34 + cloud * 27 - 43 * dirt - 74 * crack - 40 * chip - 27 * boot
      r += (222 - r) * snow
      g += (228 - g) * snow
      b += (233 - b) * snow
      tone *= 1 - 0.67 * snow
      h = grit * 0.73 - 3 * crack - 2 * chip + snow * 2.7 - 1.6 * boot + 1.4 * rimIce
      strength = 0.46 - 0.27 * snow
      roughness = 184 - 69 * dirt + snow * 54 - boot * 48
    } else {
      // The layer crosses the plinth seam. Pigment wears through with
      // the substrate and doesn't cover up the joints or cast shadows.
      if (v > 0.6) {
        r = 134
        g = 128
        b = 117
        tone += grit * 44 + stone * 0.45 - 33 * sat((v - 0.72) * 5)
        h = grit * 1.3
      }
      peel(0.44)
      const at = 4 * ((y % 512) * 1008 + (x % 512) + (tile - 30) * 496)
      const ink = (art[at + 3] / 255) * sat(0.89 - erosion * 0.56 + grit * 0.21)
      r += (art[at] - r) * ink
      g += (art[at + 1] - g) * ink
      b += (art[at + 2] - b) * ink
      roughness -= ink * 45
      tone *= 1 - 0.45 * ink
    }
    rgb[k * 3] = byte(r + tone + rust - 6 * moss)
    rgb[k * 3 + 1] = byte(g + tone + 2 * moss)
    rgb[k * 3 + 2] = byte(b + tone - rust * 0.5 - 11 * moss)
    relief[k] = h
    detail[4 * k] = byte(128 + (normal[scan * 3] - 128) * strength)
    detail[4 * k + 1] = byte(128 + (normal[scan * 3 + 1] - 128) * strength)
    detail[4 * k + 3] = byte(
      4 * Math.round((roughness + (rough[scan] - 176) * (strength < 0.1 ? 0.08 : 0.39)) / 4),
    )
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
  await sharp(data, { raw: { width: size, height, channels } })
    .webp({ quality: 91, smartSubsample: true, effort: 5 })
    .toFile(root + '/' + name + '.webp')
}
