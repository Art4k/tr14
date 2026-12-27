import { advanceChassis } from '../shared/busDynamics.ts'
import { idle, newBus } from '../shared/vehicle.ts'
import { noUpgrades } from '../shared/career.ts'
import { pack } from '../server/inbox.ts'
// Flat proving ground. Report reaction-free physical distance, excluding
// application latency. Use the same fixed tick and tyre solver as gameplay.
const up = noUpgrades()
console.log('model, surface, ABS on (m), ABS off (m)')
for (const model of ['skoda', 'ikarus'] as const) {
  for (const surface of ['cleared', 'slush', 'snow', 'ice'] as const) {
    const metres = []
    for (const abs of [true, false]) {
      const b = Object.assign(newBus(model), {
        v: 12,
        driver: 'p',
        branch: 0,
        open: 0,
        doors: false,
        assist: false,
        abs,
      })
      const h = { ...idle(), brake: true }
      for (let n = 0; n < 1500 && b.v > 0; n++)
        advanceChassis(b, h, true, 0, up, undefined, () => ({ surface, height: 0, deep: false }))
      metres.push((-b.z).toFixed(2))
      if (b.v !== 0) throw Error('unsettled')
    }
    console.log(model, surface, ...metres)
  }
}
const b = Object.assign(newBus(), {
  v: 0,
  driver: 'p',
  branch: 0,
  open: 0,
  doors: false,
  assist: false,
})
const h = { ...idle(), forward: 1 }
const flat = () => ({ surface: 'cleared' as const, height: 0, deep: false })
const start = performance.now()
for (let i = 0; i < 60000; i++) {
  h.right = 0.35 * Math.sin(i / 120)
  advanceChassis(b, h, true, 0.25, up, undefined, flat)
}
console.log(
  'µs/step',
  (performance.now() - start) / 60,
  'packed dynamics bytes',
  Buffer.byteLength(pack(b.dynamics)),
)
