import * as T from 'three'
import { canvas, rng, sign, plane, V } from './art.ts'
import type { Batch, LightSpot } from './city.ts'
import { shelter, frostGlass } from './transit.ts'
import { flat, shade, spill, buildNormalFromHeight, buildGrayTexture } from './nature.ts'
import { site, line, sites } from '../shared/route.ts'
import type { WorldAssets } from './worldAssets.ts'

// 1024x1024 full PBR stop/building skins (cast concrete stucco, silicate brick, glazed ceramic tile,
// corrugated steel shutter) with geometric heightfield normal maps and physical roughness maps.
function surface(kind: 'wall' | 'shutter' | 'brick' | 'tile') {
  const rand = rng(14 + kind.length)
  const sz = 1024
  const hField = new Float32Array(sz * sz)
  const rField = new Float32Array(sz * sz)
  hField.fill(0.56)
  rField.fill(kind === 'shutter' ? 0.42 : kind === 'tile' ? 0.36 : 0.88)
  const map = canvas(sz, sz, (g) => {
    g.fillStyle = '#cecac0'
    g.fillRect(0, 0, sz, sz)
    if (kind === 'brick' || kind === 'tile') {
      const h = kind === 'brick' ? 32 : 96,
        w = kind === 'brick' ? 104 : 96
      for (let y = 0; y < sz; y += h)
        for (let x = kind === 'brick' && y % (2 * h) ? -52 : 0; x < sz; x += w) {
          const c = 180 + Math.round(rand() * 58)
          g.fillStyle = 'rgb(' + c + ',' + (c - 4) + ',' + (c - 7) + ')'
          g.fillRect(x, y, w - 3, h - 3)
          g.fillStyle = '#58524e68'
          g.fillRect(x, y, w - 3, 3)
          const bv = 0.68 + (rand() - 0.5) * 0.14
          const br = kind === 'tile' ? 0.34 + rand() * 0.08 : 0.86 + rand() * 0.08
          const x0 = Math.max(0, x + 2),
            x1 = Math.min(sz, x + w - 4)
          const y0 = Math.max(0, y + 2),
            y1 = Math.min(sz, y + h - 4)
          for (let yy = y0; yy < y1; yy++)
            for (let xx = x0; xx < x1; xx++) {
              hField[yy * sz + xx] = bv
              rField[yy * sz + xx] = br
            }
          // Recessed mortar / grout
          for (let yy = Math.max(0, y + h - 4); yy < Math.min(sz, y + h); yy++)
            for (let xx = Math.max(0, x); xx < Math.min(sz, x + w); xx++) {
              hField[yy * sz + xx] = 0.18
              rField[yy * sz + xx] = 0.93
            }
          // Subtle white winter salt efflorescence on brick edges
          if (kind === 'brick' && rand() < 0.22) {
            g.fillStyle = 'rgba(220,224,228,0.28)'
            g.fillRect(x + 4, y + 4, w - 12, 6)
          }
        }
    } else if (kind === 'shutter') {
      for (let i = 0; i < sz; i += 20) {
        g.fillStyle = '#7e7973'
        g.fillRect(i, 0, 5, sz)
        g.fillStyle = '#e8ecee'
        g.fillRect(i + 5, 0, 4, sz)
        for (let y = 0; y < sz; y++) {
          for (let dx = 0; dx < 20 && i + dx < sz; dx++) {
            const wave = Math.sin((dx / 20) * Math.PI * 2) * 0.34
            hField[y * sz + i + dx] = 0.52 + wave
            rField[y * sz + i + dx] = 0.38 + (dx % 7 === 0 ? 0.08 : 0)
          }
        }
      }
      // Chipped paint & rust patches along lower shutter edge
      for (let i = 0; i < 120; i++) {
        const rx = rand() * sz,
          ry = 400 + rand() * 620,
          rr = 8 + rand() * 34
        g.fillStyle = 'rgba(116,60,36,0.52)'
        g.fillRect(rx - rr, ry - rr * 0.5, rr * 2, rr)
        for (
          let yy = Math.max(0, Math.floor(ry - rr * 0.5));
          yy < Math.min(sz, Math.floor(ry + rr * 0.5));
          yy++
        )
          for (let xx = Math.max(0, Math.floor(rx - rr)); xx < Math.min(sz, Math.floor(rx + rr)); xx++)
            rField[yy * sz + xx] = 0.86
      }
    } else {
      for (let i = 0; i < 110; i++) {
        const x = rand() * sz,
          y = rand() * sz,
          r = rand() * 170 + 18
        const stain = g.createRadialGradient(x, y, 0, x, y, r)
        stain.addColorStop(0, '#453a3028')
        stain.addColorStop(1, '#392b2400')
        g.fillStyle = stain
        g.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
      // Fine stucco cracks
      g.strokeStyle = 'rgba(42,38,34,0.45)'
      g.lineWidth = 2
      for (let c = 0; c < 18; c++) {
        let cx = rand() * sz,
          cy = rand() * sz
        g.beginPath()
        g.moveTo(cx, cy)
        for (let s = 0; s < 5; s++) {
          cx += (rand() - 0.5) * 60
          cy += (rand() - 0.3) * 60
          g.lineTo(cx, cy)
        }
        g.stroke()
      }
    }
    const damp = g.createLinearGradient(0, 0, 0, sz)
    damp.addColorStop(0, '#261e1ac0')
    damp.addColorStop(0.18, '#48382e00')
    damp.addColorStop(0.75, '#64503f00')
    damp.addColorStop(1, '#292929be')
    g.fillStyle = damp
    g.fillRect(0, 0, sz, sz)
    g.fillStyle = '#40282214'
    for (let i = 0; i < 1500; i++) {
      const top = rand() < 0.61
      g.fillRect(sz * rand(), top ? 0 : sz, 2 + rand() * 7, (top ? 1 : -1) * rand() ** 3 * 340)
    }
    g.fillStyle = '#ebf3f522'
    for (let i = 0; i < 300; i++) {
      const top = rand() < 0.61
      g.fillRect(sz * rand(), top ? 0 : sz, 2 + rand() * 7, (top ? 1 : -1) * rand() ** 3 * 340)
    }
    // Single fast ImageData pass for surface micro-grain (replaces 52k fillStyle+fillRect calls)
    const img = g.getImageData(0, 0, sz, sz)
    const d = img.data
    for (let i = 0; i < 52000; i++) {
      const gx = Math.floor(sz * rand()),
        gy = Math.floor(sz * rand())
      const dark = rand() < 0.62
      const idx = gy * sz + gx
      const p = idx * 4
      if (dark) {
        d[p] = Math.round(d[p] * 0.86 + 34 * 0.14)
        d[p + 1] = Math.round(d[p + 1] * 0.86 + 23 * 0.14)
        d[p + 2] = Math.round(d[p + 2] * 0.86 + 17 * 0.14)
        hField[idx] -= 0.08
      } else {
        d[p] = Math.round(d[p] * 0.74 + 255 * 0.26)
        d[p + 1] = Math.round(d[p + 1] * 0.74 + 255 * 0.26)
        d[p + 2] = Math.round(d[p + 2] * 0.74 + 239 * 0.26)
        hField[idx] += 0.08
      }
    }
    g.putImageData(img, 0, 0)
  })
  return new T.MeshStandardMaterial({
    map,
    normalMap: buildNormalFromHeight(hField, sz, sz, kind === 'shutter' ? 4.2 : 3.4),
    normalScale: new T.Vector2(kind === 'shutter' ? 1.4 : 1.15, kind === 'shutter' ? 1.4 : 1.15),
    roughnessMap: buildGrayTexture(rField, sz, sz),
    roughness: 1.0,
    metalness: kind === 'shutter' ? 0.36 : 0,
  })
}
const wall = surface('wall'),
  brick = surface('brick'),
  tile = surface('tile')
export const shutter = surface('shutter')
const pane = frostGlass()
pane.opacity = 0.42
const enamel = new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0.25 })
const bulbs = new T.MeshBasicMaterial()
const snow = 0xd9e1eb,
  black = 0x20262c,
  trim = 0xb9c2c2
