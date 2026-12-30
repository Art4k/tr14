import * as T from 'three'

// One indexed, hard-edged batch per storey. Local +Z points into a landing.
// A wall frame turns its features towards the room (+Z in that frame).
export const finish = {
  chalk: 8,
  flag: 9,
  tread: 10,
  pink: 11,
  wood: 12,
  steel: 13,
  rail: 14,
  rubber: 15,
  plaster: 16,
  mat: 17,
  paper: 18,
  glass: 19,
  number: 20,
  notices: 21,
  level: 22,
  concrete: 23,
} as const
export type Point3 = [number, number, number]
type UV = [number, number, number, number]
const whole: UV = [6, 6, 506, 506]
const up = new T.Vector3(0, 1, 0),
  right = new T.Vector3(1, 0, 0)
const tint = new T.Color()
export class Parts {
  private positions: number[] = []
  private shades: number[] = []
  private tex: number[] = []
  private params: number[] = []
  private indices: number[] = []
  private ox = 0
  private oz = 0
  private c = 1
  private s = 0
  glow = 0
  frame(x = 0, z = 0, yaw = 0) {
    this.ox = x
    this.oz = z
    this.c = Math.cos(yaw)
    this.s = Math.sin(yaw)
  }

  // Vertex colours carry tint and contact darkening. The second attribute
  // separates bare metal and light sources from painted surfaces.
  quad(
    tile: number,
    color: number,
    a: Point3,
    b: Point3,
    c: Point3,
    d: Point3,
    uv = whole,
    ao?: number[],
  ) {
    const start = this.positions.length / 3
    tint.setHex(color)
    const ps = [a, b, c, d]
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = ps[i]
      this.positions.push(this.ox + x * this.c + z * this.s, y, this.oz + z * this.c - x * this.s)
      const shade = ao?.[i] ?? 1
      this.shades.push(tint.r * shade, tint.g * shade, tint.b * shade)
      this.params.push(tile === finish.steel ? 0.27 : tile === finish.rail ? 0.11 : 0, this.glow)
      this.tex.push(
        ((tile % 4) * 512 + uv[i === 1 || i === 2 ? 2 : 0]) / 2048,
        1 - ((tile >> 2) * 512 + uv[i < 2 ? 3 : 1]) / 3072,
      )
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  // Front-facing rectangle, with its bottom left at (x,y,z).
  face(
    tile: number,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    uv = whole,
    ao?: number[],
  ) {
    this.quad(tile, color, [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], uv, ao)
  }
  // Centred in plan, y at base.
  box(
    tile: number,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      l = z - depth / 2,
      r = z + depth / 2,
      t = y + h
    this.face(tile, color, a, y, r, w, h)
    this.face(tile, color, b, y, l, -w, h)
    this.quad(tile, color, [a, y, l], [a, y, r], [a, t, r], [a, t, l])
    this.quad(tile, color, [b, y, r], [b, y, l], [b, t, l], [b, t, r])
    this.quad(tile, color, [a, t, r], [b, t, r], [b, t, l], [a, t, l])
    this.quad(tile, color, [a, y, l], [b, y, l], [b, y, r], [a, y, r])
  }
  rod(tile: number, color: number, a: Point3, b: Point3, r: number, sides = 7, endRadius = r) {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const p = new T.Vector3().crossVectors(v, Math.abs(v.y) > 0.9 ? right : up).normalize()
    const q = new T.Vector3().crossVectors(v, p)
    const tip = (o: Point3, i: number): Point3 => {
      const f = (i * 2 * Math.PI) / sides,
        radius = o === a ? r : endRadius,
        u = radius * Math.cos(f),
        w = radius * Math.sin(f)
      return [o[0] + u * p.x + w * q.x, o[1] + u * p.y + w * q.y, o[2] + u * p.z + w * q.z]
    }
    for (let i = 0; i < sides; i++)
      this.quad(tile, color, tip(a, i), tip(a, i + 1), tip(b, i + 1), tip(b, i), [
        6 + (i * 500) / sides,
        6,
        6 + ((i + 1) * 500) / sides,
        506,
      ])
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.shades, 3))
    geo.setAttribute('finish', new T.Float32BufferAttribute(this.params, 2))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.tex, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}
