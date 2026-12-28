import * as T from 'three'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { wheelX, wheelZ } from '../shared/suspension.ts'
import { clamp, world } from '../shared/route.ts'
import type { Bus } from '../shared/vehicle.ts'
import { rng } from './art.ts'

// Cosmetic spray uses only the rendered contacts. World-space droplets
// keep their initial velocity after the vehicle turns away.
export class Slush {
  private random = rng(272)
  private batch = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ color: 0xffffff }),
    224,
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
  private fraction = [0, 0, 0, 0]
  private dummy = new T.Object3D()
  private color = new T.Color()
  private last = -1
  constructor(scene: T.Scene) {
    this.batch.frustumCulled = false
    this.batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.batch.count = 0
    scene.add(this.batch)
  }
  reset() {
    this.bits.length = this.batch.count = 0
    this.fraction.fill(0)
    this.last = -1
  }
  update(bus: Bus, time: number) {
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
      this.fraction[i] += dt * spray * 132
      const side = Math.sign(wheelX(i))
      const p = world(bus, wheelX(i) + side * (i < 2 ? 0.13 : 0.19), wheelZ(bus.model, i))
      while (this.fraction[i] >= 1) {
        this.fraction[i]--
        if (this.bits.length >= this.batch.instanceMatrix.count) continue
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
          size: 0.012 + r() * 0.025,
          wet: w.wet + r() * 0.45,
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
      this.batch.setMatrixAt(n, o.matrix)
      this.batch.setColorAt(n++, this.color.setHex(0xc0c7ca).multiplyScalar(1 - 0.51 * a.wet))
    }
    this.bits.length = this.batch.count = n
    if (n) {
      this.batch.instanceMatrix.needsUpdate = true
      this.batch.instanceColor!.needsUpdate = true
    }
  }
}
