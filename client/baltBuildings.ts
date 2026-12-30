import { district, type Footprint as House } from '../shared/baltGeo.ts'
import { landmark } from './baltLabels.ts'
import { households } from './apartments.ts'
import type { LightSpot } from './districtLights.ts'
import * as T from 'three'
import { letters, masonry, surface as mat } from './baltArchitectureAtlas.ts'
import { didlaukio27 } from './didlaukio27.ts'
import { didlaukioId } from '../shared/didlaukio27.ts'
import { columns, rows, finish27, landmarkMaterials } from './didlaukioMaterials.ts'
import { panelSection } from './panelBlock.ts'

type LOD = 0 | 1 | 2
type OpenYard = (x: number, z: number, radius: number) => boolean
type Grade = (x: number, z: number) => number
const snow = 0xffffff,
  white = 0xefeae0,
  cement = 0x99928a,
  iron = 0x474948
const clamp = T.MathUtils.clamp
const colorLUT = Array.from(
  { length: 256 },
  (_, i) => new T.Color(i / 255, 0, 0).convertSRGBToLinear().r * 255,
)
function hash(key: string) {
  let h = 89
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  return h >>> 0
}
function mix(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}

// Indexed mesh in world coordinates. Walls, frames, roofs, lettering and light masks
// share one material and one draw call. Releasing a tile only destroys its buffers.
class Tile {
  entrances: { x: number; y: number; z: number; yaw: number }[] = []
  emitters: LightSpot[] = []
  panes: number[] = []
  points: number[] = []
  normals: number[] = []
  colours: number[] = []
  uv: number[] = []
  indices: number[] = []
  // Offsets of quads using the two additional materials on the landmark.
  finishes = new Map<number, number>()
  paint(n: number, nx: number, ny: number, nz: number, c: number, ao: number) {
    const r = Math.round(colorLUT[c >> 16] * ao)
    const g = Math.round(colorLUT[(c >> 8) & 255] * ao)
    const b = Math.round(colorLUT[c & 255] * ao)
    for (let i = 0; i < n; i++) {
      this.normals.push(nx * 127, ny * 127, nz * 127)
      this.colours.push(r, g, b)
    }
  }
  finish() {
    const group = new T.Group()
    group.name = 'Baltupiai • buildings'
    group.userData.entrances = this.entrances
    group.userData.emitters = this.emitters
    if (!this.indices.length) return group
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('normal', new T.Int8BufferAttribute(this.normals, 3, true))
    g.setAttribute('color', new T.Uint8BufferAttribute(this.colours, 3, true))
    g.setAttribute('uv', new T.Uint16BufferAttribute(this.uv, 2, true))
    const rooms = new Float32Array(this.points.length / 3)
    for (let i = 0; i < this.panes.length; i += 2)
      rooms.fill(this.panes[i + 1], this.panes[i], this.panes[i] + 4)
    g.setAttribute('room', new T.BufferAttribute(rooms, 1))
    if (this.finishes.size) {
      // Keep the triangle stream intact for the geometry checks, then batch
      // the landmark with the rest of the block by material on upload.
      const groups: number[][] = [[], [], []]
      for (let k = 0; k < this.indices.length; k += 3) {
        const group = groups[this.finishes.get(k) ?? 0]
        group.push(this.indices[k], this.indices[k + 1], this.indices[k + 2])
      }
      let first = 0
      for (const [index, list] of groups.entries()) {
        if (list.length) g.addGroup(first, list.length, index)
        first += list.length
      }
      g.setIndex(groups.flat())
    } else g.setIndex(this.indices)
    g.computeBoundingSphere()
    const m = new T.Mesh(g, this.finishes.size ? [masonry(), ...landmarkMaterials] : masonry())
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
    group.userData.dispose = () => g.dispose()
    return group
  }
}

