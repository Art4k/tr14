import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { clamp } from './route.ts'
import type { Wheel } from './suspension.ts'

const T = C.tyre,
  R = C.wheel.radius
// Soft Coulomb brake. Pressure can hold a shaft at zero but can never
// reverse it. This also handles reverse braking and wheels off the ground.
const resist = (value: number, amount: number) =>
  Math.sign(value) * Math.max(0, Math.abs(value) - amount)

// A brush-like curve in the normalised slip plane. It has a horizontal
// tangent on both sides of the peak, then falls smoothly to sliding grip.
export function tyreGain(q2: number) {
  if (q2 <= 1) return 2 / (1 + q2)
  const q = Math.sqrt(q2),
    excess = (q - 1) ** 2
  return (1 - (T.slideLoss * excess) / (T.falloff + excess)) / q
}

export function solveTyre(
  w: Wheel,
  axle: number,
  vx: number,
  vy: number,
  driveNm: number,
  brakeNm: number,
) {
  const denom = Math.max(T.velocityFloor, Math.abs(vx))
  const angle = Math.atan2(vy, Math.max(Math.abs(vx), T.lateralFloor))
  const y = -angle / T.peakAngle,
    capacity = w.mu * w.load
  const inv = C.step / C.wheel.inertia[axle]
  const free = w.omega + driveNm * inv,
    braking = brakeNm * inv
  const lockAmount = (ratio: number) =>
    clamp((-ratio * Math.sign(vx) - T.lockStart) / (T.lockEnd - T.lockStart), 0, 1)
  const slide = (1 - T.slideLoss) / Math.max(T.velocityFloor, Math.hypot(vx, vy))
  const force = (omega: number) => {
    const x = (R * omega - vx) / (denom * T.peakRatio)
    const rolling = x * tyreGain(x * x + y * y)
    return capacity * (rolling + (-vx * slide - rolling) * lockAmount(x * T.peakRatio))
  }
  // Backward Euler on wheel spin: I Δω/dt = motor − brake − R Fx(ω).
  // Bound the root with the friction limit. Explicit stepping here makes a
  // nearly stopped wheel oscillate between opposite slips every tick.
  const range = capacity * R * inv
  let lo = resist(free - range, braking),
    hi = resist(free + range, braking)
  if (lo <= 0 && hi >= 0 && Math.abs(free - force(0) * R * inv) <= braking) lo = hi = 0
  for (let n = 0; lo < hi && n < T.solveIterations; n++) {
    const mid = (hi + lo) / 2
    if (mid > resist(free - R * force(mid) * inv, braking)) hi = mid
    else lo = mid
  }
  w.omega = clamp((hi + lo) / 2, -C.wheel.maxOmega, C.wheel.maxOmega)
  w.rotation += w.omega * C.step
  w.angle = angle
  w.ratio = (w.omega * R - vx) / denom
  const x = w.ratio / T.peakRatio
  const gain = tyreGain(x * x + y * y)
  let fx = x * gain,
    fy = y * gain
  // As a braked wheel locks, the contact patch slides along the velocity
  // vector regardless of steering angle. A spinning driven tyre stays on
  // the combined-slip curve.
  const lock = lockAmount(w.ratio)
  if (lock > 0) {
    fx += (-vx * slide - fx) * lock
    fy += (-vy * slide - fy) * lock
  }
  w.usage = Math.min(1, Math.hypot(fx, fy))
  return { long: fx * capacity, lateral: fy * capacity * T.lateralGrip }
}
