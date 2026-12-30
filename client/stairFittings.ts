import { Parts, finish as m, type Point3 } from './stairMesh.ts'
import { stairs, firstFlat, storage, type StairCore } from '../shared/didlaukioStairs.ts'

const white = 0xffffff,
  black = 0x433d35,
  brass = 0xe6bf77
const { west, east, rear, near, far, lift, front } = stairs

function latch(p: Parts, x: number, y: number, d: number, side: number, color: number) {
  p.box(m.steel, color, x, y - 0.108, d, 0.058, 0.23, 0.016)
  p.rod(m.steel, color, [x, y + 0.052, d], [x, y + 0.052, d + 0.062], 0.017)
  p.rod(m.steel, color, [x, y + 0.052, d + 0.062], [x - side * 0.134, y + 0.048, d + 0.062], 0.013)
  p.box(m.steel, black, x, y - 0.065, d + 0.012, 0.012, 0.025, 0.01)
}

function flatDoor(p: Parts, y: number, n: number) {
  const k = (n * 37) % 13
  const panelled = k === 0 || k === 4 || n === 7 || n === 38
  const hardware = k % 3 ? 0xddd8c9 : brass
  const metal = n !== 3 && !panelled && (k === 5 || k === 7 || k === 8 || k === 10)
  const tile = metal ? m.steel : m.wood
  const c =
    n === 3
      ? 0xf2f9e3
      : metal
        ? [0x657173, 0x563732, 0x455141][n % 3]
        : panelled
          ? 0xf3ffcf
          : [0xb28876, 0xffffee, 0x976f60, 0xe6d5bd][n % 4]
  const side = n % 3 === 0 ? -1 : 1
  p.box(m.rubber, black, 0, y, 0.021, 1.095, 2.117, 0.044)
  for (const s of [-1, 1]) {
    p.box(tile, c, s * 0.493, y, 0.062, 0.081, 2.104, 0.09)
    p.box(tile, c, s * 0.541, y, 0.035, 0.025, 2.123, 0.052)
  }
  p.box(tile, c, 0, y + 2.03, 0.065, 0.94, 0.082, 0.091)
  p.box(m.steel, 0xc0ad95, 0, y + 0.004, 0.064, 0.943, 0.03, 0.14)
  p.box(tile, c, 0, y + 0.036, 0.051, 0.89, 1.981, 0.049)
  if (panelled) {
    // Raised oak fields with bevel mouldings on all four edges.
    for (let i = 0; i < 5; i++)
      for (let j = -1; j < 2; j++) {
        const x = j * 0.247,
          b = y + 0.111 + i * 0.377
        p.box(m.wood, 0xb68165, x, b, 0.081, 0.202, 0.314, 0.014)
        p.box(m.wood, c, x, b + 0.016, 0.095, 0.176, 0.282, 0.022)
        p.box(m.wood, 0xefffdc, x, b + 0.031, 0.109, 0.154, 0.252, 0.009)
      }
  } else if (metal)
    for (let i = 0; i < 5; i++)
      p.box(tile, 0x645346, 0, y + 0.24 + i * 0.378, 0.078, 0.885, 0.008, 0.005)
  for (const h of [0.23, 1.16, 1.82])
    p.rod(m.steel, hardware, [-0.45 * side, y + h, 0.106], [-0.45 * side, y + h + 0.104, 0.106], 0.012)
  latch(p, 0.405 * side, y + 0.93, 0.106, side, hardware)
  if (k % 2 === 0) p.box(m.steel, brass, 0.41 * side, y + 1.195, 0.103, 0.052, 0.078, 0.03)
  const h = y + 1.406 + 0.037 * (n % 4)
  p.box(m.steel, hardware, 0, h, 0.114, 0.05, 0.05, 0.025)
  p.box(m.rubber, 0x291e16, 0, h + 0.012, 0.129, 0.025, 0.025, 0.009)
  const u = ((n - 1) % 8) * 64,
    v = Math.floor((n - 1) / 8) * 56
  p.face(m.number, white, -0.064, y + 1.72, 0.121, 0.128, 0.092, [2 + u, 5 + v, 62 + u, 50 + v])
  if (n % 4 !== 0) {
    p.box(m.rubber, black, 0, y + 0.003, 0.343, 0.712, 0.011, 0.428)
    p.quad(
      m.mat,
      n === 7 ? 0xc73c43 : [0x948679, 0xc5c297, 0x9b3730, 0x505c52][k % 4],
      [-0.35, y + 0.015, 0.551],
      [0.35, y + 0.015, 0.551],
      [0.35, y + 0.015, 0.137],
      [-0.35, y + 0.015, 0.137],
    )
  }
  p.box(m.steel, 0x692f26, 0.586 * side, y + 1.26, 0.028, 0.061, 0.095, 0.054)
  p.box(m.plaster, 0xe8c993, 0.586 * side, y + 1.29, 0.057, 0.03, 0.03, 0.014)
}

