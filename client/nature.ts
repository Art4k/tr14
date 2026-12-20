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

// Wind-carved winter snow with multi-scale wind-sastrugi ripples, normal map, and subtle ice grain.
const snowSize = 512
const snowHeight = noise(snowSize, snowSize, rng(88))
const snowSparkleField = new Float32Array(snowSize * snowSize)
const relief = (() => {
  const n = snowSize,
    r = rng(89)
  return canvas(n, n, (g) => {
    const img = g.createImageData(n, n)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const idx = y * n + x
        const at = (dx: number, dy: number) => snowHeight[((y + dy + n) % n) * n + ((x + dx + n) % n)]
        const ripple = Math.sin(x * 0.085 + y * 0.025 + at(0, 0) * 5.2) * 0.085
        const hVal = snowHeight[idx] + ripple
        snowSparkleField[idx] = hVal + (r() - 0.5) * 0.05
        const slope = at(3, 2) - at(-3, -2)
        const sparkle = r() > 0.988 ? 28 : 0
        const v = slope * 135 + (hVal - 0.5) * 48 + (r() - 0.5) * 11 + sparkle
        img.data.set([190 + v * 0.94, 199 + v * 0.91, 212 + v * 0.84, 255], idx * 4)
      }
    g.putImageData(img, 0, 0)
  })
})()
relief.wrapS = relief.wrapT = T.RepeatWrapping
relief.anisotropy = 8
relief.repeat.set(66, 310)

export const snowNormalMap = buildNormalFromHeight(snowSparkleField, snowSize, snowSize, 5.4)
snowNormalMap.repeat.set(66, 310)

