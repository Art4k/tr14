import { clamp, local, world, type Pose, type Point } from '../shared/route.ts'
import { blockedAt, bridgeRise, gap, roadsAt } from '../shared/baltGeo.ts'
import { blocked, near } from '../shared/obstacles.ts'
import { fleet, type Model } from '../shared/fleet.ts'

type Vehicle = Pose & { model: Model; district: boolean; rise: number }

// A short sweep protects the near plane as well as the camera centre.
// Retract along the actual orbit direction so the framing stays centred.
export function chasePosition(
  bus: Vehicle,
  yaw: number,
  pitch: number,
  base: number,
  height: (p: Point) => number,
) {
  const orbit = { x: bus.x, z: bus.z, yaw }
  const boxes = bus.district ? null : near(-bus.z)
  let camera: Point = bus
  let ceiling = Infinity
  let minimum = -Infinity
  const steps = 48
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const p = world(orbit, -3.37 * t, 11.83 * t)
    if (boxes ? p.z > 12.93 || blocked(boxes, p) : blockedAt(p.x, p.z, 0.38)) break
    const floor = height(p)
    // Keep an underpass camera below the 90 cm concrete deck. A bus
    // travelling on the upper level has a separate elevation offset.
    if (bus.district && bus.rise < 0.34) {
      let roof = Infinity
      for (const l of roadsAt(p.x, p.z)) {
        const y = bridgeRise(l.way, p.x, p.z)
        if (y > 4.8 && gap(l, p.x, p.z) < l.way[4] / 2 + 0.38) roof = Math.min(roof, floor + y - 1.28)
      }
      if (roof < base + 4.25) break
      ceiling = Math.min(ceiling, roof)
    }
    camera = p
    minimum = Math.max(minimum, floor + bus.rise + 1.3)
  }
  // With a wall behind the vehicle the old orbit could end *inside*
  // the saloon. Lift over the roof as the boom approaches the footprint.
  const rel = local(bus, camera)
  const gapToBody = Math.max(Math.abs(rel.x) - 1.4, Math.abs(rel.z) - fleet[bus.model].length / 2)
  const lift = clamp(1 - gapToBody / 1.6, 0, 1)
  const normal = height(camera) + bus.rise + clamp(3.25 - pitch * 5, 1.3, 10)
  const y = Math.min(ceiling, Math.max(minimum, normal, base + 1.3 + (4.25 - 1.3) * lift))
  return { x: camera.x, y, z: camera.z }
}

// A walking glove is a camera-local model. Reducing its depth and size in
// the same proportion keeps its apparent size while letting it clear a
// wall or a bus window. The actual steering and punch rigs stay in metres.
export function handReach(bus: Vehicle, eye: Pose, inside: boolean) {
  const half = fleet[bus.model].length / 2
  const boxes = inside || bus.district ? null : near(-eye.z)
  for (let i = 3; i <= 8; i++) {
    const k = i / 8
    for (const side of [-1, 1]) {
      const p = world(eye, 0.34 * k * side, -0.58 * k)
      const q = local(bus, p)
      if (inside) {
        if (Math.abs(q.x) > 1.11 || Math.abs(q.z) > half - 0.18) return k
      } else {
        if (Math.abs(q.x) < 1.33 && Math.abs(q.z) < half + 0.07) return k
        if (boxes ? blocked(boxes, p) : blockedAt(p.x, p.z, 0.09)) return k
      }
    }
  }
  return 1
}
