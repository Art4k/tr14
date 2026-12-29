import * as T from 'three/webgpu'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { wheelX, wheelZ } from '../shared/suspension.ts'
import { clamp, world } from '../shared/route.ts'
import type { Bus } from '../shared/vehicle.ts'
import { fade, rng } from './art.ts'

// Two-layer winter tyre spray: denser damp slush clumps plus soft, camera-facing
// translucent spray mist driven by wheel speed, slip and local slurry fraction.
export class Slush {
  private random = rng(272)
  private clumps = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.0 }),
    160,
  )
  private mist = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      color: 0xffffff,
      map: fade(),
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
    128,
  )
  private bits: {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    ground: number
    size: number
    wet: number
  }[] = []
  private puffs: {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    age: number
    life: number
    size: number
    wet: number
  }[] = []
  private fraction = [0, 0, 0, 0]
  private mistFrac = [0, 0, 0, 0]
  private dummy = new T.Object3D()
  private color = new T.Color()
  private last = -1
  constructor(scene: T.Scene) {
    for (const m of [this.clumps, this.mist]) {
      m.frustumCulled = false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.count = 0
      scene.add(m)
    }
    this.mist.renderOrder = 2
  }
  reset() {
    this.bits.length = this.puffs.length = 0
    this.clumps.count = this.mist.count = 0
    this.fraction.fill(0)
    this.mistFrac.fill(0)
    this.last = -1
  }
  update(bus: Bus, time: number, camera?: T.Camera) {
    const dt = time - this.last
    if (dt < 0 || dt > 0.3) this.reset()
    this.last = time
    if (dt <= 0 || dt > 0.3) return
    const r = this.random,
      wheel = C.wheel
    const sin = Math.sin(bus.yaw),
      cos = Math.cos(bus.yaw)
    for (const [i, w] of bus.dynamics.wheels.entries()) {
      if (!w.load || !w.depth) continue
      const spin = w.omega * wheel.radius
      const slip = spin - bus.v
      const force = Math.min(16, Math.abs(bus.v) + Math.abs(slip) * 0.7)
      const spray = clamp((force - 1) / 7, 0, 1) * clamp((w.depth - 0.55 * w.sink) / 0.085, 0, 1)
      if (!spray) continue
      this.fraction[i] += dt * spray * 110
      this.mistFrac[i] += dt * spray * 34
      const side = Math.sign(wheelX(i))
      const p = world(bus, wheelX(i) + side * (i < 2 ? 0.13 : 0.19), wheelZ(bus.model, i))
      while (this.fraction[i] >= 1) {
        this.fraction[i]--
        if (this.bits.length >= this.clumps.instanceMatrix.count) continue
        const across = side * (0.35 + r() * 1.95) * spray + bus.dynamics.side * 0.33
        const back = -bus.v * 0.2 + clamp(slip, -12, 12) * 0.42 + Math.sign(spin) * r() * 1.2
        const lag = dt * r() * bus.v
        this.bits.push({
          x: p.x + lag * sin,
          y: w.ground + 0.05,
          z: p.z + lag * cos,
          vx: across * cos + back * sin,
          vy: (0.55 + 1.9 * r()) * Math.sqrt(spray),
          vz: back * cos - across * sin,
          ground: w.ground,
          size: 0.011 + r() * 0.022,
          wet: clamp(w.wet + r() * 0.35, 0, 1),
        })
      }
      while (this.mistFrac[i] >= 1) {
        this.mistFrac[i]--
        if (this.puffs.length >= this.mist.instanceMatrix.count) continue
        const across = side * (0.28 + r() * 0.9) * spray
        const back = -bus.v * 0.32 + clamp(slip, -8, 8) * 0.25
        this.puffs.push({
          x: p.x + (r() - 0.5) * 0.2,
          y: w.ground + 0.12 + r() * 0.18,
          z: p.z + (r() - 0.5) * 0.2,
          vx: across * cos + back * sin,
          vy: 0.42 + r() * 0.58,
          vz: back * cos - across * sin,
          age: 0,
          life: 0.45 + r() * 0.4,
          size: 0.24 + r() * 0.22,
          wet: clamp(w.wet, 0, 1),
        })
      }
    }
    const o = this.dummy
    let n = 0
    for (const a of this.bits) {
      a.x += a.vx * dt
      a.z += a.vz * dt
      a.y += (a.vy - 0.5 * C.gravity * dt) * dt
      a.vy -= C.gravity * dt
      if (a.y < a.ground) continue
      this.bits[n] = a
      o.position.set(a.x, a.y, a.z)
      o.scale.set(a.size, a.size * 0.61, a.size * 1.35)
      o.rotation.set(a.y * 5, a.x * 8, a.z)
      o.updateMatrix()
      this.clumps.setMatrixAt(n, o.matrix)
      // Blend from cold white powder toward dark brown-grey slush as slurry rises.
      this.clumps.setColorAt(
        n++,
        this.color.setRGB(
          0.77 - 0.47 * a.wet,
          0.81 - 0.53 * a.wet,
          0.84 - 0.58 * a.wet,
        ),
      )
    }
    this.bits.length = this.clumps.count = n
    if (n) {
      this.clumps.instanceMatrix.needsUpdate = true
      this.clumps.instanceColor!.needsUpdate = true
    }

    let m = 0
    for (const p of this.puffs) {
      p.age += dt
      if (p.age >= p.life) continue
      const k = p.age / p.life
      const drag = Math.exp(-dt * 2.4)
      p.vx *= drag
      p.vz *= drag
      p.vy *= Math.exp(-dt * 1.6)
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      this.puffs[m] = p
      o.position.set(p.x, p.y, p.z)
      if (camera) o.quaternion.copy(camera.quaternion)
      else o.rotation.set(0, 0, 0)
      const s = p.size * (0.75 + k * 1.9)
      o.scale.setScalar(s)
      o.updateMatrix()
      this.mist.setMatrixAt(m, o.matrix)
      const fadeOut = (1 - k) * (1 - k)
      this.mist.setColorAt(
        m++,
        this.color
          .setRGB(0.68 - 0.34 * p.wet, 0.74 - 0.42 * p.wet, 0.8 - 0.48 * p.wet)
          .multiplyScalar(fadeOut),
      )
    }
    this.puffs.length = this.mist.count = m
    if (m) {
      this.mist.instanceMatrix.needsUpdate = true
      this.mist.instanceColor!.needsUpdate = true
    }
  }
}