// Four flats per landing. Two face the stair, two open off its sides.
export function gallery(p: Parts, c: StairCore, f: number, y: number) {
  const num = firstFlat(c, f)
  p.frame(east, 5.54, -Math.PI / 2)
  flatDoor(p, y, num)
  p.frame(0.821, rear, Math.PI)
  flatDoor(p, y, num + 1)
  p.frame(-0.804, rear, Math.PI)
  flatDoor(p, y, num + 2)
  p.frame(west, 5.54, Math.PI / 2)
  flatDoor(p, y, num + 3)
  p.frame(0, rear, Math.PI)
  // Conduit, a patched distribution cabinet, clips and a sagging pair.
  const cream = 0xc9bd9d
  p.box(m.steel, cream, -0.16, y + 2.142, 0.047, 0.49, 0.286, 0.087)
  for (const x of [-0.28, -0.043]) p.box(m.steel, 0xe2dbbe, x, y + 2.157, 0.095, 0.216, 0.25, 0.017)
  for (const h of [2.28, 2.355]) {
    let a: Point3 = [-2.15, y + h, 0.062]
    for (let i = 1; i <= 16; i++) {
      const b: Point3 = [-2.15 + i * 0.25, y + h - 0.088 * Math.abs(Math.sin(i * 0.64)), 0.067]
      p.rod(m.rubber, 0x736b5d, a, b, 0.008, 5)
      if (i % 5 === 0) p.box(m.steel, cream, b[0], b[1] - 0.037, 0.039, 0.022, 0.079, 0.083)
      a = b
    }
  }
  p.frame()
}

export function elevator(p: Parts, f: number, y: number) {
  const x = 1.293
  p.frame(0, far)
  p.box(m.rubber, black, x, y, 0.015, 1.089, 2.112, 0.035)
  const c = f % 3 === 1 ? 0x8a9d97 : 0x788681
  for (const s of [-1, 1]) {
    p.box(m.steel, 0x817c6c, x + s * 0.511, y, 0.051, 0.106, 2.15, 0.112)
    p.box(m.steel, c, x + s * 0.225, y + 0.036, 0.041, 0.438, 2.013, 0.044)
    p.box(m.steel, 0x9a8f7a, x + s * 0.222, y + 0.05, 0.068, 0.434, 0.213, 0.015)
    p.box(m.steel, 0x574e45, x + s * 0.018, y + 0.05, 0.067, 0.014, 1.992, 0.01)
  }
  p.box(m.steel, 0x918c81, x, y + 2.05, 0.049, 0.923, 0.102, 0.106)
  p.box(m.steel, 0xd4cabc, x, y + 0.006, 0.095, 0.928, 0.03, 0.198)
  for (let i = 0; i < 3; i++)
    p.box(m.rubber, black, x, y + 0.036, 0.087 + i * 0.042, 0.911, 0.002, 0.008)
  p.box(m.steel, 0x45473c, x, y + 2.174, 0.022, 0.24, 0.132, 0.046)
  const u = (f % 3) * 170,
    v = Math.floor(f / 3) * 170
  p.face(m.level, 0xffc28a, x - 0.055, y + 2.181, 0.048, 0.11, 0.112, [u + 6, v + 6, u + 164, v + 164])
  p.box(m.steel, 0xd8c19a, 2.003, y + 1.032, 0.036, 0.126, 0.233, 0.074)
  p.box(m.rubber, black, 2.003, y + 1.115, 0.08, 0.052, 0.052, 0.016)
  p.box(m.steel, 0xffa364, 2.003, y + 1.124, 0.091, 0.035, 0.035, 0.008)
  p.box(m.wood, 0x936850, 1.956, y + 1.39, 0.034, 0.427, 0.563, 0.075)
  p.face(m.notices, white, 1.76, y + 1.407, 0.074, 0.394, 0.529)
  if (!f) {
    p.frame(lift, 0, -Math.PI / 2)
    // The entrance landing has an extra bank of battered letter boxes.
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        const a = i * 0.221 + 3.137,
          b = y + 0.942 + j * 0.174
        p.box(m.steel, (i + j) % 3 ? 0x58746b : 0x7d8c84, a, b, 0.053, 0.217, 0.168, 0.107)
        p.box(m.rubber, black, a, b + 0.111, 0.111, 0.15, 0.012, 0.012)
      }
  }
  p.frame()
}

