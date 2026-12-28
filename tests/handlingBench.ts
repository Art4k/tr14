import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { fresh, newPlayer, seatsFor } from '../shared/game.ts'
import { updatePayload } from '../shared/payload.ts'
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

// Use the same seating and air supply as a shift. Compare passenger load
// without changing the route, upgrades, ground or starting pressure.
console.log('model, passengers, mass (kg), 0–30 km/h (s), 30–0 service stop (m), remaining air (bar)')
for (const model of ['skoda', 'ikarus'] as const) {
  const seats = seatsFor(model)
  for (const full of [false, true]) {
    const g = fresh()
    const test = (g.bus = Object.assign(newBus(model), {
      driver: 'a',
      branch: 0,
      open: 0,
      doors: false,
      assist: false,
      power: true,
    }))
    g.players.a = Object.assign(newPlayer('a', 'driver', 0), { inside: true, x: -0.651, z: -4.457 })
    if (full) g.riders = seats.map((_, seat) => ({ seat, from: 0, to: 2, mood: 1 }))
    updatePayload(g, seats)
    const pedal = idle()
    const tick = () => advanceChassis(test, pedal, true, 0, up, undefined, flat)
    for (let i = 0; i < 180; i++) tick()
    pedal.forward = 1
    let ticks = 0
    while (test.v < 30 / 3.6 && ticks < 1200) {
      tick()
      ticks++
    }
    if (ticks === 1200) throw Error('failed to accelerate')
    const start = test.z
    // Match the exact launch speed for both stops, including hub rotation.
    test.v = 30 / 3.6
    for (const w of test.dynamics.wheels) w.omega = test.v / C.wheel.radius
    pedal.forward = -1
    for (let i = 0; i < 1200 && test.v > 0; i++) tick()
    if (test.v !== 0) throw Error('failed to stop')
    console.log(
      model,
      g.riders.length,
      C.chassis[model].mass + test.payload.kg,
      (ticks * C.step).toFixed(2),
      (start - test.z).toFixed(2),
      test.airBar.toFixed(2),
    )
  }
}
