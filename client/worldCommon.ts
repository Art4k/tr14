import { exp, materialOpacity, positionView, uniform } from 'three/tsl'
import * as T from 'three/webgpu'
import { V, canvas, fade, rng } from './art.ts'
import { wheelway } from './baltWinter.ts'
import { road } from './road.ts'
import { air } from './haze.ts'
import { flat, weatheredConcreteMat } from './nature.ts'
import { elevation, grade } from '../shared/route.ts'
import type { DistrictLights, LightSpot } from './districtLights.ts'
import type { WorldAssets } from './worldAssets.ts'

export type { LightSpot }

export interface WorldHost {
  readonly scene: T.Scene
  readonly assets: WorldAssets
  readonly sky: T.Object3D
  readonly illumination: DistrictLights
  readonly lamps: T.Light[]
}

const glowMap = fade()
export const haloDensity = uniform(0.0185)
// All streamed lamps use the same graph with their own opacity uniform.
// Additive billboards fade to zero as optical depth increases.
const haloOpacity = materialOpacity.mul(exp(positionView.z.mul(haloDensity).pow2().mul(-0.48)))
export function glow(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  color: number,
  intensity: number,
) {
  const mat = new T.SpriteNodeMaterial({
    map: glowMap,
    color,
    transparent: true,
    opacity: intensity,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  mat.opacityNode = haloOpacity
  const s = new T.Sprite(mat)
  s.userData.halo = intensity
  s.position.set(x, y, z)
  s.scale.setScalar(r)
  parent.add(s)
  return s
}

export const signalDisc = new T.CylinderGeometry(0.5, 0.5, 1, 20).rotateX(Math.PI / 2)
export const signalHood = new T.CylinderGeometry(
  0.5,
  0.5,
  1,
  20,
  1,
  true,
  -Math.PI / 2,
  Math.PI,
).rotateX(-Math.PI / 2)
export const visor = new T.MeshStandardMaterial({ roughness: 0.72, side: T.DoubleSide })
export const cube = new T.BoxGeometry()
export const cylinder = new T.CylinderGeometry(0.76, 1, 1, 6)
export const electric = new T.MeshBasicMaterial()
export const asphalt = road(wheelway)

// Authentic 1980s–1990s European & Post-Soviet car models with period factory paint palettes!
export const carNames = [
  'CarAudi80',
  'CarBMWE32',
  'CarMercW124',
  'CarLada2106',
  'CarLadaNiva',
  'CarAudi100',
]
export const carPalettes: Record<string, number[]> = {
  CarAudi80: [0x9e2228, 0xd4d6d2, 0xa4abb3, 0x464d54, 0x2b4b3a],
  CarBMWE32: [0x667f92, 0x2c333e, 0xa6aeb6, 0x662530, 0x284740],
  CarMercW124: [0x2e4a72, 0x9e9c92, 0x444b54, 0x2a303a, 0x6c2830],
  CarLada2106: [0x24529a, 0xa6926c, 0x82242a, 0x56664c, 0xcac6ba],
  CarLadaNiva: [0x6f824e, 0x34553f, 0xcbc7ba, 0x76292d, 0x3e5872],
  CarAudi100: [0xa62028, 0xa8afb7, 0x2a4060, 0x48505a, 0x948870],
}

export function frostGlass() {
  const map = canvas(256, 512, (g) => {
    const r = rng(435)
    const gradient = g.createLinearGradient(0, 0, 0, 512)
    gradient.addColorStop(0, '#c7dee5bb')
    gradient.addColorStop(0.15, '#9bafb82a')
    gradient.addColorStop(0.6, '#89a4ae38')
    gradient.addColorStop(1, '#d7e5e8b3')
    g.fillStyle = gradient
    g.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 14000; i++) {
      const x = r() * 256,
        y = r() * 512
      if (Math.min(x, 256 - x, y, 512 - y) < r() ** 3 * 44) {
        g.fillStyle = '#eef6f77a'
        g.fillRect(x, y, 1 + r() * 3, 1 + r() * 5)
      }
    }
    for (let i = 0; i < 190; i++) {
      g.fillStyle = '#b9ccdb20'
      g.fillRect(r() * 256, r() * 512, 1 + r(), r() * 146)
    }
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#e3dbb99b'
      g.fillRect(0, 229 + i * 13, 256, 6)
    }
  })
  return new T.MeshStandardMaterial({
    name: 'StopGlass',
    map,
    roughness: 0.29,
    metalness: 0.18,
    opacity: 0.64,
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    envMapIntensity: 1.55,
  })
}