export function windowBay(p: Parts, c: StairCore, f: number, y: number) {
  p.frame(0, front)
  const frame = c.west ? m.wood : m.plaster,
    color = c.west ? 0x957856 : 0xffffff
  p.box(frame, color, -0.548, y + 0.82, 0.045, 2.31, 1.552, 0.094)
  for (let i = 0; i < 5; i++) {
    const x = -1.636 + i * 0.441
    p.face(m.glass, 0xdfebf5, x, y + 0.896, 0.095, 0.389, 1.391)
    p.box(frame, color, x + 0.196, y + 1.906, 0.114, 0.41, 0.047, 0.051)
    p.box(frame, color, x - 0.025, y + 0.848, 0.113, 0.041, 1.497, 0.046)
  }
  p.box(m.plaster, 0xd3cabb, -0.546, y + 0.788, 0.113, 2.408, 0.058, 0.243)
  if (f < 3) {
    for (let i = 0; i < 16; i++) {
      const x = -1.358 + i * 0.091
      p.box(m.plaster, 0xcebb95, x, y + 0.149, 0.084, 0.074, 0.524, 0.156)
      p.box(m.steel, 0xe1dabd, x, y + 0.19, 0.157, 0.051, 0.438, 0.035)
    }
    for (const h of [0.203, 0.602])
      p.rod(m.plaster, 0xab9b82, [-1.77, y + h, 0.102], [0.27, y + h, 0.102], 0.034)
  }
  p.rod(m.plaster, 0xafa38f, [-1.754, y, 0.104], [-1.754, y + 2.56, 0.104], 0.033)
  p.frame()
}

function bicycle(p: Parts, x: number, y: number, z: number) {
  p.frame(x, z, -Math.PI / 2)
  const wheel = 0.286
  for (const x of [-0.408, 0.408]) {
    const hub: Point3 = [x, y + wheel, 0]
    const rim = (i: number): Point3 => [
      x + wheel * Math.cos((i * Math.PI) / 12),
      y + wheel + wheel * Math.sin((i * Math.PI) / 12),
      0,
    ]
    for (let i = 0; i < 24; i++) {
      p.rod(m.rubber, 0x523e36, rim(i), rim(i + 1), 0.024, 6)
      if (!(i % 2)) p.rod(m.steel, 0xaaa79c, hub, rim(i), 0.004, 4)
    }
  }
  const points: Point3[] = [
    [-0.408, y + wheel, 0],
    [-0.14, y + 0.332, 0],
    [-0.201, y + 0.711, 0],
    [0.28, y + 0.704, 0],
    [0.408, y + wheel, 0],
    [0.245, y + 0.895, 0],
  ]
  for (const [a, b] of [
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [2, 3],
    [3, 4],
    [3, 5],
  ])
    p.rod(m.steel, 0x974a36, points[a], points[b], 0.021)
  p.box(m.rubber, black, -0.201, y + 0.699, 0, 0.196, 0.064, 0.123)
  p.rod(m.rubber, black, [0.245, y + 0.895, -0.223], [0.245, y + 0.895, 0.222], 0.017)
  p.rod(m.steel, white, [-0.14, y + 0.218, -0.088], [-0.14, y + 0.433, 0.09], 0.014)
  p.frame()
}