// Local coordinates on one surveyed wall. u points right, v up, d out.
export class Wall {
  room = 0
  u: number
  v: number
  width: number
  entries: number[] = []
  neighbourRoof?: number
  constructor(
    readonly out: Tile,
    readonly x: number,
    readonly z: number,
    endX: number,
    endZ: number,
  ) {
    this.width = Math.hypot(endX - x, endZ - z)
    this.u = (endX - x) / this.width
    this.v = (endZ - z) / this.width
  }
  at(s: number, d = 0) {
    return { x: this.x + s * this.u - d * this.v, z: this.z + s * this.v + d * this.u }
  }
  baseline(x: number, z: number, endX: number, endZ: number) {
    return new Wall(this.out, x, z, endX, endZ)
  }
  emit(s: number, y: number, width: number, shop: boolean, variant: number, projection = 0) {
    this.out.emitters.push({
      ...this.at(s, 0.33 + projection),
      room: this.room,
      y,
      yaw: Math.atan2(this.v, -this.u),
      width,
      kind: shop ? 'shop' : 'room',
      priority: shop ? 1 : this.room ? -1 : 0,
      distance: shop ? 13 : 7,
      color: variant === 2 ? 0xa9d2fa : variant === 1 ? 0xffbe78 : 0xffdcab,
      intensity: shop ? 25 : this.room ? (projection ? 4.5 : 7.5) : 3.2,
    })
  }
  patch(
    tile: number,
    c: number,
    ao: number,
    x: number,
    y: number,
    d: number,
    a: number,
    b: number,
    l: number,
    h: number,
    k: number,
    m: number,
    u0 = 0,
    v0 = 0,
    u1 = 1,
    v1 = 1,
  ) {
    const out = this.out
    const start = out.points.length / 3,
      u = this.u,
      v = this.v
    const px = this.x + u * x - v * d,
      pz = this.z + v * x + u * d
    const ax = u * a - v * l,
      az = v * a + u * l,
      hx = u * h - v * m,
      hz = v * h + u * m
    const nx = b * m - l * k,
      ny = l * h - a * m,
      nz = a * k - b * h
    const len = Math.hypot(nx, ny, nz)
    if (len < 0.000001) return
    if (
      this.room &&
      ((tile >= mat.window && tile < mat.shop) ||
        tile === finish27.curtains ||
        tile === finish27.blinds)
    )
      out.panes.push(start, this.room)
    out.paint(4, (u * nx - v * nz) / len, ny / len, (v * nx + u * nz) / len, c, ao)
    out.points.push(
      px,
      y,
      pz,
      px + ax,
      y + b,
      pz + az,
      px + ax + hx,
      y + b + k,
      pz + az + hz,
      px + hx,
      y + k,
      pz + hz,
    )
    out.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
    if (tile >= finish27.precast) {
      const kind = tile === finish27.glazing ? 2 : 1
      out.finishes.set(out.indices.length - 6, kind)
      out.finishes.set(out.indices.length - 3, kind)
      const slot = tile - finish27.precast
      const left = (slot % columns) * 512 + 8,
        top = Math.floor(slot / columns) * 512 + 8
      const x0 = (65535 * (left + 496 * u0)) / (columns * 512),
        x1 = (65535 * (left + 496 * u1)) / (columns * 512)
      const y0 = 65535 * (1 - (top + 496 * (1 - v0)) / (rows * 512)),
        y1 = 65535 * (1 - (top + 496 * (1 - v1)) / (rows * 512))
      out.uv.push(x0, y0, x1, y0, x1, y1, x0, y1)
      return
    }
    const glyph = tile >= 64
    const lft = glyph ? ((tile - 64) % 32) * 32 + 1 : (tile % 8) * 128 + 2
    const top = glyph ? 896 + ((tile - 64) >> 5) * 64 + 2 : (tile >> 3) * 128 + 2
    const w = glyph ? 30 : tile === mat.schoolName ? 380 : 124,
      t = glyph ? 60 : 124
    const x0 = 64 * (lft + w * u0),
      x1 = 64 * (lft + w * u1)
    const y0 = 64 * (1024 - top - t * (1 - v0)),
      y1 = 64 * (1024 - top - t * (1 - v1))
    out.uv.push(x0, y0, x1, y0, x1, y1, x0, y1)
  }
  face(
    tile: number,
    c: number,
    x: number,
    y: number,
    d: number,
    w: number,
    h: number,
    ao = 1,
    u0 = 0,
    v0 = 0,
    u1 = 1,
    v1 = 1,
  ) {
    if (w > 0 && h > 0) this.patch(tile, c, ao, x, y, d, w, 0, 0, 0, h, 0, u0, v0, u1, v1)
  }
  back(x: number, y: number, d: number, width: number, h: number) {
    this.patch(mat.plinth, cement, 0.85, x + width, y, d, -width, 0, 0, 0, h, 0)
  }
  slopeRail(x: number, d: number, y: number, run: number, drop: number) {
    this.patch(mat.metal, iron, 0.91, x - 0.036, y, d, 0.072, 0, 0, 0, -drop, run)
    this.patch(mat.snow, snow, 0.95, x - 0.036, y + 0.064 - drop, d + run, 0.072, 0, 0, 0, drop, -run)
    this.patch(mat.metal, 0x454947, 1, x + 0.036, y, d, 0, 0.068, 0, 0, -drop, run)
    this.patch(mat.metal, 0x454947, 1, x - 0.036, y - drop, d + run, 0, 0.068, 0, 0, drop, -run)
  }
  // Returns on reveals and balconies. Positive signed depth is a right-facing normal.
  side(tile: number, c: number, x: number, y: number, d: number, depth: number, h: number, ao = 0.84) {
    this.patch(tile, c, ao, x, y, d, 0, 0, -depth, 0, h, 0)
  }
  top(tile: number, c: number, x: number, y: number, d: number, w: number, depth: number, ao = 1) {
    this.patch(tile, c, ao, x, y, d, w, 0, 0, 0, 0, -depth)
  }
  ledge(
    tile: number,
    c: number,
    x: number,
    y: number,
    d: number,
    w: number,
    h: number,
    depth: number,
    cap = false,
  ) {
    this.face(tile, c, x, y, d, w, h)
    this.side(tile, c, x, y, d - depth, -depth, h)
    this.side(tile, c, x + w, y, d, depth, h)
    this.top(tile, c, x, y, d - depth, w, -depth, 0.52)
    this.top(cap ? mat.snow : tile, cap ? snow : c, x, y + h, d, w, depth)
    if (cap) this.face(mat.snow, snow, x, y + h - 0.035, d + 0.006, w, 0.04)
  }
  sign(text: string, x: number, y: number, d: number, w: number, h: number) {
    const chars = [...text.toUpperCase()].filter((c) => letters.includes(c))
    if (!chars.length) return
    const s = Math.min(w / chars.length, h * 0.58)
    const span = chars.length * s
    this.face(mat.blank, 0x293d54, x - span / 2 - 0.06, y - 0.02, d, span + 0.12, h + 0.04)
    for (const [j, g] of chars.entries()) {
      this.face(64 + letters.indexOf(g), snow, x - span / 2 + j * s, y, d + 0.011, s, h)
    }
  }
}

// Orient each exterior so t × up points away from the floor plate. ShapeUtils
// triangulates concave footprints including the mapped courtyard voids.
function polygon(a: number[], hole = false) {
  const ring: T.Vector2[] = []
  for (let i = 0; i < a.length; i += 2) {
    const p = new T.Vector2(a[i], a[i + 1])
    if (!ring.length || p.distanceToSquared(ring[ring.length - 1]) > 0.0001) ring.push(p)
  }
  if (ring.length > 2 && ring[0].distanceToSquared(ring[ring.length - 1]) < 0.0001) ring.pop()
  if (T.ShapeUtils.isClockWise(ring) === hole) ring.reverse()
  return ring
}

