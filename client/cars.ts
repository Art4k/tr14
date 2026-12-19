import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
// Parked cars in four body shapes. The painted shell takes the instance colour.
// The nose points to -z.
const paintwork = new T.MeshPhongMaterial({ specular: 0x4a545e, shininess: 46 })
const trim = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x55636f, shininess: 70 })
const snow = 0xc3ccd3
function dye(g: T.BufferGeometry, color: number) {
  const c = new T.Color(color),
    n = g.getAttribute('position').count
  g.deleteAttribute('uv')
  g.setAttribute('color', new T.Float32BufferAttribute(Array(n).fill([c.r, c.g, c.b]).flat(), 3))
  return g
}
function box(x: number, y: number, z: number, w: number, h: number, l: number, color = 0xffffff) {
  return dye(new T.BoxGeometry(w, h, l).translate(x, y, z), color)
}
// A hull through rounded cross sections: distance, half width, bottom, top.
type Rib = [number, number, number, number]
function hull(ribs: Rib[], taper: number, color = 0xffffff, n = 16) {
  const at: number[] = [],
    inds: number[] = []
  const round = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p
  ribs.forEach(([z, w, low, high], j) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2,
        t = 0.5 + 0.5 * round(Math.sin(a), 0.5)
      at.push(w * (1 - taper * t) * round(Math.cos(a), 0.42), low + (high - low) * t, z)
      const p = j * n + i,
        q = j * n + ((i + 1) % n)
      if (j) inds.push(p - n, q - n, p, q - n, q, p)
    }
  })
  // Both ends get their own vertices, so the edge stays crisp.
  for (const j of [0, ribs.length - 1]) {
    const first = at.length / 3
    at.push(...at.slice(j * n * 3, (j + 1) * n * 3))
    for (let i = 2; i < n; i++)
      inds.push(first, ...(j ? [first + i - 1, first + i] : [first + i, first + i - 1]))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setIndex(inds)
  g.computeVertexNormals()
  return dye(g, color)
}
function bar(a: T.Vector3, b: T.Vector3, w: number, l: number, color = 0xffffff) {
  const g = new T.BoxGeometry(w, a.distanceTo(b), l)
  g.applyQuaternion(
    new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()),
  )
  const m = a.clone().lerp(b, 0.5)
  return dye(g.translate(m.x, m.y, m.z), color)
}
// Glass from the foot of the windscreen to the foot of the rear window, with the roof between.
function body(foot: number, front: number, back: number, tail: number, top: number) {
  const van = top > 1.6,
    waist = 0.84,
    bonnet = van ? 0.9 : 0.8
  const shell = [
    hull(
      [
        [-2.25, 0.76, 0.36, 0.66],
        [-2.17, 0.84, 0.28, 0.73],
        [-1.5, 0.885, 0.24, bonnet],
        [foot, 0.895, 0.24, 0.87],
        [0.6, 0.9, 0.24, 0.89],
        [1.7, 0.885, 0.25, 0.88],
        [2.16, 0.85, 0.3, 0.85],
        [2.25, 0.78, 0.38, 0.78],
      ],
      0.07,
    ),
    hull(
      [
        [front - 0.03, 0.57, top - 0.06, top - 0.01],
        [front + 0.2, 0.625, top - 0.07, top + 0.03],
        [back - 0.2, 0.625, top - 0.07, top + 0.03],
        [back + 0.04, 0.57, top - 0.06, top - 0.01],
      ],
      0.06,
    ),
  ]
  const rest = [
    hull(
      [
        [foot, 0.76, 0.6, waist + 0.02],
        [front, 0.77, 0.6, top - 0.03],
        [back, 0.77, 0.6, top - 0.03],
        [tail, 0.76, 0.6, waist + 0.02],
      ],
      0.21,
      0x111a23,
    ),
    // Settled snow on the roof, the bonnet and the foot of the windscreen.
    hull(
      [
        [front + 0.02, 0.46, top, top + 0.02],
        [front + 0.16, 0.57, top, top + 0.1],
        [back - 0.5, 0.58, top, top + 0.13],
        [back - 0.06, 0.5, top, top + 0.03],
      ],
      0.16,
      snow,
    ),
    hull(
      [
        [-2.12, 0.6, 0.66, 0.75],
        [-1.9, 0.74, 0.7, 0.83],
        [-1.45, 0.77, 0.72, bonnet + 0.06],
        [foot + 0.08, 0.72, 0.78, 0.93],
      ],
      0.1,
      snow,
    ),
    box(0, 0.4, -2.245, 1.62, 0.15, 0.13, 0x1d1f23),
    box(0, 0.42, 2.245, 1.62, 0.15, 0.13, 0x1d1f23),
    box(0, 0.6, -2.235, 0.82, 0.13, 0.05, 0x14161a),
    box(0, 0.6, -2.265, 0.84, 0.018, 0.02, 0x9aa0a5),
    box(0, 0.655, -2.262, 0.12, 0.05, 0.02, 0xa9afb4),
    box(0, 0.55, 2.262, 0.52, 0.115, 0.02, 0xd6d6cf),
    box(0, 0.42, -2.318, 0.52, 0.115, 0.02, 0xd6d6cf),
    bar(
      new T.Vector3(0.05, 0.89, foot + 0.1),
      new T.Vector3(0.55, 0.96, foot + 0.17),
      0.018,
      0.018,
      0x08090b,
    ),
  ]
  if (2.16 - tail > 0.35)
    rest.push(
      hull(
        [
          [tail + 0.02, 0.7, 0.8, 0.94],
          [1.95, 0.74, 0.8, 0.94],
          [2.14, 0.66, 0.78, 0.86],
        ],
        0.1,
        snow,
      ),
    )
  const mid = (front + back) / 2 + 0.08
  for (const s of [-1, 1]) {
    // Pillars follow the inward lean of the glass.
    const post = (z0: number, z1: number, l: number) =>
      shell.push(
        bar(new T.Vector3(s * 0.7, waist, z0), new T.Vector3(s * 0.585, top - 0.045, z1), 0.05, l),
      )
    post(foot + 0.06, front + 0.02, 0.07)
    post(mid, mid, 0.09)
    post(tail - 0.2, back - 0.12, van ? 0.2 : 0.17)
    if (van) post(mid + 0.75, mid + 0.75, 0.8)
    // Shut lines, handles, sill and a rubbing strip.
    for (const z of [foot + 0.22, mid, Math.min(tail - 0.15, 1.02)])
      rest.push(box(s * 0.888, 0.6, z, 0.012, 0.5, 0.014, 0x0c0d0f))
    for (const z of [mid - 0.16, Math.min(tail - 0.3, 0.86)])
      rest.push(box(s * 0.89, 0.76, z, 0.03, 0.03, 0.13, 0x8b9196))
    rest.push(box(s * 0.895, 0.53, 0, 0.02, 0.045, 1.95, 0x191b1f))
    rest.push(box(s * 0.82, 0.25, 0, 0.1, 0.07, 1.95, 0x111215))
    rest.push(box(s * 0.94, 0.95, foot + 0.34, 0.17, 0.13, 0.09, 0x17191d))
    // Head lamps with indicators, and tail lamps in three parts.
    rest.push(box(s * 0.6, 0.61, -2.225, 0.3, 0.15, 0.07, 0xd5d8d4))
    rest.push(box(s * 0.79, 0.61, -2.19, 0.09, 0.14, 0.08, 0xb86a1e))
    rest.push(box(s * 0.66, 0.64, 2.23, 0.3, 0.16, 0.06, 0x8a1712))
    rest.push(box(s * 0.78, 0.64, 2.235, 0.08, 0.14, 0.06, 0xa85a1a))
    rest.push(box(s * 0.55, 0.64, 2.236, 0.07, 0.13, 0.06, 0xb9bcb8))
    for (const z of [-1.38, 1.36]) {
      const disc = (r: number, w: number, x: number, color: number, n = 18) =>
        rest.push(
          dye(
            new T.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2).translate(s * x, 0.315, z),
            color,
          ),
        )
      // A dark arch, tyre, rim and hub cap.
      disc(0.385, 0.05, 0.866, 0x08090a)
      disc(0.315, 0.2, 0.815, 0x141517)
      disc(0.205, 0.03, 0.906, 0x7c8388)
      disc(0.15, 0.03, 0.912, 0x30343a, 10)
      disc(0.06, 0.04, 0.916, 0xa4aaae, 8)
    }
  }
  return { shell: mergeGeometries(shell)!, rest: mergeGeometries(rest)! }
}
const shapes = [
  body(-1.02, -0.42, 0.86, 1.5, 1.4), // saloon
  body(-0.98, -0.36, 1.78, 2.12, 1.42), // estate
  body(-1.5, -1.02, 1.98, 2.16, 1.86), // van
  body(-0.96, -0.36, 1.24, 2.02, 1.42), // hatchback
]
const paint = [0x5d6f7d, 0x8a3a32, 0x3f6357, 0xa3a7a2, 0x33466b, 0x94825a, 0x2a2d33]
export function car(add: (g: T.BufferGeometry, m: T.Material, color: number) => void, roll: number) {
  const { shell, rest } = shapes[Math.floor(roll * 997) % shapes.length]
  add(shell, paintwork, paint[Math.floor(roll * paint.length)])
  add(rest, trim, 0xffffff)
}
