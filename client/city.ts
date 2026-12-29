import { illuminate, facadeRoom } from './windowLight.ts'
import { DistrictLights, parkedLights, type LightSpot } from './districtLights.ts'
export type { LightSpot } from './districtLights.ts'
import { exp, materialOpacity, positionView, smoothstep, texture, uniform } from 'three/tsl'
import { mail } from '../shared/expedition.ts'
import { screenPrint } from './edition.ts'
import { collection } from './post.ts'
import * as T from 'three/webgpu'
import { V, canvas, plane, sign, rng, fade } from './art.ts'
import { road, roadSnowProfile } from './road.ts'
import { station, shutter } from './stops.ts'
import { workshopGlass, depotSign } from './transit.ts'
import { air, veil, airTime, airWind } from './haze.ts'
import { riverSurface, current, spacing } from './neris.ts'
import {
  courtyardWalkMat,
  flat,
  parkingAsphalt,
  pool,
  shade,
  sidewalkSnowMat,
  sky,
  snowfield,
  snowVergeMat,
  spill,
  trinkelesMap,
  trinkelesNormalMap,
  trinkelesRoughMap,
  trodden,
  weatheredConcreteMat,
} from './nature.ts'
import { line, heading, site, sites, wireY, world, elevation, grade } from '../shared/route.ts'
import { crossing, curb, district, obstacles, river, type Box } from '../shared/obstacles.ts'
import { column, cottage, tower, town, type Prop } from './buildings.ts'
import type { WorldAssets } from './worldAssets.ts'

const glowMap = fade()
export const haloDensity = uniform(0.0185)
// All streamed lamps use the same graph with their own opacity uniform.
// Additive billboards fade to zero as optical depth increases.
const core = smoothstep(0.47, 0.97, texture(glowMap).a).mul(0.68)
const haloOpacity = materialOpacity
  .mul(screenPrint.select(core, 1))
  .mul(exp(positionView.z.mul(haloDensity).pow2().mul(-0.48)))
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

