import * as T from 'three'
import { paving } from '../shared/didlaukio27.ts'
import { ground } from '../shared/baltGeo.ts'
import { canvas, rng } from './art.ts'
import { tilt } from './baltRoads.ts'
import { slabHeight } from './didlaukioPaving.ts'
import { gardenDepth } from './didlaukioSnow.ts'
import { flat, shade } from './nature.ts'
import type { Batch } from './worldCommon.ts'

function footprint() {
  const random = rng(3651)
  const map = canvas(128, 256, (g) => {
    // The compressed rim is brighter than the thin film of grit in the
    // recess. Break up both the rim and the lugs with flecks of fresh snow.
    const sole = new Path2D(
      'M26 83 Q18 18 61 19 Q112 14 99 97 L90 138 L38 140 Z M36 155 L91 155 Q107 235 62 232 Q19 234 36 155Z',
    )
    g.shadowBlur = 10
    g.shadowColor = '#182133'
    g.fillStyle = 'rgba(71,75,79,.54)'
    g.fill(sole)
    g.lineWidth = 5
    g.strokeStyle = 'rgba(210,221,225,.55)'
    g.stroke(sole)
    g.shadowBlur = 0
    g.clip(sole)
    g.lineWidth = 11
    g.strokeStyle = '#373431'
    for (let i = 0; i < 12; i++) {
      const y = 25 + 17 * i
      g.beginPath()
      g.moveTo(20, y)
      g.lineTo(57, y + 11)
      g.moveTo(70, y + 11)
      g.lineTo(112, y)
      g.stroke()
    }
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 1270; i++) {
      g.globalAlpha = random()
      g.fillRect(random() * 128, random() * 256, 2 + random() * 5, 2 + random() * 6)
    }
  })
  return new T.MeshLambertMaterial({
    map,
    transparent: true,
    opacity: 0.81,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
}

function rubbish() {
  // Bend and buckle the edges so a receipt catches light at grazing angles.
  const sheet = new T.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2)
  const p = sheet.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getZ(i)
    p.setY(i, 0.42 * v * v + 0.14 * Math.abs(u) + 0.029 * Math.sin(43 * v + 7 * u))
  }
  sheet.computeVertexNormals()
  const receipt = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    map: canvas(128, 256, (g) => {
      g.fillStyle = '#efe5cf'
      g.fillRect(0, 0, 128, 256)
      g.fillStyle = '#6d635b'
      g.fillRect(33, 14, 62, 11)
      for (let i = 0; i < 13; i++) {
        g.fillRect(12, 46 + i * 10, 41 + ((i * 19) % 37), 3)
        g.fillRect(92, 46 + i * 10, 22, 3)
      }
      for (let i = 15; i < 113; i += 4) g.fillRect(i, 197, 1 + (i % 3), 29)
    }),
  })
  const can = new T.CylinderGeometry(0.032, 0.032, 0.148, 14, 6).rotateX(Math.PI / 2)
  const v = can.getAttribute('position')
  for (let i = 0; i < v.count; i++) {
    const z = v.getZ(i)
    if (Math.abs(z) < 0.04 && v.getY(i) > 0) v.setY(i, v.getY(i) * (0.57 + Math.sin(z * 61) * 0.23))
  }
  can.computeVertexNormals()
  const tin = new T.MeshStandardMaterial({
    metalness: 0.36,
    roughness: 0.41,
    map: canvas(128, 256, (g) => {
      g.save()
      g.scale(1, 0.75)
      g.fillStyle = '#c6c5be'
      g.fillRect(0, 0, 128, 256)
      g.fillStyle = '#912e1d'
      g.fillRect(0, 16, 128, 224)
      g.fillStyle = '#e3c28b'
      for (let y = 54; y < 175; y += 83) g.fillRect(0, y, 128, 12)
      g.fillRect(0, 86, 128, 26)
      g.fillStyle = '#381f14'
      g.fillRect(0, 122, 128, 11)
      g.restore()
      // The bottom strip of the map holds the rolled rim and pull tab.
      g.fillStyle = '#777978'
      g.fillRect(0, 192, 128, 64)
      for (const [r, c] of [
        [29, '#cac9bd'],
        [26, '#575451'],
        [24, '#98988c'],
      ] as const) {
        g.fillStyle = c
        g.beginPath()
        g.arc(32, 224, r, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = '#292624'
      g.beginPath()
      g.ellipse(32, 211, 9, 6, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#dad7c4'
      g.fillRect(27, 217, 10, 16)
    }),
  })
  const uv = can.getAttribute('uv')
  const sideVertices = new Set<number>()
  for (let i = 0; i < can.groups[0].count; i++) sideVertices.add(can.index!.getX(i))
  for (let i = 0; i < uv.count; i++) {
    if (sideVertices.has(i)) uv.setY(i, 0.25 + uv.getY(i) * 0.75)
    else uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.25)
  }
  const leaf = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    map: canvas(64, 96, (g) => {
      g.fillStyle = '#916336'
      g.fill(new Path2D('M32 93 L29 78 Q-21 56 32 4 Q87 58 34 78 L34 93 Z'))
      g.fillStyle = '#b78450'
      g.fillRect(30, 18, 3, 69)
    }),
    alphaTest: 0.4,
  })
  return { sheet, receipt, can, tin, leaf, tread: footprint() }
}

