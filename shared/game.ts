import { snowpack } from './snowpack.ts'
import { updatePayload } from './payload.ts'
import { stationary } from './busDynamics.ts'
import { newWallet, stamp } from './tickets.ts'
import { fleet, type Model } from './fleet.ts'
import { world, site, sites, local, dist, end, clamp, hut, track, line } from './route.ts'
import { blockedAt, nextRise, nearRadiator, shelteredAt, stairMove, stairAt } from './baltGeo.ts'
import { forkDistance, terminus, track as course } from './baltRoute.ts'
import { aboard, blocked, near, slide } from './obstacles.ts'
import { newBus, wired, vehicleStep, idle, type Input } from './vehicle.ts'
import {
  mail,
  capacity,
  lockerCapacity,
  departure,
  readyToLeave,
  embark,
  coord,
  destination,
  loaded,
  streetBox,
  together,
  supply,
  frontDoor,
} from './expedition.ts'
import { crossing, river } from './obstacles.ts'
import { calm, chill, gustLength, kitBonus, newCareer, traffic, type Rider } from './career.ts'
const stock = ['cell', 'tea', 'med', 'food', 'fuse', 'coat', 'parts', 'tools', 'key', 'radio'] as const
export type Item = (typeof stock)[number]
export const newPlayer = (id: string, name: string, n: number) => ({
  id,
  name,
  look: n,
  ...newWallet(),
  x: 3.62 + n * 0.85,
  z: -5.934 - n * 0.46,
  yaw: 2.41,
  rise: 0,
  inside: false,
  seat: -1,
  online: true,
  ready: false,
  health: 100,
  temp: 36.8,
  stamina: 100,
  lamp: false,
  charge: 100,
  coat: false,
  down: 0,
  inv: ['food', 'tea'] as Item[],
  energy: 100,
  satchel: -1,
  durability: 3,
  walk: 0,
  signal: 0,
  puzzle: '',
  // Holding the receiver of the depot payphone.
  call: false,
  pattern: [] as number[],
  cursor: 0,
})
export type Player = ReturnType<typeof newPlayer>
export const seats = [-2.965, -2.191, -1.416, 0.718, 1.49, 2.275, 3.046, 3.825, 4.638]
  .map((z) => ({ x: -0.914, z }))
  .concat([-2.931, -2.147, -1.372, 0.93, 1.701, 2.468, 3.23].map((z) => ({ x: 0.898, z })))
