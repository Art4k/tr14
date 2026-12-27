import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { heading, line, type Point } from './route.ts'
import type { Bus } from './vehicle.ts'

const wire = C.catenary
// The shoe slides along the spline. Measure the normal component to the
// nearest segment at the roof pivot, not the offset to a trailing shoe.
export function checkCatenary(b: Bus, mount: Point, previous: number, upgrade: number) {
  if (!wire.enabled || b.district || b.model !== 'skoda') return
  const route = Math.max(b.branch, 0),
    angle = heading(-mount.z, route)
  const offset = (mount.x - line(-mount.z, route)) * Math.cos(angle)
  const rotated = Math.cos(b.yaw - angle) < Math.cos(wire.tripAngle)
  if (
    b.grace <= 0 &&
    b.poles.every(Boolean) &&
    (Math.abs(offset) > wire.reach + wire.extraReach * upgrade || rotated)
  ) {
    b.poles[offset > 0 ? 0 : 1] = false
  }
  for (const gate of wire.gates) {
    if (previous < gate && -b.z >= gate && b.v > wire.gateSpeed + wire.gateUpgrade * upgrade) {
      b.poles[1] = false
      b.trip = wire.tripSeconds
      b.electric = Math.max(0, b.electric - wire.gateDamage)
    }
  }
}