const signalDisc = new T.CylinderGeometry(0.5, 0.5, 1, 20).rotateX(Math.PI / 2)
const signalHood = new T.CylinderGeometry(0.5, 0.5, 1, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(
  -Math.PI / 2,
)
const visor = new T.MeshStandardMaterial({ roughness: 0.72, side: T.DoubleSide })
const cube = new T.BoxGeometry(),
  cylinder = new T.CylinderGeometry(0.76, 1, 1, 6)
const concrete = weatheredConcreteMat,
  electric = new T.MeshBasicMaterial(),
  asphalt = road()
const white = 0xbec8d0,
  iron = 0x323438

// Authentic 1980s–1990s European & Post-Soviet car models with period factory paint palettes!
const carNames = ['CarAudi80', 'CarBMWE32', 'CarMercW124', 'CarLada2106', 'CarLadaNiva', 'CarAudi100']
const carPalettes: Record<string, number[]> = {
  CarAudi80: [0x9e2228, 0xd4d6d2, 0xa4abb3, 0x464d54, 0x2b4b3a],
  CarBMWE32: [0x667f92, 0x2c333e, 0xa6aeb6, 0x662530, 0x284740],
  CarMercW124: [0x2e4a72, 0x9e9c92, 0x444b54, 0x2a303a, 0x6c2830],
  CarLada2106: [0x24529a, 0xa6926c, 0x82242a, 0x56664c, 0xcac6ba],
  CarLadaNiva: [0x6f824e, 0x34553f, 0xcbc7ba, 0x76292d, 0x3e5872],
  CarAudi100: [0xa62028, 0xa8afb7, 0x2a4060, 0x48505a, 0x948870],
}
// Muted weathered Lazdynai/Šeškinė Soviet concrete panel tones
const panelConcreteTints = [0xd2cec6, 0xc4c0b8, 0xb8b5ae, 0xcac4b8, 0xbec2c2]
const curbTints = [0xf2f0ec, 0xe4e2dc, 0xd8d5ce, 0xebe6dd, 0xcac8c4]
const curbVariants = [
  'CurbIntactA',
  'CurbIntactA',
  'CurbIntactB',
  'CurbIntactB',
  'CurbWorn',
  'CurbWorn',
  'CurbChipped',
  'CurbBroken',
  'CurbSunken',
]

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
    m: T.Material = concrete,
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
      concrete,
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

// Sagging overhead winter utility/power cable between two 3D points.
function saggingCable(B: Batch, a: T.Vector3, b: T.Vector3, sag = 0.55) {
  const segs = 4
  let prev = a
  for (let i = 1; i <= segs; i++) {
    const t = i / segs
    const cur = a.clone().lerp(b, t)
    cur.y -= 4 * sag * t * (1 - t)
    B.rod(0x1b1d22, prev, cur, 0.016)
    prev = cur
  }
}

// Only the street-facing, lower floors need direct spill lights. Other
// elevations retain the same emissive glass, reflections and screen GI.
function residentialLights(spots: LightSpot[], o: Box, yaw: number) {
  const panel = o.style === 'panel'
  const wood = o.style === 'wood'
  const sign = panel ? -1 : -o.side
  const face = panel ? 0 : 2 + sign
  const bays = wood ? 4 : 8
  const span = (o.d - (panel ? 1.4 : 0)) / bays
  const frame = { x: o.x, z: o.z, yaw }
  for (let column = 0; column < bays; column++) {
    // The panel model's two stairwells have a separate hall fixture.
    if (panel && (column === 1 || column === 6)) continue
    const z = (column - (bays - 1) / 2) * span * (panel ? 1 : -sign)
    if (wood && z < -o.d / 4) continue
    for (let floor = 0; floor < (wood ? 1 : 4); floor++) {
      const y = panel
        ? 2.44 + floor * 2.82
        : wood
          ? 0.5 + o.h * 0.53
          : o.h - ((floor + 0.5) * (o.h - 3.4)) / 4
      const balcony = panel && floor > 0 && [0, 3, 4, 7].includes(column)
      spots.push({
        ...world(frame, sign * (o.w / 2 + (balcony ? 1.31 : 0.34)), z),
        y,
        yaw: yaw - (sign * Math.PI) / 2,
        room: facadeRoom(o, column, floor, face),
        kind: 'room',
        intensity: balcony ? 4.5 : 7.5,
        color: 0xffffff,
        priority: -1,
        distance: 7,
      })
    }
  }
}

// Place a detailed 5-story or 9-story Soviet concrete panel block from Blender + courtyard dressing.
function panelBuilding(
  B: Batch,
  fine: Batch,
  assets: WorldAssets,
  o: Box,
  r: () => number,
  lightSpots: LightSpot[],
) {
  const distFromRoad = Math.abs(o.x - line(-o.z))
  const is9 = o.h >= 20
  // Use ultra-lean Panel9Far LOD for deep background skyline rows (saves >120K triangles with zero visual loss!)
  const variant =
    distFromRoad > 40
      ? 'Panel9Far'
      : is9
        ? o.roll < 0.5
          ? 'Panel9A'
          : 'Panel9B'
        : o.roll < 0.5
          ? 'Panel5A'
          : 'Panel5B'
  // Blender model front faces -X; rotate PI on left (-X) side of road so entrances face the street!
  const faceYaw = o.yaw + (o.side < 0 ? Math.PI : 0)
  const tint = panelConcreteTints[Math.floor(o.roll * 19) % panelConcreteTints.length]
  B.asset(assets, variant, o.x, 0, o.z, faceYaw, 1, 1, 1, tint)

  // Background skyline rows don't need close-up courtyard furniture or entrance point lights.
  if (distFromRoad > 40) return
  residentialLights(lightSpots, o, faceYaw)

  const len = is9 ? 30 : 28
  const hw = is9 ? 6.3 : 6.1
  const frame = { x: o.x, z: o.z, yaw: faceYaw }
  const prop = props(fine, o.x, o.z, faceYaw)

  // Continuous raised concrete-slab courtyard sidewalk running along the ENTIRE front of the panel block!
  prop(0x6c7178, -hw - 1.5, -0.02, 0, 2.7, 0.22, len + 2.4)
  prop(0xd2dae2, -hw - 1.5, 0.095, 0, 2.58, 0.015, len + 2.2, courtyardWalkMat)
  // Low concrete walkway curb separating courtyard sidewalk from snow hills & parking lot
  prop(0x8a8f96, -hw - 2.84, 0.06, 0, 0.16, 0.14, len + 2.4)

  // Compacted snowy footpaths, warm entrance lamps, deluxe benches, bins & snow-covered hedges at both entrances
  for (const dz of [-len * 0.25, len * 0.25]) {
    // Trodden snowy footpath stepping off the courtyard walkway toward the parking lot / main street
    prop(0xd8e0e8, -hw - 3.6, 0.036, dz, 1.8, 0.03, 2.0, trodden)

    // Wall-mounted warm sodium entrance lamp right above the snow-laden stogelis canopy
    const lampPt = world(frame, -hw - 0.85, dz - 0.78)
    glow(fine.group, lampPt.x, 3.16, lampPt.z, 2.4, 0xff9838, 0.4)
    // Restrained warm ground pool under canopy & steps (avoids blowing out snow above bloom threshold 0.85)
    const poolPt = world(frame, -hw - 1.4, dz)
    fine.add(flat, spill, 0x8c4f1d, poolPt.x, 0.106, poolPt.z, 7.2, 1, 7.2)
    lightSpots.push({
      kind: 'sconce',
      yaw: faceYaw + Math.PI / 2,
      x: lampPt.x,
      y: 3.15,
      z: lampPt.z,
      color: 0xffb35c,
      intensity: 18,
      distance: 14,
      priority: 1,
    })

    // High-detail cast-iron & wood courtyard bench + trash bin + snow-blanketed hedges beside each entrance
    const benchPt = world(frame, -hw - 2.15, dz + 2.65)
    fine.asset(assets, 'CourtyardBenchDeluxe', benchPt.x, 0.09, benchPt.z, faceYaw)
    const binPt = world(frame, -hw - 1.95, dz - 2.3)
    fine.asset(assets, 'TrashBin', binPt.x, 0.09, binPt.z, faceYaw)
    const hedgePt = world(frame, -hw - 3.55, dz + (dz > 0 ? 4.8 : -4.8))
    fine.asset(assets, 'SnowHedge', hedgePt.x, 0, hedgePt.z, faceYaw)
  }

  // Sculpted 3D snowdrifts piled at building gable corners + natural evergreen grove behind rear corners
  for (const sy of [-1, 1]) {
    const cornerPt = world(frame, -hw - 1.1, sy * (len * 0.5 + 0.6))
    fine.asset(assets, 'SnowbankCorner', cornerPt.x, 0, cornerPt.z, faceYaw + sy * 0.4, 1.0, 0.9, 1.0)
    const grovePt = world(frame, hw + 3.8, sy * (len * 0.44))
    const groveKey = (['SpruceA', 'FirA', 'SpruceB', 'FirB'] as const)[
      Math.floor(Math.abs(o.z * 0.27 + (sy > 0 ? 1 : 3))) % 4
    ]
    const gs = 0.9 + (Math.abs(o.x * 0.13 + o.z * 0.07) % 1) * 0.18
    fine.asset(assets, groveKey, grovePt.x, 0, grovePt.z, o.roll * Math.PI * 2 + sy * 1.1, gs, gs, gs)
  }

  // Reserve the stop footprint even when the adjacent panel block is in
  // another chunk. Its decorative bollards used to emerge inside the relay.
  const padCentre = world(frame, -hw - 7.1, 0)
  const overlaps = sites.some(
    (st, i) =>
      Math.abs(padCentre.z + st.s) < 21 &&
      [0, 1].some((branch) => {
        const location = site(i, branch)
        return Math.abs(padCentre.x - location.x) < 9
      }),
  )
  if (overlaps) return

  // Dedicated courtyard parking lot (slushy asphalt, concrete curbs, wheel stops, bollards, connecting walkway & courtyard lamp!)
  if (o.z < -18 && distFromRoad < 36) {
    // Aligned with bayX = 16.2..17.2 m (for building at 29.8 m, hw = 6.2 -> padX = -hw - 7.1 puts pad at 16.5 m!)
    const padX = -hw - 7.1
    // Matte winter slushy parking lot asphalt pad
    prop(0xffffff, padX, 0.024, 0, 8.2, 0.03, 27.6, parkingAsphalt)
    // Raised concrete curbs along the building-side & ends of the courtyard parking pad
    prop(0x82878e, padX + 4.15, 0.09, 0, 0.22, 0.18, 27.8)
    for (const endZ of [-13.9, 13.9]) {
      prop(0x82878e, padX, 0.09, endZ, 8.4, 0.18, 0.22)
      const sbPt = world(frame, padX, endZ + Math.sign(endZ) * 1.05)
      fine.asset(assets, 'SnowbankLong', sbPt.x, -0.02, sbPt.z, faceYaw + Math.PI / 2, 0.92, 1.0, 1.25)
    }
    // Precast concrete wheel-stop bumpers along the parking bays
    for (const wz of [-10.5, -5.8, -1.2, 3.4, 8.2]) {
      const wsPt = world(frame, padX + 2.65, wz)
      fine.asset(assets, 'CourtyardWheelStop', wsPt.x, 0.03, wsPt.z, faceYaw)
    }
    // Concrete sidewalk bollards separating the courtyard parking bay from the snow-hill park & main sidewalk
    for (let k = -3; k <= 3; k++) {
      const bolPt = world(frame, padX - 4.25, k * 3.85)
      fine.asset(assets, 'ConcreteBollard', bolPt.x, 0, bolPt.z, faceYaw)
    }
    // Connecting concrete-slab courtyard path from the main street sidewalk past the parking end to the building walkway!
    for (const pathZ of [-15.8, 15.8]) {
      prop(0x6c7178, padX - 3.0, -0.02, pathZ, 12.8, 0.18, 1.95)
      prop(0xd2dae2, padX - 3.0, 0.075, pathZ, 12.6, 0.015, 1.82, courtyardWalkMat)
    }
    // Courtyard lamp pole casting warm sodium light across parked realistic snow-covered cars
    const clPt = world(frame, padX + 4.45, r() < 0.5 ? -3.0 : 3.0)
    fine.asset(assets, 'StreetlampCourtyard', clPt.x, 0, clPt.z, faceYaw)
    const bulbPt = world({ x: clPt.x, z: clPt.z, yaw: faceYaw }, -0.38, 0)
    glow(fine.group, bulbPt.x, 5.45, bulbPt.z, 4.2, 0xff9838, 0.42)
    fine.add(flat, spill, 0x7c461a, bulbPt.x, 0.045, bulbPt.z, 13, 1, 13)
    lightSpots.push({
      kind: 'street',
      yaw: faceYaw,
      x: bulbPt.x,
      y: 5.3,
      z: bulbPt.z,
      color: 0xff9838,
      intensity: 34,
      distance: 19,
      priority: 2,
    })
  }
}

// Place iconic "Lietuvos Spauda" or "Kebabai" roadside kiosk with warm glowing interior light & slush footprints!
function placeKiosk(B: Batch, fine: Batch, assets: WorldAssets, o: Box, lightSpots: LightSpot[]) {
  const isKebab = o.style === 'kebabai'
  const faceYaw = o.yaw + (o.side < 0 ? Math.PI : 0)
  const frame = { x: o.x, z: o.z, yaw: faceYaw }
  const prop = props(fine, o.x, o.z, faceYaw)

  // Deeply grounded concrete plinth + interlocking brick (trinkelės) sidewalk plaza apron (zero floating gaps!)
  prop(0x6e747c, -0.7, -0.02, 0, o.w + 3.1, 0.24, o.d + 2.7)
  prop(0xc8d0d8, -0.7, 0.116, 0, o.w + 3.05, 0.014, o.d + 2.65, plazaPaving)
  // Compacted slushy footsteps area right in front of the ordering hatch
  prop(0x9ca4ad, -o.w * 0.5 - 1.15, 0.128, 0, 2.2, 0.012, o.d * 0.9, trodden)

  // Blender Draco-compressed PBR Kiosk model sitting cleanly on sidewalk level (y = 0.12)
  B.asset(assets, isKebab ? 'Kebabai' : 'Spauda', o.x, 0.12, o.z, faceYaw)

  // Soft contact shade grounding the kiosk
  prop(0xffffff, 0, 0.132, 0, o.w + 1.5, 1, o.d + 1.5, shade, flat)

  // Restrained warm interior glow spilling across the snowy sidewalk (keeps signage & snow unblown under HDR bloom)
  const frontPt = world(frame, -o.w * 0.5 - 1.5, 0)
  const lightPt = world(frame, -o.w * 0.5 - 2.35, 0)
  fine.add(flat, spill, isKebab ? 0x6b451c : 0x704a22, frontPt.x, 0.136, frontPt.z, 6.8, 1, 6.8)

  if (isKebab) {
    // Subtle red rooftop KEBABAI halo + red neon OPEN glow + crisp warm counter light
    const signPt = world(frame, -o.w * 0.5 - 0.06, 0)
    glow(fine.group, signPt.x, 3.22, signPt.z, 2.8, 0xff3b28, 0.22)
    const openPt = world(frame, -o.w * 0.5 - 0.14, 0.42)
    glow(fine.group, openPt.x, 1.38, openPt.z, 1.0, 0xff2a1e, 0.34)
    glow(fine.group, frontPt.x, 2.05, frontPt.z, 2.6, 0xffb347, 0.14)
    lightSpots.push({
      kind: 'shop',
      yaw: faceYaw + Math.PI / 2,
      x: lightPt.x,
      y: 2.95,
      z: lightPt.z,
      color: 0xffa84c,
      intensity: 18,
      distance: 14,
      priority: 3,
    })
  } else {
    // Warm cozy glow from Lietuvos Spauda magazine windows & crimson fascia (keeps text & magazines crisp!)
    const winPt = world(frame, -o.w * 0.5 - 0.25, 0)
    glow(fine.group, winPt.x, 1.85, winPt.z, 2.6, 0xffb85c, 0.14)
    glow(fine.group, winPt.x, 2.78, winPt.z, 2.2, 0xff6e48, 0.14)
    lightSpots.push({
      kind: 'shop',
      yaw: faceYaw + Math.PI / 2,
      x: lightPt.x,
      y: 2.9,
      z: lightPt.z,
      color: 0xffb056,
      intensity: 16,
      distance: 14,
      priority: 3,
    })
  }

  // Snow-dusted flanking bush & sculpted corner snowdrift beside kiosk back edge
  const driftPt = world(frame, o.w * 0.5 + 0.85, 0)
  fine.asset(assets, 'SnowbankCorner', driftPt.x, 0, driftPt.z, faceYaw + 0.5, 0.85, 0.8, 0.85)
}

function depot(B: Batch, lights: LightSpot[]) {
  const glass = workshopGlass()
  const grain = rng(318)
  const frame = 0x32383b
  // The number plates sit on the door leaves. The main fascia clears the structural columns.
  B.box(frame, 0, 7.23, 13.43, 15.46, 1.128, 0.237)
  B.box(white, 0, 7.833, 13.413, 15.51, 0.094, 0.36)
  for (const dx of [-11.4, 0, 11.4]) {
    lights.push({
      x: dx,
      y: 5.74,
      z: 12.42,
      color: dx === 0 ? 0xffd49a : 0xffae59,
      intensity: 58,
      distance: 11,
      priority: 1,
    })
    B.add(flat, spill, 0xffac55, dx, 0.05, 12.73, 6.65, 1, 7.3)
  }
  B.box(0x675349, 0, 4.2, 22, 55, 8.4, 16)
  B.box(white, 0, 8.52, 22, 56, 0.3, 16.7)
  for (let i = -4; i <= 4; i++) {
    const x = i * 5.7
    B.box(0x292c30, x, 3, 13.97, 5.27, 6.11, 0.42)
    B.box(i % 3 === 0 ? 0x587478 : 0x67726e, x, 2.977, 13.881, 4.978, 5.957, 0.27, 0, shutter)
    for (const d of [-1, 1]) {
      B.box(0x726456, x + 2.56 * d, 3.98, 13.71, 0.123, 7.99, 0.18)
      B.box(iron, x + d * 2.444, 3.005, 13.669, 0.091, 6.01, 0.16)
      B.box(0x28272a, x + d * 2.409, 0.69, 13.18, 0.21, 1.38, 0.242)
      for (let j = 0; j < 3; j++)
        B.box(0xe4ac4f, x + d * 2.409, 0.389 + j * 0.363, 13.18, 0.219, 0.156, 0.25)
      B.box(white, x + d * 2.409, 1.4, 13.18, 0.235, 0.047, 0.259)
    }
    B.box(iron, x, 6.28, 13.64, 5.06, 0.135, 0.75)
    B.box(white, x, 6.36, 13.64, 5.09, 0.076, 0.78)
    B.box(iron, x, 2.552, 13.69, 0.041, 5.109, 0.091)
    B.box(0x766f64, x - 0.161, 1.163, 13.58, 0.247, 0.057, 0.089)
    for (let j = 0; j < 28; j++) B.box(0x2d3f41, x, 0.19 + j * 0.204, 13.743, 4.92, 0.025, 0.034)
    for (let j = 0; j < 7; j++) B.box(0x25282c, x, 0.35 + j * 0.85, 13.73, 4.982, 0.042, 0.061)
    B.box(frame, x, 4.43, 13.686, 4.684, 0.924, 0.157)
    B.box(
      Math.abs(i) === 2 || i === 0 ? 0xf1c995 : 0x334363,
      x,
      4.43,
      13.598,
      4.578,
      0.812,
      0.025,
      0,
      glass,
    )
    B.box(white, x, 3.98, 13.591, 4.65, 0.074, 0.137)
    B.box(frame, x, 4.43, 13.55, 0.085, 0.944, 0.099)
    for (let j = 0; j < 14; j++) {
      const px = x - 2.27 + grain() * 4.54
      B.rod(0xb9cbd9, new V(px, 6.36, 13.25), new V(px, 6.323 - grain() ** 3 * 0.25, 13.25), 0.014)
    }
    for (const d of [-1, 1]) {
      B.box(frame, x + d * 2.35, 2.51, 13.61, 0.156, 4.96, 0.156)
      for (const y of [0.57, 2.21, 3.71, 5.46])
        B.box(0x414044, x + d * 2.2, y, 13.591, 0.407, 0.114, 0.13)
    }
    plane(
      B.group,
      sign('0' + (i + 5), '#24312f', '#eee2cc', 1.45),
      x - 1.42,
      2.928,
      13.532,
      1.205,
      0.87,
      Math.PI,
      0.48,
    )
    if (i === 1 || i === -2) {
      B.box(frame, x + 1.15, 1.197, 13.599, 1.387, 2.413, 0.156)
      B.box(0x748786, x + 1.15, 1.144, 13.499, 1.23, 2.266, 0.057, 0, shutter)
      B.box(iron, x + 0.762, 1.126, 13.418, 0.245, 0.068, 0.115)
    }
    B.box(0xffbb79, x, 6.139, 13.53, 1.077, 0.104, 0.34, 0, electric)
    glow(B.group, x, 6.139, 13.36, 5.8, 0xff9542, 0.53)
  }
  plane(B.group, depotSign, 0, 7.236, 13.3, 15.18, 1.01, Math.PI, 0.41)
}

// Boxes placed in the frame of a point on the ground.
const props =
  (B: Batch, x: number, z: number, a: number): Prop =>
  (c, dx, y, dz, w, h, l, mat = concrete, geo = cube, turn = 0) =>
    B.add(
      geo,
      mat,
      c,
      x + dx * Math.cos(a) + dz * Math.sin(a),
      y,
      z + dz * Math.cos(a) - dx * Math.sin(a),
      w,
      h,
      l,
      a + turn,
    )

function details(B: Batch, assets: WorldAssets, s: number, b: number) {
  const x = line(s, b),
    z = -s,
    a = heading(s, b),
    bridge = s >= 1792 && s < 1888
  const prop = props(B, x, z, a)
  const frame = { x, z, yaw: a }

  if (bridge) {
    for (const d of [-1, 1]) {
      const railX = 6.8 * d
      for (let j = 0; j < 16; j++) {
        const dz = -j * 2
        prop(0x214a40, railX, 0.835, dz, 0.124, 1.36, 0.162)
        prop(0x467762, railX, 0.367, dz, 0.206, 0.396, 0.251)
        // Diamond lattice in the original railing envelope.
        const diamond = [
          [0, 0.82],
          [-1, 1.29],
          [-2, 0.82],
          [-1, 0.35],
          [0, 0.82],
        ]
        for (let k = 1; k < diamond.length; k++) {
          const point = (n: number) => {
            const pt = world(frame, railX, dz + diamond[n][0])
            return new V(pt.x, diamond[n][1], pt.z)
          }
          B.rod(0x335c52, point(k - 1), point(k), 0.034)
        }
        prop(0x345f53, railX, 0.84, dz - 1, 0.073, 0.96, 0.073)
      }
      for (const y of [0.29, 1.34, 1.45]) prop(0x264f46, railX, y, -16, 0.17, 0.088, 32.06)
      prop(white, railX, 1.534, -16, 0.189, 0.089, 32.06)
      for (const [from, dz] of [
        [river[0], 1],
        [river[1] - 32, -31],
      ])
        if (s === from) {
          for (const y of [0.42, 0.74, 1.04, 1.45]) prop(0x264f46, 12.4 * d, y, dz, 10.4, 0.09, 0.171)
          prop(white, 12.4 * d, 1.534, dz, 10.4, 0.103, 0.194)
          for (let j = 0; j < 6; j++) prop(0x235044, (7.4 + j * 1.9) * d, 0.73, dz, 0.162, 1.44, 0.124)
          prop(0x8b8983, 7.8 * d, 1.3, dz, 1.7, 2.6, 1.7)
          prop(0xa5a39b, 7.8 * d, 2.7, dz, 2, 0.24, 2)
          prop(white, 7.8 * d, 2.88, dz, 1.9, 0.14, 1.9)
        }
      for (const dz of [-8, -24]) {
        const lamppost = world(frame, railX, dz)
        const cast = 0x203d38
        prop(cast, railX, 2.4, dz, 0.146, 2.24, 0.146)
        prop(cast, railX, 1.09, dz, 0.312, 1.932, 0.312)
        for (const y of [1.78, 1.94, 3.38, 4.11]) prop(cast, railX, y, dz, 0.466, 0.103, 0.466)
        prop(0xffdfac, railX, 3.75, dz, 0.345, 0.659, 0.345, electric)
        for (const ix of [-0.178, 0.178])
          for (const iz of [-0.178, 0.178]) prop(cast, railX + ix, 3.75, dz + iz, 0.035, 0.68, 0.035)
        prop(white, railX, 4.195, dz, 0.486, 0.082, 0.486)
        prop(cast, railX, 4.28, dz, 0.128, 0.16, 0.128)
        glow(B.group, lamppost.x, 3.75, lamppost.z, 4.88, 0xffac55, 0.77)
        prop(0xffbc68, 5.79 * d, 0.226, dz, 2.66, 1, 7.13, spill, flat)
        if (s === river[0] && dz === -8) {
          const plate = world(frame, railX, dz + 0.29)
          plane(
            B.group,
            sign('NERIS', '#173656', '#e9eee2', 3.4),
            plate.x,
            2.813,
            plate.z,
            1.57,
            0.458,
            a,
            0.59,
          )
        }
      }
      prop(0x77756f, 4.2 * d, -3.1, -15, 5, 3.4, 2.6)
      prop(white, 4.2 * d, -4.2, -15, 5.8, 0.3, 3.4)
    }
    // Low promenade lights along both banks, reflected across open stretches of water.
    if (s === river[0] || s === river[1] - 32) {
      const bz = s === river[0] ? -river[0] - 2 : -river[1] + 2
      const bx = Math.round(line(-bz) / spacing) * spacing
      for (let k = -7; k <= 7; k++) {
        const xx = bx + k * spacing
        if (Math.abs(xx - line(-bz)) < 11) continue
        B.box(0x2a373f, xx, 1.59, bz, 0.104, 3.32, 0.104)
        B.box(0xffcb76, xx, 3.27, bz, 0.34, 0.48, 0.34, 0, electric)
        B.box(white, xx, 3.57, bz, 0.42, 0.122, 0.42)
        B.add(flat, spill, 0xffbc68, xx, 0.065, bz, 8.85, 1, 4.78)
        glow(B.group, xx, 3.27, bz, 4.81, 0xff9f58, 0.93)
        if (Math.abs(k) <= 4) {
          const riverTree = (['SpruceA', 'FirA', 'SpruceB', 'FirB'] as const)[Math.abs(k) % 4]
          const rs = 0.86 + (Math.abs(k * 0.37) % 1) * 0.18
          B.asset(assets, riverTree, xx + 4, 0, bz + (s === river[0] ? 2 : -2), k * 0.54, rs, rs, rs)
        }
      }
    }
    return
  }

  const index = s / 32
  const r = rng(4100 + Math.round(s) * 17 + b * 53)

  // Natural winter street road objects aligned with the narrowed 6.4 m rutted snow road:
  // potholes inside carved wheel ruts, manhole lids, curb storm drains, dirty gutter slush & SMĖLIS salt boxes!
  if (s >= 16) {
    // Two staggered cast-iron manhole lids peeking through the carved wheel ruts
    for (const [mDz, mLane] of [
      [-9, (index % 2 === 0 ? 0.68 : -0.68) + (r() - 0.5) * 0.35],
      [-23, (index % 2 === 0 ? -1.92 : 1.92) + (r() - 0.5) * 0.35],
    ]) {
      const mh = world(frame, mLane, mDz)
      const my = roadSnowProfile(mLane, s - mDz).y + 0.004
      B.asset(assets, 'ManholeCover', mh.x, my, mh.z, a + r() * 3.14)
      if (mDz === -23 && index % 4 === 1) B.add(veil, air, 0xaec1cc, mh.x, my + 1.23, mh.z, 3.8, 2.5, 1)
    }
    // Curb-side storm drain grates every 16 m + dirty frozen wheel-arch slush chunks along the curbs
    for (const d of [-1, 1]) {
      for (const dz of [-7, -23]) {
        const dxG = d * (curb - 0.34)
        const dg = world(frame, dxG, dz)
        const dyG = Math.min(0.055, roadSnowProfile(dxG, s - dz).y)
        B.asset(assets, 'DrainGrate', dg.x, dyG, dg.z, a)
      }
      // Dirty frozen slush/ice chunks kicked off wheel arches along both gutters
      for (let k = 0; k < 3; k++) {
        const dxS = d * (curb - 0.24 - r() * 0.34)
        const dzS = -3 - r() * 26
        const scPt = world(frame, dxS, dzS)
        const sc = 0.65 + r() * 0.58
        const syS = roadSnowProfile(dxS, s - dzS).y - 0.01
        B.asset(assets, 'SlushChunk', scPt.x, syS, scPt.z, a + r() * 6.28, sc, sc * 0.85, sc)
      }
    }
    // 2–3 weathered damp potholes sitting naturally inside the deep carved wheel grooves
    for (let k = 0; k < 3; k++) {
      if (r() < 0.78) {
        const rutX = [0.64, -2.02, 2.02, -0.64][(Math.round(index) + k) % 4] + (r() - 0.5) * 0.28
        const pz = -4 - k * 9.2 - r() * 3.5
        const pPt = world(frame, rutX, pz)
        const py = roadSnowProfile(rutX, s - pz).y + 0.002
        const sc = 0.68 + r() * 0.48
        B.asset(
          assets,
          r() < 0.55 ? 'RoadPotholeA' : 'RoadPotholeB',
          pPt.x,
          py,
          pPt.z,
          a + r() * 6.28,
          sc,
          1,
          sc * (0.85 + r() * 0.35),
        )
      }
    }
    // Authentic blue Lithuanian "No Stopping" signs right beside the concrete curbs (Ref Image 6!)
    if (index % 3 === 1 && !crossing(s) && !sites.some((st) => Math.abs(st.s - s) < 20)) {
      const d = index % 2 === 0 ? 1 : -1
      const signPt = world(frame, d * (curb + 0.58), -18)
      B.asset(assets, 'SignNoStop', signPt.x, 0.16, signPt.z, a)
    }
    // Yellow Lithuanian municipal winter grit/salt box ("SMĖLIS") near crossings & bus stops
    if ((crossing(s) || sites.some((st) => st.s === s && s > 0)) && r() < 0.85) {
      const side = crossing(s) ? -1 : 1
      const sbPt = world(frame, side * 6.1, crossing(s) ? 7.6 : 11.5)
      B.asset(assets, 'SaltBin', sbPt.x, 0.16, sbPt.z, a + (side < 0 ? Math.PI : 0))
    }
  }

  if (s === 640 || s === 1280) {
    for (const d of [-1, 1]) {
      prop(0x604e3a, d * 0.31, 5.68, 0, 0.147, 0.13, 1.59)
      prop(0xe9a748, d * 0.31, 5.756, 0, 0.095, 0.086, 0.636, electric)
    }
    plane(B.group, sign('40', '#c79035', '#222', 1), x + 3.46, 4.27, z, 0.76, 0.76, 0, 0.51)
  }

  if (s > 0 && index % 5 === 3) {
    const back = crossing(s) ? 6.3 : 0
    for (let j = -2.5; j <= 2.5; j += 1.0)
      prop(0xbdb9ad, j, roadSnowProfile(j, s - back).y + 0.008, back, 0.44, 0.01, 2.35)
    for (const d of [-1, 1]) {
      const post = d < 0 ? 6.6 : 4.064
      const postX = d * (curb + 0.65)
      prop(iron, postX, post / 2, back + 2, 0.119, post, 0.113)
      prop(0x101419, postX, 3.535, back + 2, 0.421, 1.25, 0.375)
      const led = world(frame, postX, back + 2.291)
      for (let j = 0; j < 3; j++) {
        const y = 3.903 - j * 0.362
        prop(0x252326, postX, y, back + 2.194, 0.343, 0.343, 0.093, concrete, signalDisc)
        prop(
          j === 1 ? 0xffb42e : 0x352627,
          postX,
          y,
          back + 2.25,
          0.285,
          0.285,
          0.026,
          j === 1 ? electric : concrete,
          signalDisc,
        )
        prop(0x161b1f, postX, y, back + 2.316, 0.337, 0.337, 0.189, visor, signalHood)
      }
      glow(B.group, led.x, 3.541, led.z, 1.7, 0xff9621, 0.47)
      prop(white, postX, 4.174, back + 2.0, 0.459, 0.084, 0.422)
      // Blue Lithuanian Pedestrian Crossing road sign beside every crosswalk (Ref Image 9!)
      const csPt = world(frame, d * (curb + 1.25), back + 3.2)
      B.asset(assets, 'SignCrosswalk', csPt.x, 0.16, csPt.z, a)
    }
    const streets = [
      'Antakalnio g.',
      'Žirmūnų g.',
      'Kalvarijų g.',
      'Šnipiškių g.',
      'Upės g.',
      'Saulėtekio al.',
    ]
    // Anchor the enamel street plate to the actual high signal post, including on curves.
    const plate = world(frame, -(curb + 0.65), back + 2.128)
    prop(iron, -(curb + 0.65), 6.287, back + 2.06, 3.44, 0.604, 0.102)
    plane(
      B.group,
      sign(streets[Math.min(5, Math.floor(s / 400))], '#234265', '#f1f0df', 6),
      plate.x,
      6.3,
      plate.z,
      3.36,
      0.536,
      a,
      0.34,
    )
  }
}

function wall(prop: Prop) {
  for (let j = 0; j < 8; j++) {
    const dz = 11.13 - j * 3.18
    prop(0x827e75, 0, 1.097, dz, 0.228, 2.194, 3.14)
    prop(white, 0, 2.237, dz, 0.322, 0.107, 3.19)
    prop(0x6e6c63, 0, 1.155, dz + 1.51, 0.374, 2.31, 0.172)
  }
}

// Full PBR damp weathered concrete sidewalk tiles/slabs (roughness: 1.0 drives 0.15 puddles..0.92 dry)
const paving = new T.MeshStandardMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  map: trinkelesMap,
  normalMap: trinkelesNormalMap,
  normalScale: new T.Vector2(1.45, 1.45),
  roughnessMap: trinkelesRoughMap,
  roughness: 1.0,
  metalness: 0.0,
  envMapIntensity: 1.4,
})
const plazaTrinkMap = trinkelesMap.clone()
plazaTrinkMap.repeat.set(2.2, 2.2)
plazaTrinkMap.needsUpdate = true
const plazaTrinkNormal = trinkelesNormalMap.clone()
plazaTrinkNormal.repeat.set(2.2, 2.2)
plazaTrinkNormal.needsUpdate = true
const plazaTrinkRough = trinkelesRoughMap.clone()
plazaTrinkRough.repeat.set(2.2, 2.2)
plazaTrinkRough.needsUpdate = true
const plazaPaving = new T.MeshStandardMaterial({
  map: plazaTrinkMap,
  normalMap: plazaTrinkNormal,
  normalScale: new T.Vector2(1.3, 1.3),
  roughnessMap: plazaTrinkRough,
  roughness: 1.0,
  metalness: 0.0,
  envMapIntensity: 1.35,
})

