// Each pair shares a household and an approximate bedtime. A room has its own
// lamp, soft switch and activity. Everything is a function of shift seconds,
// so chunk streaming, mirrors, joining late and restoring a save agree.
export const side = 128
export const households = (side * side) / 2
const frequency = 15
function random(key: number) {
  key = Math.imul(key ^ (key >>> 16), 0x7feb352d)
  key = Math.imul(key ^ (key >>> 15), 0x846ca68b)
  return ((key ^ (key >>> 16)) >>> 0) / 4294967296
}

function smooth(v: number) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v)
}

// Linear RGB approximations for tungsten, warm white and neutral lamps.
// The last two entries are indirect screen light, dimmer than a room lamp.
const lamps = [
  [1, 0.41, 0.14],
  [1, 0.54, 0.24],
  [1, 0.68, 0.4],
  [1, 0.8, 0.63],
  [0.8, 0.93, 0.82],
  [0.27, 0.49, 1],
  [0.48, 0.65, 1],
]
const rooms = Array.from({ length: side * side }, (_, i) => {
  const seed = i * 19 + 1
  const type = random(seed)
  const screen = type > 0.88
  const palette = [0.22, 0.54, 0.72, 0.83, 0.88, 0.95, 1].findIndex((limit) => type < limit)
  const period = 115 + random(seed + 1) ** 2 * 625
  return {
    lamp: lamps[palette],
    warm: palette < 3,
    screen,
    strength: (0.32 + 0.68 * random(seed + 2)) * (screen ? 0.46 : 1),
    period,
    offset: period * random(seed + 3),
    duty: random(seed + 4) < 0.16 ? 1 : 0.12 + 0.68 * random(seed + 5),
    fade: 0.42 + random(seed + 6) * 0.93,
    phase: 2 * Math.PI * random(seed + 7),
    rate: (screen ? 1.21 : 0.081) * (0.65 + 0.7 * random(seed + 9)),
    decor: Math.floor(random(seed + 8) * 256),
    bedtime: random((i >> 1) * 19 + 10),
  }
})

export class ApartmentLights {
  // Linear radiance and a fixed furnishing seed. Zero is reserved for
  // non-residential surfaces in the mesh, room numbers start at one.
  readonly pixels = new Uint8Array(4 * rooms.length)
  private tick = -1
  private district = false
  private daylight = -1

  update(seconds: number, district: boolean, daylight: number) {
    const tick = Math.floor(seconds * frequency)
    if (this.tick === tick && this.district === district && this.daylight === daylight) return false
    this.tick = tick
    this.district = district
    this.daylight = daylight
    const t = tick / frequency
    // The district shift starts at 23:17, Classic at 03:17. Fewer
    // households stay up through the small hours. A few keep night lights.
    const awake = (district ? 0.29 : 0.22) + (district ? 0.26 : 0.05) * Math.exp(-t / 4800)
    const light = 1 - smooth(daylight)
    for (let i = 0; i < rooms.length; i++) {
      const room = rooms[i]
      const k = 4 * i
      this.pixels[k + 3] = room.decor
      const occupied = smooth((awake - room.bedtime) * 2500 + 0.5)
      // Vary the length of each visit. Both ends of the interval are
      // dark at the period boundary, so random access is continuous.
      const elapsed = t + room.offset
      const cycle = Math.floor(elapsed / room.period)
      const phase = elapsed - cycle * room.period
      const duration = room.period * (room.duty + 0.14 * (random(i + cycle * rooms.length) - 0.5))
      const on = room.duty === 1 ? 1 : smooth(Math.min(phase, duration - phase) / room.fade)
      const amount = occupied * on * light
      if (!amount) {
        this.pixels[k] = this.pixels[k + 1] = this.pixels[k + 2] = 0
        continue
      }
      // Subtle, slow dimming warms filament light. Reflected TV light
      // changes more quickly and shifts towards white on bright scenes.
      const wave = Math.sin(t * room.rate + room.phase)
      const change = room.screen
        ? wave * 0.13 + Math.sin(t * 3.17 + room.phase * 4) * 0.09
        : wave * 0.035
      const level = Math.min(1, amount * room.strength * (1 + change))
      const tint = room.warm ? (amount - 1) * 0.29 + change : 0
      const [r, g, b] = room.lamp
      this.pixels[k] = Math.round(level * 255 * (room.screen ? r + change * 0.38 : r))
      this.pixels[k + 1] = Math.round(level * 255 * g * (1 + tint))
      this.pixels[k + 2] = Math.round(level * 255 * b * (1 + 1.8 * tint))
    }
    return true
  }
}
