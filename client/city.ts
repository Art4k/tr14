import * as T from 'three'
import { V, canvas, plane, sign, rng, fade } from './art.ts'
import { road } from './road.ts'
import {
  crown,
  flat,
  needles,
  pool,
  shade,
  sky,
  snowfield,
  spill,
  spruce,
  trodden,
  twigs,
} from './nature.ts'
import { line, heading, site, sites, wireY } from '../shared/route.ts'
import { crossing, curb, district, obstacles, river, type Box } from '../shared/obstacles.ts'
import { block as bays, column, cottage, kiosk, tower, town, type Prop } from './buildings.ts'
import { car } from './cars.ts'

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
const cube = new T.BoxGeometry(),
  cylinder = new T.CylinderGeometry(0.76, 1, 1, 6)
const concrete = new T.MeshLambertMaterial(),
  electric = new T.MeshBasicMaterial(),
  asphalt = road(),
  panel = block()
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
function tree(B: Batch, o: Box, r: () => number) {
  const { x, z } = o
  if (o.style === 'spruce') {
    const h = 6.5 + o.roll * 6.5
    B.rod(0x3a2f29, new V(x, 0, z), new V(x, h * 0.4, z), 0.17)
    B.add(spruce, needles, 0xffffff, x, 0, z, h * 1.05, h, h * 1.05, o.roll * 9)
    return
  }
  const h = 5.5 + r() * 6
  const trunk = new V(x, 0, z)
  B.rod(0x37312f, trunk, new V(x + 0.23, h * 0.87, z), 0.15)
  // Root flare with snow banked against it.
  B.rod(0x37312f, trunk, new V(x + 0.02, 0.5, z), 0.22)
  B.rod(white, trunk, new V(x, 0.16, z), 0.42)
  function branch(p: T.Vector3, a: number, l: number, depth: number) {
    const q = p.clone().add(new V(Math.sin(a) * l, 0.4 * l + r() * l, Math.cos(a) * l))
    const t = 0.011 * depth ** 1.53
    B.rod(0x2d292a, p, q, t)
    if (depth === 3) {
      const up = new V(0, t * 0.75, 0)
      B.rod(white, p.clone().add(up), q.clone().add(up), t * 0.62)
    }
    if (depth > 1) for (const d of [-1, 1]) branch(q, a + d * r() * 1.39, l * 0.695, depth - 1)
  }
  for (const a of [x, x + Math.PI / 3, x + (Math.PI * 2) / 3])
    B.add(crown, twigs, 0xd6d6da, x + 0.12, 0.716 * h, z, h * 0.96, h, 1, a)
  for (let i = 0; i < 8; i++)
    branch(new V(x + 0.11, h * (0.35 + 0.061 * i), z), i * 2.35, h * (0.106 + r() * 0.094), 3)
}
function building(prop: Prop, o: Box, r: () => number, near: Prop) {
  if (o.style === 'town') return town(prop, o, near)
  if (o.style === 'wood') return cottage(prop, o, near)
  if (o.style === 'tower') return tower(prop, o)
  const { w, d, h, side: s } = o,
    front = (-s * w) / 2
  prop(s < 0 ? 0xc2c9d1 : 0xe9ddd2, 0, h / 2, 0, w, h, d, panel, bays)
  prop(0x47474a, 0, 0.47, 0, w + 0.22, 0.94, d + 0.12)
  prop(white, 0, h + 0.13, 0, w + 0.46, 0.27, d + 0.42)
  // The back row only shows through the fog.
  if (d > 35) return
  // The yard lane, the paths to the stairs and one path out to the pavement.
  if (o.z < -55) {
    prop(0xa4a9ae, front - s * (w / 2 - 3.2), 0.025, 0, 3.4, 0.05, 36, trodden)
    prop(0xbcc1c6, front - s * 8, 0.03, 6, 16, 0.06, 1.9, trodden)
  }
  for (const dz of [-12, 0, 12]) {
    prop(0xbcc1c6, front - s * 1.4, 0.03, dz, 2.8, 0.06, 1.9, trodden)
    prop(0x302d2b, front, 1.18, dz, 0.26, 2.38, 1.75)
    prop(iron, front - s * 0.67, 2.52, dz, 1.7, 0.185, 2.84)
    prop(white, front - s * 0.67, 2.64, dz, 1.76, 0.11, 2.92)
    prop(0xc18049, front - s * 0.141, 2.13, dz, 0.08, 0.23, 0.96, electric)
    // Steps, a bin and a bench at each stair.
    prop(0x6d6f72, front - s * 0.8, 0.09, dz, 1.5, 0.18, 2.4)
    prop(0x3a4a44, front - s * 1.6, 0.42, dz + 2.1, 0.42, 0.84, 0.42)
    prop(0x6a513c, front - s * 1.5, 0.46, dz - 2.5, 0.45, 0.07, 1.7)
    for (const k of [-0.7, 0.7]) prop(0x55585b, front - s * 1.5, 0.22, dz - 2.5 + k, 0.4, 0.44, 0.09)
  }
  for (let j = 0; j < 8; j++)
    for (const dz of [-9, 6]) {
      const y = ((j + 0.26) * h) / 8
      prop(0x746e64, front, y, dz, 2.1, h * 0.041, 5.746)
      prop(white, front, y + h * 0.021, dz, 2.18, 0.081, 5.78)
      prop(0x2f3035, front - s * 0.92, y + h * 0.044, dz, 0.08, h * 0.042, 0.09)
    }
  for (let i = 0; i < 4; i++) prop(iron, r() * 3, h + 0.5, r() * 13, 1.1, 1, 1.2)
  // Roof aerials
  for (const dz of [-8, 5]) {
    prop(iron, -1, h + 1.7, dz, 0.05, 3.2, 0.05)
    for (const y of [2.5, 2.9, 3.2]) prop(iron, -1, h + y, dz, 0.04, 0.04, 1.3)
  }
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
// Boxes placed in the frame of a point on the ground.
const props =
  (B: Batch, x: number, z: number, a: number): Prop =>
  (c, dx, y, dz, w, h, l, mat = concrete, geo = cube, turn = 0) =>
    B.add(
      geo,
      mat,
      c,
      x + dx * Math.cos(a) + dz * Math.sin(a),
      y,
      z + dz * Math.cos(a) - dx * Math.sin(a),
      w,
      h,
      l,
      a + turn,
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
    for (const d of [-1, 1]) {
      // Wings at the abutments, lanterns along the parapet and stone plinths at the corners.
      for (const [from, dz] of [
        [river[0], 1],
        [river[1] - 32, -31],
      ])
        if (s === from) {
          for (const y of [0.42, 0.74, 1.04, 1.45]) prop(0x264f46, 12.9 * d, y, dz, 10.4, 0.09, 0.171)
          prop(white, 12.9 * d, 1.534, dz, 10.4, 0.103, 0.194)
          for (let j = 0; j < 6; j++) prop(0x235044, (8.2 + j * 1.9) * d, 0.73, dz, 0.162, 1.44, 0.124)
          prop(0x8b8983, 8.7 * d, 1.3, dz, 1.7, 2.6, 1.7)
          prop(0xa5a39b, 8.7 * d, 2.7, dz, 2, 0.24, 2)
          prop(white, 8.7 * d, 2.88, dz, 1.9, 0.14, 1.9)
        }
      for (const dz of [-8, -24]) {
        prop(0x1f3a33, 7.64 * d, 2.5, dz, 0.12, 2.2, 0.12)
        prop(0xffd9a0, 7.64 * d, 3.75, dz, 0.3, 0.42, 0.3, electric)
        prop(0x1f3a33, 7.64 * d, 4.02, dz, 0.42, 0.12, 0.42)
      }
      // Piers with ice collars
      prop(0x77756f, 5 * d, -3.1, -15, 5, 3.4, 2.6)
      prop(white, 5 * d, -4.2, -15, 5.8, 0.3, 3.4)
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
    const back = crossing(s) ? 6.3 : 0
    for (let j = -5; j <= 5; j++) prop(0xbdb9ad, j, 0.024, back, 0.474, 0.01, 2.44)
    for (const d of [-1, 1]) {
      const post = d < 0 ? 6.6 : 4.064
      prop(iron, d * 6.5, post / 2, back + 2, 0.119, post, 0.113)
      prop(0x101419, d * 6.5, 3.535, back + 2, 0.421, 1.25, 0.375)
      for (let j = 0; j < 3; j++)
        prop(
          j === 1 ? 0xdd8a34 : 0x1e1a1b,
          d * 6.5,
          3.903 - j * 0.362,
          back + 2.201,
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
      // Above the usual height of the chase camera.
      x - 7.4,
      6.3,
      z + back + 2,
      3.36,
      0.536,
      a,
      0.34,
    )
  }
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
const paving = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  map: canvas(512, 512, (g) => {
    const r = rng(77)
    g.fillStyle = '#d4d8dc'
    g.fillRect(0, 0, 512, 512)
    // Slabs showing through trodden snow.
    for (let i = 0; i < 64; i++) {
      const v = 120 + r() * 60
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 6) + ',' + (r() < 0.4 ? 0.75 : 0.22) + ')'
      g.fillRect((i % 8) * 64 + 2, Math.floor(i / 8) * 64 + 2, 60, 60)
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = r() < 0.4 ? '#5a5c6426' : '#f4f6f833'
      g.fillRect(r() * 512, r() * 512, r() * 9, r() * 13)
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = '#4d525b3c'
      g.beginPath()
      g.ellipse(r() * 512, r() * 512, 5, 14, r() * 0.7 - 0.35, 0, 7)
      g.fill()
    }
  }),
})
paving.map!.wrapS = paving.map!.wrapT = T.RepeatWrapping
paving.map!.repeat.set(0.25, 0.25)
// Ice floes on dark water.
const ice = canvas(1024, 512, (g) => {
  const r = rng(31)
  g.fillStyle = '#101c27'
  g.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 330; i++) {
    const x = r() * 1024,
      y = r() * 512,
      size = 6 + r() ** 3 * 62,
      v = 96 + r() * 84
    g.fillStyle = 'rgb(' + v * 0.86 + ',' + v * 0.95 + ',' + v + ')'
    g.beginPath()
    for (let k = 0; k < 8; k++) {
      const q = size * (0.62 + r() * 0.4),
        a = (k * Math.PI) / 4
      g.lineTo(x + q * 1.5 * Math.cos(a), y + q * Math.sin(a))
    }
    g.fill()
  }
})
ice.wrapS = ice.wrapT = T.RepeatWrapping
ice.repeat.set(9, 1)
// Kerb stones, pavement and the ploughed ridge as strips that follow the road edge exactly.
function kerbs(start: number, b: number) {
  const at: number[] = [],
    tint: number[] = [],
    uv: number[] = [],
    inds: number[] = []
  const stone = new T.Color(0x8d9094),
    slab = new T.Color(0xa3adb5),
    drift = new T.Color(0xbac3cb)
  // Gaps for the crossing streets.
  const street = (s: number) => {
    const c = Math.round((s - 96) / 160) * 160 + 96
    return crossing(c) ? Math.abs(s - c) : 99
  }
  const open = (s: number) => s < 4 || street(s) < 5
  const other = (s: number, x: number) =>
    s > 640 && s < 1280 && Math.abs(x - line(s, 1 - b)) < curb - 0.01
  const ridge = (s: number, d: number) => {
    const rough = 0.6 + 0.22 * Math.sin(s * 0.37 + d) + 0.18 * Math.sin(s * 0.83 + 2 * d)
    const stop = Math.min(...sites.map((o) => Math.abs(o.s - s)))
    const gap = s > 36 ? street(s) - 6 : s - 4
    return 0.3 * rough * Math.min(1, Math.max(0, stop - 8) / 5) * Math.min(1, Math.max(0, gap) / 4)
  }
  // In the old town the pavement runs to the shop fronts, except at a stop or beside the other line.
  const outer = (s: number, d: number) => {
    if (district(s) !== 'town' || (d > 0 && sites.some((o) => Math.abs(o.s - s) < 14))) return 9.35
    const gap = (line(s, 1 - b) - line(s, b)) * d
    return Math.max(9.35, Math.min(17.4, gap > 0.1 ? gap / 2 : 17.4))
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
        (s) => [
          [9.35, 0.12],
          [outer(s, d), 0.12],
          [outer(s, d), 0],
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
    // The deck of the bridge over the river bed.
    if (start + 64 > river[0] - 4 && start < river[1] + 4) {
      const deck = (s: number, p: [number, number][]) =>
        s >= river[0] - 2 && s <= river[1] + 2 ? p : p.map(([x]): [number, number] => [x, 0])
      strips.push(
        [
          stone,
          36,
          (s) =>
            deck(s, [
              [9.35, 0.12],
              [9.35, -0.4],
            ]),
        ],
        [
          new T.Color(0x2c5a4c),
          36,
          (s) =>
            deck(s, [
              [9.2, -0.4],
              [9.2, -1.5],
            ]),
        ],
        [
          stone,
          36,
          (s) =>
            deck(s, [
              [9.2, -1.5],
              [0, -1.6],
            ]),
        ],
      )
    }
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
          at.push(x + d * dx, y - b * 0.004, -s)
          uv.push(dx + y, s)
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
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(inds)
  g.computeVertexNormals()
  return new T.Mesh(g, paving)
}

// Both arms of a side street, with ploughed edges and a lamp each.
function sideStreet(B: Batch, s: number, b: number) {
  const at: number[] = [],
    uv: number[] = [],
    inds: number[] = []
  const x = line(s, b)
  // Near the fork an arm can meet the other line, whose road stays clear.
  const beside = (at: number, room: number) =>
    s > 640 && s < 1280 && Math.abs(at - line(s, 1 - b)) < room
  for (const d of [-1, 1]) {
    const n = at.length / 3
    for (let i = 0; i <= 8; i++)
      for (let k = 0; k < 2; k++) {
        at.push(x + d * (5 + i * 7), 0.005 - b * 0.002, -s + d * (k ? -4.2 : 4.2))
        uv.push(k, (i * 7) / 16)
      }
    for (let i = 0; i < 8; i++) {
      const v = n + i * 2
      inds.push(v, v + 2, v + 1, v + 1, v + 2, v + 3)
    }
    for (const e of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const at = x + d * (12.3 + i * 6.375)
        if (beside(at, 12.5)) continue
        B.box(0x8d9094, at, 0.07, -s + e * 4.3, 6.375, 0.15, 0.2)
        B.box(0xb4bec7, at, 0.1, -s + e * 5, 6.375, 0.3, 1.1)
      }
    }
    const px = x + d * 29,
      pz = -s - d * 5.2
    if (beside(px, 9)) continue
    B.rod(0x666569, new V(px, 0, pz), new V(px, 6.6, pz), 0.1)
    B.box(iron, px, 6.66, pz + d * 0.9, 0.4, 0.18, 2)
    B.box(0xffdab1, px, 6.55, pz + d * 1.4, 0.3, 0.08, 0.8, 0, electric)
    glow(B.group, px, 6.4, pz + d * 1.4, 7.2, 0xff9439, 0.5)
    // No real light reaches this far from the line.
    B.add(flat, spill, 0xb86428, px, 0.02, pz + d * 2, 19, 1, 17)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(inds)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, asphalt.material)
  mesh.renderOrder = 1
  B.group.add(mesh)
}
// Flat snow with the river bed cut across it. Small tiles keep the depth exact: one triangle
// hundreds of metres long rounds differently from frame to frame and can cover the road.
function terrain() {
  const at: number[] = [],
    uv: number[] = [],
    inds: number[] = []
  const bed = [
    [river[0] + 3, 0],
    [river[0] + 12, -5],
    [river[1] - 12, -5],
    [river[1] - 3, 0],
  ]
  const rows = [...bed]
  for (let s = -450; s <= 2650; s += 31) if (s < bed[0][0] - 1 || s > bed[3][0] + 1) rows.push([s, 0])
  rows.sort((a, b) => a[0] - b[0])
  const across = 20
  rows.forEach(([s, y], i) => {
    for (let k = 0; k <= across; k++) {
      at.push(-330 + (660 * k) / across, y, -s)
      uv.push(k / across, (s + 450) / 3100)
      const v = i * (across + 1) + k,
        u = v - across - 1
      if (i && k) inds.push(u - 1, u, v - 1, v - 1, u, v)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(inds)
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}
function chunk(j: number, b: number) {
  const B = new Batch(),
    fine = new Batch(),
    r = rng(1615 + j * 99 + b * 37)
  const start = j * 64,
    solid = obstacles(j, b)
  for (const o of solid) {
    const prop = props(fine, o.x, o.z, o.yaw)
    // Contact shade: spread beyond the footprint, and just above the pavement where there is one.
    const spread = { car: 2, kiosk: 1.9, column: 1.5, tree: 1.7, garage: 2.2, building: 4.5 }[
      o.kind as string
    ]
    if (spread && o.d < 35) {
      const paved = o.kind === 'column' || (o.kind === 'tree' && district(-o.z) === 'town')
      const y = paved || o.style === 'town' ? 0.142 : o.kind === 'building' ? 0.066 : 0.02
      const grow = o.style === 'spruce' ? 4.6 : spread
      prop(0xffffff, 0, y, 0, o.w + grow, 1, o.d + grow, shade, flat)
    }
    // Light falling out of the two open shops and the kiosk window.
    if (o.style === 'town')
      for (const i of o.roll < 0.5 ? [0] : [2]) {
        const dz = o.side * (i * 6.5 - 9.4)
        prop(0xffab5c, -o.side * 9.8, 0.15, dz, 7.5, 1, 8, spill, flat)
      }
    if (o.kind === 'kiosk') prop(0xffb066, -o.side * 4.1, 0.15, 0, 5.5, 1, 6, spill, flat)
    if (o.kind === 'building') building(props(B, o.x, o.z, o.yaw), o, r, prop)
    if (o.kind === 'kiosk') kiosk(prop, o)
    if (o.kind === 'column') column(prop)
    if (o.kind === 'tree') tree(fine, o, r)
    if (o.kind === 'car') car((g, m, c) => prop(c, 0, 0, 0, 1, 1, 1, m, g), o.roll)
    if (o.kind === 'wall') wall(prop)
    if (o.kind === 'garage') garage(prop)
    if (o.style === 'picket')
      for (let k = 0; k < 2; k++) {
        prop(0x59483a, 0, 0.36 + k * 0.5, 0, 0.05, 0.08, o.d)
        for (let i = k; i <= o.d * 4; i += 2)
          prop(
            i % 3 ? 0x6b5949 : 0x7d6a56,
            -0.04 * o.side,
            0.55,
            i / 4 - o.d / 2,
            0.03,
            1.1 + (i % 4) * 0.03,
            0.13,
          )
      }
    else if (o.kind === 'fence') {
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
        // Footing, inspection door, steel bands and snow at the base.
        B.rod(0x55565a, new V(px, 0, pz), new V(px, 1.15, pz), 0.17)
        B.rod(white, new V(px, 0.1, pz), new V(px, 0.24, pz), 0.36)
        fine.box(0x3f4145, px - d * 0.13, 0.75, pz, 0.06, 0.42, 0.14)
        for (const y of [2.6, 2.72, 6.55, 6.75]) fine.box(0x3a3b3f, px, y, pz, 0.23, 0.035, 0.23)
        if (s % 96 === 0) {
          fine.box(0xc9a13c, px - d * 0.13, 2.2, pz, 0.02, 0.34, 0.3)
          fine.box(0x1c1c1e, px - d * 0.143, 2.2, pz, 0.01, 0.2, 0.06)
        }
        B.rod(iron, new V(px, 6.659, pz), new V(x, 5.93, z), 0.015)
        B.rod(iron, new V(x + 0.31 * d, 5.66, z), new V(x + 0.31 * d, 5.99, z), 0.035)
        if (d === (s % 64 === 0 ? -1 : 1)) {
          B.rod(iron, new V(px, h - 0.397, pz), new V(px - d * 3, h + 0.3, pz), 0.065)
          B.box(iron, px - d * 3, h + 0.32, pz, 0.983, 0.226, 0.459)
          B.box(0xffdab1, px - d * 3, h + 0.182, pz, 0.832, 0.082, 0.364, 0, electric)
          B.add(flat, pool, 0xe07a30, px - d * 3, 0.155, pz, 21, 1, 25)
          B.box(white, px - d * 3, h + 0.46, pz, 0.9, 0.07, 0.4)
          glow(B.group, px - d * 3, h + 0.077, pz, 8.6, 0xff9439, 0.58)
          glow(B.group, px - d * 3, h + 0.08, pz, 1.9, 0xffce98, 0.89)
        }
      }
    }
  }
  const vertices: number[] = [],
    uv: number[] = [],
    inds: number[] = []
  // Where the two lines overlap near the fork, the second lies 2 mm lower so they never compete.
  for (let i = 0; i <= 32; i++) {
    const s = start + i * 2
    for (let k = 0; k < 2; k++) {
      vertices.push(line(s, b) + (k ? 5.8 : -6.7), 0.009 - b * 0.002, -s)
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
  for (const s of [start, start + 32]) if (crossing(s)) sideStreet(B, s, b)
  const section = B.finish()
  const extra = fine.finish()
  extra.name = 'near'
  section.add(extra)
  return section
}
// The far side of the city: roofs, church towers and the television tower, just visible through
// the haze. It travels with the crew, so it needs no fog and only one draw call.
function skyline() {
  const map = canvas(4096, 256, (g) => {
    const r = rng(1994),
      floor = 256
    for (const [tone, low, high] of [
      ['#21314580', 22, 74],
      ['#1d2b3dcc', 10, 48],
    ] as const) {
      g.fillStyle = tone
      for (let x = 0; x < 4096;) {
        const w = 22 + r() * 74,
          h = low + r() ** 2 * (high - low)
        g.fillRect(x, floor - h, w, h)
        if (r() < 0.3) {
          g.beginPath()
          g.moveTo(x, floor - h)
          g.lineTo(x + w / 2, floor - h - w * 0.3)
          g.lineTo(x + w, floor - h)
          g.fill()
        }
        x += w + r() * 22
      }
    }
    for (let i = 0; i < 520; i++) {
      g.fillStyle = r() < 0.7 ? '#c8915a66' : '#a9b9c455'
      g.fillRect(r() * 4096, floor - 6 - r() ** 2 * 40, 2, 3)
    }
    // Twin baroque towers and a domed one.
    g.fillStyle = '#1b2838'
    for (const x of [1500, 1530, 2640, 3370, 3398, 420]) {
      g.fillRect(x, floor - 78, 15, 78)
      g.beginPath()
      g.ellipse(x + 7.5, floor - 78, 9, 9, 0, Math.PI, 0)
      g.fill()
      g.fillRect(x + 4, floor - 97, 7, 16)
      g.fillRect(x + 7, floor - 112, 1.6, 18)
    }
    // The television tower: tapering shaft, round deck, stepped mast and warning lights.
    const x = 2270
    g.beginPath()
    g.moveTo(x - 13, floor)
    g.lineTo(x - 4, floor - 122)
    g.lineTo(x + 4, floor - 122)
    g.lineTo(x + 13, floor)
    g.fill()
    g.beginPath()
    g.ellipse(x, floor - 124, 17, 6, 0, 0, 7)
    g.fill()
    g.fillRect(x - 11, floor - 134, 22, 9)
    g.fillRect(x - 3, floor - 182, 6, 50)
    g.fillRect(x - 1.5, floor - 222, 3, 42)
    g.fillStyle = '#e0a060aa'
    for (let i = -5; i <= 5; i++) g.fillRect(x + i * 2.8 - 1, floor - 126, 1.6, 2)
    for (const y of [222, 182, 150, 88]) {
      g.fillStyle = '#ff3d2c44'
      g.beginPath()
      g.arc(x, floor - y, 5, 0, 7)
      g.fill()
      g.fillStyle = '#ff6a50'
      g.fillRect(x - 1.5, floor - y - 1.5, 3, 3)
    }
  })
  map.wrapS = T.RepeatWrapping
  const mesh = new T.Mesh(
    new T.CylinderGeometry(200, 200, 78, 48, 1, true),
    new T.MeshBasicMaterial({
      map,
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  )
  mesh.position.y = 38
  mesh.renderOrder = -1
  return mesh
}
export class City {
  far = skyline()
  sky = sky()
  chunks = new Map<string, T.Group>()
  lamps = Array.from({ length: 4 }, () => new T.PointLight(0xff933d, 275, 24, 2))
  ground = new T.Mesh(terrain(), snowfield)
  water = new T.Mesh(new T.PlaneGeometry(660, 84), new T.MeshLambertMaterial({ map: ice }))
  reflect(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, time = -1) {
    asphalt.reflect(renderer, this.scene, camera, this.ground, time)
  }
  constructor(public scene: T.Scene) {
    const ground = this.ground
    ground.renderOrder = 2
    this.water.rotation.x = -Math.PI / 2
    this.water.position.set(0, -4.3, -(river[0] + river[1]) / 2)
    scene.add(ground, this.water, this.far, this.sky, ...this.lamps)
  }
  update(s: number, b: number, range: number) {
    this.far.position.x = line(s, b)
    this.far.position.z = -s
    this.sky.position.copy(this.far.position).setY(0)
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
