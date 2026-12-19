import * as T from 'three'
import { canvas, rng } from './art.ts'
import type { Box } from '../shared/obstacles.ts'
// Puts one instanced piece in the frame of a building or car.
export type Prop = (
  color: number,
  dx: number,
  y: number,
  dz: number,
  w: number,
  h: number,
  l: number,
  mat?: T.Material,
  geo?: T.BufferGeometry,
  turn?: number,
) => void
const random = rng(907)
const white = 0xb9c2c7,
  iron = 0x323336
type Cell = (g: CanvasRenderingContext2D, x: number, y: number, row: number) => void
// A tinted wall of cols by rows windows. Some are lit, at places that shift from house to house.
function facade(
  cols: number,
  rows: number,
  cw: number,
  ch: number,
  chance: number,
  wall: Cell,
  pane: [number, number, number, number],
  lights: string[],
) {
  const w = cols * cw,
    h = rows * ch
  const lit: [number, number, string][] = []
  const map = canvas(w, h, (g) => {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        wall(g, i * cw, j * ch, j)
        if (random() < chance) lit.push([i * cw, j * ch, lights[Math.floor(random() * lights.length)]])
      }
    for (let i = 0; i < w * 16; i++) {
      g.fillStyle = random() < 0.5 ? '#1d1c2212' : '#ffffff0d'
      g.fillRect(random() * w, random() * h, 1 + random() * 3, random() * 26)
    }
  })
  const emissiveMap = canvas(w, h, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    const [px, py, pw, ph] = pane
    for (const [x, y, color] of lit) {
      const shade = g.createLinearGradient(0, y + py, 0, y + py + ph)
      shade.addColorStop(0, color)
      shade.addColorStop(1, '#5a3417')
      g.fillStyle = shade
      g.fillRect(x + px, y + py, pw, ph)
      g.fillStyle = '#1c1009'
      g.fillRect(x + px + pw / 2 - 1.5, y + py, 3, ph)
      g.fillRect(x + px, y + py + ph * 0.3, pw, 2)
    }
  })
  emissiveMap.wrapS = T.RepeatWrapping
  const mat = new T.MeshLambertMaterial({ map, emissiveMap, emissive: 0xffeddb })
  const n = cols.toFixed(1)
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vEmissiveMapUv.x += floor(${n}*fract(dot(instanceMatrix[3].xz,vec2(.13,.027))))/${n};
    `,
    )
  }
  mat.customProgramCacheKey = () => 'facade' + n
  return mat
}
const warm = ['#ffc77e', '#f2ad62', '#ffe0ac', '#cfdde6']
// Rendered pre-war fronts with tall framed windows and a string course per floor.
const plaster = facade(
  8,
  4,
  128,
  144,
  0.13,
  (g, x, y, row) => {
    const v = 196 + random() * 10
    g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
    g.fillRect(x, y, 129, 145)
    g.fillStyle = '#ece9e2'
    g.fillRect(x, y + 132, 129, 8)
    g.fillStyle = '#4b474a66'
    g.fillRect(x, y + 140, 129, 4)
    if (!row) g.fillRect(x, y, 129, 9)
    g.fillStyle = '#eeebe4'
    g.fillRect(x + 32, y + 18, 64, 104)
    g.fillRect(x + 27, y + 12, 74, 8)
    g.fillStyle = '#1b2530'
    g.fillRect(x + 40, y + 28, 48, 86)
    g.fillStyle = '#33455466'
    g.fillRect(x + 42, y + 30, 18, 82)
    g.fillStyle = '#d9d5cb'
    g.fillRect(x + 62, y + 28, 4, 86)
    g.fillRect(x + 40, y + 54, 48, 4)
    g.fillStyle = '#dfe6ec'
    g.fillRect(x + 28, y + 118, 72, 6)
  },
  [40, 28, 48, 86],
  warm,
)
// Weatherboards, small panes and carved white surrounds.
const boards = facade(
  4,
  1,
  160,
  192,
  0.3,
  (g, x) => {
    for (let j = 0; j < 12; j++) {
      const v = 150 + random() * 46
      g.fillStyle = 'rgb(' + v + ',' + (v - 5) + ',' + (v - 12) + ')'
      g.fillRect(x, j * 16, 161, 16)
      g.fillStyle = '#17131499'
      g.fillRect(x, j * 16 + 14, 161, 2)
    }
    g.fillStyle = '#e6e3da'
    g.fillRect(x + 40, 40, 80, 98)
    g.fillRect(x + 33, 32, 94, 11)
    g.fillRect(x + 33, 134, 94, 9)
    g.fillStyle = '#18222c'
    g.fillRect(x + 50, 50, 60, 80)
    g.fillStyle = '#e6e3da'
    g.fillRect(x + 77, 50, 6, 80)
    g.fillRect(x + 50, 74, 60, 5)
  },
  [50, 50, 60, 80],
  warm,
)
// Curtain wall with a few floors still at work.
const curtain = facade(
  12,
  20,
  48,
  56,
  0.1,
  (g, x, y) => {
    const v = random() * 26
    g.fillStyle = 'rgb(' + (46 + v) + ',' + (66 + v) + ',' + (86 + v) + ')'
    g.fillRect(x, y, 49, 57)
    g.fillStyle = '#8fa6b91c'
    g.fillRect(x + 4, y + 5, 18, 46)
    g.fillStyle = '#20272e'
    g.fillRect(x, y, 3, 57)
    g.fillRect(x, y + 48, 49, 9)
  },
  [3, 4, 45, 43],
  ['#dfe9ef', '#cfe0ea', '#ffe2b2'],
)
const names = ['KEPYKLA', 'KNYGOS', 'GĖLĖS', 'KIRPYKLA', 'SPAUDA', 'AVALYNĖ', 'KAVINĖ', 'LAIKRODŽIAI']
const awnings = ['#7c2f28', '#2f5a4a', '#6a4a7c', '#2c5572', '#8a6a2c', '#47423f', '#7a4326', '#31456a']
function shopfront(glowing: boolean) {
  return canvas(2048, 160, (g) => {
    g.fillStyle = glowing ? '#000' : '#8b857c'
    g.fillRect(0, 0, 2048, 160)
    names.forEach((name, i) => {
      const x = i * 256,
        open = i === 0 || i === 6
      if (!glowing) {
        g.fillStyle = awnings[i]
        g.fillRect(x + 8, 10, 240, 34)
        g.fillStyle = '#26282b'
        g.fillRect(x + 8, 48, 240, 112)
        g.fillStyle = '#16202a'
        g.fillRect(x + 16, 56, 144, 82)
        g.fillRect(x + 178, 56, 56, 100)
        g.fillStyle = '#4f5f6b55'
        g.fillRect(x + 20, 60, 46, 74)
      } else {
        const shade = g.createLinearGradient(0, 56, 0, 138)
        shade.addColorStop(0, open ? '#ffce8a' : '#3c3022')
        shade.addColorStop(1, open ? '#8a5526' : '#120d09')
        g.fillStyle = shade
        g.fillRect(x + 16, 56, 144, 82)
        g.fillRect(x + 178, 56, 56, 100)
      }
      // Goods and shelves show as dark shapes against the light.
      g.fillStyle = glowing ? '#1a100a' : '#3b3630'
      for (let k = 0; k < 9; k++) g.fillRect(x + 20 + k * 15.5, 118 - ((k * 7 + i * 5) % 23), 11, 40)
      g.fillRect(x + 86, 56, 4, 82)
      g.fillStyle = glowing ? (i % 3 === 1 ? '#1d1813' : '#ffdca0') : '#f0e7d2'
      g.font = 'bold 25px sans-serif'
      g.textAlign = 'center'
      g.fillText(name, x + 128, 36, 226)
    })
  })
}
const shops = new T.MeshLambertMaterial({
  map: shopfront(false),
  emissiveMap: shopfront(true),
  emissive: 0xffffff,
  emissiveIntensity: 0.9,
})
const fronts = [0, 0.5].map((u) => {
  const g = new T.PlaneGeometry(),
    uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setX(i, u + uv.getX(i) / 2)
  return g
})
// Gable ends show fewer bays than the long fronts.
export const block = new T.BoxGeometry()
{
  const uv = block.getAttribute('uv'),
    normal = block.getAttribute('normal')
  for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getZ(i)) > 0.5) uv.setX(i, uv.getX(i) * 0.5)
}
// A gabled roof of unit size, ridge along z, standing on y = 0.
const gable = new T.BufferGeometry()
{
  const a = [-0.5, 0, 0.5],
    b = [0, 1, 0.5],
    c = [0.5, 0, 0.5]
  const back = ([x, y]: number[]) => [x, y, -0.5]
  const faces = [a, c, b, back(c), back(a), back(b)]
  for (const [p, q] of [
    [c, b],
    [b, a],
  ])
    faces.push(p, back(p), back(q), p, back(q), q)
  gable.setAttribute('position', new T.Float32BufferAttribute(faces.flat(), 3))
  gable.computeVertexNormals()
}
const pastel = [0xd9b36c, 0xc9b99c, 0xa9b89a, 0xc79a86, 0xb9c0c4, 0xd6c79f]
const timber = [0x8a6a4a, 0x6f7d62, 0x9a7448, 0x5f7482, 0x8a4f3e]
export function town(prop: Prop, o: Box) {
  const { w, d, side: s, roll, h } = o,
    front = (-s * w) / 2,
    tint = pastel[Math.floor(roll * pastel.length)]
  prop(tint, 0, 3.4 + (h - 3.4) / 2, 0, w, h - 3.4, d, plaster, block)
  prop(0x77726c, 0, 1.7, 0, w, 3.4, d)
  prop(
    0xffffff,
    front - s * 0.03,
    1.7,
    0,
    d - 0.3,
    3.3,
    1,
    shops,
    fronts[roll < 0.5 ? 0 : 1],
    (-s * Math.PI) / 2,
  )
  prop(0xd8d3c8, 0, 3.46, 0, w + 0.34, 0.2, d + 0.2)
  prop(white, 0, 3.58, 0, w + 0.36, 0.06, d + 0.22)
  prop(0xd8d3c8, 0, h + 0.12, 0, w + 0.7, 0.34, d + 0.5)
  prop(0xa9b4bd, 0, h + 0.28, 0, w + 0.9, 3.3, d + 0.5, undefined, gable)
  for (let i = -1; i <= 1; i++) {
    const z = i * d * 0.31 + 1
    prop(0x6b4b40, s * w * 0.14, h + 3, z, 0.9, 2.4, 1.3)
    prop(white, s * w * 0.14, h + 4.26, z, 1.02, 0.14, 1.42)
    // Dormers toward the street.
    prop(tint, front * 0.6, h + 1.3, z - 3.2, 1.9, 1.5, 1.5)
    prop(white, front * 0.6, h + 2.05, z - 3.2, 2.2, 0.7, 1.8, undefined, gable)
    prop(0x17202a, front * 0.6 - s * 0.97, h + 1.4, z - 3.2, 0.05, 0.9, 0.8)
  }
  for (const z of [-d / 2 + 0.25, d / 2 - 0.25]) prop(iron, front - s * 0.1, h / 2, z, 0.12, h, 0.12)
  // Wrought balconies on the middle bays.
  for (const y of [7, 10.2])
    if (y < h - 2) {
      prop(0xb9b2a5, front - s * 0.5, y, 0, 1.1, 0.16, 3.6)
      prop(white, front - s * 0.5, y + 0.11, 0, 1, 0.07, 3.4)
      prop(iron, front - s * 1.02, y + 1.02, 0, 0.05, 0.06, 3.6)
      for (let k = 0; k <= 8; k++)
        prop(iron, front - s * 1.02, y + 0.55, k * 0.44 - 1.76, 0.035, 0.95, 0.035)
    }
}
export function cottage(prop: Prop, o: Box) {
  const { w, d, side: s, roll, h } = o,
    front = (-s * w) / 2
  prop(0x55534f, 0, 0.25, 0, w + 0.16, 0.5, d + 0.16)
  prop(timber[Math.floor(roll * timber.length)], 0, 0.5 + h / 2, 0, w, h, d, boards, block)
  prop(0xaab5be, 0, h + 0.46, 0, w + 1, 2.9, d + 0.9, undefined, gable)
  prop(0x3c3029, 0, h + 0.44, 0, w + 0.9, 0.14, d + 0.8)
  prop(0x7a4a3b, w * 0.16, h + 2.7, d * 0.2, 0.62, 1.9, 0.62)
  prop(white, w * 0.16, h + 3.7, d * 0.2, 0.72, 0.12, 0.72)
  // Porch, and a trodden path to the pavement.
  const z = -d * 0.36
  prop(0x858c94, front - s * 3.7, 0.03, z, 7.4, 0.06, 1.2)
  prop(0x3c2c22, front - s * 0.03, 1.5, z, 0.1, 2, 0.95)
  prop(0x5d5348, front - s * 0.75, 0.2, z, 1.5, 0.4, 1.8)
  prop(0xaab5be, front - s * 0.75, 2.75, z, 1.8, 0.6, 2.1, undefined, gable)
  for (const k of [-0.8, 0.8]) prop(0xcfc8ba, front - s * 1.38, 1.5, z + k, 0.1, 2.5, 0.1)
}
export function tower(prop: Prop, o: Box) {
  const { w, d, h } = o
  prop(0xc4d2de, 0, h / 2, 0, w, h, d, curtain, block)
  prop(0x2a3036, 0, h + 1.2, 0, w * 0.7, 2.4, d * 0.7)
  prop(white, 0, h + 0.12, 0, w + 0.3, 0.24, d + 0.3)
  prop(iron, 0, h + 6, 0, 0.22, 8, 0.22)
}
export function kiosk(prop: Prop, o: Box, light: T.Material) {
  const s = o.side
  prop(0x3e5a52, 0, 1.25, 0, o.w, 2.5, o.d)
  prop(0x27302e, 0, 2.56, 0, o.w + 0.7, 0.16, o.d + 0.6)
  prop(white, 0, 2.7, 0, o.w + 0.66, 0.16, o.d + 0.56)
  prop(0xd6a45c, -s * (o.w / 2 + 0.02), 1.62, 0, 0.04, 0.9, o.d * 0.7, light)
  for (let i = 0; i < 5; i++)
    prop(
      [0x9b3b32, 0x345a78, 0xb08a3c][i % 3],
      -s * (o.w / 2 + 0.05),
      1.42,
      i * 0.42 - 0.84,
      0.04,
      0.42,
      0.3,
    )
  prop(0xcfc8ba, -s * (o.w / 2 + 0.16), 1.08, 0, 0.34, 0.06, o.d * 0.76)
}
export function column(prop: Prop, round: T.BufferGeometry) {
  prop(0x565a5c, 0, 0.16, 0, 0.66, 0.32, 0.66, undefined, round)
  prop(0xa79d88, 0, 1.6, 0, 0.6, 2.7, 0.6, undefined, round)
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3
    const tint = [0x9b4a3a, 0x3f5f72, 0xc2a45a, 0x5b6f4c, 0xbfb7a7, 0x6d4a68][i]
    prop(
      tint,
      Math.sin(a) * 0.5,
      1.6 + 0.2 * Math.sin(i * 2),
      Math.cos(a) * 0.5,
      0.46,
      1.3,
      0.1,
      undefined,
      undefined,
      a,
    )
  }
  prop(0x2f3c38, 0, 3.02, 0, 0.8, 0.2, 0.8, undefined, round)
  prop(white, 0, 3.17, 0, 0.74, 0.14, 0.74, undefined, round)
}
