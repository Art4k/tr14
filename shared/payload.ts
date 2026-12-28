import { BUS_PHYSICS_CONFIG as C } from './busPhysicsConfig.ts'
import type { Game } from './game.ts'
import type { Point } from './route.ts'

// Differences from the empty bus, expressed about its original centre of
// mass. A snapshot only needs these moments to replay the suspension.
export const emptyPayload = () => ({ kg: 0, x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 })
export type Payload = ReturnType<typeof emptyPayload>
const P = C.occupants
export const rescueSeat = (i: number) => ({ x: i ? P.rescueX : -P.rescueX, z: P.rescueZ })

export function updatePayload(g: Game, seats: readonly Point[]) {
  const b = g.bus
  const m = C.chassis[b.model]
  const origin = m.frontZ + m.wheelbase * m.rearFraction
  const load = emptyPayload()
  function add(pt: Point, standing: boolean) {
    const x = pt.x
    const y = (standing ? P.standing : P.seated) - m.comHeight
    const z = pt.z - origin
    load.kg += P.kg
    load.x += P.kg * x
    load.y += P.kg * y
    load.z += P.kg * z
    load.roll += P.kg * (x * x + y * y)
    load.pitch += P.kg * (z * z + y * y)
    load.yaw += P.kg * (x * x + z * z)
  }
  for (const rider of g.riders) if (seats[rider.seat]) add(seats[rider.seat], false)
  for (const p of Object.values(g.players))
    if (p.inside && p.online) add(p, p.seat < 0 && b.driver !== p.id && !p.down)
  g.rescued.forEach((on, i) => {
    if (on) add(rescueSeat(i), false)
  })

  // Parallel axis theorem, shifting the whole assembly to its new centre.
  const mass = m.mass + load.kg
  load.x /= mass
  load.y /= mass
  load.z /= mass
  const { x, y, z } = load
  load.roll -= mass * (x * x + y * y)
  load.pitch -= mass * (z * z + y * y)
  load.yaw -= mass * (x * x + z * z)
  // A passenger walking down the aisle changes the reference point, not
  // the instantaneous world position of the floor.
  const d = b.dynamics
  d.height += d.roll * (x - b.payload.x) - d.pitch * (z - b.payload.z)
  b.payload = load
}