export function utilities(p: Parts, c: StairCore, f: number, y: number) {
  const z = near - 0.253
  p.rod(m.steel, 0x788580, [1.819, y, z], [1.819, y + 2.57, z], 0.188, 14)
  for (const h of [0.159, 1.173, 2.09]) {
    p.rod(m.steel, 0x655b4d, [1.819, y + h, z], [1.819, y + h + 0.056, z], 0.201, 14)
  }
  p.box(m.steel, 0x8a8b7d, 1.61, y + 0.717, z, 0.179, 0.366, 0.413)
  p.box(m.steel, 0x525550, 1.517, y + 0.745, z, 0.022, 0.285, 0.374)
  p.box(m.steel, 0xa7a690, 1.49, y + 0.758, z, 0.046, 0.261, 0.342)
  p.rod(m.steel, 0xceccba, [1.422, y + 0.96, z - 0.111], [1.422, y + 0.96, z + 0.113], 0.021)
  for (const h of [0.76, 1.399, 2.09])
    p.rod(m.steel, 0x958870, [1.819, y + h, z], [east, y + h, z], 0.042)
  const type = storage(c.west, f)
  if (type === 1) bicycle(p, 1.276, y, 1.368)
  else if (type === 2) {
    p.box(m.wood, 0xa48c71, 1.75, y, 1.037, 0.651, 1.52, 0.572)
    for (let i = 0; i < 4; i++) {
      p.box(m.wood, 0xffc49c, 1.422, y + 0.08 + 0.35 * i, 1.036, 0.039, 0.323, 0.524)
      p.box(m.steel, brass, 1.385, y + 0.22 + 0.35 * i, 1.036, 0.044, 0.034, 0.14)
    }
  } else if (type >= 3)
    for (let i = 0; i < (type === 3 ? 2 : 3); i++) {
      const x = 1.66 + 0.061 * i
      p.box(m.paper, 0xffefd7, x, y + 0.327 * i, 1.126, 0.581, 0.321, 0.461)
      p.box(m.paper, 0xb3a99b, x, y + 0.327 * i - 0.002, 1.122, 0.59, 0.326, 0.074)
    }
}

// Enamelled saucer and eight ribs around a warm opal bulb.
export function cage(p: Parts, y: number) {
  const x = -0.311,
    z = far + 0.494
  const ring = (t: number, color: number, h: number, top: number, r: number, end = r) =>
    p.rod(t, color, [x, y + h, z], [x, y + top, z], r, 20, end)
  ring(m.steel, 0x53504a, 2.48, 2.56, 0.122)
  ring(m.steel, 0x8e816b, 2.45, 2.503, 0.181, 0.114)
  ring(m.steel, 0x644539, 2.436, 2.453, 0.183)
  ring(m.steel, 0xc3b297, 2.43, 2.44, 0.089, 0.182)
  p.glow = 1
  ring(m.glass, 0xffe1b6, 2.27, 2.289, 0.001, 0.062)
  ring(m.glass, 0xffe1b6, 2.289, 2.335, 0.062, 0.093)
  ring(m.glass, 0xffe1b6, 2.335, 2.43, 0.093, 0.088)
  p.glow = 0
  ring(m.steel, black, 2.304, 2.313, 0.141)
  for (let i = 0; i < 8; i++) {
    const a = (2 * Math.PI * i) / 8,
      dx = Math.sin(a) * 0.141,
      dz = Math.cos(a) * 0.141
    const b: Point3 = [x + dx, y + 2.267, z + dz]
    p.rod(m.steel, black, [x + dx, y + 2.46, z + dz], b, 0.007, 5)
    p.rod(m.steel, black, b, [x, y + 2.233, z], 0.007, 5)
  }
}