// Place individual non-identical 1.0 m precast concrete curb stones (intact, worn, chipped, broken, sunken)
// separating the narrowed snow-rutted road (dx = ±3.20 m) cleanly from the concrete-slab sidewalk!
function placeCurbStones(B: Batch, assets: WorldAssets, start: number, b: number) {
  const street = (s: number) => {
    const c = Math.round((s - 96) / 160) * 160 + 96
    return crossing(c) ? Math.abs(s - c) : 99
  }
  const other = (s: number, x: number) =>
    s > 640 && s < 1280 && Math.abs(x - line(s, 1 - b)) < curb + 0.1

  for (const d of [-1, 1]) {
    for (let s = Math.max(14, start); s < start + 64; s += 1) {
      if (street(s) < 5.2) continue
      const sMid = s + 0.5
      const cx = line(sMid, b)
      const a = heading(sMid, b)
      const wx = cx + d * (curb + 0.09)
      if (other(sMid, wx)) continue
      // Deterministic per-stone variety so consecutive curb blocks are never identical!
      const hVal = Math.abs(Math.imul((s * 73856093) ^ (d * 19349663) ^ (b * 83492791), 0x5bd1e995))
      const variant = curbVariants[hVal % curbVariants.length]
      const tint = curbTints[(hVal >>> 7) % curbTints.length]
      const yJitter = (((hVal >>> 13) & 31) / 31 - 0.5) * 0.012
      const yawJitter = (((hVal >>> 18) & 15) / 15 - 0.5) * 0.022
      // Blender curb front bevel faces -X -> rotate PI on left (-X) side so bevel & broken chips face the road!
      const yaw = a + (d < 0 ? Math.PI : 0) + yawJitter
      B.asset(assets, variant, wx, yJitter - b * 0.004, -sMid, yaw, 1, 1, 1, tint)
    }
  }
}

