import type { Footprint, Mark, Parked, Survey, Terrain, Way, Zone } from './baltGeo.ts'

// Lossless binary container for public/baltupiai/map.json + height.json.
// Layout: 'BLT1' u32, version u32, counts + offsets, string table (UTF-8),
// aligned DEM array (Uint16 when all values fit 0..65535, else Int32), and
// IEEE-754 Float64 coordinate/ID streams so decoded geometry matches JSON bit-for-bit.
const MAGIC = 0x31544c42 // 'BLT1' little-endian
const VERSION = 1
const NONE = 0xffffffff

class Writer {
  private buf = new Uint8Array(2 * 1024 * 1024)
  private view = new DataView(this.buf.buffer)
  private pos = 0

  private grow(extra: number) {
    const need = this.pos + extra
    if (need <= this.buf.length) return
    let size = this.buf.length
    while (size < need) size *= 2
    const next = new Uint8Array(size)
    next.set(this.buf.subarray(0, this.pos))
    this.buf = next
    this.view = new DataView(next.buffer)
  }

  align(bytes: number) {
    const rem = this.pos % bytes
    if (rem) {
      const pad = bytes - rem
      this.grow(pad)
      this.buf.fill(0, this.pos, this.pos + pad)
      this.pos += pad
    }
  }

  u8(v: number) {
    this.grow(1)
    this.buf[this.pos++] = v & 0xff
  }

  u32(v: number) {
    this.align(4)
    this.grow(4)
    this.view.setUint32(this.pos, v >>> 0, true)
    this.pos += 4
  }

  f64(v: number) {
    this.align(8)
    this.grow(8)
    this.view.setFloat64(this.pos, v, true)
    this.pos += 8
  }

  f64Array(arr: number[]) {
    this.u32(arr.length)
    this.align(8)
    this.grow(arr.length * 8)
    for (let i = 0; i < arr.length; i++) {
      this.view.setFloat64(this.pos + i * 8, arr[i], true)
    }
    this.pos += arr.length * 8
  }

  bytes(src: Uint8Array) {
    this.grow(src.length)
    this.buf.set(src, this.pos)
    this.pos += src.length
  }

  finish() {
    return this.buf.slice(0, this.pos)
  }
}

class Reader {
  private view: DataView
  private bytesView: Uint8Array
  private pos = 0

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer)
    this.bytesView = new Uint8Array(buffer)
  }

  align(bytes: number) {
    const rem = this.pos % bytes
    if (rem) this.pos += bytes - rem
  }

  u8() {
    return this.bytesView[this.pos++]
  }

  u32() {
    this.align(4)
    const v = this.view.getUint32(this.pos, true)
    this.pos += 4
    return v
  }

  f64() {
    this.align(8)
    const v = this.view.getFloat64(this.pos, true)
    this.pos += 8
    return v
  }

  f64Array(): number[] {
    const n = this.u32()
    this.align(8)
    const out = new Array<number>(n)
    for (let i = 0; i < n; i++) out[i] = this.view.getFloat64(this.pos + i * 8, true)
    this.pos += n * 8
    return out
  }

  slice(len: number) {
    const s = this.bytesView.subarray(this.pos, this.pos + len)
    this.pos += len
    return s
  }

  get offset() {
    return this.pos
  }
}

