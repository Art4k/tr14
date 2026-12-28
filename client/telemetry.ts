import { corners } from '../shared/suspension.ts'
import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import type { Bus } from '../shared/vehicle.ts'

// A detached, immutable view of the frame actually drawn. No mutable bus
// references, network data or simulation commands cross this boundary.
export function readTelemetry(b: Bus) {
  const d = b.dynamics
  const wheels = Object.freeze(
    d.wheels.map((w, i) =>
      Object.freeze({
        wheel: corners[i],
        slipRatio: w.ratio,
        slipAngle: w.angle,
        surface: w.surface,
        mu: w.mu,
        verticalLoad: w.load,
        rpm: (w.omega * 60) / (2 * Math.PI),
        gripUsed: w.usage,
        compression: w.compression,
        snowDepth: w.depth,
        sinkage: w.sink,
        slurry: w.wet,
        snowDrag: w.drag,
        steering: w.steer,
        absActive: w.abs,
      }),
    ),
  )
  return Object.freeze({
    speedKmh: Math.hypot(b.v, d.side) * 3.6,
    yawRate: d.yawRate,
    massKg: BUS_PHYSICS_CONFIG.chassis[b.model].mass + b.payload.kg,
    payloadKg: b.payload.kg,
    highBeam: b.highBeam,
    brakeLights: b.brakeLights,
    airBar: b.airBar,
    lineBar: b.lineBar,
    compressor: b.compressor,
    absEnabled: b.abs,
    tcsEnabled: b.tcs,
    absActive: wheels.some((w) => w.absActive),
    tcsActive: d.tcs,
    wheels,
  })
}

export type VehicleTelemetry = ReturnType<typeof readTelemetry>
type Listener = (frame: VehicleTelemetry) => void
const listeners = new Set<Listener>()

export function subscribeTelemetry(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function publishTelemetry(b: Bus) {
  const frame = readTelemetry(b)
  for (const listener of listeners) listener(frame)
  return frame
}