function cap(out: Tile, rings: T.Vector2[][], y: number, texture: number = mat.snow, c = snow) {
  const tri = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
  const all = rings.flat()
  const offset = out.points.length / 3
  const x0 = Math.min(...all.map((p) => p.x)),
    z0 = Math.min(...all.map((p) => p.y))
  const w = Math.max(0.1, Math.max(...all.map((p) => p.x)) - x0)
  const d = Math.max(0.1, Math.max(...all.map((p) => p.y)) - z0)
  for (const p of all) {
    out.points.push(p.x, y, p.y)
    out.uv.push(
      64 * ((texture % 8) * 128 + 2 + (124 * (p.x - x0)) / w),
      64 * (1024 - (texture >> 3) * 128 - 2 - (124 * (p.y - z0)) / d),
    )
  }
  out.paint(all.length, 0, 1, 0, c, 1)
  // Triangulation uses doubles but the GPU sees float32. Nearly collinear
  // roof edges can change orientation on upload at survey coordinates.
  for (const [a, b, c] of tri) {
    const p = all[a],
      q = all[b],
      r = all[c],
      f = Math.fround
    const cross = (f(q.x) - f(p.x)) * (f(r.y) - f(p.y)) - (f(q.y) - f(p.y)) * (f(r.x) - f(p.x))
    if (cross > 0) out.indices.push(offset + a, offset + c, offset + b)
    else if (cross < 0) out.indices.push(offset + a, offset + b, offset + c)
  }
}

// Split the two tagged hipped roofs along the main axis. The eaves
// follow the footprint. The ridge setback and snow pitch are estimates.
function hip(out: Tile, ring: T.Vector2[], y: number, edge: Wall, half: boolean) {
  const u = new T.Vector2(edge.u, edge.v)
  const v = new T.Vector2(-edge.v, edge.u)
  const s = ring.map((p) => p.dot(u)),
    d = ring.map((p) => p.dot(v))
  const span = Math.max(...d) - Math.min(...d)
  const offset = Math.min((Math.max(...s) - Math.min(...s)) * 0.48, span * (half ? 0.22 : 0.5))
  const center = (Math.max(...d) + Math.min(...d)) / 2
  const ridge = (p: T.Vector2) =>
    u
      .clone()
      .multiplyScalar(clamp(p.dot(u), Math.min(...s) + offset, Math.max(...s) - offset))
      .addScaledVector(v, center)
  const face = (a: T.Vector2, b: T.Vector2, c: T.Vector2, h: number) => {
    const start = out.points.length / 3,
      peak = y + span * 0.235
    const verts = [
      new T.Vector3(a.x, y, a.y),
      new T.Vector3(b.x, h, b.y),
      new T.Vector3(c.x, peak, c.y),
    ]
    const n = T.Triangle.getNormal(...(verts as [T.Vector3, T.Vector3, T.Vector3]), new T.Vector3())
    if (n.y === 0) return
    if (n.y < 0) {
      n.negate()
      verts.reverse()
    }
    for (const p of verts) out.points.push(p.x, p.y, p.z)
    const tile = mat.snow * 128 * 64
    out.uv.push(tile + 192, 65280, tile + 7900, 65280, tile + 4050, 57600)
    out.paint(3, n.x, n.y, n.z, snow, 0.93)
    out.indices.push(start, start + 1, start + 2)
  }
  for (const [i, p] of ring.entries()) {
    const q = ring[(i + 1) % ring.length],
      a = ridge(p),
      b = ridge(q)
    face(p, q, b, y)
    if (a.distanceTo(b) > 0.001) face(p, b, a, y + span * 0.235)
  }
}