export function encodeSurvey(map: Survey, dem: Terrain): Uint8Array {
  const strings: string[] = []
  const index = new Map<string, number>()
  const intern = (s: string | undefined) => {
    if (s === undefined) return NONE
    let id = index.get(s)
    if (id === undefined) {
      id = strings.length
      strings.push(s)
      index.set(s, id)
    }
    return id
  }

  // Intern every string first so the string table sits cleanly in one block.
  for (const h of map.houses) {
    intern(h.id)
    intern(h.kind)
    intern(h.name)
    intern(h.address)
    intern(h.roof)
    intern(h.color)
    intern(h.material)
  }
  for (const w of map.ways) {
    intern(w[1])
    intern(w[2])
    intern(w[10])
  }
  for (const p of map.points) {
    intern(p[0])
    intern(p[4])
    if (p.length > 5 && p[5] !== undefined) intern(p[5])
  }
  for (const a of map.areas) {
    intern(a[0])
    intern(a[2])
    intern(a[3])
  }
  for (const l of map.linear) intern(l[0])

  const w = new Writer()
  w.u32(MAGIC)
  w.u32(VERSION)

  // String table
  const enc = new TextEncoder()
  w.u32(strings.length)
  for (const s of strings) {
    const b = enc.encode(s)
    w.u32(b.length)
    w.bytes(b)
  }

  // DEM block
  const cm = dem.cm
  let fitsU16 = true
  for (let i = 0; i < cm.length; i++) {
    const v = cm[i]
    if (!Number.isInteger(v) || v < 0 || v > 65535) {
      fitsU16 = false
      break
    }
  }
  const elemBytes = fitsU16 ? 2 : 4
  w.f64(dem.x)
  w.f64(dem.z)
  w.f64(dem.step)
  w.u32(dem.w)
  w.u32(dem.h)
  w.u32(elemBytes)
  w.align(elemBytes)
  if (fitsU16) {
    const packed = new Uint16Array(cm.length)
    for (let i = 0; i < cm.length; i++) packed[i] = cm[i]
    w.bytes(new Uint8Array(packed.buffer))
  } else {
    const packed = new Int32Array(cm.length)
    for (let i = 0; i < cm.length; i++) packed[i] = cm[i]
    w.bytes(new Uint8Array(packed.buffer))
  }

  // Bounds
  w.f64Array(map.bounds)

  // Houses
  w.u32(map.houses.length)
  for (const h of map.houses) {
    let flags = 0
    if (h.holes !== undefined) flags |= 1
    if (h.estimatedLevels !== undefined) flags |= 2
    if (h.entrances !== undefined) flags |= 4
    w.u8(flags)
    w.u32(intern(h.id))
    w.u32(intern(h.kind))
    w.u32(intern(h.name))
    w.u32(intern(h.address))
    w.u32(intern(h.roof))
    w.u32(intern(h.color))
    w.u32(intern(h.material))
    w.f64(h.levels)
    w.f64(h.height)
    w.f64(h.year)
    if (flags & 2) w.f64(h.estimatedLevels!)
    w.f64Array(h.ring)
    if (flags & 1) {
      w.u32(h.holes!.length)
      for (const hole of h.holes!) w.f64Array(hole)
    }
    if (flags & 4) w.f64Array(h.entrances!)
  }

  // Ways
  w.u32(map.ways.length)
  for (const way of map.ways) {
    w.f64(way[0])
    w.u32(intern(way[1]))
    w.u32(intern(way[2]))
    w.u32(intern(way[10]))
    w.f64(way[4])
    w.f64(way[5])
    w.f64(way[6])
    w.f64(way[7])
    w.f64(way[8])
    w.f64(way[9])
    w.f64Array(way[3])
  }

  // Points
  w.u32(map.points.length)
  for (const p of map.points) {
    w.u32(intern(p[0]))
    w.f64(p[1])
    w.f64(p[2])
    w.f64(p[3])
    w.u32(intern(p[4]))
    w.u32(p.length > 5 && p[5] !== undefined ? intern(p[5]) : NONE)
  }

  // Areas
  w.u32(map.areas.length)
  for (const a of map.areas) {
    w.u32(intern(a[0]))
    w.u32(intern(a[2]))
    w.u32(intern(a[3]))
    w.f64Array(a[1])
    w.u32(a[4].length)
    for (const hole of a[4]) w.f64Array(hole)
  }

  // Linear
  w.u32(map.linear.length)
  for (const l of map.linear) {
    w.u32(intern(l[0]))
    w.f64(l[2])
    w.f64(l[3])
    w.f64Array(l[1])
  }

  // Cars
  w.u32(map.cars.length)
  for (const c of map.cars) {
    w.f64(c[0])
    w.f64(c[1])
    w.f64(c[2])
    w.f64(c[3])
  }

  return w.finish()
}