const places = [
  {
    title: 'DISPATCH',
    accent: 0x365466,
    stucco: 0xd9cdb8,
    lamp: 0xffbd78,
    note: 'Key  •  03.17',
  },
  { title: 'TP  •  04', accent: 0x4c6463, stucco: 0xc9beab, lamp: 0xffb76a, note: 'LINE 02' },
  { title: 'PHARMACY', accent: 0x196357, stucco: 0xc8d7ce, lamp: 0xc1f5e1, note: 'MISSING • ONA' },
  { title: 'GROCERIES', accent: 0x833b32, stucco: 0xe9c8a9, lamp: 0xffb472, note: 'BACK AT DAWN' },
  { title: 'TP  •  19', accent: 0x4e5e71, stucco: 0xab7763, lamp: 0xffbc76, note: 'ŽALIASIS TILTAS' },
  { title: 'EVACUATION', accent: 0x344964, stucco: 0xdad7cb, lamp: 0xffdfa4, note: 'VILNIUS' },
]

export function station(B: Batch, assets: WorldAssets, spots: LightSpot[], i: number, b: number) {
  const { x, z } = site(i, b)
  const { title, accent, stucco, lamp, note } = places[i]
  const relay = i === 1 || i === 4
  const pharmacy = i === 2
  const shop = i === 3
  const r = rng(816 + i)
  // The door, side walls, cabinet and crate follow the server's walkable envelope.
  const box = (
    c: number,
    dx: number,
    y: number,
    dz: number,
    w: number,
    h: number,
    l: number,
    m?: T.Material,
  ) => B.box(c, x + dx, y, z + dz, w, h, l, 0, m)
  const front = (
    map: T.Texture,
    dx: number,
    y: number,
    dz: number,
    w: number,
    h: number,
    amount = 0.1,
  ) => plane(B.group, map, x + dx, y, z + dz, w, h, -Math.PI / 2, amount)
  const face = relay ? brick : wall
  box(0x5d6260, 0, 0.032, 0, 6.42, 0.19, 8.36)
  box(0x888781, 0, 0.13, 0, 6, 0.014, 7.99, tile)
  box(0xb4bdc2, -3.84, 0.045, 0, 1.52, 0.13, 2.38, wall)
  box(0x373a38, -2.5, 0.146, 0, 0.99, 0.016, 1.46, shutter)
  box(stucco, 3, 1.65, 0, 0.24, 3.3, 8.04, face)
  box(0xe4ddca, 0, 3.254, 0, 6.44, 0.15, 8.35, wall)
  box(accent, 0, 3.41, 0, 6.53, 0.21, 8.47, enamel)
  box(snow, 0, 3.6, 0, 6.57, 0.19, 8.53)
  for (const d of [-1, 1]) {
    box(stucco, 0, 1.64, 4 * d, 6, 3.28, 0.22, face)
    box(accent, 0, 0.48, 4.12 * d, 6, 0.68, 0.045, wall)
    box(accent, 0, 0.67, 3.87 * d, 5.91, 1.08, 0.054, tile)
    box(black, 0, 1.22, 3.84 * d, 5.91, 0.042, 0.054)
    // Iron radiator and pipework along the wall below the notice boards.
    for (let k = 0; k < 15; k++)
      box(0xbcb8a4, -1.89 + 0.098 * k, 0.62, 3.72 * d, 0.084, 0.59, 0.19, enamel)
    for (const h of [0.36, 0.86]) box(trim, 0, h, 3.73 * d, 5.8, 0.044, 0.044)
    for (const h of [2.78, 2.92]) box(0x767471, 0.2, h, 3.72 * d, 5.55, 0.069, 0.069)
    box(0x363830, -3, 0.38, d * 2.445, 0.29, 0.74, 3.15, wall)
    box(stucco, -3, 0.81, d * 2.445, 0.22, 0.31, 3.15, face)
    box(stucco, -3, 2.86, d * 2.445, 0.22, 0.76, 3.15, face)
    // Leave an inset reveal around the steel sash.
    for (const k of [-1, 1]) box(stucco, -3, 1.74, d * 2.445 + 1.36 * k, 0.22, 1.56, 0.43, face)
    box(trim, -3.06, 0.977, d * 2.445, 0.383, 0.082, 2.47, enamel)
    box(snow, -3.19, 1.039, d * 2.445, 0.175, 0.064, 2.42)
    for (const y of [1.035, 2.06, 2.46]) box(accent, -3.05, y, d * 2.445, 0.129, 0.072, 2.34, enamel)
    for (let j = 0; j < 4; j++)
      box(accent, -3.05, 1.75, d * 2.445 + (j - 1.5) * 0.753, 0.115, 1.46, 0.06, enamel)
    box(0xb8c9ca, -3.035, 1.743, d * 2.445, 0.018, 1.422, 2.27, pane)
    if (relay) {
      // Dark ventilation louvres and a galvanized rain hood.
      box(black, -3.076, 1.75, d * 2.445, 0.07, 1.38, 2.21)
      for (let j = 0; j < 10; j++)
        box(accent, -3.131, 1.127 + j * 0.136, d * 2.445, 0.123, 0.082, 2.19, shutter)
    } else {
      // One partly lowered blind. Vary the drop to break the repetition.
      for (let j = 0; j < 3 + ((i + d + 2) % 4); j++)
        box(0xd8c8ac, -2.91, 2.375 - j * 0.074, d * 2.445, 0.062, 0.047, 2.26)
    }
    box(accent, -3.09, 1.265, 0.847 * d, 0.188, 2.54, 0.103, enamel)
    box(0x595753, -3.158, 1.7, 3.768 * d, 0.115, 3.4, 0.109, enamel)
    for (const y of [0.44, 1.63, 3.05]) box(black, -3.17, y, 3.768 * d, 0.15, 0.058, 0.157)
    for (let j = 0; j < 20; j++) {
      const l = 0.03 + r() ** 3 * 0.25
      B.rod(
        0xc3d2db,
        new V(x - 3.27, 3.52, z + d * (j * 0.2 + 0.21)),
        new V(x - 3.27, 3.52 - l, z + d * (j * 0.2 + 0.21)),
        0.014,
      )
    }
    // Back wall stores. Only the central cabinet projects into the accessible aisle.
    const mid = d * 2.48
    box(0x585453, 2.77, 1.37, mid, 0.135, 2.47, 2.58, wall)
    for (const k of [-1, 1]) box(0x716c5e, 2.59, 1.36, mid + k * 1.268, 0.459, 2.42, 0.058)
    for (let j = 0; j < 5; j++) {
      const y = 0.27 + j * 0.49
      box(trim, 2.55, y, mid, 0.52, 0.056, 2.54, enamel)
      if (relay || !i || i === 5) {
        for (let k = 0; k < 4; k++) {
          const dz = mid + (k - 1.5) * 0.601
          box(i === 5 ? 0x67786a : 0x9a7750, 2.54, y + 0.205, dz, 0.37, 0.352, 0.55, wall)
          box(0xcebea2, 2.349, y + 0.221, dz, 0.016, 0.093, 0.173)
        }
      } else {
        const n = pharmacy ? 13 : 9
        const pack = [0xd9dfd9, 0x337687, 0xc0ad68, 0x6a8149, 0xbf5742, 0x9a8660]
        for (let k = 0; k < n; k++) {
          if (r() < 0.18) continue
          const dz = mid + ((k + 0.5) / n - 0.5) * 2.46,
            h = 0.18 + 0.22 * r()
          box(
            pack[(j + Math.floor(k / 3)) % pack.length],
            2.467,
            y + 0.03 + h / 2,
            dz,
            0.17,
            h,
            2.23 / n,
          )
          box(0xf7eed4, 2.37, y + 0.02 + 0.53 * h, dz, 0.022, h * 0.41, 2.26 / n)
        }
      }
    }
    // Suspended fluorescent fittings with unlit end caps.
    box(black, -0.82, 3.11, d * 1.69, 0.358, 0.112, 1.85)
    for (const k of [-1, 1]) box(lamp, -0.82 + 0.082 * k, 3.044, d * 1.69, 0.066, 0.059, 1.738, bulbs)
  }
  box(stucco, -3, 2.849, 0, 0.22, 0.743, 1.754, face)
  box(black, -3.145, 2.514, 0, 0.15, 0.095, 1.82)
  const wide = relay ? 2.16 : shop ? 5.67 : 4.83
  box(accent, -3.22, 3.126, 0, 0.26, 0.602, wide, enamel)
  front(
    sign(title, '#' + accent.toString(16), '#f9f4d9', wide * 1.75),
    -3.358,
    3.124,
    0,
    wide - 0.069,
    0.465,
    1.02,
  )
  if (!shop) box(black, -3.49, 2.575, 0, 0.85, 0.1, 2.33)
  if (!shop) box(snow, -3.5, 2.66, 0, 0.88, 0.083, 2.39)
  box(lamp, -3.59, 2.501, 0, 0.182, 0.056, 1.12, bulbs)
  if (shop) {
    for (let k = -8; k <= 8; k++)
      box(k % 2 === 0 ? accent : 0xf0d999, -4.077, 2.454, k * 0.345, 0.073, 0.198, 0.346)
    box(accent, -3.53, 2.567, 0, 1.144, 0.103, 5.89)
    box(snow, -3.53, 2.67, 0, 1.19, 0.102, 5.92)
  }
  if (pharmacy || i === 5) {
    // Projecting illuminated cross, visible from both directions on the approach.
    for (const dy of [-0.23, 0.23]) box(black, -3.601, 3.38 + dy, 3.44, 1.11, 0.065, 0.076)
    for (const [w, h] of [
      [1.14, 0.36],
      [0.36, 1.14],
    ]) {
      const yaw = -0.61
      B.box(black, x - 4.26, 3.39, z + 3.44, w + 0.09, h + 0.09, 0.173, yaw)
      B.box(pharmacy ? 0x32f59c : 0xff5746, x - 4.26, 3.39, z + 3.44, w, h, 0.195, yaw, bulbs)
    }
    spots.push({
      x: x - 4.25,
      y: 2.86,
      z: z + 3.46,
      color: pharmacy ? 0x40fda8 : 0xff6044,
      intensity: 9,
      distance: 5,
      priority: 2,
    })
  } else if (relay) {
    for (let k = -1; k <= 1; k++) {
      box(0x626569, 0.61, 3.89, k * 1.45, 0.71, 0.638, 0.71, shutter)
      box(black, 0.61, 4.216, k * 1.45, 0.932, 0.088, 0.93)
      box(snow, 0.61, 4.32, k * 1.45, 0.966, 0.128, 0.96)
    }
  }
  // Distinct mission equipment within the same collision volumes.
  box(0x7d6953, 0, 0.474, 1.04, 1.386, 0.677, 0.804, wall)
  box(0x514b44, 0, 0.838, 1.04, 1.427, 0.065, 0.834)
  for (const dz of [0.805, 1.289]) box(0x373837, 0, 0.49, dz, 1.402, 0.746, 0.055)
  B.add(flat, shade, 0xffffff, x + 0.4, 0.149, z + 0.34, 3.72, 1, 3.95)
  if (relay) {
    box(0x525e5c, 0.629, 1.327, 0, 1.335, 2.39, 1.217, shutter)
    box(black, -0.061, 1.667, 0, 0.096, 1.168, 1.11)
    box(0x6d7476, -0.113, 1.81, 0, 0.038, 0.291, 1.023)
    for (let j = 0; j < 5; j++)
      box(j % 2 ? 0x51b787 : 0xff9647, -0.14, 1.81, (j - 2) * 0.191, 0.061, 0.095, 0.102, bulbs)
    for (let j = 0; j < 11; j++) box(0x656663, -0.125, 1.16 + j * 0.032, 0, 0.034, 0.015, 0.852)
    front(
      sign(i === 1 ? '04   /   02' : '19   /   02', '#212723', '#e2c788', 4),
      -0.13,
      2.095,
      0,
      0.686,
      0.155,
      0.39,
    )
  } else {
    // Service desk, cash register and a small stack of paper tickets.
    box(accent, 0.565, 0.592, 0, 1.232, 0.917, 1.319, shutter)
    box(0x44332a, 0.567, 1.081, 0, 1.359, 0.096, 1.402, enamel)
    box(0xc7bfab, 0.428, 1.246, -0.21, 0.357, 0.251, 0.416, enamel)
    box(black, 0.436, 1.457, -0.21, 0.157, 0.181, 0.415)
    front(sign('02   03.17', '#192122', '#c5f8cb', 3), 0.35, 1.461, -0.21, 0.39, 0.128, 0.76)
    for (let j = 0; j < 4; j++) box(0xe7d2ab, 0.184, 1.14 + j * 0.018, 0.362, 0.27, 0.016, 0.317)
    box(0x866343, 0.12, 0.941, 1.061, 0.618, 0.151, 0.616)
  }
  plane(B.group, sign(note, '#e1cf9e', '#242325', 5), x - 0.83, 1.776, z - 3.846, 2.41, 0.481, 0, 0.14)
  spots.push(
    { x: x - 1.15, y: 2.74, z: z + 0.122, color: lamp, intensity: 15, distance: 6.4, priority: 5 },
    { x: x - 4.04, y: 2.328, z, color: lamp, intensity: 11.5, distance: 6.36, priority: 4 },
  )
  B.add(flat, spill, lamp, x - 3.81, 0.151, z, 4.52, 1, 2.29)
  if (i) {
    // At Saulėtekis the route curves towards the shelter. Reserve a walkable
    // strip beyond the curb for the whole canopy, including its outboard end.
    const sx = Math.max(x - 5.06, line(sites[i].s - 9.5, b) + 5.73)
    shelter(B, assets, spots, i, sx, z + 7)
  }
}
