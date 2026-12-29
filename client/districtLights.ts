import * as T from 'three/webgpu'
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js'
import { optics, PhotometricLamp } from './photometry.ts'
import { world, type Pose } from '../shared/route.ts'
import { pref } from './text.ts'

T.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init())

export type LightSpot = {
  x: number
  y: number
  z: number
  color: number
  intensity: number
  distance: number
  priority: number
  kind?: 'street' | 'sconce' | 'shop' | 'room' | 'headlamp'
  yaw?: number
  width?: number
  room?: number
}
type Candidate = LightSpot & { dist: number }

export function parkedLights(spots: LightSpot[], car: Pose, base: number) {
  for (const side of [-1, 1])
    spots.push({
      ...world(car, 0.64 * side, -2.36),
      y: base + 0.65,
      yaw: car.yaw,
      kind: 'headlamp',
      color: 0xffe6c6,
      intensity: 320,
      distance: 26,
      priority: 1,
    })
}

// Encode the cosine ramp used by the clustered pass in four floats.
// Snow and fog use this lobe too, with a softened edge for the IES lamps.
const axis = new T.Vector3()
export function lightCone(light: T.Light, cone: T.Vector4) {
  if (light instanceof T.SpotLight) {
    const edge = Math.cos(light.angle)
    const inner = Math.cos(light.angle * (1 - Math.max(light.penumbra, 0.34)))
    const scale = 1 / Math.max(0.001, inner - edge)
    axis.subVectors(light.target.position, light.position).normalize().multiplyScalar(scale)
    cone.set(axis.x, axis.y, axis.z, edge * scale)
  } else {
    axis.set(0, 0, -1).applyQuaternion(light.quaternion)
    cone.set(axis.x, axis.y, axis.z, 0)
  }
}

function fixture(profile: T.Texture, angle: number) {
  const l = new PhotometricLamp(0xffe1ad, 0, 32, angle)
  l.iesMap = profile
  l.position.set(0, -100, 0)
  l.target.position.set(0, -101, 0)
  return l
}

// The Three clustered implementation culls unshadowed local lights in 3D.
// IES and LTC need dedicated shader nodes. Keep their slot counts fixed while
// moving the closest emitters between the analytic and clustered pools.
export class DistrictLights {
  readonly street = [fixture(optics.street, 1.34), fixture(optics.street, 1.34)]
  readonly sconces = [fixture(optics.sconce, 1.05), fixture(optics.sconce, 1.05)]
  readonly headlights = [fixture(optics.projector, 0.52), fixture(optics.projector, 0.52)]
  readonly shops = [new T.RectAreaLight(), new T.RectAreaLight()]
  readonly local = Array.from({ length: 384 }, () => new T.SpotLight(0xffffff, 0, 1, 1.48, 0.85))
  readonly lamps = [...this.street, ...this.sconces, ...this.headlights, ...this.shops, ...this.local]
  readonly sources: LightSpot[] = []
  readonly weather: T.Light[] = []
  constructor(scene: T.Scene) {
    for (const light of this.street) {
      light.shadow.autoUpdate = false
      light.shadow.needsUpdate = true
      light.shadow.mapSize.set(1024, 1024)
      light.shadow.camera.near = 0.25
      light.shadow.normalBias = 0.025
      light.shadow.bias = -0.00025
    }
    for (const l of this.lamps) {
      if (l instanceof T.SpotLight) scene.add(l.target)
      scene.add(l)
    }
  }

  update(candidates: Candidate[]) {
    let poles = 0,
      doors = 0,
      cars = 0,
      signs = 0,
      clustered = 0
    const cap = [40, 110, 240, this.local.length][pref.quality]
    this.sources.length = this.weather.length = 0
    const weather = (light: T.Light, dist: number) => {
      // Prefer lights with a visible contribution to nearby snow and fog.
      // Keep street lamps in the budget on densely populated facades.
      light.userData.rank = (64 + dist * dist) / Math.sqrt(Math.max(0.01, light.intensity))
      this.weather.push(light)
    }
    for (const light of this.lamps) light.intensity = 0
    for (const s of candidates) {
      const room = s.kind === 'room',
        shop = s.kind === 'shop'
      const range = room ? 96 : shop ? 82 : s.kind === 'sconce' ? 100 : 198
      const fade = 1 - T.MathUtils.smoothstep(s.dist, range * 0.68, range)
      if (!fade) continue
      if (s.kind !== 'headlamp') this.sources.push(s)
      const yaw = s.yaw ?? 0
      const dx = -Math.sin(yaw),
        dz = -Math.cos(yaw)
      const power = fade * s.intensity
      let emitted = 0
      let l: T.IESSpotLight | undefined
      if (s.kind === 'street' && poles < this.street.length) l = this.street[poles++]
      if (s.kind === 'sconce' && doors < this.sconces.length) l = this.sconces[doors++]
      if (s.kind === 'headlamp') {
        if (cars >= this.headlights.length) continue
        l = this.headlights[cars++]
      }
      if (l) {
        const car = s.kind === 'headlamp',
          road = s.kind === 'street'
        if (l.position.x !== s.x || l.position.y !== s.y || l.position.z !== s.z)
          l.shadow.needsUpdate = true
        l.position.set(s.x, s.y, s.z)
        // The small horizontal offset fixes the orientation of the asymmetric
        // street optic around vertical, even on a perfectly level road.
        const tilt = car ? 1 : road ? 0.035 : 0.31
        l.target.position.set(s.x + dx * tilt, s.y - (car ? 0.095 : 1), s.z + dz * tilt)
        l.distance = s.distance
        l.color.setHex(s.color)
        emitted = car ? 1 : 1 - T.MathUtils.smoothstep(s.dist, 18, 42)
        l.intensity = power * emitted * (road ? 2.45 : car ? 1 : 2.2)
        if (emitted > 0.5) weather(l, s.dist)
      } else if (shop && signs < this.shops.length) {
        const panel = this.shops[signs++]
        panel.position.set(s.x, s.y, s.z)
        panel.lookAt(s.x + dx, s.y - 0.18, s.z + dz)
        panel.color.setHex(s.color)
        panel.width = s.width ?? 3
        panel.height = 1.86
        emitted = 1 - T.MathUtils.smoothstep(s.dist, 24, 46)
        panel.intensity = (power * emitted) / (panel.width * panel.height)
        if (emitted > 0.5) weather(panel, s.dist)
      }
      if (emitted < 1 && clustered < cap) {
        const light = this.local[clustered++]
        light.position.set(s.x, s.y, s.z)
        // Clustered spots confine the spill to the exterior half-space.
        // Tilt towards the receiving snow. Avoid lighting the glass itself.
        const wall = room || shop || s.kind === 'sconce'
        light.target.position.set(s.x + (wall ? dx : 0), s.y - (wall ? 0.34 : 1), s.z + (wall ? dz : 0))
        light.angle = wall ? 1.49 : 1.43
        light.penumbra = wall ? 0.92 : 0.52
        light.distance = s.distance
        light.color.setHex(s.color)
        light.intensity = power * (1 - emitted)
        if (emitted <= 0.5) weather(light, s.dist)
      }
    }
    this.weather.sort((a, b) => a.userData.rank - b.userData.rank)
    for (let i = 0; i < this.local.length; i++) {
      this.local[i].visible = i < clustered
      this.local[i].target.visible = i < clustered
    }
    document.body.dataset.clustered = String(clustered)
    document.body.dataset.photometric = [this.street, this.sconces, this.headlights, this.shops]
      .map((group) => group.filter((l) => l.intensity > 0).length)
      .join(',')
  }
}
