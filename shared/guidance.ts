import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { chainage, track } from './baltRoute.ts'
import { fleet } from './fleet.ts'
import { dist, heading, line, local } from './route.ts'
import type { Guidance } from './busDynamics.ts'
import type { Bus } from './vehicle.ts'

const S = C.steering
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// Project the new pose onto the nearby route tangent. Fall back to the full
// search when leaving the route or changing branches. Never move the bus.
export function progress(b: Bus) {
  let s = b.s
  for (let i = 0; i < 2; i++) {
    const p = track(s, b.branch)
    if (dist(p, b) > S.guideDistance) return chainage(b, b.branch)
    s -= local(p, b).z
  }
  return s
}

export function guidance(b: Bus, right: number): Guidance | undefined {
  if (!b.assist || b.v < 0 || (b.district && Math.abs(right) > S.deadzone)) return
  const branch = Math.max(0, b.branch),
    s = b.district ? b.s : -b.z
  const course = (at: number) =>
    b.district ? track(at, branch) : { x: line(at, branch), z: -at, yaw: heading(at, branch) }
  const here = course(s),
    error = local(here, b).x
  const headingError = angle(b.yaw - here.yaw)
  if (Math.abs(error) > S.guideDistance || Math.abs(headingError) > S.guideAngle) return
  const bend = (at: number) => {
    const a = course(at - S.preview),
      c = course(at + S.preview)
    return angle(a.yaw - c.yaw) / Math.max(1, dist(a, c))
  }
  const curvature = bend(s + S.lookTime * b.v)
  const base = fleet[b.model].wheelbase
  // Feed forward the road curvature. The centre of the bus follows the
  // tangent while the rear axle trails it by the rear slip angle.
  const trail = base * (1 - C.chassis[b.model].rearFraction)
  // Aim slightly inside the centreline through tight bends to give the
  // swinging rear overhang clearance at the outside kerb.
  const bias = S.offTracking * curvature * trail * trail
  const steer =
    Math.atan(base * curvature) +
    S.headingGain * (headingError - Math.atan(trail * curvature)) -
    (error - bias) * S.lateralGain
  let speed: number = C.drivetrain.forwardLimit
  for (const ahead of S.bendDistances) {
    const k = Math.abs(bend(s + ahead))
    if (k > 0) speed = Math.min(speed, Math.sqrt(S.cornerAccel / k + 2 * S.approachDecel * ahead))
  }
  return { steer, speed: Math.max(S.minBendSpeed, speed) }
}