function swatch(s: string, fallback: number) {
  const val = s.trim().toLowerCase()
  if (/^#[a-f0-9]{6}$/.test(val)) return parseInt(val.slice(1), 16)

  const paint: Record<string, number> = {
    red: 0xb66853,
    grey: 0xb5b0aa,
    gray: 0xb5b0aa,
    yellow: 0xe9ce8d,
    brown: 0x8c5c46,
  }
  return Object.hasOwn(paint, val)
    ? paint[val]
    : Object.hasOwn(T.Color.NAMES, val)
      ? T.Color.NAMES[val as keyof typeof T.Color.NAMES]
      : fallback
}

function fabric(b: House, area: number) {
  const seed = hash(b.id)
  const street = b.address.toLowerCase()
  const did = street.includes('didlaukio')
  const balt = street.includes('baltupio')
  const no = Number(street.match(/[0-9]+/)?.[0])
  const garage = /^garage|^parking$/.test(b.kind)
  const canopy = /^(roof|carport|shelter)$/.test(b.kind)
  const school = /school|kindergarten|university|college|education|hospital|clinic|public|civic/.test(
    b.kind,
  )
  const iki = b.id === 'w19782735' || (did && street.endsWith('80a'))
  const primary = b.id === 'r1262674' || (did && no === 23 && school)
  const retail = iki || /retail|supermarket|shop|kiosk|mall|restaurant|fast_food|cafe/.test(b.kind)
  const business = /commercial|office|hotel/.test(b.kind)
  const shed = /industrial|warehouse|utility|service|shed|outbuilding|hut|barn|greenhouse|hangar/.test(
    b.kind,
  )
  const house = /^(house|detached|semidetached_house|terrace|bungalow|cabin)$/.test(b.kind)
  const small =
    house || (!(b.levels || b.estimatedLevels) && !school && !retail && !business && area < 300)
  const levelPitch = iki
    ? 5.75
    : primary
      ? 3.29
      : garage
        ? 2.75
        : retail
          ? 4.7
          : school || business
            ? 3.5
            : shed
              ? 4.1
              : 2.88
  const known = did && no === 80 && /80$/.test(street) ? 12 : 0
  const levels = clamp(
    Math.round(
      b.levels ||
        known ||
        b.estimatedLevels ||
        (b.height
          ? b.height / levelPitch
          : garage || retail || canopy || shed
            ? 1
            : school
              ? 3
              : business
                ? 4
                : small
                  ? area < 86
                    ? 1
                    : 2
                  : 5),
    ),
    1,
    45,
  )
  const height = b.height > 0 ? b.height : levels * levelPitch + (garage || canopy ? 0.15 : 0.72)
  const flats = !small && !school && !retail && !business && !shed && !garage && !canopy && levels >= 3
  const renewed = balt && no === 57
  const modern =
    primary ||
    b.year >= 1999 ||
    (did && [21, 53, 88, 90].includes(no)) ||
    (balt && no === 65) ||
    renewed ||
    /plaster|insulation|composite|glass/.test(b.material)
  const panel =
    !modern &&
    !/brick/.test(b.material) &&
    ((balt && no < 69) ||
      // The five-storey wing joined to the red end of no. 27 shares the
      // pale panel finish in the street photo.
      b.id === 'w58924787' ||
      (did && [43, 68, 70, 72, 74, 76, 78].includes(no)) ||
      /concrete|panel/.test(b.material))
  const tower = did && no === 80 && levels >= 10
  const bayWindow = balt && no >= 81 && no <= 101
  const redTower = did && [17, 19].includes(no) && levels >= 10
  const wing49 = b.id === 'w69363971' || (balt && no === 49)
  const wing51 = b.id === 'w236689811' || (balt && no === 51)
  const brick =
    /brick/.test(b.material) ||
    (!panel && !modern && ((flats && (did || balt || seed % 4 === 0)) || school))
  const wall = brick
    ? mat.brick
    : modern
      ? mat.render
      : garage || shed
        ? mat.siding
        : business
          ? mat.tile
          : mat.panel
  const base = swatch(
    b.color,
    brick
      ? [0xc8775d, 0xc17b62, 0xbb6d54, 0xc9856b][seed % 4]
      : [0xd6d0bf, 0xe2dcca, 0xc8c8c0, 0xd7d5ce][seed % 4],
  )
  const accent = brick ? 0xd9d3c7 : modern ? [0x71777d, 0x937158, 0xb5876b][seed % 3] : 0xb06a54
  return {
    seed,
    levels,
    height,
    garage,
    canopy,
    school,
    retail,
    business,
    shed,
    small,
    flats,
    modern,
    panel,
    tower,
    bayWindow,
    brick,
    wall,
    base: primary ? 0xefe8ce : base,
    accent,
    primary,
    iki,
    redTower,
    wing49,
    wing51,
  }
}
type Fabric = ReturnType<typeof fabric>
// Two surveyed landmarks have recognisable street façades. The OSM entrance
// nodes split long straight walls, so rejoin collinear edges first.
function shop(w: Wall, a: Fabric, lod: LOD, ground: number, min: number, roof: number) {
  const corner = w.at(w.width / 2)
  const north = w.u < -0.97
  const west = w.v > 0.97
  const frontage = north || west
  const sill = ground + 0.22
  const top = sill + 3.33
  const bays = Math.max(1, Math.round(w.width / 3.5))
  const span = w.width / bays
  const louvre = 0x5e6161
  w.face(mat.plinth, iron, 0, min, 0, w.width, sill - min)
  for (let j = 0; j < bays; j++) {
    const left = j * span
    const front = frontage || corner.z < 445
    const tile = front ? mat.shop + (mix(j + a.seed) % 3) + (j % 3 === 0 ? 0 : 4) : mat.siding
    if (front && j % 3 !== 0) w.emit(left + span / 2, sill + 1.5, span, true, j % 3)
    w.face(tile, front ? 0xb7bbb5 : 0x9a9b97, left, sill, 0, span, top - sill)
    if (lod) w.ledge(mat.metal, iron, left, sill, 0.06, 0.076, top - sill, 0.09)
  }
  w.face(mat.slats, louvre, 0, top, 0, w.width, roof - top)
  for (const s of w.entries) {
    const x = clamp(s, 1.3, w.width - 1.3)
    w.face(mat.glazedDoor, white, x - 1.29, sill, 0.112, 2.58, 2.73)
    w.ledge(mat.snow, white, x - 1.58, sill - 0.22, 0.67, 3.16, 0.22, 0.71, true)
  }
  if (frontage) {
    w.ledge(mat.metal, iron, 0, top - 0.12, 1.38, w.width, 0.19, 1.42, true)
    if (lod) {
      // Long horizontal sun blades cast their own vertical gaps.
      for (let y = top + 0.13; y < roof - 0.12; y += 0.265)
        w.ledge(mat.metal, 0x808386, 0, y, 0.43, w.width, 0.118, 0.41)
      for (let i = 0; i <= bays; i += 2) {
        w.ledge(
          mat.metal,
          louvre,
          Math.min(i * span, w.width - 0.12),
          top,
          0.23,
          0.09,
          roof - top,
          0.25,
        )
      }
    }
    const offset = north ? w.width - 3.13 : Math.min(3.13, w.width / 2)
    w.ledge(mat.metal, louvre, offset - 2.24, roof - 0.13, 0.31, 4.48, 2.98, 0.43, true)
    w.face(mat.iki, snow, offset - 2.18, roof - 0.07, 0.348, 4.36, 2.82)
  }
}

function schoolEntry(w: Wall, lod: LOD, grade: Grade, base: number) {
  const front = w.width
  const point = w.at(front / 2, 1.5)
  const threshold = grade(point.x, point.z) + 0.14
  const canopy = threshold + 3.08
  w.face(mat.render, 0xeee7d4, 0, base, 0, front, canopy - base + 0.9)
  for (let j = 0; j < 3; j++) {
    const dx = 0.49 + (j * (front - 0.98)) / 3
    w.face(mat.glazedDoor, snow, dx, threshold, 0.05, (front - 0.98) / 3, canopy - threshold)
  }
  const shade = 0xb6b799
  w.ledge(mat.render, shade, 0.02, canopy, 2.27, front - 0.04, 0.94, 2.32, true)
  w.face(mat.schoolName, snow, 0.08, canopy + 0.02, 2.29, front - 0.16, 0.9, 1, 0, 0.26, 1, 0.74)
  w.ledge(mat.stone, cement, 0.02, threshold - 0.28, 2.59, front - 0.04, 0.28, 2.7, true)
  for (const x of [0.55, front - 1.03]) {
    w.ledge(mat.render, shade, x, threshold, 2.08, 0.48, canopy - threshold, 0.51)
    w.face(mat.render, shade, x, threshold, 1.57, -0.48, canopy - threshold)
  }
  if (lod) w.ledge(mat.metal, 0x4b6453, 0, canopy + 0.92, 2.31, front, 0.077, 2.33, true)
}

function entry(
  w: Wall,
  b: House,
  a: Fabric,
  lod: LOD,
  mid: number,
  y: number,
  g: Grade,
  width: number,
) {
  const p = w.at(mid, 0.45)
  const bottom = g(p.x, p.z) + 0.065
  const lift = clamp(y - bottom, 0.07, 0.87)
  const threshold = bottom + lift
  const broad = a.retail || a.business || a.school
  const doorW = Math.min(width * 0.85, broad ? 1.98 : 1.26)
  const awningW = Math.min(width * 0.98, doorW + 0.9)
  const top = threshold + 2.28
  w.face(broad ? mat.glazedDoor : mat.door, snow, mid - doorW / 2, threshold, 0.05, doorW, 2.17)
  if (lod === 0) return
  w.ledge(mat.stone, cement, mid - awningW / 2, top, 1.02, awningW, 0.16, 1.04, true)
  const steps = Math.ceil(lift / 0.17)
  for (let i = 0; i < steps; i++) {
    const d = 0.47 + (steps - i - 1) * 0.25
    w.ledge(
      mat.stone,
      cement,
      mid - awningW / 2,
      bottom - 0.13,
      d,
      awningW,
      0.13 + (lift * (i + 1)) / steps,
      d + 0.05,
    )
  }
  w.out.entrances.push({ ...w.at(mid, 0.91), yaw: Math.atan2(w.v, -w.u), y: top - 0.22 })
  w.face(mat.lamp, snow, mid - 0.24, top - 0.1, 0.095, 0.48, 0.085)
  if (lod === 2) {
    for (const dir of [-1, 1]) {
      const x = mid + dir * (doorW * 0.5 + 0.068)
      if (steps >= 3) {
        const edge = mid + dir * (awningW * 0.5 - 0.061)
        const run = 0.25 * (steps - 1)
        for (const [d, h] of [
          [0.38, lift],
          [0.38 + run, lift / steps],
        ]) {
          w.ledge(mat.metal, 0x434a46, edge - 0.025, bottom + h - 0.03, d, 0.05, 0.916, 0.05)
          w.ledge(mat.metal, 0x77523c, edge - 0.043, bottom + h - 0.025, d + 0.018, 0.086, 0.057, 0.086)
        }
        w.slopeRail(edge, 0.38, bottom + lift + 0.86, run, lift * (1 - 1 / steps))
      }
      w.ledge(mat.metal, iron, x - 0.05, threshold, 0.094, 0.1, 2.22, 0.13)
    }
    const label = b.address.split(' ').pop()
    if (label) w.sign(label, mid + doorW * 0.5 + 0.315, threshold + 1.64, 0.075, 0.39, 0.2)
  }
}

function aperture(
  w: Wall,
  lod: LOD,
  tile: number,
  wall: number,
  c: number,
  x: number,
  y: number,
  width: number,
  h: number,
  wide: boolean,
  narrow: boolean,
) {
  const winW = width * (wide ? 0.844 : narrow ? 0.38 : 0.587)
  const winH = h * (wide ? 0.67 : 0.51)
  const off = (width - winW) / 2
  const sill = h * (wide ? 0.19 : 0.319)
  const left = x + off
  if (lod < 2) {
    w.face(wall, c, x, y, 0, width, h)
    w.face(tile, snow, left, y + sill, 0.035, winW, winH)
    if (lod) w.face(mat.snow, snow, left - 0.07, y + sill - 0.068, 0.06, winW + 0.14, 0.079)
    return
  }
  // Four pieces of one continuous panel around the opening, preserving seams and courses.
  const a = off / width,
    b = sill / h,
    top = b + winH / h
  w.face(wall, c, x, y, 0, width, sill, 1, 0, 0, 1, b)
  w.face(wall, c, x, y + sill + winH, 0, width, h - sill - winH, 1, 0, top, 1, 1)
  w.face(wall, c, x, y + sill, 0, off, winH, 1, 0, b, a, top)
  w.face(wall, c, x + off + winW, y + sill, 0, off, winH, 1, 1 - a, b, 1, top)
  w.face(tile, snow, left, y + sill, -0.141, winW, winH)
  w.side(mat.render, white, left, y + sill, 0, 0.141, winH, 0.67)
  w.side(mat.render, white, left + winW, y + sill, -0.141, -0.141, winH, 0.67)
  w.top(mat.render, c, left, y + sill + winH, -0.141, winW, -0.141, 0.51)
  w.top(mat.snow, snow, left, y + sill, 0.08, winW, 0.221)
  w.face(mat.snow, snow, left - 0.055, y + sill - 0.056, 0.08, winW + 0.11, 0.06)
}

function loggia(
  w: Wall,
  a: Fabric,
  lod: LOD,
  tile: number,
  x: number,
  y: number,
  width: number,
  h: number,
  roof: boolean,
) {
  const projection = lod === 0 ? 0.04 : a.bayWindow ? 0.88 : a.modern ? 1.08 : a.brick ? 0.28 : 0.51
  if (w.room) w.emit(x + width / 2, y + h * 0.62, width * 0.85, false, 0, projection)
  const frame = a.modern ? 0.11 : 0.165
  const apron = a.modern ? 0.66 : 0.97
  const edge = a.brick ? a.base : cement
  const c = a.bayWindow ? a.base : a.accent
  w.face(a.bayWindow ? mat.brick : mat.parapet, c, x, y, projection, width, apron)
  w.face(tile, snow, x + frame, y + apron, projection - 0.029, width - frame * 2, h - apron)
  for (const at of [x, x + width - frame]) w.face(a.wall, edge, at, y, projection + 0.01, frame, h)
  if (lod) {
    if (a.bayWindow) {
      w.side(tile, snow, x, y + apron, 0, -projection, h - apron)
      w.side(tile, snow, x + width, y + apron, projection, projection, h - apron)
      w.side(mat.brick, c, x, y, 0, -projection, apron)
      w.side(mat.brick, c, x + width, y, projection, projection, apron)
    } else {
      w.side(a.wall, edge, x, y, 0, -projection, h)
      w.side(a.wall, edge, x + width, y, projection, projection, h)
    }
    w.top(mat.stone, cement, x, y, -0.02, width, -(projection + 0.03), 0.66)
    w.face(mat.snow, snow, x, y + apron - 0.036, projection + 0.01, width, 0.042)
    if (roof)
      w.ledge(
        mat.stone,
        cement,
        x,
        y + h - 0.1,
        projection + 0.09,
        width,
        0.134,
        projection + 0.15,
        true,
      )
  }
  if (lod === 2) {
    w.ledge(mat.stone, cement, x, y, projection + 0.063, width, 0.093, projection + 0.068)
    w.ledge(mat.metal, white, x, y + apron - 0.038, projection + 0.073, width, 0.064, 0.123, true)
  }
}

// Only retain the downhill side of a cut-and-fill terrace. The slab tops
// step in 18 cm increments and stop before paths, doors and adjacent buildings.
function retainingEdge(w: Wall, level: number, grade: Grade, open: OpenYard) {
  const count = Math.floor(w.width / 1.82)
  for (let i = 0; i < count; i++) {
    const u = w.width / count
    const mid = u * (i + 0.5)
    if (w.entries.some((s) => Math.abs(mid - s) < 2.7)) continue
    const a = w.at(mid, 6.42),
      y = grade(a.x, a.z)
    if (level - y < 0.43 || !open(a.x, a.z, u * 0.55)) continue
    const top = level - 0.18 * Math.max(0, Math.floor((level - y - 0.69) / 0.18)) + 0.26
    const base = y - 0.28,
      width = u - 0.018
    const x = i * u
    w.ledge(mat.plinth, i % 4 === 0 ? 0x9b9792 : 0xbdb9b0, x, base, 6.57, width, top - base, 0.31)
    w.back(x, base, 6.26, width, top - base)
    w.ledge(mat.stone, 0x93908a, x - 0.01, top, 6.61, width + 0.02, 0.072, 0.38)
    const cap = 0.087 + 0.051 * Math.sin(x * 3.1 + w.z)
    w.ledge(mat.snow, snow, x - 0.01, top + 0.07, 6.63, width + 0.019, cap, 0.43, true)
  }
}

function outline(b: House, grade: Grade, joints: Set<string>) {
  const ext = polygon(b.ring)
  if (ext.length < 3) return
  const rings = [ext, ...(b.holes ?? []).map((h) => polygon(h, true)).filter((r) => r.length >= 3)]
  const a = fabric(b, Math.abs(T.ShapeUtils.area(ext)))
  // An entry node can be an endpoint of both of the adjoining segments.
  // Merge near-collinear runs without changing the polygon used for the roof.
  const edges: { p: T.Vector2; q: T.Vector2 }[] = []
  const heights: number[] = []
  for (const original of rings) {
    const ring = [...original]
    for (let i = ring.length - 1; i >= 0 && ring.length > 3; i--) {
      const prev = ring[(i + ring.length - 1) % ring.length],
        cur = ring[i],
        next = ring[(i + 1) % ring.length]
      const a = cur.clone().sub(prev),
        b = next.clone().sub(prev)
      if (joints.has(cur.x + ',' + cur.y)) continue
      if (Math.abs(a.cross(b)) < 0.009 * b.length() && a.dot(b) > 0 && a.lengthSq() < b.lengthSq())
        ring.splice(i, 1)
    }
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length]
      if (p.distanceTo(q) < 0.006) continue
      edges.push({ p, q })
      heights.push(grade(p.x, p.y))
    }
  }
  if (!edges.length) return
  heights.sort((a, b) => a - b)
  const ground = heights[heights.length >> 1]
  // No. 27 has ~163 m² of exposed plinth over roughly 115 m of
  // exterior wall. Include the corrected roof in party-wall clipping.
  const section =
    b.id === didlaukioId
      ? panelSection(heights[0], heights[heights.length - 1], a.levels, 163 / 115)
      : { base: ground + Math.min(0.64, a.height * 0.044), roof: ground + a.height }
  return { a, edges, rings, ground, ...section, min: heights[0] - 0.67 }
}

