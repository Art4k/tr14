import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { heading, line, world, type Point } from './route.ts'
import type { Bus } from './vehicle.ts'

const wire = C.catenary
export function roofPivot(
  b: { x: number; z: number; yaw: number },
  i: number,
  att: { pitch: number; roll: number; base: number },
) {
  const { pitch, roll, base } = att
  const dx = (i ? 1 : -1) * wire.pivotX
  const x = dx * Math.cos(roll) - wire.pivotY * Math.sin(roll)
  const y = dx * Math.sin(roll) + wire.pivotY * Math.cos(roll)
  return {
    ...world(b, x, wire.pivotZ * Math.cos(pitch) + y * Math.sin(pitch)),
    y: base + y * Math.cos(pitch) - wire.pivotZ * Math.sin(pitch),
  }
}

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
