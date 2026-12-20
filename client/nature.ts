import * as T from 'three'
import { canvas, fade, rng } from './art.ts'
import { noise } from './road.ts'
// Full PBR winter terrain & urban ground surfaces:
// - High-res normal-mapped wind-packed winter snow & sculpted courtyard snow hills
// - Realistic 1024x1024 weathered Lithuanian concrete sidewalk slabs + trinkelės with full normal & roughness maps
// - Matte winter courtyard parking asphalt with organic slush, snow patches & wheel tracks
// - Overcast winter twilight sky dome + soft contact shade + subtle ground light pools

function buildNormalFromHeight(field: Float32Array, w: number, h: number, strength: number) {
  const buf = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w
    const y0 = y * w
    const yp = ((y + 1) % h) * w
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w
      const xp = (x + 1) % w
      const dx = (field[y0 + xp] - field[y0 + xm]) * strength
      const dy = (field[yp + x] - field[ym + x]) * strength
      const inv = 1 / Math.hypot(dx, dy, 1)
      const i = (y0 + x) * 4
      buf[i] = Math.max(0, Math.min(255, (-dx * inv * 0.5 + 0.5) * 255))
      buf[i + 1] = Math.max(0, Math.min(255, (dy * inv * 0.5 + 0.5) * 255))
      buf[i + 2] = Math.max(0, Math.min(255, (inv * 0.5 + 0.5) * 255))
      buf[i + 3] = 255
    }
  }
  const tex = new T.DataTexture(buf, w, h)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

function buildGrayTexture(field: Float32Array, w: number, h: number) {
  const buf = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(field[i] * 255)))
    buf[i * 4] = v
    buf[i * 4 + 1] = v
    buf[i * 4 + 2] = v
    buf[i * 4 + 3] = 255
  }
  const tex = new T.DataTexture(buf, w, h)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

// Smooth multi-octave winter snow drift noise (no high-frequency gravel stipple).
function snowNoise(w: number, h: number, random: () => number) {
  const field = new Float32Array(w * h)
  for (const [nx, ny, weight] of [
    [8, 8, 0.44],
    [20, 20, 0.30],
    [48, 48, 0.18],
    [112, 112, 0.08],
  ]) {
    const sample = Float32Array.from({ length: nx * ny }, random)
    for (let y = 0; y < h; y++) {
      const v = (y / h) * ny,
        a = Math.floor(v),
        b = (a + 1) % ny
      for (let x = 0; x < w; x++) {
        const u = (x / w) * nx,
          i = Math.floor(u),
          j = (i + 1) % nx
        const top = sample[a * nx + i] * (1 - u + i) + sample[a * nx + j] * (u - i)
        const bottom = sample[b * nx + i] * (1 - u + i) + sample[b * nx + j] * (u - i)
        field[y * w + x] += weight * (top * (1 - v + a) + bottom * (v - a))
      }
    }
  }
  return field
}

// Unified 1024x1024 winter snow base (4.8 m x 4.8 m in world space = 213.3 px/m) shared by
// the sidewalk, courtyard snow hills, and outer terrain so snow texture, wind ripples, normal
// depth, roughness, and color match seamlessly everywhere while staying richly sculpted and natural.
const snowTexSize = 1024
const baseDriftNoise = snowNoise(snowTexSize, snowTexSize, rng(88))
const baseSnowHeight = new Float32Array(snowTexSize * snowTexSize)
const baseSnowRough = new Float32Array(snowTexSize * snowTexSize)
{
  const r = rng(89)
  for (let y = 0; y < snowTexSize; y++) {
    const row = y * snowTexSize
    for (let x = 0; x < snowTexSize; x++) {
      const idx = row + x
      const h0 = baseDriftNoise[idx]
      const ripple = Math.sin(x * 0.036 + y * 0.014 + h0 * 4.5) * 0.055
      const microGrain = (r() - 0.5) * 0.01
      baseSnowHeight[idx] = 0.58 + (h0 - 0.5) * 0.38 + ripple + microGrain
      baseSnowRough[idx] = 0.91 + (0.5 - h0) * 0.04
    }
  }
}

// Shared matte powdery winter snow albedo renderer used for both plain snow and footprint trails.
function renderSnowAlbedo(
  heightField: Float32Array,
  depthField: Float32Array | null,
  size: number,
  seed: number,
) {
  const r = rng(seed)
  return canvas(size, size, (g) => {
    const img = g.createImageData(size, size)
    for (let y = 0; y < size; y++) {
      const ym = ((y - 3 + size) % size) * size
      const yp = ((y + 3) % size) * size
      const y0 = y * size
      for (let x = 0; x < size; x++) {
        const idx = y0 + x
        const xm = depthField ? Math.max(0, x - 3) : (x - 3 + size) % size
        const xp = depthField ? Math.min(size - 1, x + 3) : (x + 3) % size
        const h = heightField[idx]
        const slope = heightField[yp + xp] - heightField[ym + xm]
        const dep = depthField ? depthField[idx] : 0
        const rimBoost = Math.max(0, h - 0.72) * 26
        const sparkle = r() > 0.993 && dep < 0.2 ? 20 : 0
        const grain = (r() - 0.5) * 8

        const baseR = 196 + slope * 82 + (h - 0.58) * 44 + rimBoost + grain + sparkle
        const baseG = 205 + slope * 78 + (h - 0.58) * 42 + rimBoost + grain + sparkle
        const baseB = 218 + slope * 72 + (h - 0.58) * 38 + rimBoost * 0.9 + grain + sparkle

        const cav = Math.min(1, dep)
        const cr = baseR * (1 - cav * 0.48) + 46 * cav
        const cg = baseG * (1 - cav * 0.44) + 54 * cav
        const cb = baseB * (1 - cav * 0.36) + 68 * cav
        img.data.set(
          [
            Math.max(0, Math.min(255, cr)),
            Math.max(0, Math.min(255, cg)),
            Math.max(0, Math.min(255, cb)),
            255,
          ],
          idx * 4,
        )
      }
    }
    g.putImageData(img, 0, 0)
  })
}