// High-resolution 3D sculpted narrow winter snow road (curb = 3.2 m -> 6.4 m total width, ~2x narrower!)
// featuring lumpy packed snow ridges, center snow spine, slushy gutter shoulders, and deep carved 3D tire grooves!
function buildSnowRoad(start: number, b: number) {
  const stepS = 0.4
  const nS = 64 / stepS
  const fracCols = Array.from({ length: 33 }, (_, i) => i / 16 - 1)
  const nX = fracCols.length

  const at: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    inds: number[] = []

  const cRut = new T.Color(0x9ea2a8)
  const cSlush = new T.Color(0xbbb2a8)
  const cSnow = new T.Color(0xf2f7fc)
  const tmp = new T.Color()

  for (let is = 0; is <= nS; is++) {
    const s = start + is * stepS
    const cx = line(s, b)
    // Smooth depot apron flare for s < 14 so trolleybus 1615 & player spawn sit on the wide depot yard
    const depotFlare = 1 - T.MathUtils.smoothstep(s, 7, 15)
    const halfW = curb + 0.04 + depotFlare * 3.6
    for (let ix = 0; ix < nX; ix++) {
      const f = fracCols[ix]
      const dx = f * halfW
      const prof = roadSnowProfile(dx, s)
      at.push(cx + dx, prof.y - b * 0.002, -s)
      // Break up the 16 m print over long, straight roads with continuous
      // lateral drift and staggered stretches of compressed slush.
      const offset =
        (1 - f * f) * (0.022 * Math.sin(s * 0.19 + 2 * f) + 0.018 * Math.cos(s * 0.46 - 3 * f))
      uv.push(0.5 + 0.5 * f + offset, s / 16 + 0.05 * Math.sin(s * 0.58 + 1.7 * f))

      // Vertex color depth shading: AO darkening inside carved tire grooves + bright packed snow crests!
      if (prof.snowCover < 0.45) {
        tmp.lerpColors(cRut, cSlush, prof.snowCover / 0.45)
      } else {
        tmp.lerpColors(cSlush, cSnow, (prof.snowCover - 0.45) / 0.55)
      }
      // Subtle dirty brown-grey salt-slush darkening right at the curb gutter edge (Photo 3)
      if (Math.abs(f) > 0.86 && s > 12) tmp.multiplyScalar(0.82)
      col.push(tmp.r, tmp.g, tmp.b)
    }
  }

  for (let is = 0; is < nS; is++) {
    for (let ix = 0; ix < nX - 1; ix++) {
      const a = is * nX + ix
      const c = a + 1
      const e = a + nX
      const f = e + 1
      // Upward (+Y) front-face winding!
      inds.push(a, c, e, c, f, e)
    }
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(inds)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, asphalt.material)
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  return mesh
}

// Weathered concrete-slab sidewalks directly behind the 3D concrete curbs (mesh 1)
// PLUS a realistic 3D unevenly-cleaned sidewalk snow overlay (mesh 2) with shoveled channels,
// unshoveled crusty snow patches, and discontinuous curb snow drifts leaving concrete curbs visible!
// Shared undulating snow depth along the sidewalk-to-courtyard edge (dx = 6.50 m) so kerbs()
// and sculptedSnowVerge() meet seamlessly with organic 3D wave height instead of a cliff seam.
function sidewalkEdgeSnowHeight(s: number, d: number) {
  const wave =
    0.5 +
    0.28 * Math.sin(s * 0.21 + d * 1.7) +
    0.16 * Math.cos(s * 0.53 - d * 2.1) +
    0.08 * Math.sin(s * 1.15 + d * 0.8)
  return 0.12 + 0.14 * T.MathUtils.clamp(wave, 0, 1)
}

// Unified vertex tint palette shared by sidewalk snow and courtyard snow hills.
const cSnowShadow = new T.Color(0xa6b8cc)
const cSnowMid = new T.Color(0xcfdbe7)
const cSnowCrest = new T.Color(0xedf4fb)

