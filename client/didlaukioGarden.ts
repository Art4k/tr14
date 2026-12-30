import * as T from 'three'
import { gardenTrees, paving } from '../shared/didlaukio27.ts'
import { ground } from '../shared/baltGeo.ts'
import { canvas, rng } from './art.ts'
import { Surface } from './baltRoads.ts'
import { noise } from './baltSnow.ts'
import { wallTree } from './baltTrees.ts'
import { gardenSnow } from './baltWinter.ts'
import { slabHeight } from './didlaukioPaving.ts'
import { pavementWear } from './didlaukioWear.ts'
import { gardenDepth } from './didlaukioSnow.ts'
import type { Batch } from './worldCommon.ts'

type Tier = 0 | 1 | 2

// One continuous mesh across the tile boundary. Sink the fringe under the
// existing ground instead of drawing two coincident patches of snow.
function banks(B: Batch, lod: Tier) {
  const mesh = new Surface()
  const exposed: boolean[] = []
  const step = [0.39, 0.21, 0.114][lod]
  for (const [a, b] of [
    [350.33, 353],
    [353, 356.74],
  ]) {
    mesh.grid(Math.ceil((paving.east - paving.west) / step), Math.ceil((b - a) / step), (u, v) => {
      const x = paving.west + u * (paving.east - paving.west),
        z = b - v * (b - a)
      const depth = gardenDepth(x, z)
      exposed.push(depth > 0.01)
      const grit = noise(x * 6, z * 4)
      // Dark sand catches in the kerb face. Under the shrubs the drifts
      // take on a cool cast, particularly close to the plinth.
      const sand = Math.max(0, 1.14 - depth * 1.73) * (0.28 + grit * 0.68)
      const dirt = sand * (z < 352 ? 0.78 : 0.34)
      const shade = 0.81 - Math.max(0, z - 354.25) * 0.156 - 0.26 * noise(x * 0.69, z)
      const tone = Math.max(0.135, shade - dirt * 0.79)
      mesh.vertex(
        x,
        z,
        depth - Math.max(0, 0.055 - depth),
        u,
        v,
        tone + dirt * 0.16,
        tone + dirt * 0.09,
        tone + 0.026,
      )
    })
  }
  // Omit spans hidden under the paving and the flat parts of each
  // approach. Retain the first buried vertices for a clean intersection.
  let n = 0
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const a = mesh.idx[i],
      b = mesh.idx[i + 1],
      c = mesh.idx[i + 2]
    if (exposed[a] || exposed[b] || exposed[c]) {
      mesh.idx[n++] = a
      mesh.idx[n++] = b
      mesh.idx[n++] = c
    }
  }
  mesh.idx.length = n
  mesh.finish(B.group, gardenSnow)
}

type Growth = 'straw' | 'dogwood' | 'juniper'

