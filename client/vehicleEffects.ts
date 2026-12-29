import * as T from 'three/webgpu'
import { contact, type Bus } from '../shared/vehicle.ts'
import { world } from '../shared/route.ts'
import { fade, rng } from './art.ts'

// Vehicle-specific winter atmosphere: cold diesel condensation plume on the
// Ikarus 260 tailpipe and brief catenary icing arcs/sparks on the Škoda 14Tr.
export class VehicleEffects {
  private random = rng(914)
  private exhaust = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      color: 0xffffff,
      map: fade(),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    48,
  )
  private sparks = new T.InstancedMesh(
    new T.BoxGeometry(0.018, 0.018, 0.26),
    new T.MeshBasicMaterial({
      color: 0xd0e8ff,
      transparent: true,
      opacity: 0.92,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    16,
  )
  readonly arcLight = new T.PointLight(0xaad6ff, 0, 12, 2)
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
  }[] = []
  private bits: {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    age: number
    life: number
  }[] = []
  private dummy = new T.Object3D()
  private color = new T.Color()
  private emitAcc = 0
  private sparkCooldown = 1.6
  private last = -1

  constructor(scene: T.Scene) {
    for (const m of [this.exhaust, this.sparks]) {
      m.frustumCulled = false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.count = 0
      scene.add(m)
    }
    this.exhaust.renderOrder = 2
    this.sparks.renderOrder = 3
    scene.add(this.arcLight)
  }

  reset() {
    this.puffs.length = this.bits.length = 0
    this.exhaust.count = this.sparks.count = 0
    this.arcLight.intensity = 0
    this.emitAcc = 0
    this.sparkCooldown = 1.6
    this.last = -1
  }

  update(bus: Bus, baseY: number, time: number, storm: number, camera: T.Camera) {
    const dt = time - this.last
    if (dt < 0 || dt > 0.3) this.reset()
    this.last = time
    if (dt <= 0 || dt > 0.3) return

    const r = this.random
    const sin = Math.sin(bus.yaw),
      cos = Math.cos(bus.yaw)

    // Ikarus 260 cold-weather diesel exhaust plume from rear-left tailpipe.
    if (bus.model === 'ikarus' && bus.power) {
      const load = Math.min(2.6, 0.55 + Math.abs(bus.v) * 0.14 + Math.max(0, bus.acc) * 0.85)
      this.emitAcc += dt * (8 + load * 7)
      const pipe = world(bus, -0.92, 5.56)
      while (this.emitAcc >= 1) {
        this.emitAcc--
        if (this.puffs.length >= this.exhaust.instanceMatrix.count) continue
        const push = 1.1 + load * 0.9 + r() * 0.5
        this.puffs.push({
          x: pipe.x + (r() - 0.5) * 0.08,
          y: baseY + 0.42 + (r() - 0.5) * 0.06,
          z: pipe.z + (r() - 0.5) * 0.08,
          vx: sin * push + 0.45 * (0.4 + storm) + (r() - 0.5) * 0.35,
          vy: 0.32 + r() * 0.38,
          vz: cos * push + 0.25 * (0.4 + storm) + (r() - 0.5) * 0.35,
          age: 0,
          life: 1.1 + r() * 0.9,
          size: 0.22 + r() * 0.14,
        })
      }
    }

    // Škoda 14Tr catenary icing arcs when running under throttle on frosty overhead wire.
    this.arcLight.intensity *= Math.exp(-dt * 18)
    if (
      bus.model === 'skoda' &&
      !bus.district &&
      bus.power &&
      bus.poles[0] &&
      bus.poles[1] &&
      Math.abs(bus.v) > 2.2 &&
      (bus.acc > 0.2 || storm > 0.4)
    ) {
      this.sparkCooldown -= dt * (1 + storm * 1.4 + Math.max(0, bus.acc) * 0.7)
      if (this.sparkCooldown <= 0) {
        this.sparkCooldown = 1.3 + r() * 2.8
        const shoe = contact(bus, r() > 0.5 ? 1 : 0)
        this.arcLight.position.set(shoe.x, shoe.y - 0.08, shoe.z)
        this.arcLight.intensity = 42 + r() * 58
        for (let i = 0; i < 8; i++) {
          if (this.bits.length >= this.sparks.instanceMatrix.count) break
          this.bits.push({
            x: shoe.x,
            y: shoe.y,
            z: shoe.z,
            vx: (r() - 0.5) * 4.5 + sin * Math.abs(bus.v) * 0.2,
            vy: -0.6 + r() * 2.4,
            vz: (r() - 0.5) * 4.5 + cos * Math.abs(bus.v) * 0.2,
            age: 0,
            life: 0.14 + r() * 0.18,
          })
        }
      }
    }

    const o = this.dummy
    let n = 0
    for (const p of this.puffs) {
      p.age += dt
      if (p.age >= p.life) continue
      const k = p.age / p.life
      const drag = Math.exp(-dt * 1.3)
      p.vx *= drag
      p.vz *= drag
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      this.puffs[n] = p
      o.position.set(p.x, p.y, p.z)
      o.quaternion.copy(camera.quaternion)
      o.scale.setScalar(p.size * (0.8 + k * 3.1))
      o.updateMatrix()
      this.exhaust.setMatrixAt(n, o.matrix)
      const alpha = Math.sin(k * Math.PI) * 0.72 + (1 - k) * 0.28
      this.exhaust.setColorAt(n++, this.color.setRGB(0.68, 0.72, 0.78).multiplyScalar(alpha))
    }
    this.puffs.length = this.exhaust.count = n
    if (n) {
      this.exhaust.instanceMatrix.needsUpdate = true
      this.exhaust.instanceColor!.needsUpdate = true
    }

    let s = 0
    for (const b of this.bits) {
      b.age += dt
      if (b.age >= b.life) continue
      b.vy -= 9.8 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      this.bits[s] = b
      o.position.set(b.x, b.y, b.z)
      o.lookAt(b.x + b.vx, b.y + b.vy, b.z + b.vz)
      const k = 1 - b.age / b.life
      o.scale.set(k, k, 0.6 + k * 0.8)
      o.updateMatrix()
      this.sparks.setMatrixAt(s, o.matrix)
      this.sparks.setColorAt(s++, this.color.setRGB(0.75 + 0.25 * k, 0.9, 1.0).multiplyScalar(k))
    }
    this.bits.length = this.sparks.count = s
    if (s) {
      this.sparks.instanceMatrix.needsUpdate = true
      this.sparks.instanceColor!.needsUpdate = true
    }
  }
}