function kerbs(start: number, b: number, solid: Box[]) {
  const walkAt: number[] = [],
    walkTint: number[] = [],
    walkUv: number[] = [],
    walkInds: number[] = []
  const snowAt: number[] = [],
    snowTint: number[] = [],
    snowUv: number[] = [],
    snowInds: number[] = []
  const roadCars = solid.filter((o) => o.kind === 'car')

  const stoneTop = new T.Color(0x9ea2a6),
    slushFoot = new T.Color(0x665e56),
    slushMid = new T.Color(0x958f88),
    slabClean = new T.Color(0xb4bbc3),
    slabFrost = new T.Color(0xd2dce6),
    tmpSnowCol = new T.Color()

  const street = (s: number) => {
    const c = Math.round((s - 96) / 160) * 160 + 96
    return crossing(c) ? Math.abs(s - c) : 99
  }
  const open = (s: number) => s < 14 || street(s) < 5.2
  const other = (s: number, x: number) =>
    s > 640 && s < 1280 && Math.abs(x - line(s, 1 - b)) < curb + 0.05

  const fbm = (s: number, d: number) =>
    0.48 * Math.sin(s * 0.21 + d * 1.7) +
    0.32 * Math.cos(s * 0.59 - d * 2.3) +
    0.2 * Math.sin(s * 1.43 + d * 0.9)

  const outer = (s: number, d: number) => {
    if (district(s) !== 'town' || (d > 0 && sites.some((o) => Math.abs(o.s - s) < 14))) return 6.5
    const gap = (line(s, 1 - b) - line(s, b)) * d
    return Math.max(6.5, Math.min(14.6, gap > 0.1 ? gap / 2 : 14.6))
  }

  type ProfilePt = [number, number, T.Color, number?, number?]
  const appendStrip = (
    at: number[],
    tint: number[],
    uv: number[],
    inds: number[],
    uvScale: number,
    stepS: number,
    d: number,
    first: number,
    section: (s: number) => ProfilePt[],
  ) => {
    for (let s = start, joined = false; s <= start + 64 + 0.001; s += stepS) {
      const points = section(s),
        x = line(s, b)
      if (open(s) || s < first || other(s, x + d * curb)) {
        joined = false
        continue
      }
      const n = at.length / 3,
        k = points.length
      for (const [dx, y, color, u, v] of points) {
        at.push(x + d * dx, y - b * 0.004, -s)
        uv.push(u !== undefined ? u : (dx + y) * uvScale, v !== undefined ? v : s * uvScale)
        tint.push(color.r, color.g, color.b)
      }
      if (joined)
        for (let i = 0; i < k - 1; i++)
          if (d > 0) inds.push(n + i - k, n + i + 1, n + i, n + i - k, n + i + 1 - k, n + i + 1)
          else inds.push(n + i - k, n + i, n + i + 1, n + i - k, n + i + 1, n + i + 1 - k)
      joined = true
    }
  }

  for (const d of [-1, 1]) {
    // 1. Weathered concrete-slab sidewalk sitting cleanly right behind the proud 0.215 m 3D concrete curbs!
    appendStrip(walkAt, walkTint, walkUv, walkInds, 1.0, 1.0, d, 14, (s) => {
      const heave = 0.009 * Math.sin(s * 0.45 + d * 1.9) + 0.005 * Math.cos(s * 1.2)
      const outX = outer(s, d)
      return [
        [curb + 0.18, 0.194 + heave, slabClean],
        [curb + 1.15, 0.19 + heave * 0.6, slabClean],
        [curb + 2.25, 0.188 + heave * 0.4, slabClean],
        [6.5, 0.192 + heave * 0.8, slabFrost],
        [outX, outX > 6.6 ? 0.18 : 0.04, slabFrost],
        [outX, -0.06, cSnowShadow],
      ]
    })

    // 2. Smoothly feathered, unevenly-cleaned 3D winter sidewalk snow overlay (starting behind the concrete curbs
    // so intact, chipped & broken curb blocks stay clearly visible separating the road from the sidewalk!)
    appendStrip(snowAt, snowTint, snowUv, snowInds, 0.28, 0.8, d, 14, (s) => {
      const stop = Math.min(...sites.map((o) => Math.abs(o.s - s)))
      const gap = Math.min(s - 14, street(s) - 5.4)
      const endFade = Math.min(1, Math.max(0, stop - 6) / 5) * Math.min(1, Math.max(0, gap) / 3.5)

      // Multi-scale uneven snow-clearing variation along the sidewalk:
      // 1 = shoveled concrete slabs showing clearly (~30%); 0 = snowy sidewalk with trodden human boot-print trail (~70%)!
      const cleanWave =
        0.38 +
        0.34 * Math.sin(s * 0.085 + d * 2.1) +
        0.22 * Math.cos(s * 0.23 - d * 1.3) +
        0.14 * Math.sin(s * 0.51 + d * 0.7)
      const clean = T.MathUtils.clamp(cleanWave, 0, 1)
      const pathOff = 0.28 * Math.sin(s * 0.17 + d * 1.5) + 0.13 * Math.cos(s * 0.41)
      const pathCenter = curb + 1.75 + pathOff

      // Discontinuous curb-edge snow drifts leaving ~65% of concrete curb stones proudly exposed!
      const curbPileMask =
        T.MathUtils.smoothstep(
          0.5 + 0.45 * Math.sin(s * 0.14 - d * 1.2) + 0.25 * Math.cos(s * 0.37 + d),
          0.56,
          0.86,
        ) * endFade

      const cx = line(s, b)
      const wz = -s
      const outerEdgeH = sidewalkEdgeSnowHeight(s, d) * endFade
      const cols = [
        curb + 0.22,
        curb + 0.52,
        curb + 0.94,
        curb + 1.38,
        curb + 1.75,
        curb + 2.14,
        curb + 2.56,
        curb + 2.94,
        6.5,
      ]
      return cols.map((dx, idx): ProfilePt => {
        const wx = cx + d * dx
        // Clear snow smoothly around any roadside parked car so snow never clips into car bumpers!
        let carClear = 1.0
        for (const car of roadCars) {
          const dc = Math.hypot(wx - car.x, wz - car.z)
          if (dc < 3.4) {
            carClear = Math.min(carClear, T.MathUtils.smoothstep(dc, 1.8, 3.4))
          }
        }
        const distPath = Math.abs(dx - pathCenter)
        const lump = 0.5 + 0.5 * fbm(s * 1.1 + idx * 1.3, d + idx)
        const edgePile = idx === 0 ? 0.0 : idx === 1 ? 0.22 * curbPileMask * (0.6 + 0.5 * lump) : 0
        // Outer flank transitions smoothly into the exact shared boundary height at dx = 6.50 m.
        const outerPile = idx === 8 ? outerEdgeH : idx === 7 ? outerEdgeH * (0.68 + 0.24 * lump) : 0
        // Subtle 3D compacted walking trough down pathCenter flanked by thicker unshoveled snow!
        const walkTrough = (1 - T.MathUtils.smoothstep(distPath, 0.18, 0.62)) * 0.022
        const uncleanedBlanket =
          Math.max(0, (1 - clean) * (0.068 + 0.105 * lump) - walkTrough) * endFade
        const shovelBank =
          T.MathUtils.smoothstep(distPath, 0.54 + clean * 0.44, 1.28) * (0.065 + 0.1 * lump) * endFade
        const totalSnow =
          (idx === 8
            ? outerEdgeH
            : Math.max(edgePile, outerPile, uncleanedBlanket + shovelBank * 0.72)) * carClear

        // Continuous smooth ramp through concrete slab plane (y=0.192) — ZERO hard zig-zag step edges!
        const y = 0.168 + totalSnow
        let col: T.Color
        if (idx === 0) {
          col = slushFoot
        } else if (idx === 1 && curbPileMask > 0.2) {
          col = slushMid
        } else {
          const crestT = T.MathUtils.clamp((y - 0.17) / 0.85, 0, 1)
          if (crestT < 0.48) tmpSnowCol.lerpColors(cSnowShadow, cSnowMid, crestT / 0.48)
          else tmpSnowCol.lerpColors(cSnowMid, cSnowCrest, (crestT - 0.48) / 0.52)
          col = tmpSnowCol.clone()
        }
        // Align u = 0.5 directly with pathCenter on the isotropic 4.8 m x 4.8 m snow sheet!
        const u = 0.5 + (dx - pathCenter) / 4.8
        const v = s / 4.8
        return [dx, y, col, u, v]
      })
    })

    if (start + 64 > river[0] - 4 && start < river[1] + 4) {
      const deck = (s: number, p: ProfilePt[]): ProfilePt[] =>
        s >= river[0] - 2 && s <= river[1] + 2 ? p : p.map(([x, , c]): ProfilePt => [x, 0, c])
      const green = new T.Color(0x2c5a4c)
      appendStrip(walkAt, walkTint, walkUv, walkInds, 1.0, 1.0, d, 14, (s) =>
        deck(s, [
          [7.0, 0.15, stoneTop],
          [7.0, -0.4, stoneTop],
          [6.5, -0.4, green],
          [6.5, -1.5, green],
          [0, -1.6, stoneTop],
        ]),
      )
    }
  }

  const group = new T.Group()
  const buildMesh = (
    at: number[],
    tint: number[],
    uv: number[],
    inds: number[],
    mat: T.Material,
    cast = false,
  ) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(inds)
    g.computeVertexNormals()
    const m = new T.Mesh(g, mat)
    m.receiveShadow = true
    m.castShadow = cast
    return m
  }
  if (walkInds.length) group.add(buildMesh(walkAt, walkTint, walkUv, walkInds, paving, false))
  if (snowInds.length) {
    // Disable self-shadow casting on the sidewalk snow edge so it never drops a razor-sharp seam line onto the verge.
    const bank = buildMesh(snowAt, snowTint, snowUv, snowInds, sidewalkSnowMat, false)
    bank.renderOrder = 2
    group.add(bank)
  }
  return group
}

// High-resolution sculpted 3D courtyard snow hills & roadside topography (dx = 5.85..46 m)!
// Builds unmistakable rolling winter snow hills (0.35..1.28 m tall) between sidewalks, playgrounds,
// benches, trees, and panel buildings while keeping parking pads, courtyard walkways & kiosks clean!
function sculptedSnowVerge(start: number, b: number, solid: Box[]) {
  const at: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    inds: number[] = []

  if (start + 64 > river[0] - 4 && start < river[1] + 4) return null

  const stepS = 1.6
  const nS = 40
  const dxCols = [
    6.28, 6.5, 6.95, 7.55, 8.35, 9.3, 10.5, 11.9, 13.5, 15.3, 17.4, 19.7, 22.4, 25.5, 29.0, 33.0, 38.0,
    46.0,
  ]
  const nX = dxCols.length

  const flatPads = solid.filter(
    (o) =>
      ['car', 'kiosk', 'building', 'garage', 'bench'].includes(o.kind) ||
      ['swing', 'climber', 'sandbox', 'carpet', 'dumpster'].includes(o.style),
  )
  const moundAnchors = solid.filter((o) => ['tree', 'pole', 'wall'].includes(o.kind))
  const tmp = new T.Color()

  const streetDist = (s: number) => {
    const c = Math.round((s - 96) / 160) * 160 + 96
    return crossing(c) ? Math.abs(s - c) : 99
  }

  for (const d of [-1, 1]) {
    const baseVert = at.length / 3
    for (let is = 0; is <= nS; is++) {
      const s = start + is * stepS
      const cx = line(s, b)
      const wz = -s
      const depotFade = T.MathUtils.smoothstep(s, 10, 20)
      const crossFade = T.MathUtils.smoothstep(streetDist(s), 5.4, 9.4)
      const stopDist = Math.min(...sites.map((st) => Math.abs(st.s - s)))
      const stopFade = d > 0 ? T.MathUtils.smoothstep(stopDist, 6.0, 12.0) : 1.0
      const townSidewalk = district(s) === 'town'
      const edgeFade =
        Math.min(1, Math.max(0, stopDist - 6) / 5) *
        Math.min(1, Math.max(0, Math.min(s - 14, streetDist(s) - 5.4)) / 3.5)
      const edgeBaseY = 0.168 + sidewalkEdgeSnowHeight(s, d) * edgeFade

      for (let ix = 0; ix < nX; ix++) {
        const dx = dxCols[ix]
        const wx = cx + d * dx

        const otherGap =
          s > 640 && s < 1280 ? T.MathUtils.smoothstep(Math.abs(wx - line(s, 1 - b)), 6.6, 10.5) : 1.0
        const innerFade = townSidewalk ? T.MathUtils.smoothstep(dx, 14.5, 16.15) : 1.0
        const outerFade = 1.0 - T.MathUtils.smoothstep(dx, 38.0, 46.0)

        let padMask = 1.0
        for (const o of flatPads) {
          if (o.kind === 'building') {
            const dxB = Math.abs(wx - o.x) - o.w * 0.5
            const dzB = Math.abs(wz - o.z) - o.d * 0.5
            const bDist = Math.hypot(Math.max(0, dxB), Math.max(0, dzB))
            if (bDist < 2.2) padMask = Math.min(padMask, T.MathUtils.smoothstep(bDist, 0.3, 2.2))

            // Keep building-front courtyard sidewalk, parking lot & connecting paths clean and snow-free!
            const distFromRoad = Math.abs(o.x - line(-o.z))
            if (o.z < -18 && distFromRoad < 36) {
              const hw = o.h >= 20 ? 6.3 : 6.1
              // Building-front walkway (dx around o.x - o.side*(hw + 1.5))
              const walkCx = o.x - o.side * (hw + 1.6)
              const wDist = Math.hypot(
                Math.max(0, Math.abs(wx - walkCx) - 1.6),
                Math.max(0, Math.abs(wz - o.z) - (o.d * 0.5 + 1.6)),
              )
              if (wDist < 1.5) padMask = Math.min(padMask, T.MathUtils.smoothstep(wDist, 0.15, 1.5))

              // Courtyard parking pad (padX = -hw - 7.1)
              const padCx = o.x - o.side * (hw + 7.1)
              const pDist = Math.hypot(
                Math.max(0, Math.abs(wx - padCx) - 4.35),
                Math.max(0, Math.abs(wz - o.z) - 14.1),
              )
              if (pDist < 1.8) padMask = Math.min(padMask, T.MathUtils.smoothstep(pDist, 0.2, 1.8))

              // Two connecting cross-courtyard sidewalks at dz = ±15.8
              for (const pathZ of [-15.8, 15.8]) {
                const cpCx = o.x - o.side * (hw + 10.1)
                const cpDist = Math.hypot(
                  Math.max(0, Math.abs(wx - cpCx) - 6.6),
                  Math.max(0, Math.abs(wz - (o.z + pathZ)) - 1.15),
                )
                if (cpDist < 1.4) padMask = Math.min(padMask, T.MathUtils.smoothstep(cpDist, 0.15, 1.4))
              }
            }
          } else {
            const distO = Math.hypot(wx - o.x, wz - o.z)
            const rClear =
              o.kind === 'car'
                ? 2.85
                : o.kind === 'kiosk'
                  ? 2.75
                  : o.kind === 'bench'
                    ? 1.55
                    : Math.max(o.w, o.d) * 0.56
            const ramp = o.kind === 'bench' ? 1.4 : 1.7
            if (distO < rClear + ramp) {
              padMask = Math.min(padMask, T.MathUtils.smoothstep(distO, rClear, rClear + ramp))
            }
          }
          if (padMask < 0.01) break
        }
        // Keep depot-exit resident parking pads clear at z = -15..-29
        if (wz > -30 && wz < -15) {
          for (const [px, pz, pw, pd] of [
            [-14.8, -22.2, 4.0, 6.6],
            [17.0, -22.5, 4.0, 6.6],
          ]) {
            const pDist = Math.hypot(
              Math.max(0, Math.abs(wx - px) - pw),
              Math.max(0, Math.abs(wz - pz) - pd),
            )
            if (pDist < 1.6) padMask = Math.min(padMask, T.MathUtils.smoothstep(pDist, 0.15, 1.6))
          }
        }

        // Smooth natural 3D snow drifts banking around trees, swings, climbers, sandboxes, benches & poles!
        let anchorDrift = 0
        if (padMask > 0.12) {
          for (const a of moundAnchors) {
            const distA = Math.hypot(wx - a.x, wz - a.z)
            if (distA < 3.6) {
              const t = 1 - distA / 3.6
              const boost = a.kind === 'tree' ? 0.36 : a.kind === 'bench' ? 0.16 : 0.24
              anchorDrift = Math.max(anchorDrift, t * t * boost)
            }
          }
        }

        // Real rolling courtyard snow hills (broad hills + wind-carved sastrugi drifts — NEVER flat!)
        const hillBroad =
          0.5 + 0.5 * Math.sin(wx * 0.13 + wz * 0.11 + d * 0.8) * Math.cos(wx * 0.09 - wz * 0.14 - 0.5)
        const w1 = Math.sin(wx * 0.23 + wz * 0.18) * Math.cos(wx * 0.15 - wz * 0.25)
        const w2 = Math.sin(wx * 0.54 - wz * 0.46 + 1.3) * 0.45
        const w3 = Math.cos(wx * 1.12 + wz * 0.94 - 0.7) * 0.22
        const fbm = Math.max(0, Math.min(1, 0.5 + 0.5 * (w1 * 0.58 + w2 * 0.28 + w3 * 0.16)))

        // Prominent courtyard snow hills rising in open yard spaces (dx = 7.5..24 m)
        const courtyardHill =
          T.MathUtils.smoothstep(dx, 7.2, 11.5) *
          (1 - T.MathUtils.smoothstep(dx, 24.0, 34.0)) *
          Math.pow(hillBroad, 1.35) *
          0.92
        const vergeRim = Math.exp(-((dx - 8.2) ** 2) / 3.8) * (0.24 + 0.2 * fbm)

        const mask = depotFade * crossFade * stopFade * otherGap * innerFade * outerFade * padMask
        const hillY =
          (0.06 + fbm * 0.46 + vergeRim + courtyardHill + anchorDrift) * mask +
          0.08 * Math.min(1, mask * 2.2)

        // Blend seamlessly from the exact sidewalk snow height at dx = 6.50 m into the 3D courtyard hills.
        // Tuck dx = 6.28 m just 1.5 cm under the sidewalk edge to prevent any gap or z-fighting.
        let y: number
        if (mask <= 0.02) {
          y = -0.06
        } else if (!townSidewalk && dx <= 8.4) {
          const seamBlend = 1.0 - T.MathUtils.smoothstep(dx, 6.5, 8.4)
          const seamY = dx < 6.5 ? edgeBaseY - 0.015 : edgeBaseY
          const clearFactor = Math.min(1, mask * 1.4)
          const targetEdge = -0.06 + (seamY + 0.06) * clearFactor
          y = T.MathUtils.lerp(hillY, targetEdge, seamBlend)
        } else {
          y = hillY
        }

        at.push(wx, y, wz)
        // Match isotropic 4.8 m x 4.8 m UV scale and orientation with kerbs() (v = s / 4.8)
        uv.push(wx / 4.8, s / 4.8)

        const crestT = T.MathUtils.clamp((y - 0.17) / 0.85, 0, 1)
        if (crestT < 0.48) tmp.lerpColors(cSnowShadow, cSnowMid, crestT / 0.48)
        else tmp.lerpColors(cSnowMid, cSnowCrest, (crestT - 0.48) / 0.52)
        col.push(tmp.r, tmp.g, tmp.b)
      }
    }

    for (let is = 0; is < nS; is++) {
      for (let ix = 0; ix < nX - 1; ix++) {
        const a = baseVert + is * nX + ix
        const c = a + 1
        const e = a + nX
        const f = e + 1
        if (d > 0) inds.push(a, c, e, c, f, e)
        else inds.push(a, e, c, c, e, f)
      }
    }
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(inds)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, snowVergeMat)
  mesh.receiveShadow = true
  mesh.castShadow = true
  mesh.renderOrder = 2
  return mesh
}

