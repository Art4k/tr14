import * as T from 'three'
import { canvas, rng } from './art.ts'
import { trodden, buildNormalFromHeight, buildGrayTexture } from './nature.ts'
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
// A tinted wall of cols by rows windows with matched geometric normalMap + roughnessMap.
// Some are lit, at places that shift from house to house.
function facade(
  cols: number,
  rows: number,
  cw: number,
  ch: number,
  chance: number,
  wall: (
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    row: number,
    fillRect: (rx: number, ry: number, rw: number, rh: number, hVal: number, rVal: number) => void,
  ) => void,
  pane: [number, number, number, number],
  lights: string[],
  baseRough: number,
) {
  const w = cols * cw,
    h = rows * ch
  const heightField = new Float32Array(w * h)
  const roughField = new Float32Array(w * h)
  heightField.fill(0.56)
  roughField.fill(baseRough)
  const stamp = (rx: number, ry: number, rw: number, rh: number, hVal: number, rVal: number) => {
    const x0 = Math.max(0, Math.floor(rx)),
      x1 = Math.min(w, Math.ceil(rx + rw))
    const y0 = Math.max(0, Math.floor(ry)),
      y1 = Math.min(h, Math.ceil(ry + rh))
    for (let yy = y0; yy < y1; yy++) {
      const off = yy * w
      for (let xx = x0; xx < x1; xx++) {
        heightField[off + xx] = hVal
        roughField[off + xx] = rVal
      }
    }
  }
  const lit: [number, number, string][] = []
  const map = canvas(w, h, (g) => {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        wall(g, i * cw, j * ch, j, stamp)
        if (random() < chance) lit.push([i * cw, j * ch, lights[Math.floor(random() * lights.length)]])
      }
    // Fine plaster/wood surface grain & dark water-runoff staining batched by fillStyle
    g.fillStyle = '#18171c26'
    for (let i = 0; i < w * 6; i++) g.fillRect(random() * w, random() * h, 1 + random() * 3.5, random() * 36)
    g.fillStyle = '#ffffff0c'
    for (let i = 0; i < w * 3; i++) g.fillRect(random() * w, random() * h, 1 + random() * 3.5, random() * 36)
  })
  const emissiveMap = canvas(w, h, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    const [px, py, pw, ph] = pane
    for (const [x, y, color] of lit) {
      const shade = g.createLinearGradient(0, y + py, 0, y + py + ph)
      shade.addColorStop(0, color)
      // Keep warm, TV-blue & hallway-green hues muted near sill instead of washing everything orange.
      const bottom =
        color === '#7aa8ff' ? '#243c6e' : color === '#b8e6c8' ? '#365844' : '#5e3d1d'
      shade.addColorStop(1, bottom)
      g.fillStyle = shade
      g.fillRect(x + px, y + py, pw, ph)
      g.fillStyle = '#121010'
      g.fillRect(x + px + pw / 2 - 1.5, y + py, 3, ph)
      g.fillRect(x + px, y + py + ph * 0.3, pw, 2)
    }
  })
  emissiveMap.wrapS = T.RepeatWrapping
  const normalMap = buildNormalFromHeight(heightField, w, h, 3.2)
  const roughnessMap = buildGrayTexture(roughField, w, h)
  // Full PBR weathered post-Soviet facade material (roughnessMap drives matte walls vs glossy glass)
  const mat = new T.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new T.Vector2(1.15, 1.15),
    roughnessMap,
    emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.45,
    roughness: 1.0,
    metalness: 0.0,
  })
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
  mat.customProgramCacheKey = () => 'facade-std-pbr-' + n
  return mat
}
// Naturalistic late-night window mix: mostly warm tungsten, occasional TV blue & hallway fluorescent green
const warm = ['#ffd28a', '#ffd28a', '#e8b46e', '#7aa8ff', '#b8e6c8']
// Rendered pre-war Vilnius masonry fronts: lime-stucco grain, subtle peeking brick, raised window casings & stone lintels.
const plaster = facade(
  8,
  4,
  128,
  144,
  0.11,
  (g, x, y, row, st) => {
    const v = 192 + random() * 14
    g.fillStyle = 'rgb(' + v + ',' + (v - 2) + ',' + (v - 6) + ')'
    g.fillRect(x, y, 129, 145)
    // Subtle weathering stucco patches revealing faint masonry brick courses underneath
    if (random() < 0.34) {
      const px = x + 6 + random() * 30,
        py = y + 88 + random() * 28
      g.fillStyle = '#8b5e4c36'
      g.fillRect(px, py, 22, 16)
      for (let br = 0; br < 4; br++) {
        g.fillStyle = '#5e3d3040'
        g.fillRect(px, py + br * 4, 22, 1)
      }
      st(px, py, 22, 16, 0.44, 0.94)
    }
    // Fine lime-stucco grain speckles
    for (let k = 0; k < 28; k++) {
      g.fillStyle = random() < 0.5 ? '#28262414' : '#ffffff14'
      g.fillRect(x + random() * 128, y + random() * 144, 2, 2)
    }
    // Horizontal string course molding
    g.fillStyle = '#ebe7df'
    g.fillRect(x, y + 132, 129, 8)
    st(x, y + 132, 129, 8, 0.78, 0.88)
    g.fillStyle = '#4b474a66'
    g.fillRect(x, y + 140, 129, 4)
    st(x, y + 140, 129, 4, 0.42, 0.94)
    if (!row) g.fillRect(x, y, 129, 9)
    // Raised stone window surround & lintel hood
    g.fillStyle = '#eeebe4'
    g.fillRect(x + 32, y + 18, 64, 104)
    g.fillRect(x + 27, y + 12, 74, 8)
    st(x + 32, y + 18, 64, 104, 0.72, 0.88)
    st(x + 27, y + 12, 74, 8, 0.86, 0.88)
    // Recessed glossy window glass
    g.fillStyle = '#1b2530'
    g.fillRect(x + 40, y + 28, 48, 86)
    g.fillStyle = '#33455466'
    g.fillRect(x + 42, y + 30, 18, 82)
    st(x + 40, y + 28, 48, 86, 0.24, 0.18)
    // Raised mullions
    g.fillStyle = '#d9d5cb'
    g.fillRect(x + 62, y + 28, 4, 86)
    g.fillRect(x + 40, y + 54, 48, 4)
    st(x + 62, y + 28, 4, 86, 0.56, 0.72)
    st(x + 40, y + 54, 48, 4, 0.56, 0.72)
    // Snow-dusted sill & damp drip streak beneath
    g.fillStyle = '#dce5ee'
    g.fillRect(x + 28, y + 118, 72, 6)
    st(x + 28, y + 118, 72, 6, 0.84, 0.92)
    g.fillStyle = '#2d282438'
    g.fillRect(x + 34, y + 124, 60, 8)
  },
  [40, 28, 48, 86],
  warm,
  0.91,
)
// Weatherboards, woodgrain, knots, beveled lap-joint normals & carved white surrounds.
const boards = facade(
  4,
  1,
  160,
  192,
  0.3,
  (g, x, _y, _row, st) => {
    for (let j = 0; j < 12; j++) {
      const py = j * 16
      const v = 148 + random() * 44
      g.fillStyle = 'rgb(' + v + ',' + (v - 6) + ',' + (v - 14) + ')'
      g.fillRect(x, py, 161, 16)
      // Woodgrain striations & subtle knot
      g.fillStyle = '#281e161c'
      for (let s = 0; s < 3; s++) g.fillRect(x, py + 3 + s * 4, 161, 1)
      if (random() < 0.25) {
        g.fillStyle = '#2a1d1444'
        g.fillRect(x + 12 + random() * 120, py + 5, 6, 4)
      }
      st(x, py, 161, 13, 0.62, 0.87)
      g.fillStyle = '#17131499'
      g.fillRect(x, py + 14, 161, 2)
      st(x, py + 13, 161, 3, 0.32, 0.92)
    }
    g.fillStyle = '#e6e3da'
    g.fillRect(x + 40, 40, 80, 98)
    g.fillRect(x + 33, 32, 94, 11)
    g.fillRect(x + 33, 134, 94, 9)
    st(x + 40, 40, 80, 98, 0.78, 0.86)
    st(x + 33, 32, 94, 11, 0.86, 0.86)
    st(x + 33, 134, 94, 9, 0.86, 0.9)
    g.fillStyle = '#18222c'
    g.fillRect(x + 50, 50, 60, 80)
    st(x + 50, 50, 60, 80, 0.22, 0.18)
    g.fillStyle = '#e6e3da'
    g.fillRect(x + 77, 50, 6, 80)
    g.fillRect(x + 50, 74, 60, 5)
    st(x + 77, 50, 6, 80, 0.56, 0.72)
    st(x + 50, 74, 60, 5, 0.56, 0.72)
  },
  [50, 50, 60, 80],
  warm,
  0.88,
)
// Curtain wall with crisp recessed aluminum mullions & subtle interior structure.
const curtain = facade(
  12,
  20,
  48,
  56,
  0.1,
  (g, x, y, _row, st) => {
    const v = random() * 26
    g.fillStyle = 'rgb(' + (46 + v) + ',' + (66 + v) + ',' + (86 + v) + ')'
    g.fillRect(x, y, 49, 57)
    // Interior blinds / ceiling depth lines
    g.fillStyle = '#8fa6b922'
    g.fillRect(x + 4, y + 5, 18, 46)
    g.fillStyle = '#1b242e30'
    for (let bl = 8; bl < 44; bl += 6) g.fillRect(x + 4, y + bl, 41, 1)
    st(x + 3, y + 3, 43, 45, 0.28, 0.15)
    g.fillStyle = '#20272e'
    g.fillRect(x, y, 3, 57)
    g.fillRect(x, y + 48, 49, 9)
    st(x, y, 3, 57, 0.76, 0.45)
    st(x, y + 48, 49, 9, 0.78, 0.45)
  },
  [3, 4, 45, 43],
  ['#dfe9ef', '#cfe0ea', '#ffe2b2'],
  0.45,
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
const shopHeight = new Float32Array(2048 * 160)
const shopRough = new Float32Array(2048 * 160)
shopHeight.fill(0.56)
shopRough.fill(0.86)
{
  const mark = (rx: number, ry: number, rw: number, rh: number, hv: number, rv: number) => {
    for (let yy = Math.max(0, ry); yy < Math.min(160, ry + rh); yy++)
      for (let xx = Math.max(0, rx); xx < Math.min(2048, rx + rw); xx++) {
        shopHeight[yy * 2048 + xx] = hv
        shopRough[yy * 2048 + xx] = rv
      }
  }
  for (let i = 0; i < 8; i++) {
    const x = i * 256
    for (let r = x + 8; r < x + 248; r += 8) mark(r, 10, 4, 34, 0.84, 0.72)
    mark(x + 16, 56, 144, 82, 0.22, 0.16)
    mark(x + 178, 56, 56, 100, 0.26, 0.16)
  }
}
const shops = new T.MeshStandardMaterial({
  map: shopfront(false),
  normalMap: buildNormalFromHeight(shopHeight, 2048, 160, 2.8),
  normalScale: new T.Vector2(1.15, 1.15),
  roughnessMap: buildGrayTexture(shopRough, 2048, 160),
  emissiveMap: shopfront(true),
  emissive: 0xffffff,
  emissiveIntensity: 0.9,
  roughness: 1.0,
  metalness: 0.08,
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
// A hanging icicle of unit length.
export const icicle = new T.ConeGeometry(0.5, 1, 5, 1, true).rotateX(Math.PI).translate(0, -0.5, 0)
const drum = new T.CylinderGeometry(0.5, 0.5, 1, 20)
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
const pastel = [0xb9a278, 0xa89f8b, 0x8e9a85, 0xa58476, 0x9aa0a4, 0xb0a689]
const timber = [0x6f5a44, 0x5c6652, 0x7b6246, 0x50606b, 0x6e4338]
export function town(prop: Prop, o: Box, near: Prop) {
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
  // Raised sills with snow and hoods over the windows of the street front.
  const floor = (h - 3.4) / 4,
    bay = d / 8
  for (let k = 0; k < 4; k++)
    for (let i = 0; i < 8; i++) {
      const z = (i - 3.5) * bay,
        top = h - k * floor
      near(0xe4dfd4, front - s * 0.07, top - floor * 0.865, z, 0.2, 0.09, bay * 0.6)
      near(white, front - s * 0.08, top - floor * 0.825, z, 0.18, 0.05, bay * 0.56)
      near(0xe4dfd4, front - s * 0.05, top - floor * 0.105, z, 0.16, 0.12, bay * 0.6)
    }
  // Quoins at both corners.
  for (const z of [-d / 2 + 0.3, d / 2 - 0.3])
    for (let y = 3.9, k = 0; y < h - 0.4; y += 0.62, k++)
      near(0xd8d3c8, front - s * 0.02, y, z * (k % 2 ? 1 : 0.992), 0.1, 0.5, k % 2 ? 0.6 : 0.85)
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
export function cottage(prop: Prop, o: Box, near: Prop) {
  const { w, d, side: s, roll, h } = o,
    front = (-s * w) / 2
  prop(0x55534f, 0, 0.25, 0, w + 0.16, 0.5, d + 0.16)
  prop(timber[Math.floor(roll * timber.length)], 0, 0.5 + h / 2, 0, w, h, d, boards, block)
  prop(0xaab5be, 0, h + 0.46, 0, w + 1, 2.9, d + 0.9, undefined, gable)
  prop(0x3c3029, 0, h + 0.44, 0, w + 0.9, 0.14, d + 0.8)
  prop(0x7a4a3b, w * 0.16, h + 2.7, d * 0.2, 0.62, 1.9, 0.62)
  prop(white, w * 0.16, h + 3.7, d * 0.2, 0.72, 0.12, 0.72)
  // Window surrounds with shutters, corner boards and icicles under the eaves.
  const bay = d / 4,
    accent = [0xd9d5c8, 0x4f7d78, 0xc7b27a, 0x5c6f9a][Math.floor(roll * 97) % 4]
  for (let i = 1; i < 4; i++) {
    const z = (i - 1.5) * bay
    near(accent, front - s * 0.06, 0.5 + h * 0.83, z, 0.14, 0.15, bay * 0.66)
    near(accent, front - s * 0.04, 0.5 + h * 0.885, z, 0.1, 0.1, bay * 0.36)
    near(accent, front - s * 0.08, 0.5 + h * 0.285, z, 0.18, 0.08, bay * 0.62)
    near(white, front - s * 0.09, 0.5 + h * 0.305, z, 0.16, 0.05, bay * 0.58)
    for (const k of [-1, 1]) {
      near(accent, front - s * 0.04, 0.5 + h * 0.55, z + k * bay * 0.385, 0.06, h * 0.48, bay * 0.2)
      for (const y of [0.42, 0.55, 0.68])
        near(0x2b2622, front - s * 0.075, 0.5 + h * y, z + k * bay * 0.385, 0.02, 0.03, bay * 0.15)
    }
  }
  for (const x of [-w / 2, w / 2])
    for (const z of [-d / 2, d / 2]) near(accent, x, 0.5 + h / 2, z, 0.2, h, 0.2)
  for (let i = 0; i < 26; i++)
    near(
      0xc4dbe8,
      front - s * 0.47,
      h + 0.4,
      (i / 25 - 0.5) * (d + 0.7),
      0.05,
      0.08 + 0.34 * Math.abs(Math.sin(i * 2.7 + roll * 9) * Math.sin(i * 0.9)),
      0.05,
      undefined,
      icicle,
    )
  // Porch, and a trodden path to the pavement.
  const z = -d * 0.36
  prop(0xbcc1c6, front - s * 3.7, 0.03, z, 7.4, 0.06, 1.2, trodden)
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
const posters = canvas(1024, 512, (g) => {
  const r = rng(41)
  g.fillStyle = '#8f8876'
  g.fillRect(0, 0, 1024, 512)
  const words = ['KONCERTAS', 'TEATRAS', 'KALĖDŲ MUGĖ', 'CIRKAS', 'OPERA', 'PARODA', 'ŠOKIAI', 'KINAS']
  const inks = ['#7c2d2a', '#2d4f66', '#b79a4e', '#3f5a41', '#d6cdb8', '#5a3b5c', '#a3542c', '#22303f']
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 2; j++) {
      const k = (i * 3 + j * 5) % 8,
        x = i * 128 + 5 + r() * 5,
        y = j * 250 + 10 + r() * 8
      g.fillStyle = inks[k]
      g.fillRect(x, y, 114, 232)
      g.fillStyle = k === 4 || k === 2 ? '#2a2622' : '#eadfc6'
      g.textAlign = 'center'
      g.font = 'bold 21px sans-serif'
      g.fillText(words[(i + j * 3) % 8], x + 57, y + 36, 104)
      g.globalAlpha = 0.55
      g.beginPath()
      g.arc(x + 57, y + 110, 24 + r() * 20, 0, 7)
      g.fill()
      for (let m = 0; m < 4; m++) g.fillRect(x + 18 + r() * 14, y + 172 + m * 13, 50 + r() * 24, 4)
      g.globalAlpha = 1
      // Torn and curling edges
      g.fillStyle = '#8f8876'
      if (r() < 0.5) g.fillRect(x, y + 232 - r() * 40, 8 + r() * 30, 50)
    }
})
const posterH = new Float32Array(1024 * 512)
const posterR = new Float32Array(1024 * 512)
for (let y = 0; y < 512; y++)
  for (let x = 0; x < 1024; x++) {
    const crease = Math.sin(x * 0.09 + y * 0.03) * 0.06 + Math.cos(y * 0.11 - x * 0.04) * 0.05
    posterH[y * 1024 + x] = 0.56 + crease
    posterR[y * 1024 + x] = 0.84 + crease * 0.4
  }
const pasted = new T.MeshStandardMaterial({
  map: posters,
  normalMap: buildNormalFromHeight(posterH, 1024, 512, 2.4),
  normalScale: new T.Vector2(0.85, 0.85),
  roughnessMap: buildGrayTexture(posterR, 1024, 512),
  roughness: 1.0,
  metalness: 0.0,
})
const pressH = new Float32Array(512 * 256)
const pressR = new Float32Array(512 * 256)
pressH.fill(0.55)
pressR.fill(0.28)
const press = new T.MeshStandardMaterial({
  map: canvas(512, 256, (g) => {
    const r = rng(8)
    g.fillStyle = '#d9b27a'
    g.fillRect(0, 0, 512, 256)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 12; i++) {
        g.fillStyle = ['#8e3a30', '#e8e2d2', '#35597a', '#c29a3f', '#dcd6c6', '#44624a'][
          Math.floor(r() * 6)
        ]
        g.fillRect(i * 42 + 8, j * 82 + 16, 33, 56)
        g.fillStyle = '#1e1d1c99'
        g.fillRect(i * 42 + 11, j * 82 + 20, 27, 7)
        g.fillRect(i * 42 + 11, j * 82 + 46, 20, 3)
      }
  }),
  normalMap: buildNormalFromHeight(pressH, 512, 256, 1.8),
  roughnessMap: buildGrayTexture(pressR, 512, 256),
  roughness: 1.0,
  metalness: 0.05,
  emissive: 0xffc98c,
  emissiveIntensity: 0.75,
})
press.emissiveMap = press.map
const title = new T.MeshBasicMaterial({
  map: canvas(512, 96, (g) => {
    g.fillStyle = '#7d2a26'
    g.fillRect(0, 0, 512, 96)
    g.fillStyle = '#ffe6b8'
    g.font = 'bold 68px sans-serif'
    g.textAlign = 'center'
    g.fillText('SPAUDA', 256, 72)
  }),
})
const face = new T.PlaneGeometry()
export function kiosk(prop: Prop, o: Box) {
  const { side: s, w, d } = o,
    front = (-s * w) / 2,
    turn = (-s * Math.PI) / 2
  prop(0x35504a, 0, 1.25, 0, w, 2.5, d)
  prop(0x24302d, 0, 0.16, 0, w + 0.1, 0.32, d + 0.1)
  // Ribbed cladding, corner posts and a door at the side.
  for (const k of [-1, 1]) {
    for (let i = 0; i < 9; i++) prop(0x2b423c, ((i - 4) * w) / 9.5, 1.3, (k * d) / 2, 0.05, 2.1, 0.05)
    for (const x of [-w / 2, w / 2]) prop(0x1f2b28, x, 1.28, (k * d) / 2, 0.12, 2.5, 0.12)
  }
  prop(0x27393a, s * 0.3, 1.1, d / 2 + 0.03, 0.8, 2, 0.06)
  prop(0xb9bfc0, s * 0.02, 1.1, d / 2 + 0.08, 0.05, 0.14, 0.05)
  // Lit window with magazines, its frame, counter and awning.
  prop(0xffffff, front - s * 0.03, 1.62, 0, d * 0.78, 0.95, 1, press, face, turn)
  for (const z of [-0.39, -0.13, 0.13, 0.39])
    prop(0x1f2b28, front - s * 0.05, 1.62, z * d, 0.07, 1.02, 0.07)
  for (const y of [1.12, 2.12]) prop(0x1f2b28, front - s * 0.05, y, 0, 0.07, 0.07, d * 0.82)
  prop(0xa9a294, front - s * 0.17, 1.07, 0, 0.36, 0.05, d * 0.8)
  prop(0x7d2a26, front - s * 0.36, 2.28, 0, 0.75, 0.06, d * 0.92)
  prop(white, front - s * 0.36, 2.34, 0, 0.72, 0.07, d * 0.9)
  prop(0x24302d, 0, 2.58, 0, w + 0.5, 0.18, d + 0.45)
  prop(white, 0, 2.73, 0, w + 0.42, 0.15, d + 0.38)
  prop(white, 0.1, 2.83, 0.1, w - 0.1, 0.1, d - 0.3)
  prop(0x571d1a, front - s * 0.2, 2.97, 0, 0.1, 0.46, 2.1)
  prop(0xffffff, front - s * 0.26, 2.97, 0, 2, 0.38, 1, title, face, turn)
  for (let i = 0; i < 12; i++)
    prop(
      0xc4dbe8,
      front - s * 0.24,
      2.5,
      (i / 11 - 0.5) * (d + 0.3),
      0.04,
      0.07 + 0.16 * Math.abs(Math.sin(i * 2.3)),
      0.04,
      undefined,
      icicle,
    )
}
export function column(prop: Prop) {
  prop(0x565a5c, 0, 0.16, 0, 1.26, 0.32, 1.26, undefined, drum)
  prop(0xffffff, 0, 1.62, 0, 1.12, 2.6, 1.12, pasted, drum)
  prop(0x2f3c38, 0, 0.38, 0, 1.2, 0.12, 1.2, undefined, drum)
  prop(0x2f3c38, 0, 2.96, 0, 1.3, 0.14, 1.3, undefined, drum)
  prop(0x26312e, 0, 3.07, 0, 1.46, 0.1, 1.46, undefined, drum)
  prop(white, 0, 3.17, 0, 1.36, 0.12, 1.36, undefined, drum)
  prop(white, 0, 3.26, 0, 0.9, 0.1, 0.9, undefined, drum)
}
