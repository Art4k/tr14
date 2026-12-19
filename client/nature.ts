import * as T from 'three'
import { canvas, fade, rng } from './art.ts'
import { noise } from './road.ts'
// Snow, sky, vegetation and the soft light and shade on the ground.

// Wind-packed snow about ten metres across, lit from one side by its own relief.
const relief = (() => {
  const n = 512,
    field = noise(n, n, rng(88))
  return canvas(n, n, (g) => {
    const img = g.createImageData(n, n),
      r = rng(89)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const at = (dx: number, dy: number) => field[((y + dy + n) % n) * n + ((x + dx + n) % n)]
        const slope = at(3, 2) - at(-3, -2),
          v = slope * 150 + (at(0, 0) - 0.5) * 46 + (r() - 0.5) * 9
        img.data.set([173 + v, 183 + v * 0.95, 194 + v * 0.82, 255], (y * n + x) * 4)
      }
    g.putImageData(img, 0, 0)
  })
})()
relief.wrapS = relief.wrapT = T.RepeatWrapping
relief.repeat.set(66, 310)
export const snowfield = new T.MeshLambertMaterial({
  map: relief,
  // Always behind the road, which lies only millimetres higher.
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 16,
})
// A second, much wider sample breaks up the repeat.
snowfield.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
    vec3 near = texture2D(map,vMapUv).rgb, wide = texture2D(map,vMapUv*.117+.31).rgb;
    diffuseColor.rgb *= near*mix(vec3(1.),wide/.46,.62);
  `,
  )
}
const path = relief.clone()
path.repeat.set(1.4, 0.6)
export const trodden = new T.MeshLambertMaterial({ map: path })

// Cloud lit from below by the city. The lowest band equals the fog, so the horizon has no seam.
export function sky() {
  const w = 1024,
    h = 256
  const field = noise(w, h, rng(51))
  const map = canvas(w, h, (g) => {
    const img = g.createImageData(w, h),
      r = rng(52)
    for (let y = 0; y < h; y++) {
      const up = 1 - y / h,
        rise = T.MathUtils.smoothstep(up, 0.05, 0.75),
        // Perspective packs the cloud closer toward the horizon.
        row = Math.floor(h * 0.9 * Math.sqrt(up)) % h
      const haze = Math.exp(-(((up - 0.16) / 0.13) ** 2)) * T.MathUtils.smoothstep(up, 0.03, 0.12)
      for (let x = 0; x < w; x++) {
        const cloud = (field[row * w + x] - 0.5) * T.MathUtils.smoothstep(up, 0.05, 0.3)
        const side = 0.65 + 0.35 * Math.cos((x / w) * Math.PI * 2)
        const d = r() - 0.5
        img.data.set(
          [
            37 - 17 * rise + cloud * 62 + haze * 15 * side + d,
            54 - 22 * rise + cloud * 56 + haze * 5 * side + d,
            75 - 26 * rise + cloud * 54 - haze * 2 + d,
            255,
          ],
          (y * w + x) * 4,
        )
      }
    }
    g.putImageData(img, 0, 0)
  })
  map.wrapS = T.RepeatWrapping
  const mesh = new T.Mesh(
    new T.SphereGeometry(214, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new T.MeshBasicMaterial({ map, side: T.BackSide, depthWrite: false, fog: false }),
  )
  // Last among opaques, so only the pixels left over are filled.
  mesh.renderOrder = 3
  return mesh
}

// Soft contact shade: one dark quad per object, faded toward its edge.
export const flat = new T.PlaneGeometry().rotateX(-Math.PI / 2)
export const shade = new T.MeshBasicMaterial({
  color: 0x04060b,
  transparent: true,
  opacity: 0.86,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -8,
  map: canvas(128, 128, (g) => {
    const img = g.createImageData(128, 128)
    const edge = (v: number) => T.MathUtils.smoothstep(Math.min(v, 127 - v) / 127, 0, 0.27)
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++)
        img.data.set([255, 255, 255, 255 * edge(x) * edge(y)], (y * 128 + x) * 4)
    g.putImageData(img, 0, 0)
  }),
})
// Light on the ground. Street lamps past the four real ones appear as the real ones fade out.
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
        '#include <project_vertex>\n away = -mvPosition.z;',
      )
    shader.fragmentShader =
      'varying float away;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.a *= exp(-pow(away*.0135,2.))${far ? '*smoothstep(30.,62.,away)' : ''};`,
      )
  }
  mat.customProgramCacheKey = () => 'pool' + far
  return mat
}
export const pool = light(true)
export const spill = light(false)