// Both arms of a side street, with concrete curbs, snowdrifts, and arched streetlamps.
function sideStreet(B: Batch, fine: Batch, assets: WorldAssets, s: number, b: number) {
  const at: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    inds: number[] = []
  const x = line(s, b)
  const beside = (atX: number, room: number) =>
    s > 640 && s < 1280 && Math.abs(atX - line(s, 1 - b)) < room
  for (const d of [-1, 1]) {
    const n = at.length / 3
    for (let i = 0; i <= 8; i++)
      for (let k = 0; k < 2; k++) {
        at.push(x + d * (curb - 0.1 + i * 7), 0.006 - b * 0.002, -s + d * (k ? -3.4 : 3.4))
        uv.push(k, (i * 7) / 16)
        col.push(0.92, 0.94, 0.96)
      }
    for (let i = 0; i < 8; i++) {
      const v = n + i * 2
      inds.push(v, v + 2, v + 1, v + 1, v + 2, v + 3)
    }
    for (const e of [-1, 1]) {
      const cx = x + d * 7.8
      if (!beside(cx, 8.5)) {
        fine.asset(assets, 'SnowbankCorner', cx, -0.02, -s + e * 4.8, d * 0.5 + e, 0.85, 0.8, 0.85)
      }
      for (let i = 0; i < 8; i++) {
        const atX = x + d * (9.2 + i * 6.375)
        if (beside(atX, 9.5)) continue
        B.box(0x8d9094, atX, 0.07, -s + e * 3.55, 6.375, 0.16, 0.2)
        if (i % 2 === 0)
          fine.asset(assets, 'SnowbankLong', atX, -0.02, -s + e * 4.5, Math.PI / 2, 0.72, 0.8, 0.95)
      }
    }
    const px = x + d * 24,
      pz = -s - d * 4.4
    if (beside(px, 8)) continue
    B.asset(assets, 'StreetlampMain', px, 0, pz, d > 0 ? Math.PI / 2 : -Math.PI / 2, 0.85, 0.85, 0.85)
    glow(B.group, px, 7.45, pz + d * 2.4, 7.6, 0xff9a3c, 0.56)
    glow(B.group, px, 7.45, pz + d * 2.4, 1.7, 0xffdba4, 0.88)
    B.add(flat, spill, 0xd4762c, px, 0.025, pz + d * 2.5, 20, 1, 18)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(inds)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, asphalt.material)
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  B.group.add(mesh)
}

