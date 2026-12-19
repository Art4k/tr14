import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
// Parked cars in four body shapes. The painted shell takes the instance colour.
// The nose points to -z.
const tinted = new T.MeshLambertMaterial({ vertexColors: true })
// A box whose top can be shorter, narrower and shifted.
function wedge(
  w: number,
  l: number,
  top: [number, number],
  y: number,
  h: number,
  z = 0,
  shift = 0,
  color = 0xffffff,
) {
  const g = new T.BoxGeometry(1, 1, 1),
    p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) > 0
    p.setXYZ(
      i,
      p.getX(i) * (up ? top[0] : w),
      y + (up ? h : 0),
      z + p.getZ(i) * (up ? top[1] : l) + (up ? shift : 0),
    )
  }
  g.computeVertexNormals()
  return dye(g, color)
}
function dye(g: T.BufferGeometry, color: number) {
  const c = new T.Color(color),
    n = g.getAttribute('position').count
  g.setAttribute('color', new T.Float32BufferAttribute(Array(n).fill([c.r, c.g, c.b]).flat(), 3))
  return g
}
// Cabin centre, length at the waist, length at the roof, roof shift, cabin height, bonnet length.
function body(z: number, l: number, roof: number, shift: number, h: number, nose: number) {
  const shell = [
    wedge(1.76, 4.36, [1.84, 4.5], 0.24, 0.26),
    wedge(1.84, 4.5, [1.74, 4.36], 0.5, 0.34),
    wedge(1.3, roof, [1.2, roof - 0.14], 0.86 + h, 0.05, z + shift),
  ]
  // Door pillars
  for (const s of [-1, 1]) {
    const post = wedge(0.06, 0.1, [0.06, 0.1], 0.84, h + 0.03, z + shift)
    post.translate(s * 0.72, 0, 0)
    shell.push(post)
  }
  const rest = [
    wedge(1.62, l, [1.3, roof], 0.84, h, z, shift, 0x141c24),
    // Snow on the roof and the bonnet.
    wedge(1.3, roof, [1.06, roof - 0.3], 0.9 + h, 0.12, z + shift, 0, 0xc3ccd3),
    wedge(1.6, nose, [1.36, nose - 0.26], 0.83, 0.1, -2.14 + nose / 2, 0, 0xc3ccd3),
    // Bumpers, plate and grille.
    wedge(1.78, 0.12, [1.78, 0.1], 0.3, 0.2, -2.26, 0, 0x22242a),
    wedge(1.78, 0.12, [1.78, 0.1], 0.3, 0.2, 2.26, 0, 0x22242a),
    wedge(0.52, 0.03, [0.52, 0.03], 0.42, 0.11, 2.33, 0, 0xd6d6cf),
    wedge(0.9, 0.04, [0.9, 0.04], 0.56, 0.14, -2.25, 0, 0x1a1c20),
  ]
  const tail = 2.18 - (z + l / 2)
  if (tail > 0.35)
    rest.push(wedge(1.6, tail, [1.4, tail - 0.1], 0.83, 0.09, 2.18 - tail / 2, 0, 0xc3ccd3))
  for (const s of [-1, 1]) {
    for (const [at, w, color] of [
      [-2.24, 0.34, 0xcfcab9],
      [2.24, 0.3, 0x7c1c18],
    ]) {
      const lamp = wedge(w, 0.05, [w, 0.05], 0.57, 0.17, at, 0, color)
      lamp.translate(s * 0.68, 0, 0)
      rest.push(lamp)
    }
    const mirror = wedge(0.18, 0.1, [0.18, 0.1], 0.9, 0.12, z - l / 2 + 0.42, 0, 0x1b1d21)
    mirror.translate(s * 0.93, 0, 0)
    rest.push(mirror)
    for (const at of [-1.36, 1.36])
      for (const [r, w, x, color] of [
        [0.315, 0.22, 0.83, 0x101113],
        [0.19, 0.23, 0.84, 0x8d9296],
      ]) {
        const wheel = dye(new T.CylinderGeometry(r, r, w, 12), color)
        wheel.rotateZ(Math.PI / 2)
        wheel.translate(s * x, 0.315, at)
        rest.push(wheel)
      }
  }
  return { shell: mergeGeometries(shell)!, rest: mergeGeometries(rest)! }
}
const shapes = [
  body(0.22, 2.5, 1.36, 0.06, 0.46, 1.24), // saloon
  body(0.72, 2.9, 2.32, 0.1, 0.47, 1.26), // estate
  body(0.36, 3.6, 3.0, 0.22, 0.86, 0.74), // van
  body(0.6, 2.75, 1.9, 0.02, 0.5, 1.2), // hatchback
]
const paint = [0x56646f, 0x7a3a34, 0x3f5a52, 0x9a9d97, 0x2f3f5c, 0x8a7a55, 0x25272b]
export function car(
  add: (g: T.BufferGeometry, m: T.Material | undefined, color: number) => void,
  roll: number,
) {
  const { shell, rest } = shapes[Math.floor(roll * 997) % shapes.length]
  add(shell, undefined, paint[Math.floor(roll * paint.length)])
  add(rest, tinted, 0xffffff)
}