// Reusable sprays, drawn from the root up. Bare sprays keep a few dry
// leaves, while the much shorter evergreen tips carry small shelves of snow.
function spray(kind: Growth) {
  const random = rng({ straw: 781, dogwood: 2443, juniper: 624 }[kind])
  const evergreen = kind === 'juniper'
  const map = canvas(512, 512, (g) => {
    g.lineCap = 'round'
    const stroke = (x: number, y: number, u: number, v: number, w: number, color: string) => {
      g.strokeStyle = color
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(u, v)
      g.stroke()
    }
    function grow(x: number, y: number, angle: number, length: number, depth: number) {
      const dx = Math.sin(angle) * length,
        dy = -Math.cos(angle) * length
      const u = x + dx,
        v = y + dy
      stroke(x, y, u, v, 1.9 + depth * 0.84, evergreen ? '#524d3b' : depth > 2 ? '#513f33' : '#783f2c')
      if (evergreen && depth <= 2) {
        for (let i = 0; i < 42; i++) {
          const t = random(),
            a = angle + (random() - 0.5) * 2.6
          const px = x + dx * t,
            py = y + dy * t,
            len = 8 + random() * 17
          stroke(
            px,
            py,
            px + len * Math.sin(a),
            py - len * Math.cos(a),
            3 + random() * 3,
            random() < 0.57 ? '#304439' : '#53604c',
          )
        }
      }
      if (!depth) {
        if (!evergreen && random() < 0.13) {
          g.fillStyle = random() < 0.5 ? '#925d36' : '#5a3725'
          g.beginPath()
          g.ellipse(u, v, 4, 9, random() * Math.PI, 0, Math.PI * 2)
          g.fill()
        }
        return
      }
      const side = random() < 0.5 ? -1 : 1
      grow(u, v, angle * 0.81 + side * 0.24, length * (0.68 + random() * 0.16), depth - 1)
      grow(
        x + 0.68 * dx,
        y + 0.68 * dy,
        angle * 0.86 - side * (0.37 + random() * 0.49),
        length * 0.66,
        depth - 1,
      )
      if (Math.abs(dx) > 0.42 * length && random() < (evergreen ? 0.79 : 0.29)) {
        // A broken cap above the needles, never a solid white stick.
        const clumps = evergreen ? 9 : 4
        for (let i = 0; i < clumps; i++) {
          const t = 0.16 + random() * 0.85
          const a = x + t * dx,
            b = y + t * dy - (evergreen ? 11 : 2),
            r = evergreen ? 3 + random() * 10 : 1.75
          stroke(a, b, a + r * 0.55, b - 0.8, r * 1.54, '#acb8c5')
          stroke(a, b - r * 0.46, a + r * 0.67, b - r * 0.51, r, '#e1e6ee')
        }
      }
    }
    if (kind !== 'straw') {
      for (let i = -5; i <= 5; i++)
        grow(
          256 + i * 6,
          514,
          i * 0.145 + random() * 0.09,
          (108 - Math.abs(i) * 6) * (0.83 + random() * 0.3),
          5,
        )
      return
    }
    for (let i = 0; i < 75; i++) {
      const side = random() - 0.5,
        len = 120 + random() * 341
      const x = 256 + side * 90,
        dx = side * len
      g.beginPath()
      g.moveTo(x, 514)
      const y = 514 - len + Math.abs(dx) * 0.87
      g.quadraticCurveTo(x + dx * 0.27, 514 - len * 0.9, x + dx, y)
      g.lineWidth = 2 + random() * 4
      g.strokeStyle = random() < 0.5 ? '#936c45' : '#cfac70'
      g.stroke()
      if (random() < 0.22) stroke(x + dx, y, x + dx * 1.09, y - 19, 7, '#bd965d')
    }
  })
  return new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.32 })
}

const sprays: Partial<Record<Growth, T.MeshLambertMaterial>> = {}
const blade = new T.PlaneGeometry(1, 1, 4, 2).translate(0, 0.5, 0)
const vertices = blade.getAttribute('position')
for (let i = 0; i < vertices.count; i++) {
  const u = vertices.getX(i),
    v = vertices.getY(i)
  // Curl each tip outwards so the spray has depth when seen edge-on.
  vertices.setZ(i, Math.sin(u * 7) * v * 0.24 - 0.18 * v * v)
  vertices.setX(i, u * (0.62 + v * 0.66))
}
blade.computeVertexNormals()

