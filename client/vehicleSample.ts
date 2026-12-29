import type { Bus } from '../shared/vehicle.ts'

export function copyBus(b: Bus): Bus {
  return {
    ...b,
    poles: [...b.poles],
    dynamics: { ...b.dynamics, wheels: b.dynamics.wheels.map((w) => ({ ...w })) },
  }
}

const mix = (a: number, b: number, f: number) => a + (b - a) * f

// Interpolate the suspension and rotating hubs on the same clock as the
// body. Keep discrete switches and surface identifiers from the snapshot.
export function interpolateBus(a: Bus, b: Bus, f: number, base = b): Bus {
  const out = copyBus(base)
  for (const k of [
    'x',
    'z',
    's',
    'v',
    'acc',
    'steer',
    'travel',
    'open',
    'water',
    'glassHeat',
    'airBar',
    'lineBar',
    'coolant',
  ] as const)
    out[k] = mix(a[k], b[k], f)
  const end = b.wipePhase < a.wipePhase ? b.wipePhase + 1 : b.wipePhase
  out.wipePhase = mix(a.wipePhase, end, f) % 1
  const turn = b.yaw - a.yaw
  out.yaw = a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * f
  const p = a.dynamics,
    q = b.dynamics,
    d = out.dynamics
  if (p.ready && q.ready) {
    for (const k of ['pitch', 'roll', 'height', 'side', 'yawRate'] as const) d[k] = mix(p[k], q[k], f)
    for (const [i, w] of d.wheels.entries()) {
      for (const k of [
        'omega',
        'rotation',
        'compression',
        'depth',
        'sink',
        'wet',
        'drag',
        'steer',
        'load',
        'ratio',
        'angle',
        'usage',
        'mu',
      ] as const)
        w[k] = mix(p.wheels[i][k], q.wheels[i][k], f)
    }
  }
  return out
}