const baseSnowMap = renderSnowAlbedo(baseSnowHeight, null, snowTexSize, 91)
baseSnowMap.wrapS = baseSnowMap.wrapT = T.RepeatWrapping
baseSnowMap.anisotropy = 8

export const snowNormalMap = buildNormalFromHeight(baseSnowHeight, snowTexSize, snowTexSize, 4.2)
const baseSnowRoughMap = buildGrayTexture(baseSnowRough, snowTexSize, snowTexSize)

// Distant outer terrain snowfield cloned from the exact same 4.8 m snow base
const fieldSnowMap = baseSnowMap.clone()
fieldSnowMap.repeat.set(68, 320)
fieldSnowMap.needsUpdate = true
const fieldSnowNormal = snowNormalMap.clone()
fieldSnowNormal.repeat.set(68, 320)
fieldSnowNormal.needsUpdate = true

export const snowfield = new T.MeshStandardMaterial({
  map: fieldSnowMap,
  normalMap: fieldSnowNormal,
  normalScale: new T.Vector2(1.15, 1.15),
  roughness: 0.92,
  metalness: 0.0,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 16,
})
snowfield.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
    vec3 near = texture2D(map,vMapUv).rgb, wide = texture2D(map,vMapUv*.117+.31).rgb;
    diffuseColor.rgb *= near*mix(vec3(1.),wide/.50,.54);
  `,
  )
}

// Unified normal-mapped sculpted snow material for courtyard snow hills & roadside verges
export const vergeSnowNormal = snowNormalMap
export const snowVergeMat = new T.MeshStandardMaterial({
  map: baseSnowMap,
  normalMap: snowNormalMap,
  normalScale: new T.Vector2(1.25, 1.25),
  roughnessMap: baseSnowRoughMap,
  roughness: 1.0,
  metalness: 0.0,
  vertexColors: true,
})

// Sidewalk snow PBR material built directly on a copy of the exact same 1024x1024 (4.8 m x 4.8 m)
// baseSnowHeight/baseSnowRough so outer edges (u < 0.28 and u > 0.72) are 100% identical to snowVergeMat!
const swSnowSize = snowTexSize
const swSnowHeight = new Float32Array(baseSnowHeight)
const swSnowRough = new Float32Array(baseSnowRough)
const swSnowDepth = new Float32Array(swSnowSize * swSnowSize)

const sidewalkSnowMap = (() => {
  const n = swSnowSize
  const r = rng(192)
  const smin = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
  }
  const latScale = 3.4 / 4.8

  // 1. Gentle compacted pedestrian walking trough centered around u = 0.5 (keeps outer flanks untouched!)
  for (let y = 0; y < n; y++) {
    const row = y * n
    for (let x = 0; x < n; x++) {
      const idx = row + x
      const du = Math.abs(x / n - 0.5) / latScale
      const trough = 1 - T.MathUtils.smoothstep(du, 0.075, 0.21)
      if (trough > 0.001) {
        swSnowHeight[idx] -= trough * 0.075
        swSnowRough[idx] = Math.max(0.78, swSnowRough[idx] - trough * 0.04)
        swSnowDepth[idx] = trough * 0.13
      }
    }
  }

  // 2. Stamp realistic anatomically-shaped winter boot footprints (true 1:1 proportions on 4.8 m x 4.8 m grid)
  const stampBoot = (
    cx: number,
    cy: number,
    dirSign: number,
    footSide: number,
    yawJitter: number,
    depthScale: number,
    sizeScale: number,
  ) => {
    const wHalf = 11.2 * sizeScale
    const lHalf = 28.0 * sizeScale
    const ang = (dirSign < 0 ? Math.PI : 0) + footSide * 0.145 + yawJitter
    const ca = Math.cos(-ang),
      sa = Math.sin(-ang)
    const rxMax = Math.ceil(Math.max(wHalf, lHalf) * 1.65)
    for (let dy = -rxMax; dy <= rxMax; dy++) {
      const py = (((Math.round(cy + dy) % n) + n) % n)
      const row = py * n
      for (let dx = -rxMax; dx <= rxMax; dx++) {
        const px = Math.round(cx + dx)
        if (px < 0 || px >= n) continue
        const lx = (dx * ca - dy * sa) / wHalf
        const ly = (dx * sa + dy * ca) / lHalf
        if (Math.abs(lx) > 1.65 || Math.abs(ly) > 1.55) continue

        // Natural granular snow crumble around boot silhouette matching baseDriftNoise
        const crumble = (baseDriftNoise[row + px] - 0.5) * 0.28

        // Heel pad, slightly curved forefoot/toe sole, and narrow instep arch
        const dHeel = Math.hypot(lx / 0.74, (ly + 0.58) / 0.34) - 1.0
        const toeShift = ly > 0.32 ? -footSide * (ly - 0.32) * 0.13 : 0
        const toeNarrow = ly > 0.50 ? Math.max(0.45, 1.0 - (ly - 0.50) * 0.52) : 1.0
        const dFore = Math.hypot((lx - toeShift) / (0.94 * toeNarrow), (ly - 0.32) / 0.56) - 1.0
        const archShift = footSide * 0.14
        const dArch = Math.hypot((lx - archShift) / 0.48, (ly + 0.15) / 0.32) - 1.0
        const d = smin(smin(dHeel, dFore, 0.28), dArch, 0.25) + crumble

        const idx = row + px
        if (d < 0) {
          const wall = T.MathUtils.smoothstep(-d, 0.0, 0.44)
          const isArch = dArch < dHeel && dArch < dFore
          const zoneDepth = isArch ? 0.62 : 1.0
          const lugTread = isArch ? 0 : Math.sin(ly * 22.0) * 0.016 * wall
          const press = 0.28 * zoneDepth * depthScale * wall - lugTread
          const targetH = Math.max(0.18, 0.58 - press)
          if (targetH < swSnowHeight[idx]) swSnowHeight[idx] = targetH
          const cavity = wall * depthScale * (0.58 + 0.42 * zoneDepth)
          if (cavity > swSnowDepth[idx]) swSnowDepth[idx] = cavity
          const compRough = Math.max(0.76, 0.91 - wall * depthScale * 0.13)
          if (compRough < swSnowRough[idx]) swSnowRough[idx] = compRough
        } else if (d < 0.46) {
          const rim = Math.sin((1 - d / 0.46) * Math.PI) * 0.05 * depthScale
          swSnowHeight[idx] = Math.min(0.88, swSnowHeight[idx] + rim)
        }
      }
    }
  }

  // Helper scaling old 3.4 m lateral coordinates cleanly into the isotropic 4.8 m sheet
  const uPos = (oldU: number) => 0.5 + (oldU - 0.5) * latScale

  // Track A: Fresh primary pedestrian walking path heading forward (7 alternating L/R steps per 4.8 m)
  const stepsA = 7
  for (let i = 0; i < stepsA; i++) {
    const t = i / stepsA
    const y = (t + (r() - 0.5) * 0.025) * n
    const side = i % 2 === 0 ? -1 : 1
    const cx = uPos(0.468 + 0.016 * Math.sin(t * Math.PI * 2)) * n + side * 16 + (r() - 0.5) * 7
    stampBoot(cx, y, 1, side, (r() - 0.5) * 0.11, 0.88 + r() * 0.12, 0.98 + r() * 0.06)
  }

  // Track B: Returning southbound pedestrian path slightly offset to the right (7 steps walking opposite way)
  const stepsB = 7
  for (let i = 0; i < stepsB; i++) {
    const t = (i + 0.48) / stepsB
    const y = (t + (r() - 0.5) * 0.025) * n
    const side = i % 2 === 0 ? 1 : -1
    const cx = uPos(0.556 - 0.015 * Math.cos(t * Math.PI * 2)) * n + side * 15 + (r() - 0.5) * 8
    stampBoot(cx, y, -1, side, (r() - 0.5) * 0.12, 0.74 + r() * 0.14, 0.94 + r() * 0.07)
  }

  // Track C: Older slightly snow-drifted pedestrian track hugging the inner side (6 steps)
  const stepsC = 6
  for (let i = 0; i < stepsC; i++) {
    const t = (i + 0.22) / stepsC
    const y = (t + (r() - 0.5) * 0.03) * n
    const side = i % 2 === 0 ? -1 : 1
    const cx = uPos(0.412 + 0.020 * Math.sin(t * Math.PI * 2 + 1.1)) * n + side * 14 + (r() - 0.5) * 8
    stampBoot(cx, y, 1, side, (r() - 0.5) * 0.14, 0.50 + r() * 0.12, 0.92 + r() * 0.06)
  }

  // Stray footprints stepping off the main line
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const cx = uPos(side < 0 ? 0.345 : 0.642) * n + (r() - 0.5) * 14
    const y = (i * 0.25 + 0.11 + (r() - 0.5) * 0.06) * n
    stampBoot(cx, y, side, side, (r() - 0.5) * 0.22, 0.58 + r() * 0.14, 0.94 + r() * 0.08)
  }

  // 3. Render with the exact same shared albedo shading as snowVergeMat
  return renderSnowAlbedo(swSnowHeight, swSnowDepth, n, 91)
})()
sidewalkSnowMap.wrapS = T.ClampToEdgeWrapping
sidewalkSnowMap.wrapT = T.RepeatWrapping
sidewalkSnowMap.anisotropy = 8

const sidewalkSnowNormal = buildNormalFromHeight(swSnowHeight, swSnowSize, swSnowSize, 4.2)
sidewalkSnowNormal.wrapS = T.ClampToEdgeWrapping
sidewalkSnowNormal.wrapT = T.RepeatWrapping

const sidewalkSnowRough = buildGrayTexture(swSnowRough, swSnowSize, swSnowSize)
sidewalkSnowRough.wrapS = T.ClampToEdgeWrapping
sidewalkSnowRough.wrapT = T.RepeatWrapping

export const sidewalkSnowMat = new T.MeshStandardMaterial({
  map: sidewalkSnowMap,
  normalMap: sidewalkSnowNormal,
  normalScale: new T.Vector2(1.25, 1.25),
  roughnessMap: sidewalkSnowRough,
  roughness: 1.0,
  metalness: 0.0,
  vertexColors: true,
})

// Compacted snowy footpaths with slushy boot prints
const pathTex = canvas(512, 512, (g) => {
  const r = rng(177)
  g.fillStyle = '#bcc6d2'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 8200; i++) {
    g.fillStyle = r() < 0.45 ? '#525b682c' : '#edf3f838'
    g.fillRect(r() * 512, r() * 512, 2 + r() * 8, 2 + r() * 14)
  }
  for (let i = 0; i < 120; i++) {
    const x = 86 + r() * 340,
      y = r() * 512
    g.fillStyle = '#3238424c'
    g.beginPath()
    g.ellipse(x, y, 6, 15, (r() - 0.5) * 0.45, 0, Math.PI * 2)
    g.fill()
  }
})
pathTex.wrapS = pathTex.wrapT = T.RepeatWrapping
pathTex.anisotropy = 8
pathTex.repeat.set(1.3, 0.8)
export const trodden = new T.MeshStandardMaterial({
  map: pathTex,
  normalMap: vergeSnowNormal,
  normalScale: new T.Vector2(1.0, 1.0),
  roughness: 0.88,
  metalness: 0.0,
})

// Realistic 1024x1024 weathered Lithuanian concrete sidewalk tiles / paving slabs:
// weathered square/rectangular concrete tiles, recessed sandy mortar seams, normal-carved cracks,
// damp Baltic dew & shallow puddles (roughness 0.15–0.24) vs dry cracked slabs (roughness 0.78–0.92).
const swSize = 1024
const swHeight = new Float32Array(swSize * swSize)
const swRough = new Float32Array(swSize * swSize)
const swGritNoise = noise(swSize, swSize, rng(279))
const swPuddleNoise = noise(swSize, swSize, rng(283))

export const trinkelesMap = canvas(swSize, swSize, (g) => {
  const r = rng(277)
  // Dark sandy/damp mortar seam base
  g.fillStyle = '#33363b'
  g.fillRect(0, 0, swSize, swSize)
  swHeight.fill(0.12)
  swRough.fill(0.92)

  // Staggered weathered precast concrete paving tiles
  const tw = 64,
    th = 48
  const rows = Math.ceil(swSize / th)
  const cols = Math.ceil(swSize / tw)
  for (let row = 0; row < rows; row++) {
    const shift = (row % 2) * (tw / 2)
    for (let col = -1; col <= cols; col++) {
      const x = col * tw + shift,
        y = row * th
      const base = 106 + (r() - 0.5) * 30
      const warm = (r() - 0.42) * 10
      const dampTile = r() < 0.24 ? -18 : 0
      const cr = Math.max(54, Math.min(158, base + warm + dampTile))
      const cg = Math.max(54, Math.min(158, base + warm * 0.4 + dampTile))
      const cb = Math.max(56, Math.min(162, base - warm * 0.3 + dampTile + 3))
      g.fillStyle = `rgb(${cr},${cg},${cb})`
      g.fillRect(x + 2.5, y + 2.5, tw - 5, th - 5)
      // Subtle beveled top-left catch edge & bottom-right recess shadow
      g.fillStyle = 'rgba(215,220,226,0.14)'
      g.fillRect(x + 3, y + 3, tw - 6, 2)
      g.fillStyle = 'rgba(18,20,24,0.22)'
      g.fillRect(x + 3, y + th - 4.5, tw - 6, 2)

      // Fill tile height & dry/damp base roughness (dry cracked slabs stay 0.78–0.92)
      const tileH = 0.66 + (r() - 0.5) * 0.14
      const tileR = dampTile < 0 ? 0.52 + r() * 0.16 : 0.78 + r() * 0.14
      const x0 = Math.max(0, Math.floor(x + 3)),
        x1 = Math.min(swSize, Math.floor(x + tw - 3))
      const y0 = Math.max(0, Math.floor(y + 3)),
        y1 = Math.min(swSize, Math.floor(y + th - 3))
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const idx = yy * swSize + xx
          swHeight[idx] = tileH + (swGritNoise[idx] - 0.5) * 0.16
          // Procedural dew / shallow puddle patches drop roughness to 0.15–0.24 so sodium lamps reflect.
          const p = T.MathUtils.smoothstep(swPuddleNoise[idx], 0.56, 0.76)
          swRough[idx] = T.MathUtils.lerp(tileR, 0.15 + 0.08 * (1 - p), p)
        }
      }
      // Occasional cracked sidewalk slab (drawn + carved into height map for normal relief)
      if (r() < 0.14) {
        const cx0 = x + 6 + r() * 14
        const cy0 = y + 4
        const cx1 = x + tw * 0.5 + (r() - 0.5) * 16
        const cy1 = y + th * 0.5 + (r() - 0.5) * 10
        const cx2 = x + tw - 8 - r() * 14
        const cy2 = y + th - 4
        g.strokeStyle = 'rgba(26,28,32,0.78)'
        g.lineWidth = 1.7
        g.beginPath()
        g.moveTo(cx0, cy0)
        g.lineTo(cx1, cy1)
        g.lineTo(cx2, cy2)
        g.stroke()
        // Carve crack valley into swHeight so low sodium light catches the split edges
        for (const [ax, ay, bx, by] of [
          [cx0, cy0, cx1, cy1],
          [cx1, cy1, cx2, cy2],
        ]) {
          const steps = 28
          for (let st = 0; st <= steps; st++) {
            const t = st / steps
            const px = Math.floor(ax + (bx - ax) * t)
            const py = Math.floor(ay + (by - ay) * t)
            if (px >= 1 && px < swSize - 1 && py >= 1 && py < swSize - 1) {
              for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                  const id = (py + dy) * swSize + (px + dx)
                  swHeight[id] = Math.min(swHeight[id], 0.16)
                }
            }
          }
        }
      }
    }
  }

  // Coarse winter sand/grit & salt speckles scattered over concrete pavers
  for (let i = 0; i < 16000; i++) {
    const gx = r() * swSize,
      gy = r() * swSize
    const sand = r() < 0.55
    g.fillStyle = sand ? 'rgba(92,82,68,0.30)' : 'rgba(208,214,224,0.22)'
    g.fillRect(gx, gy, 1.5 + r() * 2.5, 1.5 + r() * 2.5)
  }

  // Uneven damp dark salted puddles & thin patchy wind-blown frost (3D snow layer sits on top!)
  for (let i = 0; i < 165; i++) {
    const px = r() * swSize,
      py = r() * swSize,
      rx = 22 + r() * 78,
      ry = 20 + r() * 68
    const mode = r()
    const grad = g.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry))
    if (mode < 0.42) {
      // Shallow Baltic evening dew / meltwater puddle on concrete (roughness drops to 0.15–0.22)
      grad.addColorStop(0, 'rgba(28,32,38,0.54)')
      grad.addColorStop(0.65, 'rgba(34,38,44,0.22)')
      grad.addColorStop(1, 'rgba(38,42,48,0)')
      const x0 = Math.max(0, Math.floor(px - rx * 0.72)),
        x1 = Math.min(swSize, Math.floor(px + rx * 0.72))
      const y0 = Math.max(0, Math.floor(py - ry * 0.72)),
        y1 = Math.min(swSize, Math.floor(py + ry * 0.72))
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const dn = Math.hypot((xx - px) / (rx * 0.72), (yy - py) / (ry * 0.72))
          if (dn < 1) {
            const targetR = T.MathUtils.lerp(0.15, 0.28, dn * dn)
            swRough[yy * swSize + xx] = Math.min(swRough[yy * swSize + xx], targetR)
          }
        }
    } else if (mode < 0.74) {
      // Thin uneven scraped-snow / frost residue in tile seams
      grad.addColorStop(0, 'rgba(204,214,224,0.62)')
      grad.addColorStop(0.6, 'rgba(186,196,210,0.26)')
      grad.addColorStop(1, 'rgba(186,196,210,0)')
    } else {
      // Muddy brown-grey winter boot slush smear
      grad.addColorStop(0, 'rgba(104,96,86,0.46)')
      grad.addColorStop(1, 'rgba(104,96,86,0)')
    }
    g.fillStyle = grad
    g.fillRect(px - rx, py - ry, rx * 2, ry * 2)
  }

  // Trodden dark winter boot footprints scattered irregularly
  for (let i = 0; i < 110; i++) {
    const fx = r() * swSize,
      fy = r() * swSize
    g.fillStyle = '#20242c44'
    g.beginPath()
    g.ellipse(fx, fy, 6, 15, (r() - 0.5) * 0.55, 0, Math.PI * 2)
    g.fill()
  }
})
trinkelesMap.wrapS = trinkelesMap.wrapT = T.RepeatWrapping
trinkelesMap.anisotropy = 8
trinkelesMap.repeat.set(0.28, 0.28)

export const trinkelesNormalMap = buildNormalFromHeight(swHeight, swSize, swSize, 5.0)
trinkelesNormalMap.repeat.set(0.28, 0.28)

export const trinkelesRoughMap = buildGrayTexture(swRough, swSize, swSize)
trinkelesRoughMap.repeat.set(0.28, 0.28)

// Courtyard damp cracked asphalt parking lot: procedural noise puddle roughness (0.15–0.22 in shallow
// puddles, 0.78–0.90 on dry cracked asphalt, 0.90–0.95 on snow patches).
const parkHeight = noise(512, 512, rng(379))
const parkPuddle = noise(512, 512, rng(383))
const parkRoughArr = new Float32Array(512 * 512)
for (let i = 0; i < 512 * 512; i++) {
  const dryR = 0.78 + parkHeight[i] * 0.12
  const p = T.MathUtils.smoothstep(parkPuddle[i], 0.56, 0.76)
  parkRoughArr[i] = T.MathUtils.lerp(dryR, 0.15 + (1 - p) * 0.07, p)
}
const parkMap = canvas(512, 512, (g) => {
  const r = rng(377)
  g.fillStyle = '#2a2f36'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 14000; i++) {
    const v = 30 + r() * 38
    g.fillStyle = `rgba(${v},${v + 2},${v + 5},0.46)`
    g.fillRect(r() * 512, r() * 512, 1.5 + r() * 3.5, 1.5 + r() * 3.5)
  }
  // Organic snow & dirty salt/slush patches covering ~40% of the winter parking lot
  for (let i = 0; i < 165; i++) {
    const x = r() * 512,
      y = r() * 512,
      rad = 18 + r() * 54
    const dirty = r() < 0.42
    const gr = g.createRadialGradient(x, y, 2, x, y, rad)
    gr.addColorStop(0, dirty ? 'rgba(104,96,86,0.54)' : 'rgba(188,198,210,0.64)')
    gr.addColorStop(0.65, dirty ? 'rgba(92,84,76,0.22)' : 'rgba(170,182,196,0.30)')
    gr.addColorStop(1, 'rgba(182,194,206,0)')
    g.fillStyle = gr
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    const x0 = Math.max(0, Math.floor(x - rad * 0.65)),
      x1 = Math.min(512, Math.floor(x + rad * 0.65))
    const y0 = Math.max(0, Math.floor(y - rad * 0.65)),
      y1 = Math.min(512, Math.floor(y + rad * 0.65))
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) parkRoughArr[yy * 512 + xx] = Math.max(parkRoughArr[yy * 512 + xx], 0.90)
  }
  // Faded worn parking bay lines
  g.fillStyle = 'rgba(190,196,204,0.24)'
  for (let y = 32; y < 512; y += 128) g.fillRect(28, y, 456, 4)
  // Shallow damp dew / meltwater puddles (roughness 0.15–0.22) reflecting sodium lamps & apartment windows
  for (let k = 0; k < 48; k++) {
    const px = r() * 512,
      py = r() * 512,
      rad = 18 + r() * 44
    const gr = g.createRadialGradient(px, py, 2, px, py, rad)
    gr.addColorStop(0, 'rgba(16,20,26,0.60)')
    gr.addColorStop(0.7, 'rgba(20,24,30,0.25)')
    gr.addColorStop(1, 'rgba(22,26,32,0)')
    g.fillStyle = gr
    g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
    const x0 = Math.max(0, Math.floor(px - rad * 0.65)),
      x1 = Math.min(512, Math.floor(px + rad * 0.65))
    const y0 = Math.max(0, Math.floor(py - rad * 0.65)),
      y1 = Math.min(512, Math.floor(py + rad * 0.65))
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) {
        const dn = Math.hypot((xx - px) / (rad * 0.65), (yy - py) / (rad * 0.65))
        if (dn < 1) {
          parkRoughArr[yy * 512 + xx] = Math.min(
            parkRoughArr[yy * 512 + xx],
            T.MathUtils.lerp(0.15, 0.28, dn * dn),
          )
        }
      }
  }
})
parkMap.wrapS = parkMap.wrapT = T.RepeatWrapping
parkMap.anisotropy = 8
parkMap.repeat.set(2.0, 3.5)
const parkNormal = buildNormalFromHeight(parkHeight, 512, 512, 4.2)
parkNormal.repeat.set(2.0, 3.5)
const parkRoughTex = buildGrayTexture(parkRoughArr, 512, 512)
parkRoughTex.repeat.set(2.0, 3.5)

// Use roughness: 1.0 so roughnessMap drives the exact 0.15 (puddle) .. 0.90+ (dry/snow) physical range.
export const parkingAsphalt = new T.MeshStandardMaterial({
  map: parkMap,
  normalMap: parkNormal,
  normalScale: new T.Vector2(1.3, 1.3),
  roughnessMap: parkRoughTex,
  roughness: 1.0,
  metalness: 0.03,
  envMapIntensity: 1.4,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -4,
})

// Courtyard walkway slab paving (weathered concrete slabs with snow/grit seams & damp puddles)
const cyWalkMap = trinkelesMap.clone()
cyWalkMap.repeat.set(1.2, 4.5)
cyWalkMap.needsUpdate = true
const cyWalkNorm = trinkelesNormalMap.clone()
cyWalkNorm.repeat.set(1.2, 4.5)
cyWalkNorm.needsUpdate = true
const cyWalkRough = trinkelesRoughMap.clone()
cyWalkRough.repeat.set(1.2, 4.5)
cyWalkRough.needsUpdate = true

export const courtyardWalkMat = new T.MeshStandardMaterial({
  map: cyWalkMap,
  normalMap: cyWalkNorm,
  normalScale: new T.Vector2(1.4, 1.4),
  roughnessMap: cyWalkRough,
  roughness: 1.0,
  metalness: 0.0,
  envMapIntensity: 1.35,
})

// Shared weathered Soviet concrete material (depot walls, retaining walls, bridge piers, plinths).
// Features recessed panel seams, water-runoff staining, muted tones & high roughness (0.85–0.95).
const wcSize = 512
const wcNoise = noise(wcSize, wcSize, rng(613))
const wcHeight = new Float32Array(wcSize * wcSize)
const wcRough = new Float32Array(wcSize * wcSize)
const wcMap = canvas(wcSize, wcSize, (g) => {
  const r = rng(617)
  const img = g.createImageData(wcSize, wcSize)
  for (let y = 0; y < wcSize; y++) {
    const py = y % 256
    for (let x = 0; x < wcSize; x++) {
      const px = x % 256
      const i = y * wcSize + x
      const n = wcNoise[i] - 0.5
      const grit = (r() - 0.5) * 14
      let lum = 114 + n * 38 + grit
      let hVal = 0.6 + n * 0.25 + grit * 0.005
      let rVal = 0.87 + n * 0.07 + (r() - 0.5) * 0.04
      // Recessed precast concrete panel seam groove
      const edge = Math.min(px, 255 - px, py, 255 - py)
      if (edge < 3) {
        lum -= 42
        hVal = 0.14
        rVal = 0.95
      } else if (edge < 7) {
        lum += 10
        hVal = 0.68
      }
      wcHeight[i] = Math.max(0, Math.min(1, hVal))
      wcRough[i] = Math.max(0.85, Math.min(0.95, rVal))
      img.data.set(
        [
          Math.max(0, Math.min(255, lum + 2)),
          Math.max(0, Math.min(255, lum)),
          Math.max(0, Math.min(255, lum - 4)),
          255,
        ],
        i * 4,
      )
    }
  }
  g.putImageData(img, 0, 0)
  // Dark water-runoff staining beneath top seams & edges
  for (let k = 0; k < 220; k++) {
    const sx = r() * wcSize
    const sy = r() < 0.5 ? 0 : 256
    const len = 36 + r() * 140
    const sw = 2 + r() * 7
    const gr = g.createLinearGradient(0, sy, 0, sy + len)
    gr.addColorStop(0, `rgba(24,22,20,${(0.2 + r() * 0.22).toFixed(2)})`)
    gr.addColorStop(1, 'rgba(24,22,20,0)')
    g.fillStyle = gr
    g.fillRect(sx, sy, sw, len)
  }
})
wcMap.wrapS = wcMap.wrapT = T.RepeatWrapping
wcMap.anisotropy = 8
const wcNormal = buildNormalFromHeight(wcHeight, wcSize, wcSize, 3.6)
const wcRoughTex = buildGrayTexture(wcRough, wcSize, wcSize)

export const weatheredConcreteMat = new T.MeshStandardMaterial({
  map: wcMap,
  normalMap: wcNormal,
  normalScale: new T.Vector2(1.25, 1.25),
  roughnessMap: wcRoughTex,
  roughness: 1.0,
  metalness: 0.0,
  envMapIntensity: 0.65,
})

// Realistic procedural volumetric Baltic winter night skybox:
// - Deep desaturated navy-charcoal zenith (#070b14) blending seamlessly into #0b101b exponential mist
// - Two parallax-drifting 3D-perspective-projected dark overcast cloud decks
// - Subtle cold moonlight (#3a5075) & restrained Vilnius sodium urban skyglow on low cloud bellies
export function sky() {
  const uniforms = {
    uTime: { value: 0 },
    uStorm: { value: 0.38 },
    uFogColor: { value: new T.Color(0x0b101b) },
    uMoonDir: { value: new T.Vector3(-16.0, 23.0, -42.0).normalize() },
  }

  const mat = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthTest: true,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 clip = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = vec4(clip.xy, clip.w * 0.999995, clip.w);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uStorm;
      uniform vec3 uFogColor;
      uniform vec3 uMoonDir;
      varying vec3 vDir;

      // Smooth 2D value noise with quintic Hermite curve & rotated octaves (zero grid artifacts)
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);

      float fbm3(vec2 p) {
        float v = 0.0, a = 0.52;
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = ROT * p * 2.03 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      float fbm6(vec2 p) {
        float v = 0.0, a = 0.50;
        for (int i = 0; i < 6; i++) {
          v += a * vnoise(p);
          p = ROT * p * 2.04 + vec2(11.3, 27.9);
          a *= 0.50;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = max(d.y, 0.0);

        // 1. Deep desaturated navy-charcoal night base gradient (#070b14 zenith -> #0b101b fog)
        vec3 zenithCol = vec3(0.0018, 0.0030, 0.0068);
        vec3 midSkyCol = vec3(0.0040, 0.0064, 0.0130);
        vec3 baseSky = mix(uFogColor, midSkyCol, smoothstep(0.0, 0.30, elev));
        baseSky = mix(baseSky, zenithCol, smoothstep(0.24, 0.90, elev));

        // 2. Curved spherical-shell cloud projection for true 3D perspective foreshortening
        float shellCurve = elev + 0.14 * (1.0 - elev) * (1.0 - elev);
        vec2 uvLow = d.xz / (shellCurve + 0.175) * 1.32;
        vec2 uvHigh = d.xz / (shellCurve + 0.38) * 1.05;

        vec2 driftLow = uTime * vec2(0.011, 0.006) * (1.0 + uStorm * 0.45);
        vec2 driftHigh = uTime * vec2(0.005, 0.0028);

        // High wispy winter cirrostratus veil
        vec2 warpH = vec2(
          fbm3(uvHigh * 0.65 + driftHigh),
          fbm3(uvHigh * 0.65 + vec2(4.7, 2.1) - driftHigh * 0.7)
        );
        float highRaw = fbm6(uvHigh + warpH * 0.85 + driftHigh);
        float highCloud = smoothstep(0.30, 0.82, highRaw);

        // Lower heavy snow-bearing nimbostratus & stratocumulus deck with fibrous wind-torn edges
        vec2 warpL = vec2(
          fbm3(uvLow * 0.58 + driftLow * 0.65),
          fbm3(uvLow * 0.58 + vec2(6.3, 1.9) - driftLow * 0.45)
        );
        vec2 pL = uvLow + warpL * 0.92 + driftLow;
        float rawLow = fbm6(pL);
        float detailWisp = fbm3(pL * 2.65 - driftLow * 1.1);
        float cloudField = rawLow * 0.82 + detailWisp * 0.18;
        float coverShift = 0.08 * uStorm;
        float lowCloud = smoothstep(0.28 - coverShift, 0.76 - coverShift * 0.4, cloudField);

        // Directional density gradient toward moon for sculpted 3D cloud edges & silver lining
        vec2 moonStep = normalize(uMoonDir.xz + vec2(1e-4)) * 0.14;
        float litSample = fbm6(pL + moonStep);
        float cloudSlope = clamp((rawLow - litSample) * 2.8 + 0.45, 0.0, 1.0);

        // 3. Restrained cold moonlight (#3a5075 linear tint) attenuated through cloud cover
        float moonDot = max(dot(d, uMoonDir), 0.0);
        float opticalDepth = lowCloud * 2.6 + highCloud * 0.75 + uStorm * 0.55;
        float trans = exp(-opticalDepth);
        float wideScatter = pow(moonDot, 4.5) * 0.012 * (0.35 + 0.65 * trans);
        float rimScatter = pow(moonDot, 14.0) * 0.028 * smoothstep(0.08, 0.58, 1.0 - lowCloud) * (0.4 + 0.6 * cloudSlope);
        float moonCore = smoothstep(0.9945, 0.9994, moonDot) * 0.10 * trans;
        vec3 moonCol = vec3(0.24, 0.36, 0.56);

        // 4. Grounded Vilnius winter sodium skyglow on low overcast cloud bellies
        float azim = atan(d.x, -d.z);
        float cityBias = 0.72 + 0.28 * cos(azim + 0.35) + 0.14 * sin(azim * 2.0 - 0.65);
        float lowBelt = exp(-elev * 3.1) * smoothstep(-0.02, 0.08, d.y);
        vec3 urbanBounce = vec3(0.026, 0.014, 0.006) * cityBias * (0.34 + 0.66 * lowBelt) * (0.88 + 0.28 * uStorm);
        vec3 cloudDarkBelly = vec3(0.0028, 0.0044, 0.0086) + urbanBounce * 0.72;
        vec3 cloudLitEdge = vec3(0.0095, 0.0145, 0.0255) + urbanBounce * 0.32 + moonCol * rimScatter;

        // Composite high wispy cloud layer
        vec3 highCol = vec3(0.0075, 0.0115, 0.0210) + moonCol * (pow(moonDot, 6.0) * 0.018) + urbanBounce * 0.18;
        vec3 col = mix(baseSky, highCol, highCloud * 0.56 * smoothstep(0.02, 0.28, elev));
        col += moonCol * (wideScatter + moonCore);

        // Composite lower volumetric snow clouds (dark charcoal-slate bellies, faint sodium underside)
        float bellyMask = smoothstep(0.18, 0.84, lowCloud);
        vec3 lowCol = mix(cloudLitEdge, cloudDarkBelly, bellyMask);
        lowCol *= 0.86 + 0.26 * (1.0 - bellyMask * 0.55) * cloudSlope;
        float cloudVis = lowCloud * smoothstep(0.015, 0.16, elev);
        col = mix(col, lowCol, cloudVis * (0.86 + 0.10 * uStorm));

        // 5. Subtle misty horizon glow locked cleanly to uFogColor (#0b101b)
        vec3 horizonGlow = uFogColor + vec3(0.010, 0.0055, 0.0025) * cityBias * (0.72 + 0.28 * uStorm);
        float mistBand = exp(-elev * (7.2 + uStorm * 3.0));
        col = mix(col, horizonGlow, clamp(mistBand, 0.0, 1.0));
        col = mix(col, uFogColor, exp(-elev * 22.0) * 0.88);

        // Smooth sub-horizon fill for elevated/aerial camera angles & reflections
        if (d.y < 0.0) {
          col = mix(uFogColor, uFogColor * 0.45, smoothstep(0.0, -0.32, d.y));
        }

        // Interleaved gradient noise dithering to eliminate dark-sky 8-bit contour banding
        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        col = max(col + dither * (0.65 / 255.0), vec3(0.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })

  const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 28), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 999
  mesh.userData.skyUniforms = uniforms
  return mesh
}

// Soft elliptical contact shade grounding objects cleanly without boxy outlines.
export const flat = new T.PlaneGeometry().rotateX(-Math.PI / 2)
export const shade = new T.MeshBasicMaterial({
  color: 0x050912,
  transparent: true,
  opacity: 0.44,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -8,
  map: canvas(128, 128, (g) => {
    const img = g.createImageData(128, 128)
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const dx = (x - 63.5) / 63.5,
          dy = (y - 63.5) / 63.5
        const r = Math.hypot(dx, dy)
        const a = Math.pow(Math.max(0, 1 - T.MathUtils.smoothstep(r, 0.35, 1.0)), 1.6)
        img.data.set([255, 255, 255, Math.round(255 * a)], (y * 128 + x) * 4)
      }
    g.putImageData(img, 0, 0)
  }),
})

// Warm ground light pools for distant streetlamps, apartment entrances, and kiosks.
function light(far: boolean) {
  const mat = new T.MeshBasicMaterial({
    map: fade(),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -12,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float away;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n away = length(mvPosition.xyz);',
      )
    shader.fragmentShader =
      'varying float away;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `diffuseColor.a *= ${far ? 'smoothstep(34.,62.,away)' : '1.'} * (1.-smoothstep(86.,168.,away)) * ${far ? '.46' : '.42'};
        #include <opaque_fragment>`,
      )
  }
  return mat
}
export const pool = light(true),
  spill = light(false)
