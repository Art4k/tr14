import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { clamp } from './route.ts'

const S = C.snow
// Sparse lattice nodes. Keep the two decks separate at the Ateities crossing.
// 16 signed bits per axis cover +/- 4096 metres at 12.5 cm spacing.
const stride = 65536
export const snowKey = (i: number, j: number, upper: boolean) =>
  (Number(upper) * stride + j + stride / 2) * stride + i + stride / 2
export const snowNode = (key: number) => ({
  i: (key % stride) - stride / 2,
  j: (Math.floor(key / stride) % stride) - stride / 2,
  upper: key >= stride * stride,
})

// A client prediction writes only the handful of cells touched during replay.
// It can see the server's bed but cannot mutate it or duplicate its history.
export function snowpack(base?: ReadonlyMap<number, number>) {
  return {
    cells: new Map<number, number>(),
    dirty: new Set<number>(),
    base,
    eviction: undefined as MapIterator<number> | undefined,
  }
}
export type Snowpack = ReturnType<typeof snowpack>
const get = (bed: Snowpack, key: number) => bed.cells.get(key) ?? bed.base?.get(key) ?? 0
// Quantize once at the source. Save, network, prediction and GPU use the same
// signed millimetres and the same 8-bit slurry fraction. Zero means virgin.
export const relief = (value: number) => (value >> 8) / 1000
export const slurry = (value: number) => (value & 255) / 255
function put(bed: Snowpack, key: number, height: number, wet: number) {
  const value = (Math.round(height * 1000) << 8) | Math.round(255 * clamp(wet, 0, 1))
  if (value === get(bed, key)) return
  if (!bed.base && !bed.cells.has(key) && bed.cells.size >= S.maxCells) {
    // Keep a live iterator over insertion order. Starting at the beginning
    // for every deletion repeatedly scans all previously removed entries.
    bed.eviction ??= bed.cells.keys()
    const oldest = bed.eviction.next().value!
    bed.cells.delete(oldest)
    bed.dirty.add(oldest)
  }
  if (value || bed.base) bed.cells.set(key, value)
  else bed.cells.delete(key)
  if (!bed.base) bed.dirty.add(key)
}

// Differences are absolute cell values, so reapplying a packet is harmless.
export function snowPacket(bed: Snowpack, full = false, changes = bed.dirty) {
  const data: number[] = []
  for (const key of full ? bed.cells.keys() : changes) data.push(key, bed.cells.get(key) ?? 0)
  return data
}
export function readSnow(bed: Snowpack, data: number[], mark = true) {
  for (let k = 0; k < data.length; k += 2) {
    const key = data[k],
      value = data[k + 1]
    if (value) bed.cells.set(key, value)
    else bed.cells.delete(key)
    if (mark) bed.dirty.add(key)
  }
  return bed
}

export function sampleSnow(bed: Snowpack, x: number, z: number, upper: boolean) {
  const u = x / S.cell,
    v = z / S.cell,
    i = Math.floor(u),
    j = Math.floor(v)
  const key = snowKey(i, j, upper)
  const a = get(bed, key),
    b = get(bed, key + 1)
  const c = get(bed, key + stride),
    d = get(bed, key + stride + 1)
  const tx = u - i,
    tz = v - j
  const mix = (decode: (n: number) => number) =>
    (decode(a) * (1 - tx) + decode(b) * tx) * (1 - tz) + (decode(c) * (1 - tx) + decode(d) * tx) * tz
  return { height: mix(relief), wet: mix(slurry) }
}

// A loaded footprint pushes porous snow towards a pressure-dependent depth.
// Sustained shear breaks up the compacted crust. Move a fraction of the
// *newly* displaced volume to the sides, never a fixed pile per frame.
export function pressSnow(
  bed: Snowpack,
  x: number,
  z: number,
  upper: boolean,
  yaw: number,
  rear: boolean,
  load: number,
  depth: number,
  slipSpeed: number,
) {
  if (load <= 0 || depth <= 0) return
  const width = rear ? S.rearWidth : S.frontWidth,
    length = S.patchLength
  const pressure = load / (Math.PI * width * length)
  const sink = 1 - Math.exp(-pressure / S.strength)
  const shear = clamp(Math.abs(slipSpeed) / S.churnSpeed, 0, 1)
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  const radius = Math.max(width, length)
  for (let j = Math.ceil((z - radius) / S.cell); j <= Math.floor((z + radius) / S.cell); j++)
    for (let i = Math.ceil((x - radius) / S.cell); i <= Math.floor((x + radius) / S.cell); i++) {
      const dx = i * S.cell - x,
        dz = j * S.cell - z
      const across = dx * cos - dz * sin,
        along = dx * sin + dz * cos
      const weight = 1 - (across / width) ** 2 - (along / length) ** 2
      if (weight <= 0) continue
      const key = snowKey(i, j, upper),
        old = get(bed, key)
      const h = relief(old),
        wet = slurry(old)
      const water = wet + (1 - wet) * shear * sink * weight * S.churnRate * C.step
      const target = -depth * Math.min(S.maxSink, sink * (S.pack + water * S.dig))
      const pushed = Math.max(0, h - target) * (1 - Math.exp(-S.settleRate * weight * C.step))
      put(bed, key, h - pushed, water)
      if (pushed < S.minDisplacement) continue
      const offset = (across < 0 ? -1 : 1) * (width + S.bankGap) - across
      const side = snowKey(
        Math.round(i + (cos * offset) / S.cell),
        Math.round(j - (sin * offset) / S.cell),
        upper,
      )
      const bank = get(bed, side)
      put(bed, side, Math.min(S.bankLimit, relief(bank) + pushed * S.displaced), slurry(bank))
    }
}

// Heavy squalls gradually drift fresh powder back into abandoned wheel ruts.
// Runs in bounded deterministic batches inside the fixed simulation step,
// carrying sub-millimetre fractions so quantized cells still advance smoothly.
const refillState = new WeakMap<Snowpack, { h: number; w: number; it: MapIterator<number> }>()
export function refillSnow(bed: Snowpack, storm: number, dt: number) {
  if (storm <= 0.55 || !bed.cells.size) return
  const intensity = clamp((storm - 0.55) / 0.45, 0, 1)
  const batchSize = Math.min(bed.cells.size, 48)
  const scale = bed.cells.size / batchSize
  let state = refillState.get(bed)
  if (!state) {
    state = { h: 0, w: 0, it: bed.cells.keys() }
    refillState.set(bed, state)
  }
  state.h += dt * intensity * 0.0028 * scale
  state.w += dt * intensity * 0.008 * scale
  const heightDrop = Math.floor(state.h * 1000) / 1000
  const wetDrop = Math.floor(state.w * 255) / 255
  if (heightDrop <= 0 && wetDrop <= 0) return
  state.h -= heightDrop
  state.w -= wetDrop
  for (let n = 0; n < batchSize; n++) {
    let next = state.it.next()
    if (next.done) {
      state.it = bed.cells.keys()
      next = state.it.next()
      if (next.done) break
    }
    const key = next.value
    const val = bed.cells.get(key)
    if (val === undefined) continue
    const h = relief(val)
    const w = slurry(val)
    const nh = Math.abs(h) <= heightDrop ? 0 : h - Math.sign(h) * heightDrop
    const nw = Math.max(0, w - wetDrop)
    put(bed, key, nh, nw)
  }
}