// Second bank of six kerbside seats on the Ikarus. Original indices stay stable.
const ikarusSeats = seats.concat(seats.slice(9, 15).map(({ z }) => ({ x: 0.465, z })))
export const seatsFor = (model: Model) => (model === 'ikarus' ? ikarusSeats : seats)
// A payphone on the depot yard, beside the crew's spawn. Its receiver faces the bus.
export const phone = { x: 7.3, z: -2.7 }
export const fresh = () => ({
  phase: 'lobby' as 'lobby' | 'play' | 'won' | 'lost',
  time: 0,
  bus: newBus(),
  bed: snowpack(),
  players: {} as Record<string, Player>,
  // Both wire sections start live. Repair rooms are optional warm shelters.
  grid: [true, true],
  relays: [false, false],
  post: mail.map(() => false),
  waypoint: -1,
  lastMail: -1,
  mailTime: -100,
  mealTime: -100,
  rescued: [false, false],
  picked: false,
  store: ['cell', 'tea', 'med', 'fuse', 'parts', 'tools', 'food', 'radio', 'coat'] as Item[],
  loot: [
    ['coat', 'tea', 'cell', 'med'],
    ['food', 'fuse', 'tea', 'med'],
    ['cell', 'food', 'parts', 'tea'],
    ['med', 'coat', 'tea', 'cell'],
    ['fuse', 'parts', 'tea', 'food'],
    ['med'],
  ] as Item[][],
  storm: 0,
  next: 36,
  event: '',
  until: 0,
  round: 0,
  reason: '',
  ping: null as null | { x: number; z: number; name: string; until: number },
  messages: [] as { name: string; text: string }[],
  // The night being played and the career it pays into. The server replaces this with the crew's.
  night: 1,
  career: newCareer(),
  settled: false,
  falls: 0,
  // Passengers waiting at each halt, those aboard, and the fares they paid.
  waiting: [] as number[],
  riders: [] as Rider[],
  fares: 0,
  carried: 0,
  crowd: 50,
  boarded: 0,
  pay: { amount: 0, mood: 0, time: -100 },
})
export type Game = ReturnType<typeof fresh>
export const position = (g: Game, p: Player) => (p.inside ? world(g.bus, p.x, p.z) : p)
export const driving = (g: Game, p: Player) => g.bus.driver === p.id
// Only the seated driver can operate the cab switches and doors.
export const atControls = (g: Game, p: Player) => driving(g, p)
export const branch = (g: Game) => Math.max(0, g.bus.branch)
export function districtSpawn(g: Game, p?: Player) {
  if (!p) {
    Object.assign(g.bus, course(0, 0), { district: true })
    return
  }
  const pos = world(g.bus, p.x, p.z)
  Object.assign(p, pos, { yaw: p.yaw + g.bus.yaw })
}
// A pre-departure save may still be parked at the old platform. The
// unopened case belongs at its front door. Power requires taking it first.
export const kitAt = (g: Game) => (g.bus.district ? world(g.bus, 2.86, -4.41) : { x: 2.86, z: -4.41 })
export const phoneAt = (g: Game) => (g.bus.district ? world(course(0, 0), 6.8, -1.7) : phone)
export const nearby = (g: Game, p: Player) =>
  g.bus.district
    ? sites.findIndex((_, i) => dist(position(g, p), coord(i, branch(g), true)) < 2.6)
    : hut(position(g, p), branch(g))