// Full PBR outer terrain snowfield (matte wind-packed snow with subtle normal relief)
export const snowfield = new T.MeshStandardMaterial({
  map: relief,
  normalMap: snowNormalMap,
  normalScale: new T.Vector2(1.1, 1.1),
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

// High-detail PBR vertex-colored, normal-mapped sculpted snow material for roadside verges,
// sidewalk snow drifts & courtyard snow hills!
const vergeSnowMap = relief.clone()
vergeSnowMap.repeat.set(1, 1)
vergeSnowMap.needsUpdate = true
export const vergeSnowNormal = snowNormalMap.clone()
vergeSnowNormal.repeat.set(1, 1)
vergeSnowNormal.needsUpdate = true

export const snowVergeMat = new T.MeshStandardMaterial({
  map: vergeSnowMap,
  normalMap: vergeSnowNormal,
  normalScale: new T.Vector2(1.55, 1.55),
  roughness: 0.90,
  metalness: 0.0,
  vertexColors: true,
})

// High-resolution 1024x1024 sidewalk winter snow PBR material with a crisp, beaten human walking-path
// of alternating left/right deeply indented boot footprints (heel, instep arch, lug-tread sole & raised snow rims).
// Maps u in [0, 1] across 3.4 m centered on the winding sidewalk walking line (ClampToEdge) and v seamlessly along 4.8 m.
const swSnowSize = 1024
const swSnowHeight = new Float32Array(swSnowSize * swSnowSize)
const swSnowRough = new Float32Array(swSnowSize * swSnowSize)
const swSnowDepth = new Float32Array(swSnowSize * swSnowSize)

const sidewalkSnowMap = (() => {
  const n = swSnowSize
  const r = rng(192)
  const smin = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
  }

  // 1. Base wind-packed snow height & gentle compacted pedestrian walking trough along u = 0.5
  for (let y = 0; y < n; y++) {
    const sy = y % snowSize
    for (let x = 0; x < n; x++) {
      const idx = y * n + x
      const sx = x % snowSize
      const h0 = snowHeight[sy * snowSize + sx]
      const ripple = Math.sin(x * 0.042 + y * 0.015 + h0 * 4.8) * 0.055
      const u = x / n
      const du = Math.abs(u - 0.5)
      const trough = 1 - T.MathUtils.smoothstep(du, 0.075, 0.21)
      swSnowHeight[idx] = 0.66 + (h0 - 0.5) * 0.16 + ripple - trough * 0.075
      swSnowRough[idx] = 0.93 - trough * 0.04
      swSnowDepth[idx] = trough * 0.13
    }
  }

  // 2. Stamp realistic anatomically-shaped winter boot footprints with soft powdery snow rims & natural crumble edges
  const stampBoot = (
    cx: number,
    cy: number,
    dirSign: number,
    footSide: number,
    yawJitter: number,
    depthScale: number,
    sizeScale: number,
  ) => {
    const wHalf = 15.0 * sizeScale
    const lHalf = 28.0 * sizeScale
    const ang = (dirSign < 0 ? Math.PI : 0) + footSide * 0.145 + yawJitter
    const ca = Math.cos(-ang),
      sa = Math.sin(-ang)
    const rxMax = Math.ceil(Math.max(wHalf, lHalf) * 1.65)
    for (let dy = -rxMax; dy <= rxMax; dy++) {
      const py = (((Math.round(cy + dy) % n) + n) % n)
      const row = py * n
      const sy = py % snowSize
      for (let dx = -rxMax; dx <= rxMax; dx++) {
        const px = Math.round(cx + dx)
        if (px < 0 || px >= n) continue
        const lx = (dx * ca - dy * sa) / wHalf
        const ly = (dx * sa + dy * ca) / lHalf
        if (Math.abs(lx) > 1.65 || Math.abs(ly) > 1.55) continue

        // Natural granular snow crumble around boot silhouette so edges never look like vector outlines
        const crumble = (snowHeight[sy * snowSize + (px % snowSize)] - 0.5) * 0.28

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
          const targetH = Math.max(0.18, 0.62 - press)
          if (targetH < swSnowHeight[idx]) swSnowHeight[idx] = targetH
          const cavity = wall * depthScale * (0.58 + 0.42 * zoneDepth)
          if (cavity > swSnowDepth[idx]) swSnowDepth[idx] = cavity
          const compRough = 0.94 - wall * depthScale * 0.18
          if (compRough < swSnowRough[idx]) swSnowRough[idx] = compRough
        } else if (d < 0.46) {
          // Soft powdery snow rim gently displaced around the footprint edge
          const rim = Math.sin((1 - d / 0.46) * Math.PI) * 0.055 * depthScale
          swSnowHeight[idx] = Math.min(0.88, swSnowHeight[idx] + rim)
        }
      }
    }
  }

  // Track A: Fresh primary pedestrian walking path heading forward (7 alternating L/R steps per 4.8 m)
  const stepsA = 7
  for (let i = 0; i < stepsA; i++) {
    const t = i / stepsA
    const y = (t + (r() - 0.5) * 0.025) * n
    const side = i % 2 === 0 ? -1 : 1
    const cx = (0.468 + 0.016 * Math.sin(t * Math.PI * 2)) * n + side * 21 + (r() - 0.5) * 9
    stampBoot(cx, y, 1, side, (r() - 0.5) * 0.11, 0.88 + r() * 0.12, 0.98 + r() * 0.06)
  }

  // Track B: Returning southbound pedestrian path slightly offset to the right (7 steps walking opposite way)
  const stepsB = 7
  for (let i = 0; i < stepsB; i++) {
    const t = (i + 0.48) / stepsB
    const y = (t + (r() - 0.5) * 0.025) * n
    const side = i % 2 === 0 ? 1 : -1
    const cx = (0.556 - 0.015 * Math.cos(t * Math.PI * 2)) * n + side * 20 + (r() - 0.5) * 10
    stampBoot(cx, y, -1, side, (r() - 0.5) * 0.12, 0.74 + r() * 0.14, 0.94 + r() * 0.07)
  }

  // Track C: Older slightly snow-drifted pedestrian track hugging the inner side (6 steps)
  const stepsC = 6
  for (let i = 0; i < stepsC; i++) {
    const t = (i + 0.22) / stepsC
    const y = (t + (r() - 0.5) * 0.03) * n
    const side = i % 2 === 0 ? -1 : 1
    const cx = (0.412 + 0.020 * Math.sin(t * Math.PI * 2 + 1.1)) * n + side * 19 + (r() - 0.5) * 11
    stampBoot(cx, y, 1, side, (r() - 0.5) * 0.14, 0.50 + r() * 0.12, 0.92 + r() * 0.06)
  }

  // Stray footprints stepping off the main line (passing another walker or stepping toward curb)
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const cx = (side < 0 ? 0.345 : 0.642) * n + (r() - 0.5) * 18
    const y = (i * 0.25 + 0.11 + (r() - 0.5) * 0.06) * n
    stampBoot(cx, y, side, side, (r() - 0.5) * 0.22, 0.58 + r() * 0.14, 0.94 + r() * 0.08)
  }

  // 3. Render matte powdery winter snow albedo with natural soft recessed cool shadows inside prints
  return canvas(n, n, (g) => {
    const img = g.createImageData(n, n)
    for (let y = 0; y < n; y++) {
      const ym = ((y - 3 + n) % n) * n
      const yp = ((y + 3) % n) * n
      const y0 = y * n
      for (let x = 0; x < n; x++) {
        const idx = y0 + x
        const xm = Math.max(0, x - 3)
        const xp = Math.min(n - 1, x + 3)
        const h = swSnowHeight[idx]
        const slope = swSnowHeight[yp + xp] - swSnowHeight[ym + xm]
        const dep = swSnowDepth[idx]
        const rimBoost = Math.max(0, h - 0.72) * 32
        const sparkle = r() > 0.992 && dep < 0.2 ? 18 : 0
        const grain = (r() - 0.5) * 10

        const baseR = 204 + slope * 68 + (h - 0.62) * 44 + rimBoost + grain + sparkle
        const baseG = 212 + slope * 66 + (h - 0.62) * 40 + rimBoost + grain + sparkle
        const baseB = 224 + slope * 62 + (h - 0.62) * 34 + rimBoost * 0.9 + grain + sparkle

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
})()
sidewalkSnowMap.wrapS = T.ClampToEdgeWrapping
sidewalkSnowMap.wrapT = T.RepeatWrapping
sidewalkSnowMap.anisotropy = 8

const sidewalkSnowNormal = buildNormalFromHeight(swSnowHeight, swSnowSize, swSnowSize, 4.0)
sidewalkSnowNormal.wrapS = T.ClampToEdgeWrapping
sidewalkSnowNormal.wrapT = T.RepeatWrapping

const sidewalkSnowRough = buildGrayTexture(swSnowRough, swSnowSize, swSnowSize)
sidewalkSnowRough.wrapS = T.ClampToEdgeWrapping
sidewalkSnowRough.wrapT = T.RepeatWrapping

export const sidewalkSnowMat = new T.MeshStandardMaterial({
  map: sidewalkSnowMap,
  normalMap: sidewalkSnowNormal,
  normalScale: new T.Vector2(1.15, 1.15),
  roughnessMap: sidewalkSnowRough,
  roughness: 0.96,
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

// Realistic 1024x1024 weathered Lithuanian concrete sidewalk tiles / paving slabs (matches attached curb/sidewalk photos!)
// Features weathered square/rectangular concrete tiles, recessed sandy mortar seams, cracks, damp salted patches,
// patchy frost/grit, boot prints, height-derived normal map, and spatially varying roughness map!
const swSize = 1024
const swHeight = new Float32Array(swSize * swSize)
const swRough = new Float32Array(swSize * swSize)
const swGritNoise = noise(swSize, swSize, rng(279))

export const trinkelesMap = canvas(swSize, swSize, (g) => {
  const r = rng(277)
  // Dark sandy/damp mortar seam base
  g.fillStyle = '#3a3d42'
  g.fillRect(0, 0, swSize, swSize)
  swHeight.fill(0.14)
  swRough.fill(0.92)

  // Staggered weathered precast concrete paving tiles (like Ref Image 1: 64x64 / 64x96 concrete pavers!)
  const tw = 64,
    th = 48
  const rows = Math.ceil(swSize / th)
  const cols = Math.ceil(swSize / tw)
  for (let row = 0; row < rows; row++) {
    const shift = (row % 2) * (tw / 2)
    for (let col = -1; col <= cols; col++) {
      const x = col * tw + shift,
        y = row * th
      const base = 114 + (r() - 0.5) * 32
      const warm = (r() - 0.42) * 12
      const dampTile = r() < 0.24 ? -18 : 0
      const cr = Math.max(62, Math.min(168, base + warm + dampTile))
      const cg = Math.max(62, Math.min(168, base + warm * 0.4 + dampTile))
      const cb = Math.max(64, Math.min(172, base - warm * 0.3 + dampTile + 3))
      g.fillStyle = `rgb(${cr},${cg},${cb})`
      g.fillRect(x + 2.5, y + 2.5, tw - 5, th - 5)
      // Subtle beveled top-left catch edge & bottom-right recess shadow
      g.fillStyle = 'rgba(225,228,232,0.16)'
      g.fillRect(x + 3, y + 3, tw - 6, 2)
      g.fillStyle = 'rgba(20,22,26,0.18)'
      g.fillRect(x + 3, y + th - 4.5, tw - 6, 2)

      // Fill tile height & roughness
      const tileH = 0.64 + (r() - 0.5) * 0.14
      const tileR = dampTile < 0 ? 0.62 + r() * 0.12 : 0.80 + r() * 0.12
      const x0 = Math.max(0, Math.floor(x + 3)),
        x1 = Math.min(swSize, Math.floor(x + tw - 3))
      const y0 = Math.max(0, Math.floor(y + 3)),
        y1 = Math.min(swSize, Math.floor(y + th - 3))
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const idx = yy * swSize + xx
          swHeight[idx] = tileH + (swGritNoise[idx] - 0.5) * 0.14
          swRough[idx] = tileR
        }
      }
      // Occasional cracked sidewalk slab
      if (r() < 0.08) {
        g.strokeStyle = 'rgba(34,36,40,0.68)'
        g.lineWidth = 1.6
        g.beginPath()
        g.moveTo(x + 6 + r() * 14, y + 4)
        g.lineTo(x + tw * 0.5 + (r() - 0.5) * 14, y + th * 0.5 + (r() - 0.5) * 10)
        g.lineTo(x + tw - 8 - r() * 14, y + th - 4)
        g.stroke()
      }
    }
  }

  // Coarse winter sand/grit & salt speckles scattered over concrete pavers
  for (let i = 0; i < 16000; i++) {
    const gx = r() * swSize,
      gy = r() * swSize
    const sand = r() < 0.55
    g.fillStyle = sand ? 'rgba(98,88,74,0.28)' : 'rgba(218,224,232,0.24)'
    g.fillRect(gx, gy, 1.5 + r() * 2.5, 1.5 + r() * 2.5)
  }

  // Uneven damp dark salted/melted slush streaks & thin patchy wind-blown frost (3D snow layer sits on top!)
  for (let i = 0; i < 165; i++) {
    const px = r() * swSize,
      py = r() * swSize,
      rx = 22 + r() * 78,
      ry = 20 + r() * 68
    const mode = r()
    const grad = g.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry))
    if (mode < 0.38) {
      // Damp salted darker wet concrete patch
      grad.addColorStop(0, 'rgba(38,42,48,0.46)')
      grad.addColorStop(1, 'rgba(38,42,48,0)')
      const x0 = Math.max(0, Math.floor(px - rx * 0.7)),
        x1 = Math.min(swSize, Math.floor(px + rx * 0.7))
      const y0 = Math.max(0, Math.floor(py - ry * 0.7)),
        y1 = Math.min(swSize, Math.floor(py + ry * 0.7))
      for (let yy = y0; yy < y1; yy += 2)
        for (let xx = x0; xx < x1; xx += 2) swRough[yy * swSize + xx] = Math.min(swRough[yy * swSize + xx], 0.54)
    } else if (mode < 0.74) {
      // Thin uneven scraped-snow / frost residue in tile seams
      grad.addColorStop(0, 'rgba(216,225,235,0.68)')
      grad.addColorStop(0.6, 'rgba(198,208,220,0.30)')
      grad.addColorStop(1, 'rgba(198,208,220,0)')
    } else {
      // Muddy brown-grey winter boot slush smear
      grad.addColorStop(0, 'rgba(116,108,98,0.44)')
      grad.addColorStop(1, 'rgba(116,108,98,0)')
    }
    g.fillStyle = grad
    g.fillRect(px - rx, py - ry, rx * 2, ry * 2)
  }

  // Trodden dark winter boot footprints scattered irregularly
  for (let i = 0; i < 110; i++) {
    const fx = r() * swSize,
      fy = r() * swSize
    g.fillStyle = '#252a3242'
    g.beginPath()
    g.ellipse(fx, fy, 6, 15, (r() - 0.5) * 0.55, 0, Math.PI * 2)
    g.fill()
  }
})
trinkelesMap.wrapS = trinkelesMap.wrapT = T.RepeatWrapping
trinkelesMap.anisotropy = 8
trinkelesMap.repeat.set(0.28, 0.28)

export const trinkelesNormalMap = buildNormalFromHeight(swHeight, swSize, swSize, 4.2)
trinkelesNormalMap.repeat.set(0.28, 0.28)

export const trinkelesRoughMap = buildGrayTexture(swRough, swSize, swSize)
trinkelesRoughMap.repeat.set(0.28, 0.28)

// Courtyard slushy parking lot asphalt (matte/satin winter asphalt + snow/slush patches + tire marks, NOT mirror-glossy!)
const parkHeight = noise(512, 512, rng(379))
const parkRoughArr = new Float32Array(512 * 512)
parkRoughArr.fill(0.76)
const parkMap = canvas(512, 512, (g) => {
  const r = rng(377)
  g.fillStyle = '#333840'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 14000; i++) {
    const v = 34 + r() * 44
    g.fillStyle = `rgba(${v},${v + 2},${v + 5},0.44)`
    g.fillRect(r() * 512, r() * 512, 1.5 + r() * 3.5, 1.5 + r() * 3.5)
  }
  // Organic snow & dirty salt/slush patches covering ~45% of the winter parking lot!
  for (let i = 0; i < 175; i++) {
    const x = r() * 512,
      y = r() * 512,
      rad = 18 + r() * 56
    const dirty = r() < 0.38
    const gr = g.createRadialGradient(x, y, 2, x, y, rad)
    gr.addColorStop(0, dirty ? 'rgba(116,108,98,0.52)' : 'rgba(202,212,224,0.68)')
    gr.addColorStop(0.65, dirty ? 'rgba(104,96,88,0.22)' : 'rgba(186,198,210,0.32)')
    gr.addColorStop(1, 'rgba(196,208,220,0)')
    g.fillStyle = gr
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    const x0 = Math.max(0, Math.floor(x - rad * 0.65)),
      x1 = Math.min(512, Math.floor(x + rad * 0.65))
    const y0 = Math.max(0, Math.floor(y - rad * 0.65)),
      y1 = Math.min(512, Math.floor(y + rad * 0.65))
    for (let yy = y0; yy < y1; yy += 2)
      for (let xx = x0; xx < x1; xx += 2) parkRoughArr[yy * 512 + xx] = 0.90
  }
  // Faded worn parking bay lines
  g.fillStyle = 'rgba(206,212,218,0.26)'
  for (let y = 32; y < 512; y += 128) g.fillRect(28, y, 456, 4)
  // Damp dark tire ruts & slush puddles (moderate roughness 0.45, realistic not mirror!)
  for (let k = 0; k < 42; k++) {
    const px = r() * 512,
      py = r() * 512,
      rad = 16 + r() * 38
    const gr = g.createRadialGradient(px, py, 2, px, py, rad)
    gr.addColorStop(0, 'rgba(22,26,32,0.52)')
    gr.addColorStop(1, 'rgba(22,26,32,0)')
    g.fillStyle = gr
    g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
    const x0 = Math.max(0, Math.floor(px - rad * 0.5)),
      x1 = Math.min(512, Math.floor(px + rad * 0.5))
    const y0 = Math.max(0, Math.floor(py - rad * 0.5)),
      y1 = Math.min(512, Math.floor(py + rad * 0.5))
    for (let yy = y0; yy < y1; yy += 2)
      for (let xx = x0; xx < x1; xx += 2) parkRoughArr[yy * 512 + xx] = 0.46
  }
})
parkMap.wrapS = parkMap.wrapT = T.RepeatWrapping
parkMap.anisotropy = 8
parkMap.repeat.set(2.0, 3.5)
const parkNormal = buildNormalFromHeight(parkHeight, 512, 512, 3.4)
parkNormal.repeat.set(2.0, 3.5)
const parkRoughTex = buildGrayTexture(parkRoughArr, 512, 512)
parkRoughTex.repeat.set(2.0, 3.5)

