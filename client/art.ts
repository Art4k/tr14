import * as T from 'three'
export const V = T.Vector3
export function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function sign(txt: string, bg: string, ink = '#151515', ratio = 4) {
  return canvas(512, Math.round(512 / ratio), (g) => {
    const h = g.canvas.height
    g.fillStyle = bg
    g.fillRect(0, 0, 512, h)
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold ' + h * 0.88 + 'px sans-serif'
    g.fillText(txt, 256, h * 0.543, 489)
  })
}
// Some sign faces reuse a canvas. Free it with the last mounted sign.
const faces = new WeakMap<T.Texture, number>()
export function plane(
  parent: T.Object3D,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  angle = 0,
  emit = 0,
) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({
      map,
      transparent: true,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: emit,
      roughness: 0.5,
    }),
  )
  faces.set(map, (faces.get(map) ?? 0) + 1)
  m.material.addEventListener('dispose', () => {
    const count = (faces.get(map) ?? 1) - 1
    faces.set(map, count)
    if (!count) map.dispose()
  })
  m.position.set(x, y, z)
  m.rotation.y = angle
  parent.add(m)
  return m
}
export function fade() {
  const n = 256
  return canvas(n, n, (g) => {
    const img = g.createImageData(n, n)
    const r = rng(404)
    const half = (n - 1) * 0.5
    for (let y = 0; y < n; y++) {
      const dy = (y - half) / half
      for (let x = 0; x < n; x++) {
        const dx = (x - half) / half
        const dist = Math.hypot(dx, dy)
        // Smooth continuous Mie-scattering atmospheric falloff (zero concentric gradient rings!)
        const edge = Math.max(0, 1 - T.MathUtils.smoothstep(dist, 0.72, 0.99))
        const core = Math.exp(-dist * dist * 16.5) * 0.62
        const haze = Math.pow(Math.max(0, 1 - dist), 3.1) * 0.38
        const alpha = Math.max(0, Math.min(1, (core + haze) * edge))
        const a8 = Math.max(0, Math.min(255, Math.round(alpha * 255 + (r() - 0.5) * 0.9)))
        img.data.set([255, 255, 255, a8], (y * n + x) * 4)
      }
    }
    g.putImageData(img, 0, 0)
  })
}
export function beam(o: T.Object3D, a: T.Vector3, b: T.Vector3) {
  o.position.lerpVectors(a, b, 0.5)
  o.scale.y = a.distanceTo(b)
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize())
}
export function grit(type: string) {
  const random = rng(type.charCodeAt(0) * 333),
    w = 512
  const mask = canvas(w, w, (g) => {
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, w)
    if (type !== 'metal') {
      for (let i = 0; i < 235; i++) {
        const x = random() * w,
          y = random() * w,
          r = 2 + random() * 37
        const patch = g.createRadialGradient(x, y, 0, x, y, r)
        patch.addColorStop(0, type === 'glass' ? '#61513a51' : '#5d403121')
        patch.addColorStop(1, '#61513a00')
        g.fillStyle = patch
        g.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
    }
    for (let i = 0; i < 740; i++) {
      const x = random() * w,
        y = random() * w,
        len = random() * 115
      const grad = g.createLinearGradient(x, y, x, y + len)
      grad.addColorStop(0, type === 'metal' ? '#49352912' : '#52331839')
      grad.addColorStop(1, '#afa28f00')
      g.fillStyle = grad
      g.fillRect(x, y, random() * (type === 'glass' ? 5 : 3), len)
    }
    for (let i = 0; i < 19500; i++) {
      g.fillStyle = random() > 0.75 ? '#251f1938' : '#55331a19'
      g.fillRect(random() * w, random() * w, random() * 1.7, random() * 1.7)
    }
  })
  const data = new Uint8Array(w * w * 4),
    n = new Uint8Array(data.length)
  const pix = mask.image.getContext('2d')!.getImageData(0, 0, w, w).data
  for (let i = 0; i < data.length; i += 4) {
    const d = 255 - pix[i + 2]
    data.set([255, Math.min(255, 176 + random() * 52 + d * 0.73), 255 - d, 255], i)
    n.set([119 + random() * 18, 119 + random() * 18, 255, 255], i)
  }
  const orm = new T.DataTexture(data, w, w),
    normal = new T.DataTexture(n, w, w)
  for (const t of [orm, normal, mask]) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.flipY = false
    t.generateMipmaps = true
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.needsUpdate = true
  }
  return { map: mask, roughnessMap: orm, normalMap: normal }
}
