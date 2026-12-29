import * as T from 'three/webgpu'

// Optical coefficients in inverse kilometres. Integrate single scattering
// through spherical shells, so the ozone column and the earth's shadow grow
// naturally as the winter sun approaches and then sinks below the horizon.
const R = 6371,
  top = R + 90,
  air = [0.005802, 0.013558, 0.0331],
  ozone = [0.00065, 0.001881, 0.000085]
const dust = 0.0044,
  g = 0.76
const exitDistance = (r: number, mu: number) => Math.sqrt(r * r * (mu * mu - 1) + top * top) - r * mu
const column = (h: number) => [
  Math.exp(-h / 8),
  Math.exp(-h / 1.2),
  Math.max(0, 1 - Math.abs(h - 25) / 15),
]
const trans = (i: number, r: number, m: number, o: number) =>
  Math.exp(-air[i] * r - dust * 1.1 * m - ozone[i] * o)

export function skyRadiance(elevation: number, width = 256, height = 128) {
  const rad = (elevation * Math.PI) / 180
  const night = elevation <= -10
  const source = night
    ? new T.Vector3(-28, 56, -64).normalize()
    : new T.Vector3(-28, 0, -64).normalize().multiplyScalar(Math.cos(rad)).setY(Math.sin(rad))
  const pixels = new Uint16Array(width * height * 4)
  for (let row = 0; row < height; row++) {
    const latitude = Math.PI * ((row + 0.5) / height - 0.5)
    const mu = Math.sin(latitude),
      horizontal = Math.cos(latitude)
    const start = R + 0.16,
      length = exitDistance(start, Math.max(0, mu))
    for (let col = 0; col < width; col++) {
      const index = (row * width + col) * 4
      const angle = Math.PI * 2 * ((col + 0.5) / width - 0.5)
      const cosine =
        horizontal * (Math.cos(angle) * source.x + Math.sin(angle) * source.z) + mu * source.y
      const rayleigh = (3 * (1 + cosine * cosine)) / (16 * Math.PI)
      const mie = (1 - g * g) / (4 * Math.PI * Math.pow(1 + g * g - 2 * g * cosine, 1.5))
      let r = 0,
        m = 0,
        o = 0
      const sum = [0, 0, 0]
      if (mu > 0)
        for (let k = 0; k < 14; k++) {
          // Quadratic steps resolve the thin layer of aerosols near the snow.
          const s = length * ((k + 0.5) / 14) ** 2,
            ds = (length * (2 * k + 1)) / (14 * 14)
          const radius = Math.sqrt(start * start + s * s + 2 * s * start * mu)
          const [dr, dm, oz] = column(radius - R)
          r += dr * ds
          m += dm * ds
          o += oz * ds
          const local = (start * source.y + s * cosine) / radius
          if (local < 0 && radius * radius * (1 - local * local) < R * R) continue
          const far = exitDistance(radius, local)
          let sr = 0,
            sm = 0,
            so = 0
          for (let l = 0; l < 8; l++) {
            const d = far * ((l + 0.5) / 8) ** 2,
              step = (far * (2 * l + 1)) / 64
            const a = column(Math.sqrt(radius * radius + d * d + 2 * radius * local * d) - R)
            sr += a[0] * step
            sm += a[1] * step
            so += a[2] * step
          }
          for (let i = 0; i < 3; i++)
            sum[i] += trans(i, r + sr, m + sm, o + so) * ds * (rayleigh * air[i] * dr + mie * dust * dm)
        }
      for (let i = 0; i < 3; i++) {
        const disc = mu > 0 ? Math.exp((cosine - 1) * 4800) * trans(i, r, m, o) : 0
        const scattered = sum[i] * (night ? 0.12 : 10) + disc * (night ? 3 : 65)
        const floor = mu < 0 ? (night ? 0.012 : 0.22 * Math.max(0.08, source.y + 0.2)) : 0
        const glow = night ? [0.013, 0.008, 0.004][i] * Math.exp(-Math.abs(mu) * 8) : 0
        pixels[index + i] = T.DataUtils.toHalfFloat(scattered + glow + floor + [0.002, 0.003, 0.006][i])
      }
      pixels[index + 3] = T.DataUtils.toHalfFloat(1)
    }
  }
  const map = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType)
  map.wrapS = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.mapping = T.EquirectangularReflectionMapping
  map.colorSpace = T.LinearSRGBColorSpace
  map.needsUpdate = true
  return { source, map, night, elevation }
}

let sky: ReturnType<typeof skyRadiance> | undefined
export function atmosphere() {
  const params = new URLSearchParams(location.search)
  const angle = Number(params.get('sun') ?? (params.has('day') && params.has('balt') ? 9 : -18))
  return (sky ??= skyRadiance(Number.isFinite(angle) ? T.MathUtils.clamp(angle, -18, 18) : -18))
}

// Bilinear repeat sampling in the sky shader's normalized texture space.
// Average a small patch around the source so fine cloud detail cannot
// flash the entire street between frames. No readback from the renderer.
export function cloudTransmission(
  noise: T.DataTexture,
  direction: T.Vector3,
  seconds: number,
  storm: number,
) {
  const { width, height, data } = noise.image
  const field = (x: number, y: number) => {
    x = (x - Math.floor(x)) * width - 0.5
    y = (y - Math.floor(y)) * height - 0.5
    const u = (Math.floor(x) + width) % width,
      v = (Math.floor(y) + height) % height
    const next = (u + 1) % width
    const row = (j: number) =>
      T.MathUtils.lerp(data![j * width + u], data![j * width + next], x - Math.floor(x))
    return T.MathUtils.lerp(row(v), row((v + 1) % height), y - Math.floor(y)) / 255
  }
  // Match both drifting decks in nature.sky, including the high deck's
  // distortion of the lower one and increased optical depth during gusts.
  const scale = 1 / (Math.max(0, direction.y) + 0.22)
  const drift = seconds * (1 + storm * 0.45)
  const u = drift * 0.011,
    v = drift * 0.006
  let sum = 0
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const x = direction.x * scale + i * 0.019,
        z = direction.z * scale + j * 0.015
      const high = field(x * 0.51 + u * 0.47, z * 0.51 + v * 0.47)
      const a = x * 0.44 + u + high * 0.22,
        b = z * 0.67 + v + high * 0.22
      const raw = T.MathUtils.lerp(field(a, b), field(a * 2.65 - u, b * 2.65 - v), 0.18)
      const cover = T.MathUtils.smoothstep(raw + storm * 0.08, 0.28, 0.76)
      sum += Math.exp(-2.6 * cover - 0.75 * high - 0.55 * storm)
    }
  return sum / 25
}
