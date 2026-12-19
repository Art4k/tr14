import * as T from 'three'
import { V, canvas, plane, sign, rng, fade } from './art.ts'
import { road } from './road.ts'
import { line, heading, site, sites, wireY } from '../shared/route.ts'
import { curb, obstacles, type Box } from '../shared/obstacles.ts'

const glowMap = fade()
export function glow(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  color: number,
  intensity: number,
) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      color,
      transparent: true,
      opacity: intensity,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  )
  s.position.set(x, y, z)
  s.scale.setScalar(r)
  parent.add(s)
  return s
}
const random = rng(423)
function block() {
  const lit: [number, number][] = []
  const map = canvas(1024, 1024, (g) => {
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 10; i++) {
        const x = i * 102.4,
          y = j * 128
        const v = 118 + random() * 54
        g.fillStyle = 'rgb(' + v + ',' + (v - 4) + ',' + (v - 11) + ')'
        g.fillRect(x, y, 103, 129)
        g.fillStyle = '#25262a77'
        g.fillRect(x, y, 102, 3)
        g.fillRect(x, y, 2, 128)
        g.fillStyle = '#26272b'
        g.fillRect(x + 17, y + 27, 72, 76)
        g.fillStyle = '#c2bfb9'
        g.fillRect(x + 22, y + 29, 66, 71)
        const on = random() < 0.055
        if (on) lit.push([x, y])
        g.fillStyle = on ? '#ffc078' : '#202b37'
        g.fillRect(x + 25, y + 33, 59, 64)
        g.fillStyle = '#11162788'
        g.fillRect(x + 24, y + 31, 61, 14)
        g.fillRect(x + 27 + random() * 25, y + 33, 18, 64)
        g.fillStyle = '#837f75'
        g.fillRect(x + 49, y + 31, 3, 68)
        g.fillRect(x + 24, y + 49, 62, 2)
        g.fillStyle = '#cbcdd0'
        g.fillRect(x + 15, y + 100, 77, 5)
      }
    for (let i = 0; i < 35000; i++) {
      g.fillStyle = '#26253216'
      g.fillRect(random() * 1024, random() * 1024, random() * 4, random() * 38)
    }
  })
  const emissiveMap = canvas(1024, 1024, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, 1024, 1024)
    for (const [x, y] of lit) {
      const shade = g.createLinearGradient(x, y + 30, x, y + 96)
      shade.addColorStop(0, random() > 0.33 ? '#e7aa64' : '#d0dadf')
      shade.addColorStop(1, '#804623')
      g.fillStyle = shade
      g.fillRect(x + 25, y + 33, 59, 64)
      for (let j = 0; j < 12; j++) {
        g.fillStyle = 'rgba(20,18,26,' + random() * 0.46 + ')'
        g.fillRect(x + 25 + j * 5, y + 33, 5, 64)
      }
      g.fillStyle = '#563a25'
      g.fillRect(x + 49, y + 31, 3, 68)
      g.fillRect(x + 24, y + 49, 62, 2)
    }
  })
  const mat = new T.MeshLambertMaterial({ map, emissiveMap, emissive: 0xffeddb })
  // Shift illuminated flats by whole bays on each block.
  emissiveMap.wrapS = T.RepeatWrapping
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vEmissiveMapUv.x += floor(10.*fract(dot(instanceMatrix[3].xz,vec2(.13,.027))))*.1;
    `,
    )
  }
  return mat
}
// Small twigs on crossed cards extend the solid trunk and main branches.
const crown = new T.PlaneGeometry()
const twigs = new T.MeshLambertMaterial({
  side: T.DoubleSide,
  alphaTest: 0.32,
  map: canvas(512, 512, (g) => {
    const r = rng(14)
    function limb(x: number, y: number, a: number, length: number, depth: number) {
      const dx = Math.cos(a) * length,
        dy = Math.sin(a) * length
      g.lineWidth = 0.85 + depth * 0.52
      g.strokeStyle = depth > 2 ? '#312829' : '#584d47'
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + dx, y + dy)
      g.stroke()
      if (depth < 1) return
      for (const d of [-1, 1])
        limb(x + dx, y + dy, a + d * (0.18 + r() * 0.62), length * (0.55 + r() * 0.28), depth - 1)
    }
    for (let i = 0; i < 32; i++)
      limb(256, 415 - i * 8, -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.32 + r() * 0.95), 39 + r() * 33, 6)
  }),
})
const cube = new T.BoxGeometry(),
  cylinder = new T.CylinderGeometry(0.76, 1, 1, 6)
const concrete = new T.MeshLambertMaterial(),
  electric = new T.MeshBasicMaterial(),
  asphalt = road(),
  panel = block()
const snow = canvas(512, 512, (g) => {
  g.fillStyle = '#adb7c1'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 52000; i++) {
    g.fillStyle = random() < 0.5 ? '#5c59641a' : '#eee9e621'
    g.fillRect(random() * 512, random() * 512, random() * 6, random() * 8)
  }
})
snow.wrapS = snow.wrapT = T.RepeatWrapping
snow.repeat.set(28, 92)
const white = 0xb9c2c7,
  iron = 0x323336
class Batch {
  group = new T.Group()
  batches = new Map<
    string,
    { geo: T.BufferGeometry; mat: T.Material; matrix: T.Matrix4[]; tint: T.Color[] }
  >()
  add(
    g: T.BufferGeometry,
    m: T.Material,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = 0,
    q?: T.Quaternion,
  ) {
    const k = g.uuid + m.uuid
    if (!this.batches.has(k)) this.batches.set(k, { geo: g, mat: m, matrix: [], tint: [] })
    const b = this.batches.get(k)!
    b.matrix.push(
      new T.Matrix4().compose(
        new V(x, y, z),
        q ?? new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), a),
        new V(w, h, d),
      ),
    )
    b.tint.push(new T.Color(c))
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = 0,
    m: T.Material = concrete,
  ) {
    this.add(cube, m, c, x, y, z, w, h, d, a)
  }
  rod(c: number, a: T.Vector3, b: T.Vector3, r: number) {
    const p = a.clone().lerp(b, 0.5)
    this.add(
      cylinder,
      concrete,
      c,
      p.x,
      p.y,
      p.z,
      r,
      a.distanceTo(b),
      r,
      0,
      new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize()),
    )
  }
  finish() {
    for (const { geo, mat, matrix, tint } of this.batches.values()) {
      const mesh = new T.InstancedMesh(geo, mat, matrix.length)
      matrix.forEach((v, i) => {
        mesh.setMatrixAt(i, v)
        mesh.setColorAt(i, tint[i])
      })
      mesh.computeBoundingSphere()
      this.group.add(mesh)
    }
    return this.group
  }
}
function tree(B: Batch, x: number, z: number, r: () => number) {
  const h = 5 + r() * 6
  const trunk = new V(x, 0, z)
  B.rod(iron, trunk, new V(x + 0.23, h * 0.87, z), 0.148)
  function branch(p: T.Vector3, a: number, l: number, depth: number) {
    const q = p.clone().add(new V(Math.sin(a) * l, 0.4 * l + r() * l, Math.cos(a) * l))
    B.rod(0x282527, p, q, 0.011 * depth ** 1.53)
    if (depth > 1) for (const d of [-1, 1]) branch(q, a + d * r() * 1.39, l * 0.695, depth - 1)
  }
  for (const a of [x, x + Math.PI / 2])
    B.add(crown, twigs, 0xccc6c3, x + 0.12, 0.716 * h, z, h * 0.93, h, 1, a)
  for (let i = 0; i < 8; i++)
    branch(new V(x + 0.11, h * (0.35 + 0.061 * i), z), i * 2.35, h * (0.106 + r() * 0.094), 3)
}
function building(B: Batch, o: Box, r: () => number) {
  const { x, z, w, side: s } = o,
    h = o.roll < 0.5 ? 17 : 26
  B.box(s < 0 ? 0xc2c9d1 : 0xe9ddd2, x, h / 2, z, w, h, 31, 0, panel)
  B.box(0x47474a, x, 0.47, z, w + 0.22, 0.94, 31.12)
  for (const dz of [-12, 0, 12]) {
    const front = x - (s * w) / 2
    B.box(0x302d2b, front, 1.18, z + dz, 0.26, 2.38, 1.75)
    B.box(iron, front - s * 0.67, 2.52, z + dz, 1.7, 0.185, 2.84)
    B.box(white, front - s * 0.67, 2.64, z + dz, 1.76, 0.11, 2.92)
    B.box(0xc18049, front - s * 0.141, 2.13, z + dz, 0.08, 0.23, 0.96, 0, electric)
  }
  B.box(white, x, h + 0.13, z, w + 0.46, 0.27, 31.42)
  for (let j = 0; j < 8; j++)
    for (const dz of [-9, 6]) {
      const y = ((j + 0.26) * h) / 8
      B.box(0x746e64, x - (s * w) / 2, y, z + dz, 2.1, h * 0.041, 5.746)
      B.box(white, x - (s * w) / 2, y + h * 0.021, z + dz, 2.18, 0.081, 5.78)
      B.box(0x2f3035, x - s * (w / 2 + 0.92), y + h * 0.044, z + dz, 0.08, h * 0.042, 0.09)
    }
  for (let i = 0; i < 4; i++) B.box(iron, x + r() * 3, h + 0.5, z + r() * 15, 1.1, 1, 1.2)
}
function hut(B: Batch, i: number, branch: number) {
  const { x, z } = site(i, branch)
  const label = ['DISPEČERINĖ', 'TP • 04', 'VAISTINĖ', 'MAISTO PREKĖS', 'TP • 19', 'EVAKUACIJA'][i]
  B.box(0x5b5c59, x, 0.021, z, 6.15, 0.064, 8.04)
  for (let j = 0; j < 7; j++) {
    B.box(0x323535, x, 0.057, z + j - 3, 6, 0.007, 0.013)
    B.box(0x323535, x + j - 3, 0.057, z, 0.011, 0.007, 8)
  }
  for (const d of [-1, 1]) {
    B.box(0x776a58, x + 2.42, 1.31, z + d * 2.559, 0.849, 2.62, 2.671)
    for (let j = 0; j < 5; j++) {
      B.box(0x322e27, x + 1.93, 0.389 + j * 0.484, z + d * 2.59, 0.204, 0.45, 2.351)
      for (let k = 0; k < 4; k++)
        B.box(
          j % 2 === 0 ? 0x84603e : 0x556365,
          x + 1.793,
          0.284 + j * 0.484,
          z + d * (1.73 + 0.54 * k),
          0.281,
          0.236,
          0.458,
        )
    }
    B.box(0x534a41, x, 2.54, z + d * 3.803, 5.96, 0.144, 0.123)
    for (let j = 0; j < 3; j++)
      B.box(0x282f30, x + 1.17 + j * 0.16, 1.429, z + d * 3.799, 0.084, 2.851, 0.092)
    B.box(0x161f2b, x - 0.9, 1.575, z + d * 3.82, 2.928, 1.427, 0.118)
  }
  B.box(0x995135, x - 0.047, 2.078, z, 0.194, 0.069, 1.029, 0, electric)
  B.box(0x1e2224, x - 0.102, 1.33, z, 0.117, 0.591, 1.027)
  for (let j = 0; j < 11; j++) B.box(0x626461, x - 0.189, 1.171 + 0.033 * j, z, 0.037, 0.016, 0.831)
  B.box(white, x, 3.54, z, 6.51, 0.35, 8.48)
  B.box(iron, x, 3.33, z, 6.41, 0.138, 8.37)
  B.box(0x786052, x + 3, 1.66, z, 0.25, 3.32, 8)
  for (const d of [-1, 1]) {
    B.box(0x786052, x, 1.66, z + d * 4, 6, 3.32, 0.22)
    B.box(0x8e7560, x - 3, 1.66, z + d * 2.434, 0.21, 3.32, 3.133)
    for (let j = 0; j < 6; j++)
      B.box(0x3f4546, x - 3.131, 1.24 + j * 0.16, z + d * 2.44, 0.085, 0.12, 1.52)
    B.box(iron, x - 3.11, 1.23, z + d * 0.85, 0.15, 2.46, 0.089)
  }
  B.box(0x8e7560, x - 3, 2.92, z, 0.23, 0.932, 1.76)
  B.box(0x606666, x, 0.418, z + 1, 1.39, 0.836, 0.83)
  B.box(0x393e3d, x + 0.61, 1.2, z, 1.234, 2.4, 1.168)
  for (let j = 0; j < 5; j++)
    B.box(
      j % 2 ? 0x59ba8a : 0xdf9145,
      x - 0.02,
      1.8,
      z - 0.38 + j * 0.17,
      0.08,
      0.113,
      0.09,
      0,
      electric,
    )
  B.box(0xff9f4b, x - 2.94, 2.32, z, 0.428, 0.059, 0.746, 0, electric)
  glow(B.group, x - 3.23, 2.35, z, 3, 0xff9638, 0.58)
  plane(
    B.group,
    sign(label, '#252828', '#f2d8ab', 6),
    x - 3.159,
    2.859,
    z,
    3.69,
    0.526,
    -Math.PI / 2,
    0.74,
  )
  plane(
    B.group,
    sign(
      ['Raktas • 03.17', 'LINIJA 02', 'IEŠKOME ONOS', 'GRĮŠIU RYTE', 'TILTAS', 'VILNIUS'][i],
      '#e7d9bb',
      '#292525',
      5,
    ),
    x - 0.88,
    1.643,
    z - 3.737,
    2.8,
    0.51,
  )
  if (!i) return
  B.box(iron, x - 5.01, 2.38, z + 7, 2.245, 0.164, 4.76)
  B.box(white, x - 5.01, 2.529, z + 7, 2.37, 0.173, 4.84)
  for (const j of [-2, 2]) B.box(iron, x - 4.19, 1.195, z + 7 + j, 0.089, 2.39, 0.089)
  B.box(0x624938, x - 4.624, 0.553, z + 7, 0.574, 0.095, 3.67)
  B.box(0x35587d, x - 5.41, 2.867, z + 5, 0.11, 0.785, 0.695)
  plane(
    B.group,
    sign('2   ' + sites[i].label, '#26466b', '#ffffff', 6),
    x - 6.15,
    2.388,
    z + 7,
    3.382,
    0.53,
    -Math.PI / 2,
    0.58,
  )
}
function depot(B: Batch) {
  B.box(0x675349, 0, 4.2, 22, 55, 8.4, 16)
  B.box(white, 0, 8.52, 22, 56, 0.3, 16.7)
  for (let i = -4; i <= 4; i++) {
    const x = i * 5.7
    B.box(0x292c30, x, 3, 13.97, 5.27, 6.11, 0.42)
    B.box(0x344748, x, 2.977, 13.89, 4.978, 5.957, 0.27)
    for (const d of [-1, 1]) {
      B.box(0x726456, x + 2.56 * d, 3.98, 13.71, 0.123, 7.99, 0.18)
      B.box(iron, x + d * 2.444, 3.005, 13.669, 0.091, 6.01, 0.16)
      B.box(0x28272a, x + d * 2.409, 0.69, 13.18, 0.21, 1.38, 0.242)
      for (let j = 0; j < 3; j++)
        B.box(0xe4ac4f, x + d * 2.409, 0.389 + j * 0.363, 13.18, 0.219, 0.156, 0.25)
      B.box(white, x + d * 2.409, 1.4, 13.18, 0.235, 0.047, 0.259)
    }
    B.box(iron, x, 6.28, 13.64, 5.06, 0.135, 0.75)
    B.box(white, x, 6.36, 13.64, 5.09, 0.076, 0.78)
    B.box(iron, x, 2.552, 13.69, 0.041, 5.109, 0.091)
    B.box(0x766f64, x - 0.161, 1.163, 13.58, 0.247, 0.057, 0.089)
    for (let j = 0; j < 28; j++) B.box(0x2d3f41, x, 0.19 + j * 0.204, 13.743, 4.92, 0.025, 0.034)
    for (let j = 0; j < 7; j++) B.box(0x25282c, x, 0.35 + j * 0.85, 13.73, 4.982, 0.042, 0.061)
    for (let j = -2; j <= 2; j++)
      B.box(
        i === 2 || i === -2 ? 0x96673f : 0x151f2c,
        x + j * 0.906,
        4.43,
        13.68,
        0.784,
        0.708,
        0.07,
        0,
        electric,
      )
    B.box(0xffbb79, x, 6.139, 13.53, 1.077, 0.104, 0.34, 0, electric)
    glow(B.group, x, 6.139, 13.36, 5.8, 0xff9542, 0.53)
  }
  plane(
    B.group,
    sign('VILNIAUS  TROLEIBUSŲ  PARKAS', '#362c29', '#e1d4bf', 15),
    0,
    7.236,
    13.65,
    14.8,
    0.88,
    Math.PI,
    0.41,
  )
}
type Prop = (
  c: number,
  dx: number,
  y: number,
  dz: number,
  w: number,
  h: number,
  l: number,
  mat?: T.Material,
) => void
// Boxes placed in the frame of a point on the ground.
const props =
  (B: Batch, x: number, z: number, a: number): Prop =>
  (c, dx, y, dz, w, h, l, mat = concrete) =>
    B.box(
      c,
      x + dx * Math.cos(a) + dz * Math.sin(a),
      y,
      z + dz * Math.cos(a) - dx * Math.sin(a),
      w,
      h,
      l,
      a,
      mat,
    )
function details(B: Batch, s: number, b: number) {
  const x = line(s, b),
    z = -s,
    a = heading(s, b),
    bridge = s >= 1792 && s < 1888
  const prop = props(B, x, z, a)
  if (bridge) {
    for (const d of [-1, 1]) {
      for (let j = 0; j < 16; j++) prop(0x235044, 7.636 * d, 0.73, -j * 2, 0.124, 1.44, 0.162)
      for (const y of [0.42, 0.74, 1.04, 1.45]) prop(0x264f46, 7.64 * d, y, -15, 0.171, 0.09, 32)
      prop(white, 7.64 * d, 1.534, -15, 0.194, 0.103, 32)
    }
    return
  }
  const index = s / 32
  if (s === 640 || s === 1280) {
    for (const d of [-1, 1]) {
      prop(0x604e3a, d * 0.31, 5.68, 0, 0.147, 0.13, 1.59)
      prop(0xe9a748, d * 0.31, 5.756, 0, 0.095, 0.086, 0.636, electric)
    }
    plane(B.group, sign('40', '#c79035', '#222', 1), x + 3.46, 4.27, z, 0.76, 0.76, 0, 0.51)
  }
  if (s > 0 && index % 5 === 3) {
    B.box(0x555864, x, 0.003, z, 47, 0.008, 8.2)
    for (let j = -5; j <= 5; j++) prop(0xbdb9ad, j, 0.024, 0, 0.474, 0.01, 2.44)
    for (const d of [-1, 1]) {
      prop(iron, d * 5.58, 2.032, 2, 0.119, 4.064, 0.113)
      prop(0x101419, d * 5.58, 3.535, 2, 0.421, 1.25, 0.375)
      for (let j = 0; j < 3; j++)
        prop(
          j === 1 ? 0xdd8a34 : 0x1e1a1b,
          d * 5.58,
          3.903 - j * 0.362,
          2.201,
          0.267,
          0.273,
          0.058,
          j === 1 ? electric : concrete,
        )
    }
    const streets = [
      'Antakalnio g.',
      'Žirmūnų g.',
      'Kalvarijų g.',
      'Šnipiškių g.',
      'Upės g.',
      'Saulėtekio al.',
    ]
    plane(
      B.group,
      sign(streets[Math.min(5, Math.floor(s / 400))], '#234265', '#f1f0df', 6),
      x - 5.8,
      4.564,
      z + 2,
      3.36,
      0.536,
      a,
      0.34,
    )
  }
}
function car(prop: Prop, roll: number) {
  const color = [0x3c4651, 0x563832, 0x334446, 0x7d817c][Math.floor(roll * 4)]
  prop(color, 0, 0.58, 0, 1.846, 0.595, 4.473)
  prop(0x191f28, 0, 1.016, 0, 1.63, 0.526, 2.719)
  prop(white, 0, 1.357, 0, 1.763, 0.137, 2.754)
  prop(white, 0, 0.927, -1.812, 1.837, 0.13, 0.979)
  prop(white, 0, 0.927, 1.806, 1.837, 0.13, 0.911)
  for (const k of [-1, 1]) {
    prop(color, k * 0.813, 1.09, 0, 0.056, 0.524, 0.143)
    prop(0x722322, k * 0.643, 0.65, 2.251, 0.436, 0.198, 0.064)
    prop(0xb1a78e, k * 0.643, 0.65, -2.251, 0.436, 0.198, 0.064)
    for (const j of [-1, 1]) prop(0x151719, k * 0.864, 0.341, 1.37 * j, 0.258, 0.598, 0.604)
  }
  prop(0x242326, 0, 0.392, 2.249, 1.84, 0.174, 0.059)
}
function wall(prop: Prop) {
  for (let j = 0; j < 8; j++) {
    const dz = 11.13 - j * 3.18
    prop(0x827e75, 0, 1.097, dz, 0.228, 2.194, 3.14)
    prop(white, 0, 2.237, dz, 0.322, 0.107, 3.19)
    prop(0x6e6c63, 0, 1.155, dz + 1.51, 0.374, 2.31, 0.172)
  }
}
function garage(prop: Prop) {
  for (let j = 0; j < 5; j++) {
    const dz = j * 3.44 - 6.88
    prop(0x63544a, 0, 1.549, dz, 6.795, 3.096, 3.434)
    prop(j % 2 ? 0x364243 : 0x514037, 3.457, 1.392, dz, 0.147, 2.784, 3.006)
    prop(iron, 3.54, 1.392, dz, 0.043, 2.781, 0.052)
    prop(white, 0, 3.191, dz, 7.024, 0.218, 3.452)
  }
}
const paving = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
// Kerb stones, pavement and the ploughed ridge as strips that follow the road edge exactly.
function kerbs(start: number, b: number) {
  const at: number[] = [],
    tint: number[] = [],
    inds: number[] = []
  const stone = new T.Color(0x8d9094),
    slab = new T.Color(0xa3adb5),
    drift = new T.Color(0xbac3cb)
  // Gaps for the crossing streets.
  const open = (s: number) => s < 4 || (s > 36 && s % 160 > 90 && s % 160 < 102)
  const other = (s: number, x: number) =>
    s > 640 && s < 1280 && Math.abs(x - line(s, 1 - b)) < curb - 0.01
  const ridge = (s: number, d: number) => {
    const rough = 0.6 + 0.22 * Math.sin(s * 0.37 + d) + 0.18 * Math.sin(s * 0.83 + 2 * d)
    const stop = Math.min(...sites.map((o) => Math.abs(o.s - s)))
    const gap = s > 36 ? Math.abs((s % 160) - 96) - 6 : s - 4
    return 0.3 * rough * Math.min(1, Math.max(0, stop - 8) / 5) * Math.min(1, Math.max(0, gap) / 4)
  }
  for (const d of [-1, 1]) {
    const strips: [T.Color, number, (s: number) => [number, number][]][] = [
      [
        stone,
        4,
        () => [
          [curb, 0],
          [curb, 0.15],
        ],
      ],
      [
        stone,
        4,
        () => [
          [curb, 0.15],
          [curb + 0.22, 0.15],
        ],
      ],
      [
        slab,
        36,
        () => [
          [curb + 0.22, 0.14],
          [9.35, 0.12],
        ],
      ],
      [
        slab,
        36,
        () => [
          [9.35, 0.12],
          [9.35, 0],
        ],
      ],
      [
        drift,
        4,
        (s) => {
          const h = ridge(s, d),
            y = s > 36 ? 0.13 : 0
          return [
            [curb + 0.34, y],
            [curb + 0.6, y + h * 0.8],
            [curb + 0.95, y + h],
            [curb + 1.5, y],
          ]
        },
      ],
    ]
    for (const [color, first, section] of strips)
      for (let s = start, joined = false; s <= start + 64; s += 2) {
        const points = section(s),
          x = line(s, b)
        if (open(s) || s < first || other(s, x + d * curb)) {
          joined = false
          continue
        }
        const n = at.length / 3,
          k = points.length
        for (const [dx, y] of points) {
          at.push(x + d * dx, y, -s)
          tint.push(color.r, color.g, color.b)
        }
        if (joined)
          for (let i = 0; i < k - 1; i++)
            inds.push(n + i - k, n + i, n + i + 1, n + i - k, n + i + 1, n + i + 1 - k)
        joined = true
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(inds)
  g.computeVertexNormals()
  return new T.Mesh(g, paving)
}

function chunk(j: number, b: number) {
  const B = new Batch(),
    fine = new Batch(),
    r = rng(1615 + j * 99 + b * 37)
  const start = j * 64,
    solid = obstacles(j, b)
  for (const o of solid) {
    const prop = props(fine, o.x, o.z, o.yaw)
    if (o.kind === 'building') building(B, o, r)
    if (o.kind === 'tree') tree(fine, o.x, o.z, r)
    if (o.kind === 'car') car(prop, o.roll)
    if (o.kind === 'wall') wall(prop)
    if (o.kind === 'garage') garage(prop)
    if (o.kind === 'fence') {
      for (let k = 0; k < 8; k++) prop(iron, 0, 0.52, 10.5 - k * 3, 0.057, 1.04, 0.057)
      for (const h of [0.48, 0.93]) prop(0x5d6164, 0, h, 0, 0.059, 0.059, 21.04)
    }
  }
  if (!j) depot(B)
  for (let i = 0; i < sites.length; i++)
    if (sites[i].s === start || sites[i].s === start + 32) hut(B, i, b)
  for (let s = start; s < start + 64; s += 4) {
    const x = line(s, b),
      z = -s,
      x2 = line(s + 4, b),
      a = heading(s + 2, b),
      len = Math.hypot(x2 - x, 4)
    for (const d of [-0.31, 0.31]) {
      B.rod(0x1e1b19, new V(x + d, wireY(s), z), new V(x2 + d, wireY(s + 4), z - 4), 0.021)
    }
    if (s % 32 === 0) {
      details(fine, s, b)
      for (const d of [-1, 1]) {
        const pole = solid.find((o) => o.kind === 'pole' && o.side === d && Math.abs(o.z - z) < 6)
        if (!pole) continue
        const { x: px, z: pz } = pole
        const h = 8.36
        B.rod(0x666569, new V(px, 0, pz), new V(px, h, pz), 0.122)
        B.rod(iron, new V(px, 6.659, pz), new V(x, 5.93, z), 0.015)
        B.rod(iron, new V(x + 0.31 * d, 5.66, z), new V(x + 0.31 * d, 5.99, z), 0.035)
        if (d === (s % 64 === 0 ? -1 : 1)) {
          B.rod(iron, new V(px, h - 0.397, pz), new V(px - d * 3, h + 0.3, pz), 0.065)
          B.box(iron, px - d * 3, h + 0.32, pz, 0.983, 0.226, 0.459)
          B.box(0xffdab1, px - d * 3, h + 0.182, pz, 0.832, 0.082, 0.364, 0, electric)
          glow(B.group, px - d * 3, h + 0.077, pz, 8.6, 0xff9439, 0.58)
          glow(B.group, px - d * 3, h + 0.08, pz, 1.9, 0xffce98, 0.89)
        }
      }
    }
  }
  const vertices: number[] = [],
    uv: number[] = [],
    inds: number[] = []
  for (let i = 0; i <= 32; i++) {
    const s = start + i * 2
    for (let k = 0; k < 2; k++) {
      vertices.push(line(s, b) + (k ? 5.8 : -6.7), 0.009, -s)
      uv.push(k, i / 8)
    }
    const v = i * 2
    if (i) inds.push(v - 2, v - 1, v, v, v - 1, v + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(inds)
  g.computeVertexNormals()
  // Draw the two large surfaces last among opaques. Let depth testing
  // reject road fragments already hidden behind the bus and pavement.
  const street = new T.Mesh(g, asphalt.material)
  street.renderOrder = 1
  B.group.add(street, kerbs(start, b))
  const section = B.finish()
  const extra = fine.finish()
  extra.name = 'near'
  section.add(extra)
  return section
}
export class City {
  chunks = new Map<string, T.Group>()
  lamps = Array.from({ length: 4 }, () => new T.PointLight(0xff933d, 275, 24, 2))
  ground = new T.Mesh(new T.PlaneGeometry(660, 3100), new T.MeshLambertMaterial({ map: snow }))
  reflect(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, time = -1) {
    asphalt.reflect(renderer, this.scene, camera, this.ground, time)
  }
  constructor(public scene: T.Scene) {
    const ground = this.ground
    ground.renderOrder = 2
    ground.rotation.x = -Math.PI / 2
    ground.position.z = -1100
    scene.add(ground, ...this.lamps)
  }
  update(s: number, b: number, range: number) {
    const j = Math.floor(s / 64),
      active = new Set<string>()
    for (let i = j - range; i <= j + range; i++)
      for (const side of i >= 10 && i < 20 ? [0, 1] : [0]) {
        const key = i + ':' + side
        active.add(key)
        if (!this.chunks.has(key)) {
          const group = chunk(i, side)
          this.scene.add(group)
          this.chunks.set(key, group)
        }
      }
    for (const [key, g] of this.chunks) {
      g.visible = active.has(key)
      if (g.visible)
        g.getObjectByName('near')!.visible =
          Math.abs(Number(key.split(':')[0]) * 64 + 32 - s) < (range === 1 ? 77 : 126)
    }
    this.lamps.forEach((l, i) => {
      const a = (Math.floor(s / 32) + i - 1) * 32
      l.position.set(line(a, b) + (a % 64 === 0 ? -4 : 4), 7.66, -a)
      // The service apron has its own cold floodlight beside the entrance.
      if (a === -32) {
        l.position.set(1.9, 5.1, -10)
        l.color.setHex(0xb9dbff)
      } else l.color.setHex(0xff9a4f)
      l.intensity = (a === -32 ? 124 : 255) * Math.min(1, Math.max(0, 2 - Math.abs(a - s) / 32))
    })
  }
}