let kit: ReturnType<typeof rubbish> | undefined
const pavement = (x: number, z: number) => slabHeight(x, z, ground)

export function pavementWear(B: Batch, lod: 1 | 2) {
  const { sheet, receipt, can, tin, leaf, tread } = (kit ??= rubbish())
  const random = rng(27527)
  // Two sets of boots crossing the lowered kerbs. Vary stride, angle
  // and lateral sway. Stop just short of each landing.
  for (const [x, z, dx, dz, count] of [
    [-87.74, 350.64, 0.05, 0.55, 7],
    [-86.74, 354.04, -0.052, -0.54, 7],
    [-64.75, 350.67, 0.082, 0.58, 6],
    [-62.41, 353.94, -0.17, -0.54, 6],
    [-95.89, 352.59, 0.53, 0.083, 16],
    [-69.14, 353.82, -0.55, -0.044, 18],
  ]) {
    const yaw = Math.PI + Math.atan2(dx, dz)
    const size = 0.88 + random() * 0.22
    for (let k = 0; k < count; k++) {
      const side = k % 2 ? -1 : 1
      const t = k + 0.11 * random()
      const a = x + t * dx + side * 0.095 * Math.cos(yaw)
      const b = z + t * dz - side * 0.095 * Math.sin(yaw)
      const angle = yaw + side * (0.08 + random() * 0.15)
      const top = b > paving.front ? pavement : ground
      if (Math.abs(b - 351.94) < 0.19 || gardenDepth(a, b) > 0.09) continue
      B.add(
        flat,
        tread,
        0xffffff,
        a,
        top(a, b) + (b > paving.front ? 0.005 : 0.023),
        b,
        size * 0.205,
        1,
        size * 0.367,
        angle,
        tilt(a, b, angle, top, 0.086),
      )
    }
  }

  const wind = rng(52982)
  // Gusts collect paper and leaf litter at the edges of the walk. Keep the
  // broad centre clean, with the largest objects beside the steps.
  for (const [x, z, kind] of [
    [-98.71, 352.47, 0],
    [-94.18, 354.03, 1],
    [-92.99, 352.29, 0],
    [-89.25, 354.19, 2],
    [-88.93, 354.08, 0],
    [-85.34, 352.32, 1],
    [-83.91, 354.05, 0],
    [-78.57, 352.53, 2],
    [-75.43, 354.01, 0],
    [-71.22, 354.11, 1],
    [-66.44, 352.42, 0],
    [-65.91, 353.89, 2],
    [-62.07, 353.66, 0],
    [-60.69, 354.21, 0],
    [-58.16, 352.28, 1],
    [-54.7, 353.98, 0],
  ]) {
    const a = wind() * Math.PI * 2
    const q = tilt(x, z, a, pavement, 0.075)
    const y = pavement(x, z)
    if (kind === 2) B.add(can, tin, 0xffffff, x, y + 0.031, z, 1, 1, 1, a, q)
    else
      B.add(
        sheet,
        receipt,
        kind ? 0xa9bbc5 : 0xffffff,
        x,
        y + 0.002,
        z,
        kind ? 0.156 : 0.087,
        0.144,
        kind ? 0.195 : 0.172,
        a,
        q,
      )
    B.add(flat, shade, 0xffffff, x, y + 0.003, z, 0.21, 1, 0.29, a, q)
    if (lod === 2)
      for (let j = 0; j < 11; j++) {
        const u = x + (random() - 0.5) * 1.51,
          v = z + (random() - 0.5) * 0.52
        if (v < 352.07 || v > 354.42 || gardenDepth(u, v) > 0.11) continue
        const turn = random() * 6.28,
          size = 0.052 + random() * 0.067
        B.add(
          sheet,
          leaf,
          j % 2 ? 0xa89576 : 0xf1d1b3,
          u,
          pavement(u, v) + 0.003,
          v,
          size * 0.65,
          size,
          size,
          turn,
          tilt(u, v, turn, pavement, 0.046),
        )
      }
  }
}