// Twigs with snow lying along their upper side.
export const crown = new T.PlaneGeometry()
export const twigs = new T.MeshLambertMaterial({
  side: T.DoubleSide,
  alphaTest: 0.3,
  map: canvas(1024, 1024, (g) => {
    const r = rng(14)
    g.scale(2, 2)
    g.lineCap = 'round'
    function limb(x: number, y: number, a: number, length: number, depth: number) {
      const dx = Math.cos(a) * length,
        dy = Math.sin(a) * length,
        w = 0.75 + depth * 0.5
      const stroke = (color: string, width: number, up: number) => {
        g.lineWidth = width
        g.strokeStyle = color
        g.beginPath()
        g.moveTo(x, y - up)
        g.lineTo(x + dx, y + dy - up)
        g.stroke()
      }
      stroke(depth > 2 ? '#2f2a2b' : '#4b4543', w, 0)
      if (Math.abs(Math.cos(a)) > 0.35 && r() < 0.8) stroke('#cfd8e0', 0.5 + depth * 0.2, w * 0.5)
      if (depth < 1) return
      for (const d of [-1, 1])
        limb(x + dx, y + dy, a + d * (0.18 + r() * 0.62), length * (0.55 + r() * 0.28), depth - 1)
    }
    for (let i = 0; i < 32; i++)
      limb(256, 415 - i * 8, -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.32 + r() * 0.95), 39 + r() * 33, 6)
  }),
})
// A spruce of unit height: whorls of drooping sprays, snow on top and dark needles below.
export const needles = new T.MeshLambertMaterial({
  side: T.DoubleSide,
  alphaTest: 0.42,
  map: canvas(1024, 256, (g) => {
    const r = rng(63)
    g.fillStyle = '#141d1a'
    g.fillRect(0, 0, 1024, 96)
    for (let i = 0; i < 190; i++) {
      // Each spray hangs from the stem, with needles combed toward its tip.
      const x = (i * 431) % 1024,
        length = 120 + r() * 132,
        lean = (r() - 0.5) * 50,
        snowy = r() < 0.72
      for (let k = 0; k < 46; k++) {
        const t = k / 46,
          px = x + lean * t,
          py = length * t,
          reach = 19 * (1 - t * 0.72)
        for (const d of [-1, 1]) {
          g.strokeStyle =
            snowy && r() < 0.42
              ? r() < 0.5
                ? '#c4d0d8'
                : '#93a3ab'
              : r() < 0.5
                ? '#1d2d26'
                : '#2b3f34'
          g.lineWidth = 1.6 + r() * 1.5
          for (const wrap of [-1024, 0, 1024]) {
            g.beginPath()
            g.moveTo(px + wrap, py - 4)
            g.lineTo(px + wrap + d * reach * (0.6 + r() * 0.5), py + 7 + r() * 7)
            g.stroke()
          }
        }
      }
    }
  }),
})
needles.map!.wrapS = T.RepeatWrapping
export const spruce = (() => {
  const at: number[] = [],
    uv: number[] = [],
    inds: number[] = [],
    r = rng(63)
  const tiers = 13,
    n = 12
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers,
      low = 0.09 + k * 0.83,
      reach = 0.235 * (1 - k) ** 0.9 + 0.02,
      first = at.length / 3,
      turn = r()
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2,
        sway = 1 + 0.13 * Math.sin(a * 3 + t * 2)
      // Out and down, with a slight lift at the tip.
      for (const [out, up, v] of [
        [0.04, 0.12, 1],
        [0.6, 0.035, 0.45],
        [1, 0, 0],
      ]) {
        at.push(Math.cos(a) * reach * out * sway, low + up, Math.sin(a) * reach * out * sway)
        uv.push(turn + (i / n) * Math.max(0.35, 1 - k), v)
      }
      const p = first + i * 3
      if (i) for (const m of [0, 1]) inds.push(p + m - 3, p + m, p + m - 2, p + m - 2, p + m, p + m + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(inds)
  g.computeVertexNormals()
  return g
})()
