import * as T from 'three'
import { canvas, plane, rng, sign } from './art.ts'
import type { Batch, LightSpot } from './city.ts'
import type { WorldAssets } from './worldAssets.ts'
import { mail, outpost } from '../shared/expedition.ts'
import { line } from '../shared/route.ts'

const lit = new T.MeshBasicMaterial()

// Lit ticket windows at the ends of the side streets. The yellow enamel box
// is the common landmark. Each window contains a different little shop.
export function collection(B: Batch, assets: WorldAssets, i: number, b: number, lights: LightSpot[]) {
  const { x, z } = outpost(i, b)
  const shop = mail[i],
    dir = Math.sign(shop.dx)
  const color = [0x254556, 0x793c3e, 0x2a484e, 0x93492b, 0x38584a, 0x325473][i]
  const random = rng(426 + i)
  const box = (
    c: number,
    dx: number,
    y: number,
    dz: number,
    w: number,
    h: number,
    d: number,
    m?: T.Material,
  ) => B.box(c, x + dx, y, z + dz, w, h, d, 0, m)
  box(0x5b5751, 0, 0.11, 2.55, 3.75, 0.28, 3.55)
  box(0xb7bdbe, 0, 0.263, 2.55, 3.79, 0.035, 3.58)
  box(0x41403a, 0, 0.31, 1.26, 0.61, 0.12, 0.64)
  for (const d of [-1, 1]) {
    box(0x9ca6a8, d * 1.29, 0.109, 0.68, 0.91, 0.19, 0.39)
    box(0xd2dce4, d * 1.29, 0.205, 0.68, 0.91, 0.056, 0.4)
  }
  box(color, 0, 0.73, 3, 3.5, 0.9, 2.4)
  box(0x28262a, 0, 1.56, 3.64, 3.43, 1.62, 1.08)
  for (let n = 0; n < 28; n++) box(color, -1.69 + n * 0.125, 0.68, 1.78, 0.084, 0.79, 0.055)
  for (const d of [-1, 1]) {
    box(color, 1.66 * d, 1.78, 2.94, 0.18, 1.41, 2.36)
    box(0x373130, 0.86 * d, 1.76, 1.8, 0.046, 1.23, 0.1)
    box(0x9a9585, 0, 1.74 + d * 0.54, 1.85, 3.4, 0.046, 0.16)
  }
  box(0x756955, 0, 1.24, 2.36, 3.4, 0.09, 1.7)
  box(0xd3dadb, 0, 1.3, 1.59, 3.38, 0.05, 0.22)
  box(0x615e52, 0, 1.75, 2.59, 3.2, 0.045, 0.67)
  for (let r = 0; r < 2; r++)
    for (let n = 0; n < 16; n++) {
      const h = (i === 3 ? 0.1 : 0.22) + random() * 0.2
      const c = [0xb96c47, 0x486367, 0xe6dcb1, 0xd4a660, 0x83645a][Math.floor(random() * 5)]
      const at = -1.42 + n * 0.19
      if (i === 4) {
        box(0x395b42, at, 1.38 + r * 0.48, 2.44, 0.032, 0.29, 0.035)
        box(c, at, 1.55 + r * 0.48 + random() * 0.1, 2.44, 0.13, 0.14, 0.12)
      } else {
        box(i === 3 ? 0xab6b37 : c, at, 1.29 + r * 0.49 + h / 2, 2.44, 0.16, h, 0.23)
        box(0xe4d8c0, at, 1.33 + r * 0.49, 2.311, 0.116, 0.022, 0.01)
      }
    }
  box(0xffc270, 0, 2.26, 2, 2.8, 0.04, 0.06, lit)
  box(color, 0, 2.59, 2.88, 3.65, 0.53, 2.5)
  box(0x25272a, 0, 2.92, 2.84, 4, 0.19, 2.95)
  box(0xd6e0e9, 0, 3.08, 2.84, 4.07, 0.2, 3.01)
  for (let j = 0; j < 20; j++)
    box(0xd1ddeb, random() * 3.92 - 1.96, 2.99, 1.37, 0.024, 0.1 + random() * 0.34, 0.021)
  const name = sign(shop.sign, '#272d30', '#ffcf80', 7)
  plane(B.group, name, x, 2.6, z + 1.605, 3.36, 0.448, Math.PI, 0.94)
  // An illuminated two-sided blade, visible from the trolleybus.
  const badge = canvas(256, 304, (g) => {
    g.fillStyle = '#ffb539'
    g.fillRect(0, 0, 256, 304)
    g.strokeStyle = '#2d302b'
    g.lineWidth = 12
    g.strokeRect(36, 38, 184, 122)
    g.beginPath()
    g.moveTo(36, 38)
    g.lineTo(128, 115)
    g.lineTo(220, 38)
    g.stroke()
    g.fillStyle = '#222b31'
    g.font = 'bold 76px sans-serif'
    g.textAlign = 'center'
    g.fillText('0' + (i + 1), 128, 262)
  })
  box(0x383537, -dir * 1.77, 3.3, 1.57, 0.087, 1.7, 0.086)
  box(0x352e27, -dir * 1.77, 3.74, 1.57, 0.112, 1.27, 1.1)
  box(0xd9e6ef, -dir * 1.77, 4.4, 1.57, 0.143, 0.09, 1.13)
  plane(B.group, badge, x - dir * 1.832, 3.74, z + 1.57, 1.03, 1.22, (-dir * Math.PI) / 2, 1.05)
  const poster = canvas(256, 364, (g) => {
    const inks = ['#345875', '#833633', '#335e64', '#9f562e', '#3f6344', '#40537a']
    g.fillStyle = '#eee3c5'
    g.fillRect(0, 0, 256, 364)
    g.fillStyle = inks[i]
    g.fillRect(12, 12, 232, 340)
    g.fillStyle = '#f8c56d'
    g.beginPath()
    g.arc(127, 130, 79, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#edf3eb'
    g.font = 'bold 33px sans-serif'
    g.textAlign = 'center'
    g.fillText(shop.sign, 128, 291, 205)
    g.font = '20px monospace'
    g.fillText('VILNIUS  /  0' + (i + 1), 128, 325)
    for (let j = 0; j < 20; j++) {
      g.fillStyle = j % 3 === 0 ? '#142e3c' : '#2e4657'
      const top = 130 + random() * 77
      g.fillRect(13 + 11.5 * j, top, 12, 253 - top)
      g.fillStyle = '#dda55b'
      g.fillRect(16 + 11.5 * j, top + 8, 4, 5)
    }
  })
  plane(B.group, poster, x - dir * 1.759, 1.65, z + 2.94, 1.29, 1.83, (-dir * Math.PI) / 2, 0.53)
  box(0xd88c1b, 0, 0.91, 1.26, 0.79, 1.21, 0.57)
  box(0xffbf35, 0, 1.46, 1.2, 0.84, 0.21, 0.56)
  box(0x1d2829, 0, 1.404, 0.904, 0.58, 0.08, 0.04)
  box(0xe4e9e9, 0, 1.6, 1.24, 0.86, 0.116, 0.65)
  plane(B.group, badge, x, 1, z + 0.961, 0.385, 0.457, Math.PI, 0.55)
  lights.push({ x, y: 2.08, z: z + 1.08, color: 0xffbd70, distance: 11, intensity: 44, priority: 3 })
  // Wayfinding plate and compacted piles of dirty snow on the approach.
  // End the lane with snow-capped concrete panels and an old pedestrian stair.
  // At the fork keep the stairs off the other alignment.
  const end = line(shop.s, b) + dir * 56
  if (Math.abs(end - line(shop.s, 1 - b)) > 14) {
    for (const side of [-1, 1]) {
      B.box(0x6a6b69, end, 0.55, z + side * 3.44, 1, 1.44, 4.8)
      B.box(0xc8d4e5, end, 1.32, z + side * 3.44, 1.09, 0.12, 4.84)
      B.asset(assets, 'SpruceMed', end + dir * 2.9, -0.08, z + side * 3.89, 0.8, 1.15, 1.12, 1.1)
      B.asset(assets, 'BirchTree', end + dir * 4.8, -0.08, z + side * 2.7, 0.2, 0.9, 1, 0.85)
      for (let step = 0; step < 5; step++) {
        if (side === 1)
          B.box(
            0x838991,
            end - dir * (2 - step * 0.44),
            step * 0.135,
            z,
            0.45,
            0.27 + step * 0.09,
            2.09,
          )
        if (step % 2 === 0)
          B.box(
            0x2a343a,
            end - dir * (2 - step * 0.44),
            0.6 + step * 0.17,
            z + side * 1,
            0.053,
            1,
            0.053,
          )
      }
      B.rod(
        0x333333,
        new T.Vector3(end - dir * 2, 1.1, z + side),
        new T.Vector3(end, 1.85, z + side),
        0.038,
      )
    }
  }
  const xx = line(shop.s, b) + dir * 6.4
  B.box(0x55595a, xx, 1.47, z - 3.98, 0.083, 2.94, 0.083)
  plane(
    B.group,
    sign(dir > 0 ? 'PAŠTAS  →' : '←  PAŠTAS', '#1f414e', '#ffde93', 4),
    xx,
    2.61,
    z - 3.91,
    2.22,
    0.55,
    0,
    0.68,
  )
  for (const side of [-1, 1])
    for (let n = 0; n < 5; n++) {
      const reach = 13 + n * 8 + random() * 2
      if (side === 1 && Math.abs(reach - Math.abs(shop.dx)) < 6) continue
      const px = line(shop.s, b) + dir * reach
      B.asset(
        assets,
        'SnowbankLong',
        px,
        -0.12,
        z + side * 4.68,
        Math.PI / 2,
        0.83,
        0.88 + random() * 0.3,
        0.87,
        0xb7b0a1,
      )
    }
}
