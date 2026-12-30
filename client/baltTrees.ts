import * as T from 'three'
import { canvas, rng } from './art.ts'
import type { Batch } from './worldCommon.ts'

type Detail = 0 | 1 | 2
type Point = [number, number]
type Segment = { a: Point; b: Point; radius: number; snow: number }

// One radial slice of a bare crown in metres. The lower forks also drive
// the solid branches, so their twig clusters stay attached as detail changes.
function crown() {
  const rand = rng(18563)
  const strokes: Segment[] = [],
    forks: Segment[] = []
  function grow(a: Point, angle: number, length: number, radius: number, depth: number) {
    const b: Point = [a[0] + length * Math.sin(angle), a[1] + length * Math.cos(angle)]
    const segment = { a, b, radius, snow: rand() * Math.abs(Math.sin(angle)) }
    strokes.push(segment)
    if (depth === 8) forks.push(segment)
    if (!depth) return
    const sign = rand() < 0.5 ? -1 : 1
    // A leader turns back towards the light while the side shoot branches away.
    const up = angle * (0.74 + 0.21 * rand())
    grow(
      b,
      up - sign * (0.08 + 0.27 * rand()),
      length * (0.71 + 0.165 * rand()),
      radius * 0.765,
      depth - 1,
    )
    grow(
      b,
      up + sign * (0.39 + 0.5 * rand()),
      length * (0.57 + 0.21 * rand()),
      radius * 0.56,
      depth - 1,
    )
  }
  for (const [height, angle, length, r] of [
    [2.41, 1.06, 1.22, 0.088],
    [2.97, -0.9, 1.31, 0.083],
    [3.53, 0.41, 1.44, 0.079],
    [4.23, -0.49, 1.26, 0.072],
    [4.84, 1.15, 1.14, 0.064],
    [5.47, -1.12, 0.96, 0.057],
    [6.22, 0.58, 0.88, 0.045],
    [6.91, -0.27, 0.83, 0.038],
  ])
    grow([0, height], angle, length, r, 8)

  const bottom = 2.2
  let half = 0,
    top = 0
  for (const { b } of strokes) {
    half = Math.max(half, Math.abs(b[0]) + 0.1)
    top = Math.max(top, b[1] + 0.1)
  }
  const map = canvas(1024, 1024, (g) => {
    g.scale(512 / half, -1024 / (top - bottom))
    g.translate(half, -top)
    g.lineCap = 'round'
    for (const { a, b, radius, snow } of strokes) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1]
      const bend = radius > 0.035 ? 0 : (rand() - 0.5) * 0.21
      const mx = a[0] + 0.54 * dx - bend * dy,
        my = a[1] + 0.54 * dy + bend * dx
      g.strokeStyle = rand() < 0.28 ? '#665a50' : '#413932'
      g.lineWidth = Math.max(0.0065, radius * 1.6)
      g.beginPath()
      g.moveTo(...a)
      g.lineTo(mx, my)
      g.lineTo(...b)
      g.stroke()
      // Broken ribbons of snow collect mainly on the upper side of shallow forks.
      if (snow > 0.14 && radius > 0.003) {
        const rise = radius * 0.75
        g.lineWidth = 0.011 + radius * Math.min(0.38 + snow, 0.88)
        g.strokeStyle = snow > 0.38 ? '#f2f4fa' : '#cdd5de'
        g.beginPath()
        g.moveTo(a[0] + dx * 0.1, a[1] + dy * 0.1 + rise)
        g.lineTo(mx, my + rise)
        g.lineTo(b[0] - dx * 0.09, b[1] - dy * 0.09 + rise * 0.63)
        g.stroke()
      }
    }
  })
  map.anisotropy = 2
  return { map, forks, half, top, bottom }
}

function wood() {
  const map = canvas(256, 512, (g) => {
    const rand = rng(51291)
    g.fillStyle = '#6e6053'
    g.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 3900; i++) {
      const x = rand() * 256,
        y = rand() * 512,
        h = rand() ** 2 * 65 + 2
      g.strokeStyle = rand() < 0.6 ? '#211e1d56' : '#c2bfb454'
      g.lineWidth = 0.4 + rand() * 2.8
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 4 * rand() - 2, y + h * 0.38)
      g.lineTo(x + 4 * rand() - 2, y + h)
      g.stroke()
    }
  })
  map.wrapT = T.RepeatWrapping
  return new T.MeshStandardMaterial({ map, roughness: 0.97, bumpMap: map, bumpScale: 0.013 })
}