// Party walls have no exterior windows or projecting cornices below the
// adjoining roof. Index reversed edges across the entire survey, so the
// result is independent of which neighbouring tiles have streamed in.
const frames = new WeakMap<House, ReturnType<typeof outline>>()
const roofs = new Map<string, number>()
const edgeKey = (p: T.Vector2, q: T.Vector2) => [p.x, p.y, q.x, q.y].join(',')
let survey: typeof district | undefined
function sharedWalls(grade: Grade) {
  if (survey === district) return
  survey = district
  roofs.clear()
  // Keep the vertex where a long flat facade meets a shorter neighbour.
  const seen = new Set<string>(),
    joints = new Set<string>()
  for (const house of district.houses)
    for (const ring of [house.ring, ...(house.holes ?? [])])
      for (let i = 0; i < ring.length; i += 2) {
        const key = ring[i] + ',' + ring[i + 1]
        if (seen.has(key)) joints.add(key)
        seen.add(key)
      }
  for (const house of district.houses) {
    const frame = outline(house, grade, joints)
    frames.set(house, frame)
    if (!frame || frame.a.canopy) continue
    for (const { p, q } of frame.edges) roofs.set(edgeKey(p, q), frame.roof)
  }
}

function add(out: Tile, b: House, grade: Grade, lod: LOD, open?: OpenYard) {
  const frame = frames.get(b)
  if (!frame) return
  const { a, edges, rings, ground, base, roof, min } = frame
  const walls = edges.map(({ p, q }) => {
    const w = new Wall(out, p.x, p.y, q.x, q.y)
    if (!a.canopy) w.neighbourRoof = roofs.get(edgeKey(q, p))
    return w
  })
  const cornice = 0.23
  const floor = (roof - base - cornice) / a.levels
  const longest = walls.reduce((a, b) => (a.width > b.width ? a : b))
  const entries = b.entrances ?? []
  for (let i = 0; i < entries.length; i += 2) {
    let edge = longest,
      distance = 2.4,
      at = 0
    for (const w of walls) {
      if (w.width < 1.46 || w.neighbourRoof !== undefined) continue
      const x = entries[i] - w.x,
        z = entries[i + 1] - w.z
      const s = clamp(x * w.u + z * w.v, 0, w.width)
      const d = Math.hypot(x - s * w.u, z - s * w.v)
      if (d < distance) {
        edge = w
        distance = d
        at = s
      }
    }
    if (distance < 2.4) edge.entries.push(at)
  }
  if (!walls.some((w) => w.entries.length) && !a.garage && !a.shed && longest.width >= 2.3) {
    const n = a.flats ? Math.max(1, Math.round(longest.width / 21)) : 1
    for (let i = 0; i < n; i++) longest.entries.push(((i + 0.5) * longest.width) / n)
  }
  if (b.id === didlaukioId) {
    cap(out, rings, roof)
    didlaukio27(walls, grade, lod, base, min, roof, a.levels)
    return
  }
  if (a.primary) {
    // Didlaukio 23. The two sides of the projecting vestibule are only
    // one storey high. Keep the classroom windows behind its lower roof.
    const porch = rings[0].filter((v) => v.y > 320 || (v.y > 311 && v.x >= -7.03 && v.x < 0))
    const deck = grade(-3.65, 324.75) + 4.16
    cap(out, [rings[0].filter((v) => v.y < 320)], roof)
    cap(out, [porch], deck)
    const back = new Wall(out, -7.02, 311.65, -0.32, 311.62)
    back.face(mat.render, 0xeee7d4, 0, deck - 0.12, 0, back.width, roof - deck + 0.12)
    for (let i = 1; i <= 2; i++)
      for (let j = 0; j < 2; j++)
        back.face(mat.class, snow, 0.16 + j * 3.35, base + i * floor + 0.64, 0.03, 3.03, 1.73)
  } else if (b.roof.endsWith('hipped') && rings.length === 1) {
    hip(out, rings[0], roof, longest, b.roof === 'half-hipped')
  } else cap(out, rings, roof)
  for (const [wallNo, w] of walls.entries()) {
    if (w.neighbourRoof !== undefined) {
      const sill = Math.max(min, w.neighbourRoof)
      if (roof > sill) w.face(a.wall, a.base, 0, sill, 0, w.width, roof - sill)
      continue
    }
    if (a.primary && Math.max(w.z, w.z + w.width * w.v) > 320) {
      const deck = grade(-3.65, 324.75) + 4.16
      w.face(mat.plinth, 0xa9b088, 0, min, 0, w.width, base - min)
      if (w.u > 0.98) schoolEntry(w, lod, grade, base)
      else {
        w.face(mat.render, 0xccc8a6, 0, base, 0, w.width, deck - base)
        w.ledge(mat.metal, 0x4b6453, 0, deck - 0.07, 0.072, w.width, 0.07, 0.092, true)
      }
      continue
    }
    if (a.iki) {
      shop(w, a, lod, ground, min, roof)
      continue
    }
    if (a.canopy) {
      w.ledge(mat.metal, white, 0, roof - 0.39, 0.008, w.width, 0.39, 0.14, true)
      if (w.width > 1.8) w.ledge(mat.metal, cement, 0, min, 0.008, 0.18, roof - min, 0.18)
      continue
    }
    const transverse = Math.abs(w.u * longest.u + w.v * longest.v) < 0.34
    const blind =
      a.flats &&
      !w.entries.length &&
      transverse &&
      w.width < Math.min(16.2, longest.width * 0.68) &&
      !a.tower &&
      !a.redTower
    // Tile the splash zone at the scale of a concrete panel instead of
    // stretching a single streak across the entire foundation.
    const panels = lod ? Math.max(1, Math.round(w.width / 3.15)) : 1
    for (let i = 0; i < panels; i++) {
      const span = w.width / panels
      w.face(
        mat.plinth,
        a.primary ? 0xa9b088 : cement,
        i * span,
        min,
        0,
        span,
        base - min,
        0.9 + ((i * 11) % 7) * 0.016,
      )
    }
    if (lod && open && w.width >= 8 && (a.flats || a.school)) retainingEdge(w, ground, grade, open)
    w.face(mat.stone, cement, 0, roof - cornice, 0, w.width, cornice)
    if (lod) w.ledge(mat.metal, iron, 0, roof - 0.127, 0.055, w.width, 0.13, 0.11, true)
    const count = Math.max(
      1,
      Math.round(w.width / (a.garage ? 3.21 : a.school ? 3.74 : a.tower ? 2.76 : 3.13)),
    )
    const width = w.width / count
    const blank = width < 1.64
    for (let j = 0; j < count; j++) {
      const left = j * width,
        mid = left + width / 2
      const doorPos = w.entries.find((e) => Math.floor(clamp(e / width, 0, count - 1)) === j)
      const door = doorPos !== undefined
      const slabBay = (a.wing49 || a.wing51) && w.v > 0.98
      const onProjection = a.wing49 && w.v < -0.98 && count === 2
      const onMainWall = slabBay && ((j + 1) % 7 < 2 || j === 0)
      const stairStrip = a.tower && w.width > 11 && Math.abs(w.v) < 0.1
      const stack =
        a.flats &&
        !door &&
        !blind &&
        (a.wing49 || a.wing51
          ? onProjection || onMainWall
          : a.redTower
            ? (count >= 3 && (j === 0 || j === count - 1)) || (w.width > 3.1 && w.width < 4.5)
            : a.tower
              ? !stairStrip && count >= 2 && j === 0
              : count >= 3 && j % 5 < (a.bayWindow ? 1 : 2))
      const accent = stairStrip || ((a.bayWindow || a.modern) && a.flats && j % 5 === 1)
      for (let i = 0; i < a.levels; i++) {
        const key = mix(a.seed + 937 * wallNo + 19 * j + i * 173)
        const y = base + i * floor
        const residential = !a.school && !a.business && !a.retail
        const occupied = !residential && key % 100 < (a.school ? 4 : a.business ? 8 : 31)
        const household = mix(a.seed + 65537 * wallNo + 131 * i + (j >> 1)) % households
        w.room = residential ? 1 + 2 * household + (j & 1) : 0
        const glass = ((key >>> 11) % 4) + (occupied ? 4 : 0)
        const c = blind && a.panel ? (i === 0 ? 0xee8b68 : 0xc5795b) : accent ? white : a.base
        if (door && i === 0) {
          w.face(a.wall, c, left, y, 0, width, floor)
          entry(w, b, a, lod, clamp(doorPos, 0.76, w.width - 0.76), base, grade, width)
        } else if (a.garage || a.shed) {
          w.face(a.wall, c, left, y, 0, width, floor)
          if (!blank && i === 0 && w === longest)
            w.face(
              mat.shutter,
              white,
              left + 0.095,
              y - 0.125,
              0.031,
              width - 0.19,
              Math.min(floor - 0.05, 3),
            )
        } else if (blank || blind) {
          w.face(a.wall, c, left, y, 0, width, floor)
        } else if (stack && (i > 0 || a.panel)) {
          loggia(w, a, lod, mat.loggia + glass, left, y, width, floor, i === a.levels - 1)
        } else {
          const wide = a.retail || a.school || a.business || a.tower
          const t =
            a.primary && !occupied
              ? mat.class
              : a.retail && i === 0
                ? mat.shop
                : wide
                  ? mat.ribbon
                  : mat.window
          if ((w.room || occupied) && i < 7)
            w.emit(mid, y + floor * 0.55, width * 0.8, t === mat.shop, glass - 4)
          aperture(
            w,
            lod,
            t === mat.class ? t : t + glass,
            accent ? mat.render : a.wall,
            c,
            left,
            y,
            width,
            floor,
            wide,
            (j % 3 === 2 || a.redTower) && a.flats,
          )
        }
        w.room = 0
        if (
          lod === 2 &&
          i > 0 &&
          i < 5 &&
          key % 31 === 0 &&
          !blank &&
          !stack &&
          !blind &&
          !a.garage &&
          !a.shed
        ) {
          w.ledge(mat.plant, white, left + width * 0.62, y + 0.19, 0.34, 0.78, 0.49, 0.35, true)
        }
      }
      if (lod && width > 1.9 && j % 2 === 0 && a.flats && !door && base - ground > 0.28)
        w.face(mat.slats, iron, mid - 0.33, base - 0.35, 0.014, 0.66, 0.23)
    }
    if (lod && w.width > 6 && !a.garage) {
      const c = a.modern ? iron : cement
      const n = Math.max(1, Math.round(w.width / 19))
      for (let j = 0; j < n; j++) {
        const x = 0.14 + (j * w.width) / n
        w.ledge(mat.metal, c, x, ground, 0.122, 0.098, roof - ground - 0.09, 0.125)
        if (lod === 2)
          for (let i = 0; i < a.levels; i++)
            w.face(mat.metal, iron, x - 0.015, base + i * floor + 0.3, 0.127, 0.13, 0.054)
      }
    }
    if (lod && b.name && w === longest && !a.primary && (a.retail || a.business || a.school)) {
      w.sign(
        landmark(b.id, b.name),
        w.width * 0.5,
        base + floor - 0.64,
        0.19,
        Math.min(15, w.width * 0.88),
        0.51,
      )
    }
  }
}

export function buildingSurfaces(houses: House[], heightAt: Grade, lod: LOD, open?: OpenYard) {
  sharedWalls(heightAt)
  const out = new Tile()
  for (const house of houses) add(out, house, heightAt, lod, open)
  return out
}

export function buildings(houses: House[], heightAt: Grade, lod: LOD, open?: OpenYard): T.Group {
  return buildingSurfaces(houses, heightAt, lod, open).finish()
}