export function decodeSurvey(buffer: ArrayBuffer): { map: Survey; dem: Terrain } {
  const r = new Reader(buffer)
  if (r.u32() !== MAGIC) throw Error('Invalid survey binary magic')
  const ver = r.u32()
  if (ver !== VERSION) throw Error('Unsupported survey binary version ' + ver)

  const dec = new TextDecoder()
  const strCount = r.u32()
  const strings = new Array<string>(strCount)
  for (let i = 0; i < strCount; i++) {
    const len = r.u32()
    strings[i] = dec.decode(r.slice(len))
  }
  const str = (i: number) => (i === NONE ? '' : strings[i])

  const dx = r.f64()
  const dz = r.f64()
  const step = r.f64()
  const w = r.u32()
  const h = r.u32()
  const elemBytes = r.u32()
  const demLen = w * h
  r.align(elemBytes)
  const raw = r.slice(demLen * elemBytes)
  // Copy into a standalone aligned ArrayBuffer so it can be transferred from a Worker cleanly.
  const copy = new Uint8Array(raw.byteLength)
  copy.set(raw)
  const cm = elemBytes === 2 ? new Uint16Array(copy.buffer) : new Int32Array(copy.buffer)
  const dem: Terrain = { x: dx, z: dz, w, h, step, cm }

  const bounds = r.f64Array()

  const houseCount = r.u32()
  const houses = new Array<Footprint>(houseCount)
  for (let i = 0; i < houseCount; i++) {
    const flags = r.u8()
    const id = str(r.u32())
    const kind = str(r.u32())
    const name = str(r.u32())
    const address = str(r.u32())
    const roof = str(r.u32())
    const color = str(r.u32())
    const material = str(r.u32())
    const levels = r.f64()
    const height = r.f64()
    const year = r.f64()
    const estimatedLevels = flags & 2 ? r.f64() : undefined
    const ring = r.f64Array()
    let holes: number[][] | undefined
    if (flags & 1) {
      const hc = r.u32()
      holes = new Array<number[]>(hc)
      for (let j = 0; j < hc; j++) holes[j] = r.f64Array()
    }
    const entrances = flags & 4 ? r.f64Array() : undefined
    const house: Footprint = { id, ring, kind, name, address, levels, height, year, material, color, roof }
    if (holes !== undefined) house.holes = holes
    if (estimatedLevels !== undefined) house.estimatedLevels = estimatedLevels
    if (entrances !== undefined) house.entrances = entrances
    houses[i] = house
  }

  const wayCount = r.u32()
  const ways = new Array<Way>(wayCount)
  for (let i = 0; i < wayCount; i++) {
    const id = r.f64()
    const kind = str(r.u32())
    const name = str(r.u32())
    const path = str(r.u32())
    const width = r.f64()
    const lanes = r.f64()
    const oneWay = r.f64()
    const wire = r.f64()
    const measured = r.f64()
    const layer = r.f64()
    const line = r.f64Array()
    ways[i] = [id, kind, name, line, width, lanes, oneWay, wire, measured, layer, path]
  }

  const pointCount = r.u32()
  const points = new Array<Mark>(pointCount)
  for (let i = 0; i < pointCount; i++) {
    const kind = str(r.u32())
    const px = r.f64()
    const pz = r.f64()
    const id = r.f64()
    const name = str(r.u32())
    const detailId = r.u32()
    points[i] =
      detailId === NONE
        ? [kind, px, pz, id, name]
        : [kind, px, pz, id, name, strings[detailId] as Mark[5]]
  }

  const areaCount = r.u32()
  const areas = new Array<Zone>(areaCount)
  for (let i = 0; i < areaCount; i++) {
    const kind = str(r.u32())
    const id = str(r.u32())
    const name = str(r.u32())
    const ring = r.f64Array()
    const hc = r.u32()
    const holes = new Array<number[]>(hc)
    for (let j = 0; j < hc; j++) holes[j] = r.f64Array()
    areas[i] = [kind, ring, id, name, holes]
  }

  const linCount = r.u32()
  const linear = new Array<Survey['linear'][number]>(linCount)
  for (let i = 0; i < linCount; i++) {
    const kind = str(r.u32())
    const id = r.f64()
    const height = r.f64()
    const pts = r.f64Array()
    linear[i] = [kind, pts, id, height]
  }

  const carCount = r.u32()
  const cars = new Array<Parked>(carCount)
  for (let i = 0; i < carCount; i++) {
    cars[i] = [r.f64(), r.f64(), r.f64(), r.f64()]
  }

  return { map: { bounds, ways, houses, points, areas, linear, cars }, dem }
}