// Stitch tapered rings into a shared stem, root flare and thicker branch wood.
function skeleton(lod: Detail, forks: Segment[], planes: number) {
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = []
  function limb(path: [number, number, number][], sides: number, yaw: number) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const dx = path[1][0] - path[0][0],
      dy = path[1][1] - path[0][1]
    const len = Math.hypot(dx, dy)
    for (let row = 0; row < path.length; row++) {
      const [x, y, r] = path[row]
      for (let i = 0; i <= sides; i++) {
        const angle = (i * 2 * Math.PI) / sides
        const reach = r * (1 + (y < 0.6 ? 0.16 : 0.05) * Math.sin(3 * angle))
        const radial = Math.cos(angle) * reach,
          z = Math.sin(angle) * reach
        const across = x + (dy / len) * radial,
          height = y - (dx / len) * radial
        const v = pos.length / 3
        pos.push(across * c + z * s, height, z * c - across * s)
        uv.push(i / sides, y * 0.56)
        if (row && i) index.push(v - sides - 2, v - 1, v, v, v - sides - 1, v - sides - 2)
      }
    }
  }
  const base: [number, number, number] = [0, -0.23, 0.27],
    tip: [number, number, number] = [0, 7.17, 0.024]
  if (!lod) limb([base, tip], 4, 0)
  else if (lod === 1) limb([base, [0, 0.6, 0.178], [0, 3.8, 0.12], tip], 6, 0)
  else {
    limb(
      [
        base,
        [0, 0.12, 0.224],
        [0.017, 0.61, 0.185],
        [-0.022, 1.9, 0.17],
        [0, 2.52, 0.154],
        [0, 4.24, 0.106],
        [0, 5.86, 0.07],
        tip,
      ],
      9,
      0,
    )
    for (let i = 0; i < planes; i++) {
      const { scale, offset, yaw } = bands[i]
      for (const { a, b, radius } of forks) {
        limb(
          [
            [0, a[1] + offset, radius],
            [b[0] * scale, b[1] + offset, radius * 0.68],
          ],
          4,
          yaw,
        )
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

const bands = [
  { yaw: 0, scale: 1, offset: 0 },
  { yaw: 1.56, scale: 0.88, offset: -0.16 },
  { yaw: 3.89, scale: 0.96, offset: 0.21 },
]

function vegetation() {
  const { map, forks, half, top, bottom } = crown()
  const twigs = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.29,
    name: 'TwigsMat',
  })
  const bark = wood()
  function model(lod: Detail) {
    const planes = lod ? 3 : 2
    const pos: number[] = [],
      uv: number[] = [],
      index: number[] = []
    for (let i = 0; i < planes; i++) {
      const { scale, offset, yaw } = bands[i]
      const c = Math.cos(yaw),
        s = Math.sin(yaw)
      // Fold the outer tips of each slice so a nearby crown has volume edge-on.
      const k = lod === 2 ? [-1, -0.42, 0.42, 1] : [-1, 1]
      for (let j = 0; j < k.length; j++) {
        const t = k[j],
          x = half * t * scale
        const z = lod === 2 && Math.abs(t) === 1 ? 0.49 * t : 0
        const v = pos.length / 3
        for (const h of [bottom, top]) pos.push(x * c + z * s, h + offset, z * c - x * s)
        uv.push((t + 1) / 2, 0, (t + 1) / 2, 1)
        if (j) index.push(v - 2, v, v + 1, v + 1, v - 1, v - 2)
      }
    }
    const cards = new T.BufferGeometry()
    cards.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    cards.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    cards.setIndex(index)
    cards.computeVertexNormals()
    return { cards, trunk: skeleton(lod, forks, planes) }
  }
  // Small courtyard trees grow towards the open walk (-Z). Shorten the
  // wall-facing branches and their attached sprays together, leaving the
  // trunk round. These three variants share bark and twig maps with the park.
  function sheltered(lod: Detail) {
    const level = model(lod)
    for (const mesh of [level.cards, level.trunk]) {
      const p = mesh.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const d = p.getZ(i)
        if (d > 0.27) p.setZ(i, 0.27 + (d - 0.27) * 0.32)
      }
      mesh.computeVertexNormals()
    }
    return level
  }
  const wall: ReturnType<typeof model>[] = []
  return {
    twigs,
    bark,
    levels: [model(0), model(1), model(2)],
    wall: (lod: Detail) => (wall[lod] ??= sheltered(lod)),
  }
}

let assets: ReturnType<typeof vegetation> | undefined
const tint = [0xedd9ca, 0xdfdad8, 0xfff8ec, 0xd8d1c9, 0xe7e9e9]

// Ground contact and the tree seed come from the caller at every detail level.
// Heights, age, aspect and branching are visual estimates, not inventory data.
export function tree(B: Batch, x: number, y: number, z: number, seed: number, lod: Detail, size = 1) {
  const { twigs, bark, levels } = (assets ??= vegetation())
  const { cards, trunk } = levels[lod]
  const key = Number.isInteger(seed) ? seed : Math.floor(seed * 0x100000000)
  const rand = rng(Math.imul(key ^ (key >>> 16), 0x7feb352d))
  const height = size * (0.62 + 0.83 * rand())
  const girth = height * (0.7 + 0.43 * rand())
  const sx = girth * (0.92 + 0.19 * rand()),
    sz = girth * (0.86 + 0.25 * rand())
  const yaw = rand() * Math.PI * 2,
    colour = tint[Math.floor(rand() * tint.length)]
  B.add(trunk, bark, colour, x, y, z, sx, height, sz, yaw, undefined, lod === 2)
  B.add(cards, twigs, colour, x, y, z, sx, height, sz, yaw)
}

export function wallTree(B: Batch, x: number, y: number, z: number, radius: number, lod: Detail) {
  const { twigs, bark, wall } = (assets ??= vegetation())
  const { cards, trunk } = wall(lod)
  const width = radius / 0.18
  const height = width * (1.09 + 0.12 * Math.sin(x * 5))
  const lean = new T.Quaternion().setFromEuler(
    new T.Euler(-0.06, 0.35 * Math.cos(x), 0.098 * Math.sin(x * 3), 'ZXY'),
  )
  B.add(trunk, bark, 0xd7c8b3, x, y, z, width, height, width, 0, lean, lod === 2)
  B.add(cards, twigs, 0xe3dbce, x, y, z, width, height, width, 0, lean)
}