export class Batch {
  group = new T.Group()
  // Architectural groups are rigid. Pavement and wires follow the longitudinal grade.
  foundation?: number
  batches = new Map<
    string,
    {
      geo: T.BufferGeometry
      mat: T.Material
      matrix: T.Matrix4[]
      tint: T.Color[]
      castsShadow: boolean
    }
  >()
  add(
    g: T.BufferGeometry,
    m: T.Material,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = 0,
    q?: T.Quaternion,
    castsShadow = false,
  ) {
    const k = g.uuid + ':' + m.uuid + ':' + (castsShadow ? '1' : '0')
    if (!this.batches.has(k)) this.batches.set(k, { geo: g, mat: m, matrix: [], tint: [], castsShadow })
    const b = this.batches.get(k)!
    const matrix = new T.Matrix4().compose(
      new V(x, y + (this.foundation ?? elevation(-z)), z),
      q ?? new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), a),
      new V(w, h, d),
    )
    if (this.foundation === undefined && !q && (g === flat || h < 0.24 || (g === cube && d > 1.5))) {
      const m = matrix.elements,
        slope = grade(-z)
      for (const k of [0, 4, 8]) m[k + 1] -= m[k + 2] * slope
    }
    b.matrix.push(matrix)
    b.tint.push(new T.Color(c))
  }
  asset(
    assets: WorldAssets,
    key: string,
    x: number,
    y: number,
    z: number,
    yaw = 0,
    sx = 1,
    sy = 1,
    sz = 1,
    tint = 0xffffff,
    roll = 0,
    slope?: T.Quaternion,
  ) {
    const parts = assets[key]
    if (!parts) return
    let tilt =
      this.foundation === undefined && /^(Car|Curb|Snowbank)/.test(key)
        ? new T.Quaternion()
            .setFromAxisAngle(new V(1, 0, 0), Math.atan(grade(-z)))
            .multiply(new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw))
        : roll
          ? new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw)
          : undefined
    if (slope) tilt = slope
    if (roll && tilt) {
      tilt = tilt.clone().multiply(new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), roll))
    }
    for (const part of parts) {
      this.add(
        part.geo,
        part.mat,
        part.tintable ? tint : 0xffffff,
        x,
        y,
        z,
        sx,
        sy,
        sz,
        yaw,
        tilt,
        part.castsShadow,
      )
    }
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = 0,
    m: T.Material = weatheredConcreteMat,
  ) {
    this.add(
      cube,
      m,
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      a,
      undefined,
      (m instanceof T.MeshStandardMaterial || m instanceof T.MeshStandardNodeMaterial) &&
        !m.transparent &&
        h > 0.25,
    )
  }
  rod(c: number, a: T.Vector3, b: T.Vector3, r: number) {
    // Match both ends of each span even where the grade changes.
    if (this.foundation === undefined) {
      a = a.clone()
      b = b.clone()
      a.y += elevation(-a.z)
      b.y += elevation(-b.z)
    }
    const p = a.clone().lerp(b, 0.5)
    if (this.foundation === undefined) p.y -= elevation(-p.z)
    this.add(
      cylinder,
      weatheredConcreteMat,
      c,
      p.x,
      p.y,
      p.z,
      r,
      a.distanceTo(b),
      r,
      0,
      new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize()),
    )
  }
  finish() {
    for (const { geo, mat, matrix, tint, castsShadow } of this.batches.values()) {
      const mesh = new T.InstancedMesh(geo, mat, matrix.length)
      matrix.forEach((v, i) => {
        mesh.setMatrixAt(i, v)
        mesh.setColorAt(i, tint[i])
      })
      mesh.receiveShadow = mat.name !== 'TwigsMat'
      mesh.castShadow = castsShadow
      if (mat === air) mesh.frustumCulled = false
      mesh.computeBoundingSphere()
      this.group.add(mesh)
    }
    return this.group
  }
}