export function winterGarden(B: Batch, lod: Tier) {
  banks(B, lod)
  for (const [x, z, r] of gardenTrees) wallTree(B, x, ground(x, z), z, r, lod)
  const random = rng(2789)
  function plant(kind: Growth, x: number, z: number, width: number, h: number) {
    const mat = (sprays[kind] ??= spray(kind))
    const y = ground(x, z) + gardenDepth(x, z) * 0.68
    const yaw = random() * Math.PI
    for (let i = 0; i < 4; i++) {
      const angle = yaw + i * 2.4
      const height = h * (0.76 + random() * 0.41)
      if (i >= 2 + lod) continue
      B.add(
        blade,
        mat,
        [0xe6ded4, 0xffffff, 0xccc6c1, 0xf4eee2][i],
        x + Math.sin(angle) * width * 0.12,
        y - 0.05,
        z + Math.cos(angle) * width * 0.1,
        width,
        height,
        width,
        angle,
      )
    }
  }

  // Group larger plants in the gaps between low balconies. Keep the
  // shutter and the sightlines from each set of steps clear.
  for (const [x, z, w, h] of [
    [-98.11, 355.45, 1.23, 1.63],
    [-96.8, 355.19, 1.17, 0.96],
    [-95.48, 355.64, 1.28, 1.52],
    [-94.56, 355.12, 0.81, 0.89],
    [-90.16, 354.94, 0.66, 0.7],
    [-82.36, 354.98, 0.84, 0.72],
    [-80.42, 355, 1.04, 1.47],
    [-79.49, 355.51, 1.56, 2.38],
    [-78.41, 355.57, 1.92, 2.95],
    [-77.13, 355.66, 1.54, 2.48],
    [-75.71, 355.39, 1.58, 1.61],
    [-73.75, 355.62, 1.65, 2.26],
    [-72.62, 355.14, 1.59, 1.98],
    [-71.36, 355.67, 1.4, 1.76],
    [-70.29, 354.99, 0.97, 1.28],
    [-67.77, 354.89, 0.85, 0.67],
    [-59.71, 355.02, 0.92, 1.14],
    [-56.34, 355.11, 1.16, 1.73],
    [-55.49, 355.71, 1.69, 2.08],
    [-53.33, 355.4, 1.19, 1.82],
  ])
    plant('dogwood', x, z, w, h)

  for (const [x, z, w] of [
    [-97.09, 354.98, 1.23],
    [-95.97, 355.18, 1.52],
    [-94.92, 355, 0.91],
    [-91.35, 354.92, 0.75],
    [-81.65, 354.83, 0.69],
    [-79.67, 355.03, 1.33],
    [-77.54, 355.16, 1.51],
    [-76.77, 354.92, 0.98],
    [-74.93, 355.25, 1.43],
    [-73.76, 354.93, 0.99],
    [-71.12, 355.16, 1.18],
    [-68.99, 354.92, 0.79],
    [-59.28, 354.98, 1.03],
    [-55.08, 355, 1.47],
    [-52.83, 355.14, 1.13],
  ])
    plant('juniper', x, z, w, w * (0.56 + random() * 0.32))

  if (!lod) return
  pavementWear(B, lod)
  if (lod === 2) crumbs(B)
  for (let i = 0; i < 78; i++) {
    const x = -98.42 + 46.35 * random()
    if (Math.min(Math.abs(x + 86.73), Math.abs(x + 63.67)) < 2.55) continue
    const z = 354.55 + random() * 0.72
    for (let j = 0; j < 3; j++)
      plant('straw', x + 0.19 * j, z + 0.13 * random(), 0.24 + random() * 0.46, 0.21 + 0.5 * random())
  }
}

// Small broken clods spill past the shovel line. Bury their bottom half
// so fragments follow individual slab heights, even on the downhill leg.
const clod = new T.IcosahedronGeometry(0.5)
const crust = new T.MeshStandardMaterial({ roughness: 0.91, flatShading: true })
function crumbs(B: Batch) {
  const random = rng(6198)
  for (let i = 0; i < 76; i++) {
    const x = paving.west + random() * (paving.east - paving.west)
    const side = random() < 0.6 ? 1 : -1
    let z = side > 0 ? 354.53 : 351.89
    if (gardenDepth(x, z) < 0.135) continue
    while (gardenDepth(x, z) > 0.105) z -= side * 0.05
    for (let n = 0; n < 10; n++) {
      const a = x + (random() - 0.5) * 0.68,
        b = z - side * random() ** 2 * 0.29
      if (b <= 352 || b >= 354.5) continue
      const size = (0.018 + random() ** 2 * 0.128) * (n < 3 ? 1 : 0.5)
      const y = slabHeight(a, b, ground)
      if (y + size * 0.26 < ground(a, b) + gardenDepth(a, b)) continue
      const tint = random() < 0.15 ? 0x81796a : random() < 0.4 ? 0xb7b5b1 : 0xd9e1e9
      B.add(clod, crust, tint, a, y, b, size, size * 0.69, size * 0.82, random() * 6.28)
    }
  }
}