export const parkingAsphalt = new T.MeshStandardMaterial({
  map: parkMap,
  normalMap: parkNormal,
  normalScale: new T.Vector2(1.15, 1.15),
  roughnessMap: parkRoughTex,
  roughness: 0.88,
  metalness: 0.02,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -4,
})

// Courtyard walkway slab paving (weathered concrete slabs with snow/grit seams for courtyard sidewalks)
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
  normalScale: new T.Vector2(1.25, 1.25),
  roughnessMap: cyWalkRough,
  roughness: 0.92,
  metalness: 0.0,
})

// Realistic procedural volumetric winter overcast night skybox:
// - Infinite-depth full sky sphere (works identically for main, aerial, mirror & reflection cameras via Early-Z)
// - Two parallax-drifting 3D-perspective-projected winter cloud decks (upper icy veil + lower heavy snow nimbostratus)
// - Authentic Vilnius urban sodium-vapor light pollution illuminating low cloud bellies from below
// - Subtle veiled winter moon atmospheric corona filtering through thin cloud breaks
// - Seamless horizon blend into scene.fog.color + interleaved gradient dithering (zero banding)
export function sky() {
  const uniforms = {
    uTime: { value: 0 },
    uStorm: { value: 0.38 },
    uFogColor: { value: new T.Color(0x233348) },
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

        // 1. Deep cold winter night atmosphere base gradient (linear light space matching FogExp2)
        vec3 zenithCol = vec3(0.0052, 0.0102, 0.0235);
        vec3 midSkyCol = vec3(0.0125, 0.0235, 0.0455);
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

        // 3. Physically attenuated winter moonlight (Beer-Lambert cloud absorption — ZERO circular blob!)
        float moonDot = max(dot(d, uMoonDir), 0.0);
        float opticalDepth = lowCloud * 2.6 + highCloud * 0.75 + uStorm * 0.55;
        float trans = exp(-opticalDepth);
        // Wide gentle silver-blue sky scattering + delicate silver-lining ONLY along thin cloud rims
        float wideScatter = pow(moonDot, 4.5) * 0.022 * (0.35 + 0.65 * trans);
        float rimScatter = pow(moonDot, 14.0) * 0.052 * smoothstep(0.08, 0.58, 1.0 - lowCloud) * (0.4 + 0.6 * cloudSlope);
        float moonCore = smoothstep(0.9945, 0.9994, moonDot) * 0.18 * trans;
        vec3 moonCol = vec3(0.58, 0.74, 0.96);

        // 4. Authentic Vilnius winter city skyglow reflected off snowpack onto low overcast cloud bellies
        float azim = atan(d.x, -d.z);
        float cityBias = 0.72 + 0.28 * cos(azim + 0.35) + 0.14 * sin(azim * 2.0 - 0.65);
        float lowBelt = exp(-elev * 3.1) * smoothstep(-0.02, 0.08, d.y);
        // Muted warm dusty amber-grey city bounce on heavy snow-cloud undersides
        vec3 urbanBounce = vec3(0.058, 0.037, 0.025) * cityBias * (0.34 + 0.66 * lowBelt) * (0.88 + 0.28 * uStorm);
        vec3 cloudDarkBelly = vec3(0.0085, 0.0135, 0.0245) + urbanBounce * 0.85;
        vec3 cloudLitEdge = vec3(0.026, 0.040, 0.064) + urbanBounce * 0.38 + moonCol * (rimScatter * 1.15);

        // Composite high wispy cloud layer
        vec3 highCol = vec3(0.022, 0.035, 0.058) + moonCol * (pow(moonDot, 6.0) * 0.032) + urbanBounce * 0.22;
        vec3 col = mix(baseSky, highCol, highCloud * 0.56 * smoothstep(0.02, 0.28, elev));
        col += moonCol * (wideScatter + moonCore);

        // Composite lower volumetric snow clouds (billowy texture, warm-grey undersides, moonlit silver rims)
        float bellyMask = smoothstep(0.18, 0.84, lowCloud);
        vec3 lowCol = mix(cloudLitEdge, cloudDarkBelly, bellyMask);
        // Subtle inner billow micro-contrast so overhead clouds read as natural layered snow clouds
        lowCol *= 0.86 + 0.26 * (1.0 - bellyMask * 0.55) * cloudSlope;
        float cloudVis = lowCloud * smoothstep(0.015, 0.16, elev);
        col = mix(col, lowCol, cloudVis * (0.86 + 0.10 * uStorm));

        // 5. Soft misty city-horizon snowglow & 100% seamless blend into FogExp2 at elev -> 0
        vec3 horizonGlow = uFogColor + vec3(0.020, 0.013, 0.008) * cityBias * (0.72 + 0.28 * uStorm);
        float mistBand = exp(-elev * (7.2 + uStorm * 3.0));
        col = mix(col, horizonGlow, clamp(mistBand, 0.0, 1.0));
        // Lock horizon seam (y = 0) cleanly to uFogColor so distant fogged buildings dissolve invisibly
        col = mix(col, uFogColor, exp(-elev * 22.0) * 0.86);

        // Smooth sub-horizon fill for elevated/aerial camera angles & reflections
        if (d.y < 0.0) {
          col = mix(uFogColor, uFogColor * 0.48, smoothstep(0.0, -0.32, d.y));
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