// Sculpted winter microdistrict snow terrain with subtle elevation changes outside flat road/yard corridors
// and the river bed cut across it. Small tiles prevent depth-rounding road flicker.
function terrain() {
  const at: number[] = [],
    uv: number[] = [],
    inds: number[] = []
  const bed: [number, number][] = [
    [river[0] + 3, 0],
    [river[0] + 12, -5],
    [river[1] - 12, -5],
    [river[1] - 3, 0],
  ]
  const rows: [number, number][] = [...bed]
  for (let s = -450; s <= 2650; s += 2) if (s < bed[0][0] - 1 || s > bed[3][0] + 1) rows.push([s, 0])
  rows.sort((a, b) => a[0] - b[0])
  const across = 96
  rows.forEach(([s, baseY], i) => {
    const cx0 = line(s, 0)
    const cx1 = s > 640 && s < 1280 ? line(s, 1) : cx0
    for (let k = 0; k <= across; k++) {
      const wx = -330 + (660 * k) / across
      let y = baseY + elevation(s) - 0.025
      // Subtle winter snow embankment / sunken courtyard undulation well outside the flat road & building aprons
      if (baseY === 0 && s > 20 && (s < river[0] - 12 || s > river[1] + 12)) {
        const dRoad = Math.min(Math.abs(wx - cx0), Math.abs(wx - cx1))
        // Flat across road, sidewalks, stop huts & front courtyards (0..38m), gentle sculpted winter hills beyond
        const mask =
          T.MathUtils.smoothstep(dRoad, 34, 84) *
          T.MathUtils.smoothstep(Math.abs(s - 96 - 160 * Math.round((s - 96) / 160)), 7, 33)
        if (mask > 0.001) {
          const wave =
            0.55 * Math.sin(wx * 0.045 + s * 0.031) + 0.35 * Math.cos(wx * 0.09 - s * 0.055) + 0.25
          y += (4.8 + wave * 4.7) * mask
        }
      }
      at.push(wx, y, -s)
      uv.push(k / across, (s + 450) / 3100)
      const v = i * (across + 1) + k,
        u = v - across - 1
      if (i && k) inds.push(u - 1, u, v - 1, v - 1, u, v)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(inds)
  g.computeVertexNormals()
  return g
}

function chunk(j: number, b: number, assets: WorldAssets) {
  const B = new Batch(),
    fine = new Batch(),
    r = rng(1615 + j * 99 + b * 37),
    lightSpots: LightSpot[] = []
  const start = j * 64,
    solid = obstacles(j, b)

  for (const o of solid) {
    if (o.kind === 'building' || o.kind === 'garage' || o.kind === 'kiosk') {
      B.foundation = fine.foundation = elevation(-o.z)
      const depth = Math.abs(grade(-o.z)) * Math.max(o.d, o.w) + 0.4
      B.box(0x666762, o.x, -depth / 2, o.z, o.w, depth + 0.02, o.d, o.yaw)
    } else B.foundation = fine.foundation = undefined
    const prop = props(fine, o.x, o.z, o.yaw)
    const spread = { car: 1.9, column: 1.5, tree: 1.8, garage: 2.2, building: 4.2 }[o.kind as string]
    if (spread && o.d < 35) {
      const carAbsDx = o.kind === 'car' ? Math.abs(o.x - line(-o.z, b)) : 99
      const carOnWalk = o.kind === 'car' && -o.z >= 14 && carAbsDx >= curb + 0.82 && carAbsDx < 6.45
      const paved = o.kind === 'column' || (o.kind === 'tree' && district(-o.z) === 'town')
      const y = carOnWalk
        ? 0.204
        : paved || o.style === 'town'
          ? 0.142
          : o.kind === 'building'
            ? 0.052
            : 0.025
      const grow = o.style === 'spruce' ? 3.8 : spread
      prop(0xffffff, 0, y, 0, o.w + grow, 1, o.d + grow, shade, flat)
    }
    if (o.style === 'town') {
      for (const i of o.roll < 0.5 ? [0] : [2]) {
        const dz = o.side * (i * 6.5 - 9.4)
        prop(0xffab5c, -o.side * 9.8, 0.15, dz, 7.5, 1, 8, spill, flat)
      }
      residentialLights(lightSpots, o, o.yaw)
      town(props(B, o.x, o.z, o.yaw), o, prop)
    } else if (o.style === 'wood') {
      residentialLights(lightSpots, o, o.yaw)
      cottage(props(B, o.x, o.z, o.yaw), o, prop)
    } else if (o.style === 'tower') {
      tower(props(B, o.x, o.z, o.yaw), o)
    } else if (o.kind === 'building') {
      panelBuilding(B, fine, assets, o, r, lightSpots)
    } else if (o.kind === 'kiosk') {
      placeKiosk(B, fine, assets, o, lightSpots)
    } else if (o.kind === 'column') {
      column(prop)
    } else if (o.kind === 'tree') {
      const conifers = ['SpruceA', 'SpruceB', 'FirA', 'FirB'] as const
      const pick = Math.floor((o.roll * 97 + Math.abs(o.z) * 0.13) % conifers.length)
      const key = conifers[pick]
      // Balanced natural mid-height scaling (~7.0–10.1 m — never stunted, never towering)
      const scaleXZ = 0.88 + o.roll * 0.24
      const scaleY = 0.88 + ((o.roll * 13.7) % 1) * 0.22
      const lean = (((o.roll * 31.7) % 1) - 0.5) * 0.045
      fine.asset(
        assets,
        key,
        o.x,
        0,
        o.z,
        o.roll * Math.PI * 2,
        scaleXZ,
        scaleY,
        scaleXZ,
        0xffffff,
        lean,
      )
    } else if (o.kind === 'car') {
      const idxModel = Math.floor(o.roll * 6) % carNames.length
      const cname = carNames[idxModel]
      const pal = carPalettes[cname]
      const paint = pal[Math.floor(o.roll * 131 + Math.abs(o.z) * 0.37) % pal.length]
      // Elevate sidewalk-parked cars cleanly onto concrete slabs (or roll-tilt when straddling the curb!)
      const sCar = -o.z
      const absDx = Math.abs(o.x - line(sCar, b))
      let carY = 0.015
      let carRoll = 0
      if (sCar >= 14 && absDx > curb + 0.15 && absDx < 6.45) {
        if (absDx >= curb + 0.82) {
          carY = 0.192
        } else {
          const dir = Math.cos(o.yaw - heading(sCar, b)) >= 0 ? 1 : -1
          carY = 0.116
          carRoll = o.side * dir * 0.092
        }
      }
      if (o.roll < 0.064) parkedLights(lightSpots, o, carY)
      fine.asset(assets, cname, o.x, carY, o.z, o.yaw, 1, 1, 1, paint, carRoll)
    } else if (o.kind === 'wall') {
      if (o.style === 'utility') {
        fine.asset(assets, 'UtilityBox', o.x, 0, o.z, o.yaw + (o.side < 0 ? Math.PI : 0))
        prop(0xffffff, 0, 0.025, 0, 1.8, 1, 2.2, shade, flat)
      } else {
        wall(prop)
      }
    } else if (o.kind === 'garage') {
      // 5 weathered Soviet concrete/metal garage bays with thick snow roofs (Ref Image 1!)
      const frame = { x: o.x, z: o.z, yaw: o.yaw }
      for (let gIdx = 0; gIdx < 5; gIdx++) {
        const dz = gIdx * 3.44 - 6.88
        const pt = world(frame, 0, dz)
        B.asset(assets, 'GarageUnit', pt.x, 0, pt.z, o.yaw + Math.PI)
      }
    } else if (o.kind === 'bench') {
      // Bus-stop bench or ornate courtyard bench with snow pillows
      const scaleZ = o.d > 2.6 ? 1.8 : 1.0
      const by = Math.abs(o.x - line(-o.z)) < 7.8 ? 0.14 : 0.04
      fine.asset(
        assets,
        'CourtyardBenchDeluxe',
        o.x,
        by,
        o.z,
        o.yaw + (o.side < 0 ? Math.PI : 0),
        1,
        1,
        scaleZ,
      )
      const binPt = world({ x: o.x, z: o.z, yaw: o.yaw }, 0, o.d * 0.5 + 0.55)
      if (o.d < 2.6) fine.asset(assets, 'TrashBin', binPt.x, by, binPt.z, o.yaw)
    } else if (o.style === 'swing') {
      fine.asset(assets, 'CourtyardSwing', o.x, 0.0, o.z, o.yaw + (o.side < 0 ? Math.PI : 0))
    } else if (o.style === 'climber') {
      fine.asset(assets, 'CourtyardClimber', o.x, 0.0, o.z, o.yaw + (o.side < 0 ? Math.PI : 0))
    } else if (o.style === 'sandbox') {
      fine.asset(assets, 'CourtyardSandbox', o.x, 0.0, o.z, o.yaw)
    } else if (o.style === 'carpet') {
      fine.asset(assets, 'CourtyardCarpetRack', o.x, 0.0, o.z, o.yaw + (o.side < 0 ? Math.PI : 0))
    } else if (o.style === 'dumpster') {
      fine.asset(assets, 'DumpsterArea', o.x, 0, o.z, o.yaw + (o.side < 0 ? Math.PI : 0))
      prop(0xffffff, 0, 0.022, 0, o.w + 1.4, 1, o.d + 1.4, shade, flat)
    } else if (o.style === 'metal') {
      const segs = Math.max(1, Math.round(o.d / 3.0))
      const frame = { x: o.x, z: o.z, yaw: o.yaw }
      for (let k = 0; k < segs; k++) {
        const dz = (k - (segs - 1) / 2) * 3.0
        const pt = world(frame, 0, dz)
        fine.asset(assets, 'MetalRailing', pt.x, 0.08, pt.z, o.yaw)
      }
    } else if (o.style === 'picket') {
      for (let k = 0; k < 2; k++) {
        prop(0x59483a, 0, 0.36 + k * 0.5, 0, 0.05, 0.08, o.d)
        for (let i = k; i <= o.d * 4; i += 2)
          prop(
            i % 3 ? 0x6b5949 : 0x7d6a56,
            -0.04 * o.side,
            0.55,
            i / 4 - o.d / 2,
            0.03,
            1.1 + (i % 4) * 0.03,
            0.13,
          )
      }
    } else if (o.kind === 'fence') {
      const segs = Math.max(1, Math.round(o.d / 3.0))
      const frame = { x: o.x, z: o.z, yaw: o.yaw }
      for (let k = 0; k < segs; k++) {
        const dz = (k - (segs - 1) / 2) * 3.0
        const pt = world(frame, 0, dz)
        fine.asset(assets, 'MetalRailing', pt.x, 0.08, pt.z, o.yaw)
      }
    }
  }

  B.foundation = fine.foundation = undefined
  if (!j) depot(B, lightSpots)
  for (const [i, m] of mail.entries())
    if (m.s >= start && m.s < start + 64) collection(B, assets, i, b, lightSpots)
  for (let i = 0; i < sites.length; i++)
    if (sites[i].s === start || sites[i].s === start + 32) station(B, assets, lightSpots, i, b)

  // Contact wires, streetlamps, 3D sculpted roadside snowbanks, bushes & overhead cables
  for (let s = start; s < start + 64; s += 4) {
    const x = line(s, b),
      z = -s,
      x2 = line(s + 4, b)
    for (const d of [-0.31, 0.31]) {
      B.rod(0x1e1b19, new V(x + d, wireY(s), z), new V(x2 + d, wireY(s + 4), z - 4), 0.021)
    }

    if (s % 32 === 0) {
      details(fine, assets, s, b)
      const a = heading(s, b)
      const bridge = s >= river[0] && s < river[1]
      const zone = district(s)
      const nearStop = sites.some((st) => Math.abs(st.s - s) < 20)

      // Dense zero-empty-space street verge dressing: courtyard snowy bushes, hedges & soft wind drifts!
      // (Curb snowbanks are seamlessly sculpted in kerbs() with genuine snow normal maps & slush skirts!)
      if (!bridge && s >= 16 && s < 2280 && !crossing(s)) {
        const frame = { x, z, yaw: a }
        for (const d of [-1, 1]) {
          if (d === 1 && nearStop) continue
          if (zone === 'panel') {
            for (const dz of [-26, -15, -3]) {
              for (const ring of [11.8, 20.5]) {
                const bx = d * (ring + r() * 4.5)
                const pt = world(frame, bx, dz + (r() - 0.5) * 4)
                const busy = solid.some(
                  (o) =>
                    ['kiosk', 'car', 'garage', 'building', 'fence'].includes(o.kind) &&
                    Math.hypot(o.x - pt.x, o.z - pt.z) < 4.5,
                )
                if (!busy) {
                  const kind = r() < 0.56 ? 'SnowBush' : r() < 0.8 ? 'SnowHedge' : 'SnowDriftMound'
                  const sc = 0.82 + r() * 0.45
                  fine.asset(
                    assets,
                    kind,
                    pt.x,
                    kind === 'SnowDriftMound' ? -0.04 : 0,
                    pt.z,
                    a + r() * 6.28,
                    sc,
                    sc,
                    sc,
                  )
                }
              }
            }
          }
        }
      }

      // Depot exit side parking pads & courtyard dressing (s = 0, visible directly ahead in driver.jpg!)
      if (s === 0 && b === 0) {
        fine.add(cube, parkingAsphalt, 0xffffff, -14.8, 0.022, -22.2, 7.2, 0.03, 12.5)
        fine.add(cube, parkingAsphalt, 0xffffff, 17.0, 0.022, -22.5, 7.2, 0.03, 12.5)
        for (const [sx, sz, rot, key, sc] of [
          [-9.0, -14.5, 0.2, 'SnowbankCorner', 1.0],
          [9.2, -15.5, -0.3, 'SnowbankCorner', 1.0],
          [-9.8, -26.5, 0.0, 'SnowBush', 1.15],
          [11.0, -27.5, 1.2, 'SnowBush', 1.1],
          [-19.8, -16.0, 0.4, 'SnowHedge', 1.05],
          [21.5, -15.5, -0.4, 'SnowHedge', 1.05],
          [-12.5, 7.5, 0.8, 'SnowDriftMound', 1.15],
          [16.5, 6.5, 2.1, 'SnowDriftMound', 1.1],
          // Natural snow-covered Lithuanian spruces & silver firs framing the depot exit edges
          [-21.5, -16.5, 0.4, 'SpruceA', 0.94],
          [23.0, -15.5, 1.9, 'FirA', 0.98],
          [-25.5, -29.5, 2.4, 'FirB', 0.96],
          [26.5, -28.0, 0.8, 'SpruceB', 0.98],
        ] as const) {
          fine.asset(assets, key, sx, 0, sz, rot, sc, sc, sc)
        }
      }

      // Streetlamp poles & trolleybus span wires
      const polesAtS: Box[] = []
      for (const d of [-1, 1]) {
        const pole = solid.find((o) => o.kind === 'pole' && o.side === d && Math.abs(o.z - z) < 6)
        if (!pole) continue
        polesAtS.push(pole)
        const { x: px, z: pz } = pole
        const hasLamp = d === (s % 64 === 0 ? -1 : 1)

        if (hasLamp) {
          // Sculpted Blender arched concrete/steel streetlamp with glowing amber sodium luminaire & snow cap!
          const lampYaw = d > 0 ? 0 : Math.PI
          B.asset(assets, 'StreetlampMain', px, 0, pz, lampYaw)
          const lx = px - d * 2.96
          const ly = 8.65
          B.add(veil, air, 0xff9838, lx, 4.35, pz, 10, 8.68, 1)
          // Layered warm amber sodium-vapor glow halo
          glow(B.group, lx, ly, pz, 7.6, 0xff9838, 0.36)
          glow(B.group, lx, ly, pz, 1.85, 0xffd28a, 0.85)
          // Additive warm ground pool for distant lamps beyond the active light pool
          B.add(flat, pool, 0xee842c, lx, 0.155, pz, 24, 1, 28)
          lightSpots.push({
            kind: 'street',
            yaw: lampYaw,
            x: lx,
            y: 7.85,
            z: pz,
            color: 0xff9838,
            intensity: 310,
            distance: 32,
            priority: 2,
          })
        } else {
          // Contact-line suspension pole with concrete footing & snow collar
          B.rod(0x666569, new V(px, 0, pz), new V(px, 8.36, pz), 0.122)
          B.rod(0x55565a, new V(px, 0, pz), new V(px, 1.15, pz), 0.17)
          B.rod(white, new V(px, 0.1, pz), new V(px, 0.24, pz), 0.36)
          fine.box(0x3f4145, px - d * 0.13, 0.75, pz, 0.06, 0.42, 0.14)
        }
        // Trolleybus overhead wire suspension cross-span
        B.rod(iron, new V(px, 6.659, pz), new V(x, 5.93, z), 0.015)
        B.rod(iron, new V(x + 0.31 * d, 5.66, z), new V(x + 0.31 * d, 5.99, z), 0.035)
      }
      // Subtle sagging overhead utility cable spanning across to roadside buildings / next pole
      if (polesAtS.length === 2 && !bridge && s > 0) {
        saggingCable(
          fine,
          new V(polesAtS[0].x, 7.25, polesAtS[0].z),
          new V(polesAtS[1].x, 7.25, polesAtS[1].z),
          0.42,
        )
      }
    }
  }

  // Individual non-identical 1.0 m intact, worn, chipped, cracked & broken 3D concrete curb stones!
  placeCurbStones(fine, assets, start, b)

  // Narrow 3D sculpted packed-snow winter road with deep carved wheel grooves + concrete sidewalks + courtyard snow hills!
  const street = buildSnowRoad(start, b)
  B.group.add(street, kerbs(start, b, solid))
  const snowVerge = sculptedSnowVerge(start, b, solid)
  if (snowVerge) B.group.add(snowVerge)
  for (const s of [start, start + 32]) if (crossing(s)) sideStreet(B, fine, assets, s, b)

  const section = B.finish()
  const extra = fine.finish()
  extra.name = 'near'
  section.add(extra)
  // Deform only the unique world-space strips. Shared Blender geometry stays in local space.
  section.traverse((obj) => {
    if (obj instanceof T.InstancedMesh) return
    if (obj instanceof T.Sprite || (obj instanceof T.Mesh && obj.geometry instanceof T.PlaneGeometry)) {
      obj.position.y += elevation(-obj.position.z)
    } else if (obj instanceof T.Mesh) {
      const attr = obj.geometry.getAttribute('position')
      for (let v = 0; v < attr.count; v++) attr.setY(v, attr.getY(v) + elevation(-attr.getZ(v)))
      obj.geometry.computeVertexNormals()
      obj.geometry.computeBoundingSphere()
    }
  })
  for (const l of lightSpots) l.y += elevation(-l.z)
  section.userData.lightSpots = lightSpots
  return section
}

// Distant mist-veiled Vilnius winter skyline silhouette (Neris valley hills, far panel estates, church spires, TV tower)
function skyline() {
  const map = canvas(4096, 256, (g) => {
    const r = rng(1994),
      floor = 256

    // 1. Soft distant wooded winter hills dissolving into #0b101b night mist
    g.fillStyle = 'rgba(11, 16, 27, 0.56)'
    g.beginPath()
    g.moveTo(0, floor)
    for (let x = 0; x <= 4096; x += 32) {
      const th = (x / 4096) * Math.PI * 2
      const hill =
        28 + 14 * Math.sin(th * 3 + 0.6) + 9 * Math.cos(th * 7 - 1.2) + 5 * Math.sin(th * 13 + 2.1)
      g.lineTo(x, floor - hill)
    }
    g.lineTo(4096, floor)
    g.closePath()
    g.fill()

    // 2. Two misty depth bands of distant Soviet panel blocks softened into #0b101b night haze
    for (const [tone, low, high] of [
      ['rgba(11, 16, 27, 0.52)', 20, 66],
      ['rgba(10, 14, 24, 0.74)', 12, 46],
    ] as const) {
      g.fillStyle = tone
      for (let x = 0; x < 4096;) {
        const w = 30 + r() * 78,
          h = low + r() ** 1.8 * (high - low)
        g.fillRect(x, floor - h, w, h)
        if (r() < 0.16) {
          g.beginPath()
          g.moveTo(x, floor - h)
          g.lineTo(x + w / 2, floor - h - w * 0.22)
          g.lineTo(x + w, floor - h)
          g.fill()
        }
        x += w + r() * 18
      }
    }

    // 3. Soft, mist-diffused distant city window specks (mostly dark, tungsten + TV blue + dim green)
    for (let i = 0; i < 420; i++) {
      const wx = r() * 4096,
        wy = floor - 8 - r() ** 2.0 * 40
      const rad = 2.2 + r() * 3.0
      const gr = g.createRadialGradient(wx, wy, 0.4, wx, wy, rad)
      const roll = r()
      const tint =
        roll < 0.66
          ? 'rgba(255, 210, 138, 0.28)'
          : roll < 0.86
            ? 'rgba(122, 168, 255, 0.22)'
            : 'rgba(184, 230, 200, 0.18)'
      gr.addColorStop(0, tint)
      gr.addColorStop(1, 'rgba(11, 16, 27, 0)')
      g.fillStyle = gr
      g.fillRect(wx - rad, wy - rad, rad * 2, rad * 2)
    }

    // 4. Subtle distant Vilnius baroque church towers veiled in night mist
    g.fillStyle = 'rgba(11, 16, 27, 0.68)'
    for (const x of [1500, 1530, 2640, 3370, 3398, 420]) {
      g.fillRect(x, floor - 64, 13, 64)
      g.beginPath()
      g.ellipse(x + 6.5, floor - 64, 8, 8, 0, Math.PI, 0)
      g.fill()
      g.fillRect(x + 3.5, floor - 80, 6, 14)
      g.fillRect(x + 6, floor - 93, 1.5, 15)
    }

    // 5. Distant Vilnius TV tower in Karoliniškės haze with softly diffused red aviation beacons
    const x = 2310
    g.fillStyle = 'rgba(11, 16, 27, 0.72)'
    g.beginPath()
    g.moveTo(x - 10, floor)
    g.lineTo(x - 3.2, floor - 96)
    g.lineTo(x + 3.2, floor - 96)
    g.lineTo(x + 10, floor)
    g.fill()
    g.beginPath()
    g.ellipse(x, floor - 98, 13, 4.8, 0, 0, Math.PI * 2)
    g.fill()
    g.fillRect(x - 8, floor - 106, 16, 7)
    g.fillRect(x - 2.2, floor - 144, 4.4, 38)
    g.fillRect(x - 1.1, floor - 174, 2.2, 30)
    for (const y of [174, 142, 114]) {
      const bg = g.createRadialGradient(x, floor - y, 0.8, x, floor - y, 8)
      bg.addColorStop(0, 'rgba(255, 108, 84, 0.62)')
      bg.addColorStop(0.4, 'rgba(255, 62, 46, 0.20)')
      bg.addColorStop(1, 'rgba(255, 62, 46, 0)')
      g.fillStyle = bg
      g.fillRect(x - 8, floor - y - 8, 16, 16)
    }

    // 6. Soft vertical mist-veil wash matching #0b101b FogExp2
    const veil = g.createLinearGradient(0, floor - 72, 0, floor)
    veil.addColorStop(0, 'rgba(11, 16, 27, 0)')
    veil.addColorStop(0.65, 'rgba(11, 16, 27, 0.45)')
    veil.addColorStop(1, 'rgba(11, 16, 27, 0.86)')
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = veil
    g.fillRect(0, floor - 72, 4096, 72)
    g.globalCompositeOperation = 'source-over'
  })
  map.wrapS = T.RepeatWrapping
  const mesh = new T.Mesh(
    new T.CylinderGeometry(230, 230, 74, 48, 1, true),
    new T.MeshBasicMaterial({
      map,
      side: T.BackSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      fog: false,
    }),
  )
  mesh.position.y = 33
  mesh.renderOrder = -1
  return mesh
}

export class City {
  far = skyline()
  sky = sky()
  chunks = new Map<string, T.Group>()
  readonly illumination: DistrictLights
  get lamps() {
    return this.illumination.weather
  }
  ground = new T.Mesh(terrain(), snowfield)
  water = riverSurface()

  constructor(
    public scene: T.Scene,
    public assets: WorldAssets,
  ) {
    this.ground.receiveShadow = true
    this.ground.renderOrder = 2
    this.illumination = new DistrictLights(scene)
    scene.add(this.ground, this.water, this.far, this.sky)
  }

  update(s: number, b: number, range: number, t = 0, storm = 0.38, focusX = line(s, b)) {
    const px = line(s, b)
    const pz = -s
    // Rows are spaced 2 m apart except for the river cut. Keep an extra
    // 100 m of rows beyond it, including the few metres of camera offset.
    const stride = 96 * 6
    this.ground.geometry.setDrawRange(
      Math.max(0, Math.floor((s + 450 - 310) / 2)) * stride,
      305 * stride,
    )
    current.value = t
    airTime.value = t
    airWind.value = storm
    this.far.position.x = px
    this.far.position.z = pz
    this.far.position.y = elevation(s)
    const su = this.sky.userData.skyUniforms as
      { uTime: { value: number }; uStorm: { value: number }; uFogColor: { value: T.Color } } | undefined
    if (su) {
      su.uTime.value = t
      su.uStorm.value = storm
    }

    const j = Math.floor(s / 64),
      active = new Set<string>()
    for (let i = j - range; i <= j + range; i++)
      for (const side of i >= 10 && i < 20 ? [0, 1] : [0]) {
        const key = i + ':' + side
        active.add(key)
        if (!this.chunks.has(key)) {
          const group = chunk(i, side, this.assets)
          this.scene.add(group)
          this.chunks.set(key, group)
        }
      }

    // Collect local light candidates from visible nearby chunks
    const candidates: (LightSpot & { score: number; dist: number })[] = []
    if (Math.abs(s) < 42) {
      const dDepot = Math.hypot(1.9 - px, -10 - pz)
      candidates.push({
        x: 1.9,
        y: 5.1,
        z: -10,
        color: 0xb9dbff,
        intensity: 115,
        distance: 22,
        priority: 3,
        dist: dDepot,
        score: dDepot - 16,
      })
    }

    for (const [key, g] of this.chunks) {
      // Keep two spare sections for reversing. The Blender geometry and
      // materials are shared, only the instance buffers belong to this chunk.
      const index = Number(key.split(':')[0])
      if (Math.abs(index - j) > range + 2) {
        this.scene.remove(g)
        this.chunks.delete(key)
        g.traverse((o) => {
          if (o instanceof T.InstancedMesh) o.dispose()
          else if (o instanceof T.Sprite) o.material.dispose()
          else if (o instanceof T.Mesh) {
            o.geometry.dispose()
            if (o.geometry instanceof T.PlaneGeometry) o.material.dispose()
          }
        })
        continue
      }
      g.visible = active.has(key)
      if (!g.visible) continue
      const distChunk = Math.abs(index * 64 + 32 - s)
      // Stop drawing distant geometry once it has disappeared into the fog.
      const reach = 2.28 / ((this.scene.fog as T.FogExp2)?.density || 0.02)
      g.visible = distChunk < reach + 53
      if (!g.visible) continue
      const near = g.getObjectByName('near')!
      near.visible = distChunk < Math.min(reach + 35, range === 1 ? 82 : 134)
      for (const layer of [g, near]) {
        for (const o of layer.children) {
          if (!(o instanceof T.Sprite) || o.userData.halo === undefined) continue
          const d = Math.hypot(o.position.x - px, o.position.z - pz)
          o.material.opacity =
            o.userData.halo * (1 - T.MathUtils.smoothstep(d, reach * 0.24, reach * 0.96))
          o.visible = o.material.opacity > 0.003
        }
      }
      if (distChunk < 228) {
        const spots = (g.userData.lightSpots as LightSpot[] | undefined) || []
        for (const sp of spots) {
          const d = Math.hypot(sp.x - focusX, sp.z - pz)
          if (d < (sp.room ? 96 : 198)) {
            const source = illuminate(sp)
            if (!source) continue
            // Bias slightly in front of travel direction and prioritize kiosks & streetlamps
            const aheadBonus = sp.z < pz ? 6 : 0
            candidates.push({ ...source, dist: d, score: d - sp.priority * 6 - aheadBonus })
          }
        }
      }
    }

    candidates.sort((a, c) => a.score - c.score)
    this.illumination.update(candidates)
  }
}

export { asphalt, carNames, carPalettes, electric, signalDisc, signalHood, visor }
