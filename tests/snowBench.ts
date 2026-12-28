import { advanceChassis } from '../shared/busDynamics.ts'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { idle, newBus } from '../shared/vehicle.ts'
import { snowpack } from '../shared/snowpack.ts'
import { noUpgrades } from '../shared/career.ts'

// Start a second time on the same centreline without resetting the bed.
// This isolates the work of ploughing from route grade and steering.
const up = noUpgrades()
console.log('model, depth (cm), TCS, pass, travel (m), speed (km/h), rear sink (cm), slurry (%)')
for (const model of ['skoda', 'ikarus'] as const) {
  for (const depth of [0.025, 0.095, C.snow.shoulderDepth]) {
    const probe = () => ({
      height: 0,
      surface: 'snow' as const,
      deep: depth === C.snow.shoulderDepth,
      depth,
    })
    for (const tcs of [true, false]) {
      const bed = snowpack()
      for (const pass of [1, 2]) {
        const b = Object.assign(newBus(model), {
          driver: 'p',
          branch: 0,
          open: 0,
          doors: false,
          assist: false,
          tcs,
        })
        const input = { ...idle(), forward: 1 }
        for (let n = 0; n < 8 / C.step; n++)
          advanceChassis(b, input, true, 0, up, undefined, probe, bed)
        const rear = b.dynamics.wheels[2]
        console.log(
          model,
          (100 * depth).toFixed(1),
          tcs,
          pass,
          (-b.z).toFixed(2),
          (3.6 * b.v).toFixed(1),
          (100 * rear.sink).toFixed(1),
          (100 * rear.wet).toFixed(0),
        )
      }
    }
  }
}