export function goal(g: Game) {
  const b = g.bus
  if (!g.picked) return 'kit'
  if (!b.power) return 'power'
  if (wired(b) && !b.poles.every(Boolean)) return 'poles'
  if (b.fault) return 'repair'
  if (b.branch < 0) return 'map'
  const i = destination(g)
  if (i >= sites.length) return 'post'
  if (i === 2 || i === 3) return 'rescue'
  if (i === 5) return 'finish'
  return 'supplies'
}
export function target(g: Game, p?: Player) {
  if (p && p.satchel >= 0) return frontDoor(g)
  const k = goal(g),
    b = g.bus
  if (k === 'kit') return kitAt(g)
  if (k === 'poles') return world(b, 0, 6.51)
  if (k === 'repair') return world(b, -2.01, -0.63)
  if (k === 'power' || k === 'map') return world(b, 1.7, fleet[b.model].doors[0])
  return coord(destination(g), branch(g), b.district)
}
export function context(g: Game, p: Player) {
  const { doors } = fleet[g.bus.model]
  const b = g.bus,
    point = position(g, p),
    i = nearby(g, p)
  if (p.down) return 'down'
  for (const q of Object.values(g.players))
    if (q.down && q.online && Math.abs(q.rise - p.rise) < 1.9 && dist(point, position(g, q)) < 2.1)
      return 'revive'
  if (driving(g, p)) return 'stand'
  if (p.inside) {
    if (p.seat >= 0) return 'stand'
    if (p.z < -3.09) return b.driver ? 'occupied' : 'drive'
    if (Math.abs(p.z) < 0.645 && p.x <= 0.12) return 'store'
    if (doors.some((z) => Math.abs(p.z - z) < 0.721) && p.x > -0.15) return b.doors ? 'exit' : 'closed'
    return 'sit'
  }
  if (!g.picked && dist(p, kitAt(g)) < 2.13) return 'kit'
  if (dist(p, phoneAt(g)) < 1.5) return p.call ? 'hangup' : 'call'
  const box = streetBox(g, p)
  if (box >= 0 && !g.post[box] && !loaded(g, box)) return p.satchel >= 0 ? 'carrying' : 'collect'
  if (i >= 0) {
    if ((i === 1 && !g.relays[0]) || (i === 4 && !g.relays[1])) return 'grid'
    if ((i === 2 && !g.rescued[0]) || (i === 3 && !g.rescued[1])) return 'rescue'
    if (i === 5) return 'evacuate'
    const door = local(b, p)
    const atDoor =
      b.district && door.x < 2.58 && door.x > 0.88 && doors.some((z) => Math.abs(door.z - z) < 1.86)
    if (g.loot[i].length && !atDoor) return 'search'
  }
  if (b.district && Math.abs(b.rise - p.rise) > 1) return ''
  const q = local(b, p)
  if (wired(b) && !b.poles.every(Boolean) && dist(q, { x: 0, z: 6 }) < 2.61) return 'poles'
  if (b.fault && dist(q, { x: -1.54, z: -0.65 }) < 2.27) return 'repair'
  if (q.x > 0.88 && q.x < 3.92 && doors.some((z) => Math.abs(q.z - z) < 1.86))
    return b.doors ? 'enter' : b.driver ? 'closed' : 'open'
  return ''
}
export function canStore(g: Game, p: Player) {
  return p.inside && p.seat < 0 && !driving(g, p) && Math.abs(p.z) < 1.47
}
export function action(g: Game, p: Player, a: string, n = 0) {
  const doors: readonly number[] = fleet[g.bus.model].doors
  const b = g.bus,
    stopped = stationary(b),
    i = nearby(g, p)
  if (g.phase !== 'play' || p.down || !p.online) return
  if (a === 'punch') return stamp(g, p, n)
  if (a === 'cancel') {
    p.puzzle = ''
    return
  }
  if (p.puzzle) {
    if (a !== 'digit' || n < 1 || n > 4) return
    if (p.pattern[p.cursor] !== n) {
      p.cursor = 0
      p.stamina = Math.max(0, p.stamina - 6)
      return
    }
    if (++p.cursor < p.pattern.length) return
    const k = p.puzzle
    p.puzzle = ''
    if (context(g, p) !== k || !stopped) return
    if (k === 'poles') {
      const index = b.poles[0] ? 1 : 0
      b.poles[index] = true
      b.trip = 0.32
      b.grace = 20
    }
    if (k === 'grid') {
      const j = p.inv.indexOf('fuse')
      if (j < 0 && !(b.branch === 1 && i === 1)) return
      if (j >= 0 && !(b.branch === 1 && i === 1)) p.inv.splice(j, 1)
      g.relays[i === 1 ? 0 : 1] = true
      b.battery = 100
      p.temp = 37
      if (g.waypoint === i) g.waypoint = -1
    }
    if (k === 'repair' && p.inv.includes('tools') && p.inv.includes('parts')) {
      p.inv.splice(p.inv.indexOf('parts'), 1)
      b.fault = false
      b.electric = 100
      if (--p.durability <= 0) {
        p.inv.splice(p.inv.indexOf('tools'), 1)
        p.durability = 3
      }
    }
    return
  }
  if (['sort', 'give', 'cook', 'mark'].includes(a)) return supply(g, p, a, n)
  if (a === 'ping') {
    const pt = position(g, p)
    g.ping = { x: pt.x, z: pt.z, until: g.time + 10, name: p.name }
    return
  }
  if (a === 'lamp') {
    p.lamp = !p.lamp && p.charge > 0
    return
  }
  if (
    a === 'map' &&
    g.picked &&
    n >= 0 &&
    n <= 1 &&
    stopped &&
    (b.district ? b.s < forkDistance() - 20 : b.z > -580) &&
    (p.inside || dist(p, b) < 9)
  ) {
    b.branch = n
    return
  }
  if (a === 'use') {
    const item = p.inv[n]
    if (item === 'radio') {
      p.signal = g.time + 18
      return
    }
    if (item === 'key' && p.inside) {
      // The depot key lets the crew recover a stranded vehicle once.
      if (b.battery >= 95 && !b.fault) return
      b.battery = 100
      b.fault = false
      b.electric = 100
    } else if (item === 'cell') p.charge = 100
    else if (item === 'tea') p.temp = 37
    else if (item === 'food' || item === 'med') {
      p.health = Math.min(100, p.health + (item === 'med' ? 60 : 22))
      p.stamina = 100
      if (item === 'food') p.energy = Math.min(100, p.energy + 65)
    } else if (item === 'coat' && !p.coat) p.coat = true
    else if (item === 'parts' && p.inside && p.inv.includes('tools') && b.body < 100) b.body = 100
    else return
    p.inv.splice(n, 1)
    return
  }
  if (a === 'take' || a === 'put') {
    if (!canStore(g, p)) return
    const [from, to] = a === 'take' ? [g.store, p.inv] : [p.inv, g.store]
    if (from[n] && to.length < (a === 'take' ? capacity : lockerCapacity)) to.push(...from.splice(n, 1))
    return
  }
  if (a === 'power' && !g.picked) return
  if (a === 'abs' || a === 'tcs') {
    // Explicit preference values are safe to re-send when taking the seat.
    if (driving(g, p)) b[a] = n === 0 ? !b[a] : n === 1
    return
  }
  if (a === 'doors') {
    if (stopped && driving(g, p)) b.doors = !b.doors
    return
  }
  if (a === 'beam' && driving(g, p)) {
    b.highBeam = !b.highBeam
    if (b.highBeam) b.lights = true
    return
  }
  if ((a === 'signalLeft' || a === 'signalRight' || a === 'hazard') && driving(g, p)) {
    const target = a === 'signalLeft' ? -1 : a === 'signalRight' ? 1 : 2
    b.signal = b.signal === target ? 0 : target
    b.signalArmed = false
    return
  }
  if (
    driving(g, p) &&
    ['power', 'lights', 'cabin', 'heat', 'wipers', 'glass', 'assist', 'horn'].includes(a)
  ) {
    if (a === 'horn') {
      if (b.horn < 0.15 && b.battery > 0) b.horn = 0.7
      return
    }
    const k = a as 'power' | 'lights' | 'cabin' | 'heat' | 'wipers' | 'glass' | 'assist'
    b[k] = !b[k]
    if (!b.lights) b.highBeam = false
    return
  }
  if (a !== 'interact' && a !== 'exit') return
  const k =
    a === 'exit' &&
    p.inside &&
    !driving(g, p) &&
    p.seat < 0 &&
    doors.some((z) => Math.abs(p.z - z) < 1.55)
      ? 'exit'
      : context(g, p)
  if (a === 'exit' && k !== 'exit') return
  if (k === 'call' || k === 'hangup') {
    p.call = k === 'call'
    return
  }
  if (k === 'collect') {
    const box = streetBox(g, p)
    if (box >= 0 && !loaded(g, box) && !g.post[box] && p.satchel < 0) {
      p.satchel = box
      if (g.waypoint === sites.length + box) g.waypoint = -1
    }
    return
  }
  if (k === 'kit') {
    g.picked = true
    if (wired(b)) b.poles = [true, true]
    b.branch = 0
    const kit: Item[] = ['key', 'tools', 'parts', 'fuse', 'fuse', 'radio', 'tea']
    for (const it of kit) (p.inv.length < capacity ? p.inv : g.store).push(it)
    // Stores bought at the depot wait in the locker.
    g.store.push(...kitBonus[g.career.up.kit])
    return
  }
  if (k === 'revive') {
    const q = Object.values(g.players).find(
      (q) =>
        q.online &&
        q.down &&
        Math.abs(q.rise - p.rise) < 1.9 &&
        dist(position(g, p), position(g, q)) < 2.1,
    )!
    q.down = 0
    q.temp = 35
    q.health = p.inv.includes('med') ? 80 : 33
    if (p.inv.includes('med')) p.inv.splice(p.inv.indexOf('med'), 1)
  }
  if (k === 'stand') {
    if (driving(g, p)) {
      if (!stopped) return
      b.driver = ''
      p.z = -3.562
    } else p.seat = -1
    p.x = 0.023
  }
  if (k === 'sit') {
    const seats = seatsFor(b.model)
    const closest = seats
      .map((s, i) => ({ i, d: dist(s, p) }))
      .filter(
        (s) =>
          !Object.values(g.players).some((q) => q.seat === s.i) &&
          !g.riders.some((r) => r.seat === s.i),
      )
      .sort((a, b) => a.d - b.d)[0]
    if (closest && closest.d < 1.53) {
      p.seat = closest.i
      Object.assign(p, seats[p.seat])
    }
  }
  if (k === 'search' && p.inv.length < capacity) {
    const it = g.loot[i].shift()
    if (it) p.inv.push(it)
  }
  if (!stopped) return
  if (k === 'open' && !b.driver) b.doors = true
  if (k === 'enter' && b.open > 0.7) {
    const q = local(b, p)
    const z = doors.reduce((a, v) => (Math.abs(a - q.z) < Math.abs(v - q.z) ? a : v))
    p.inside = true
    embark(g, p)
    p.x = b.model === 'ikarus' ? 0.068 : 0.217
    p.z = Math.max(z, -3.593)
    p.yaw = 0
  }
  if (k === 'drive' && !b.driver) {
    b.driver = p.id
    p.x = -0.651
    p.z = -4.457
    p.yaw = 0
  }
  if (k === 'exit') {
    if (!b.doors || b.open < 0.65) return
    const z = doors.reduce((a, v) => (Math.abs(a - p.z) < Math.abs(v - p.z) ? a : v))
    const exit = [2.31, 1.66, 2.95, 3.55]
      .map((x) => world(b, x, z))
      .find((pt) => !b.district || (!blockedAt(pt.x, pt.z) && nextRise(pt, b.rise) !== undefined))
    if (!exit) return
    Object.assign(p, exit, { rise: b.rise })
    p.inside = false
    p.yaw = b.yaw - Math.PI / 2
  }
  if (['poles', 'grid', 'repair'].includes(k)) {
    if (k === 'grid' && !p.inv.includes('fuse') && !(b.branch === 1 && i === 1)) return
    if (k === 'repair' && (!p.inv.includes('tools') || !p.inv.includes('parts'))) return
    p.puzzle = k
    p.cursor = 0
    p.pattern = Array.from(
      {
        length:
          (k === 'poles' ? 3 : 4) +
          Math.floor(Object.values(g.players).filter((q) => q.online).length / 2),
      },
      () => 1 + Math.floor(Math.random() * 4),
    )
  }
  if (
    k === 'rescue' &&
    (b.district ? dist(b, coord(i, b.branch, true)) : Math.abs(b.z + sites[i].s)) < 70
  ) {
    g.rescued[i - 2] = true
    if (g.waypoint === i) g.waypoint = -1
    b.battery = Math.max(0, b.battery - 6)
  }
  if (
    k === 'evacuate' &&
    readyToLeave(g) &&
    stopped &&
    (b.district ? b.s > terminus(b.branch) - 60 : -b.z > end - 60) &&
    Object.values(g.players).every((q) => !q.online || (!q.down && dist(b, position(g, q)) < 37))
  )
    g.phase = 'won'
}
function allowed(g: Game, x: number, z: number) {
  if (g.bus.district) return !blockedAt(x, z)
  const p = { x, z },
    b = branch(g)
  const s = -z,
    sideRoad = 96 + 160 * Math.round((s - 96) / 160)
  const junction =
    crossing(sideRoad) && Math.abs(sideRoad - s) < 5.35 && Math.abs(x - line(sideRoad, b)) < 55
  const bridge = s >= river[0] - 1 && s <= river[1] + 1
  if (z > 12 || z < -2260 || (!junction && track(p, b) > (bridge ? 7 : 22))) return false
  for (let i = 0; i < mail.length; i++) {
    // The address is the mailbox on the pavement, 2.55 m in front of the shop centre.
    if (Math.abs(s - mail[i].s + 2.55) >= 2.03) continue
    const a = coord(sites.length + i, b)
    if (Math.abs(x - a.x) < 1.9) return false
  }
  const q = local(g.bus, p)
  if (Math.abs(q.x) < 1.475 && Math.abs(q.z) < 5.794) return false
  for (let i = 0; i < sites.length; i++) {
    const a = site(i, b),
      dx = x - a.x,
      dz = Math.abs(z - a.z)
    if (Math.abs(dx) < 3.26 && dz < 4.26) {
      if (dx > 2.65 || dz > 3.64 || (dx < -2.691 && dz > 0.64) || (dx > -0.19 && dz < 0.72))
        return false
      // The crate beside the cabinet.
      if (Math.abs(dx) < 0.9 && z - a.z > 0.39 && z - a.z < 1.61) return false
    }
  }
  return true
}
export function walk(g: Game, p: Player, h: Input, dt: number) {
  if (p.puzzle || p.down) return
  if (h.yaw !== undefined) p.yaw = h.yaw
  if (driving(g, p) || p.seat >= 0) return
  const m = Math.hypot(h.forward, h.right)
  const run = h.sprint && m > 0 && p.stamina > 2 && p.energy > 0 && !p.inside
  p.stamina = clamp(p.stamina + dt * (run ? -13 : 6), 0, 100)
  const v = (dt * (p.inside ? 1.98 : run ? 5.69 : 3.11)) / Math.max(1, m)
  const { x, z } = world(p, h.right * v, -h.forward * v)
  if (p.inside) Object.assign(p, aboard({ x, z }, g.bus.model))
  else {
    const solid = g.bus.district ? [] : near(-p.z),
      free = !blocked(solid, p)
    // Someone already inside an obstacle may walk out of it.
    const open = (q: { x: number; z: number }) => allowed(g, q.x, q.z) && !(free && blocked(solid, q))
    // Resolve the normal in body coordinates so diagonal input slides around a rotated bus.
    let to = { x, z }
    const next = local(g.bus, to),
      old = local(g.bus, p)
    if (Math.abs(next.x) < 1.475 && Math.abs(next.z) < 5.794) {
      if (Math.abs(old.x) >= 1.475) next.x = Math.sign(old.x) * 1.476
      else next.z = Math.sign(old.z) * 5.795
      to = world(g.bus, next.x, next.z)
    }
    if (free) to = slide(solid, p, to)
    // Sweep short increments on the narrow flights, even during a sprint
    // or a delayed command. A single move cannot jump the centre guard.
    const steps = g.bus.district && (stairAt(p) || stairAt(to)) ? Math.max(1, Math.ceil(v / 0.125)) : 1
    const dx = (to.x - p.x) / steps,
      dz = (to.z - p.z) / steps
    for (let i = 0; i < steps; i++) {
      const tx = p.x + dx,
        tz = p.z + dz
      for (const q of [
        { x: tx, z: tz },
        { x: tx, z: p.z },
        { x: p.x, z: tz },
      ]) {
        const interior = g.bus.district ? stairMove(p, q) : null
        if (interior === undefined || (interior === null && !open(q))) continue
        if (g.bus.district) {
          const h = interior ?? nextRise(q, p.rise, 0.12)
          if (h === undefined) continue
          p.rise = h
        }
        p.x = q.x
        p.z = q.z
        break
      }
    }
  }
  p.walk += m * v
}
// moves lists the walking commands to consume this tick. Without it the held input applies once.
export function step(
  g: Game,
  inputs: Record<string, Input>,
  dt: number,
  moves?: Record<string, Input[]>,
) {
  const team = Object.values(g.players).filter((p) => p.online)
  if (g.phase !== 'play' || !team.length) return
  g.time += dt
  const b = g.bus
  const body = b.body
  updatePayload(g, seatsFor(b.model))
  vehicleStep(b, inputs[b.driver] ?? idle(), g.grid, dt, g.storm, g.career.up, g.bed)
  // A knock unsettles everyone aboard.
  if (b.body < body) for (const r of g.riders) r.mood = Math.max(0, r.mood - 0.35)
  traffic(
    g,
    dt,
    team.map((p) => p.seat),
    seatsFor(b.model).length,
  )
  director(g, dt)
  for (const p of team) {
    for (const h of moves ? (moves[p.id] ?? []) : [inputs[p.id] ?? idle()]) walk(g, p, h, dt)
    const room = nearby(g, p)
    const stairs = b.district && !p.inside ? shelteredAt(p, p.rise) : undefined
    const byRadiator = stairs && nearRadiator(stairs, p)
    const exposed = !p.inside && !stairs && room < 0
    const warmRoom =
      !p.inside && ((room === 1 && g.relays[0]) || (room === 4 && g.relays[1]) || room === 5)
    const friend = exposed && together(g, p).some((q) => !q.down)
    p.energy = Math.max(0, p.energy - dt * (exposed ? 0.34 + (inputs[p.id]?.sprint ? 0.23 : 0) : 0.19))
    if (p.energy <= 0) p.health = Math.max(0, p.health - dt * 0.32)
    if (p.lamp) {
      p.charge = Math.max(0, p.charge - dt * 0.24)
      if (p.charge <= 0) p.lamp = false
    }
    const loss = byRadiator
      ? -0.024
      : exposed
        ? (0.037 + g.storm * 0.135) *
          chill(g.night) *
          (1 - 0.1 * g.career.up.coats) *
          (p.coat ? 0.56 : 1) *
          (friend ? 0.63 : 1) *
          (p.satchel >= 0 ? 1.18 : 1)
        : warmRoom
          ? -0.22
          : p.inside && b.warm > 3
            ? -0.095 * (1 + 0.4 * g.career.up.heat)
            : p.inside && b.warm < 0
              ? 0.017
              : 0.0057
    p.temp = clamp(p.temp - loss * dt, 27, 37)
    if (p.temp < 33) p.health = Math.max(0, p.health - dt * (33 - p.temp) * 0.57)
    if (p.call && (p.inside || p.down || dist(p, phoneAt(g)) > 1.9)) p.call = false
    if (p.health <= 0 && !p.down) {
      g.falls++
      p.down = g.time
      p.puzzle = ''
      if (driving(g, p)) {
        b.driver = ''
        p.x = 0
        p.z = -3.6
      }
      if (p.seat >= 0) {
        p.seat = -1
        p.x = 0
      }
    }
    if (p.down && g.time - p.down > 90) {
      g.phase = 'lost'
      g.reason = 'cold'
    }
  }
  if (team.every((p) => p.down) || b.body <= 0 || g.time >= departure) {
    g.phase = 'lost'
    g.reason = b.body <= 0 ? 'crash' : g.time >= departure ? 'dawn' : 'cold'
  }
}
function director(g: Game, dt: number) {
  const t = g.time
  if (t >= g.next) {
    // A warning always precedes a squall. Between fronts the radio or a
    // short blackout breaks the quiet, with a different rhythm each night.
    g.event =
      g.round++ % 3 === 0
        ? 'warning'
        : g.event === 'warning'
          ? 'gust'
          : ['radio', 'dark', 'alarm'][Math.floor(Math.random() * 3)]
    g.until = t + (g.event === 'gust' ? gustLength(g.night) : 14)
    g.next = g.event === 'warning' ? g.until : t + calm(g.night) + Math.random() * 23
  }
  if (t >= g.until) g.event = ''
  g.storm += ((g.event === 'gust' ? 1 : 0.147 + 0.11 * Math.sin(t * 0.068)) - g.storm) * dt * 0.21
}
