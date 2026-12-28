import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import { clamp } from './route.ts'
import type { Bus } from './vehicle.ts'

const A = C.air
const dt = C.step

// Lumped reservoir and service line. The valve consumes air on *increasing*
// application only. Releasing it vents the chambers to atmosphere. The ABS
// valves modulate wheel torque downstream, independently of the retarder.
export function airBrakes(b: Bus, demand: number, powered: boolean) {
  if (b.airBar <= A.cutIn) b.compressor = true
  if (b.compressor && powered) {
    b.airBar = Math.min(A.cutOut, b.airBar + A.charge * dt)
    if (b.airBar >= A.cutOut) b.compressor = false
  }
  const target = Math.min(b.airBar, A.fullLine * (demand / C.drivetrain.emergency))
  const change = clamp(target - b.lineBar, -A.release * dt, A.fill * dt)
  b.lineBar += change
  b.airBar = Math.max(0, b.airBar - A.volumeRatio * Math.max(0, change))
  // Spring brakes progressively engage if air runs out. The driver can
  // always recharge while stationary with the engine or line switched on.
  const spring = clamp((A.springAt - b.airBar) / A.springRange, 0, 1)
  return Math.max((C.drivetrain.emergency * b.lineBar) / A.fullLine, spring * C.drivetrain.service)
}
