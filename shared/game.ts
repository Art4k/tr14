import {
  doors,
  world,
  site,
  sites,
  local,
  dist,
  end,
  clamp,
  hut,
  track,
  line,
  type Point,
} from './route.ts'
import { aboard, blocked, near, slide } from './obstacles.ts'
import { newBus, vehicleStep, idle, live, type Input } from './vehicle.ts'
export const stock = [
  'cell',
  'tea',
  'med',
  'food',
  'fuse',
  'coat',
  'parts',
  'tools',
  'key',
  'radio',
] as const
export type Item = (typeof stock)[number]
export const newPlayer = (id: string, name: string, n: number) => ({
  id,
  name,
  x: 3.62 + n * 0.85,
  z: -5.934 - n * 0.46,
  yaw: 2.41,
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
  inv: [] as Item[],
  durability: 3,
  walk: 0,
  signal: 0,
  puzzle: '',
  pattern: [] as number[],
  cursor: 0,
})
export type Player = ReturnType<typeof newPlayer>
export const seats = [-2.965, -2.191, -1.416, 0.718, 1.49, 2.275, 3.046, 3.825, 4.638]
  .map((z) => ({ x: -0.914, z }))
  .concat([-2.931, -2.147, -1.372, 0.93, 1.701, 2.468, 3.23].map((z) => ({ x: 0.898, z })))
export const fresh = () => ({
  phase: 'lobby' as 'lobby' | 'play' | 'won' | 'lost',
  time: 0,
  bus: newBus(),
  players: {} as Record<string, Player>,
  grid: [false, false],
  rescued: [false, false],
  picked: false,
  store: ['cell', 'tea', 'med', 'fuse', 'parts', 'tools'] as Item[],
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
  tension: 0,
  ghost: null as Point | null,
  round: 0,
  reason: '',
  ping: null as null | { x: number; z: number; name: string; until: number },
  messages: [] as { name: string; text: string }[],
})
export type Game = ReturnType<typeof fresh>
export const position = (g: Game, p: Player) => (p.inside ? world(g.bus, p.x, p.z) : p)
export const driving = (g: Game, p: Player) => g.bus.driver === p.id
// Anyone standing at the front can reach the switches, not only the driver.
export const atControls = (g: Game, p: Player) =>
  driving(g, p) || (p.inside && p.seat < 0 && !p.down && p.z < -3.09)
export const branch = (g: Game) => Math.max(0, g.bus.branch)
export const nearby = (g: Game, p: Player) => hut(position(g, p), branch(g))
export const atStop = (g: Game) => sites.findIndex((o) => Math.abs(o.s + g.bus.z) < 29)
export function goal(g: Game) {
  const b = g.bus
  if (!g.picked) return 'kit'
  if (!b.power) return 'power'
  if (!b.poles.every(Boolean)) return 'poles'
  if (b.fault) return 'repair'
  if (b.branch < 0) return 'map'
  if (!g.grid[0]) return 'grid1'
  if (!g.rescued[0]) return 'rescue'
  if (!g.grid[1]) return 'grid2'
  return 'finish'
}
export function target(g: Game) {
  const k = goal(g),
    b = g.bus
  if (k === 'kit') return { x: 2.86, z: -4.41 }
  if (k === 'poles') return world(b, 0, 6.51)
  if (k === 'repair') return world(b, -2.01, -0.63)
  if (k === 'power' || k === 'map') return world(b, 1.7, -4.57)
  return site(({ grid1: 1, rescue: 2, grid2: 4, finish: 5 } as Record<string, number>)[k], branch(g))
}
export function context(g: Game, p: Player) {
  const b = g.bus,
    point = position(g, p),
    i = nearby(g, p)
  if (p.down) return 'down'
  for (const q of Object.values(g.players))
    if (q.down && q.online && dist(point, position(g, q)) < 2.1) return 'revive'
  if (driving(g, p)) return 'stand'
  if (p.inside) {
    if (p.seat >= 0) return 'stand'
    if (p.z < -3.09) return b.driver ? 'occupied' : 'drive'
    if (Math.abs(p.z) < 0.645 && p.x <= 0.12) return 'store'
    if (doors.some((z) => Math.abs(p.z - z) < 0.721) && p.x > -0.15) return 'exit'
    return 'sit'
  }
  if (!g.picked && dist(p, { x: 2.86, z: -4.41 }) < 2.13) return 'kit'
  if (i >= 0) {
    if ((i === 1 && !g.grid[0]) || (i === 4 && !g.grid[1])) return 'grid'
    if ((i === 2 && !g.rescued[0]) || (i === 3 && !g.rescued[1])) return 'rescue'
    if (i === 5) return 'evacuate'
    if (g.loot[i].length) return 'search'
  }
  const q = local(b, p)
  if (!b.poles.every(Boolean) && dist(q, { x: 0, z: 6 }) < 2.61) return 'poles'
  if (b.fault && dist(q, { x: -1.54, z: -0.65 }) < 2.27) return 'repair'
  if (q.x > 0.88 && q.x < 3.92 && doors.some((z) => Math.abs(q.z - z) < 1.86))
    return b.doors ? 'enter' : 'open'
  return ''
}
export function canStore(g: Game, p: Player) {
  return p.inside && p.seat < 0 && !driving(g, p) && Math.abs(p.z) < 1.47
}
export function action(g: Game, p: Player, a: string, n = 0) {
  const b = g.bus,
    stopped = Math.abs(b.v) < 0.08,
    i = nearby(g, p)
  if (g.phase !== 'play' || p.down || !p.online) return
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
      g.grid[i === 1 ? 0 : 1] = true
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
  if (a === 'ping') {
    const pt = position(g, p)
    g.ping = { x: pt.x, z: pt.z, until: g.time + 10, name: p.name }
    return
  }
  if (a === 'lamp') {
    p.lamp = !p.lamp && p.charge > 0
    return
  }
  if (a === 'map' && n >= 0 && n <= 1 && stopped && b.z > -580 && (p.inside || dist(p, b) < 9)) {
    b.branch = n
    return
  }
  if (a === 'use') {
    const item = p.inv[n]
    if (item === 'radio') {
      p.signal = g.time + 18
      return
    }
    if (item === 'cell') p.charge = 100
    else if (item === 'tea') p.temp = 37
    else if (item === 'food' || item === 'med') {
      p.health = Math.min(100, p.health + (item === 'med' ? 60 : 22))
      p.stamina = 100
    } else if (item === 'coat' && !p.coat) p.coat = true
    else if (item === 'parts' && p.inside && p.inv.includes('tools') && b.body < 100) b.body = 100
    else return
    p.inv.splice(n, 1)
    return
  }
  if (a === 'take' || a === 'put') {
    if (!canStore(g, p)) return
    const [from, to] = a === 'take' ? [g.store, p.inv] : [p.inv, g.store]
    if (from[n] && to.length < (a === 'take' ? 8 : 28)) to.push(...from.splice(n, 1))
    return
  }
  if (a === 'power' && !g.picked) return
  if (a === 'doors' && stopped && (p.inside || context(g, p) === 'open' || context(g, p) === 'enter')) {
    b.doors = !b.doors
    return
  }
  if (
    atControls(g, p) &&
    ['power', 'lights', 'cabin', 'heat', 'wipers', 'glass', 'assist', 'horn'].includes(a)
  ) {
    if (a === 'horn') {
      if (b.horn < 0.15 && b.battery > 0) b.horn = 0.7
      return
    }
    const k = a as 'power' | 'lights' | 'cabin' | 'heat' | 'wipers' | 'glass' | 'assist'
    b[k] = !b[k]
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
  if (k === 'kit') {
    g.picked = true
    const kit: Item[] = ['key', 'tools', 'parts', 'fuse', 'fuse', 'radio', 'tea']
    for (const it of kit) (p.inv.length < 8 ? p.inv : g.store).push(it)
    return
  }
  if (k === 'revive') {
    const q = Object.values(g.players).find(
      (q) => q.online && q.down && dist(position(g, p), position(g, q)) < 2.1,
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
    const closest = seats
      .map((s, i) => ({ i, d: dist(s, p) }))
      .filter((s) => !Object.values(g.players).some((q) => q.seat === s.i))
      .sort((a, b) => a.d - b.d)[0]
    if (closest && closest.d < 1.53) {
      p.seat = closest.i
      Object.assign(p, seats[p.seat])
    }
  }
  if (k === 'search' && p.inv.length < 8) {
    const it = g.loot[i].shift()
    if (it) p.inv.push(it)
  }
  if (!stopped) return
  if (k === 'open') b.doors = true
  if (k === 'enter' && b.open > 0.7) {
    const q = local(b, p)
    const z = doors.reduce((a, v) => (Math.abs(a - q.z) < Math.abs(v - q.z) ? a : v))
    p.inside = true
    p.x = 0.217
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
    if (!b.doors) {
      b.doors = true
      return
    }
    if (b.open < 0.65) return
    const z = doors.reduce((a, v) => (Math.abs(a - p.z) < Math.abs(v - p.z) ? a : v))
    Object.assign(p, world(b, 2.31, z))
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
  if (k === 'rescue' && Math.abs(b.z + sites[i].s) < 70) {
    g.rescued[i - 2] = true
    b.battery = Math.max(0, b.battery - 6)
  }
  if (
    k === 'evacuate' &&
    g.grid.every(Boolean) &&
    g.rescued[0] &&
    -b.z > end - 60 &&
    Object.values(g.players).every((q) => !q.online || (!q.down && dist(b, position(g, q)) < 37))
  )
    g.phase = 'won'
}
function allowed(g: Game, x: number, z: number) {
  const p = { x, z },
    b = branch(g)
  if (z > 12 || z < -2260 || track(p, b) > 17) return false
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
  const run = h.sprint && m > 0 && p.stamina > 2 && !p.inside
  p.stamina = clamp(p.stamina + dt * (run ? -13 : 6), 0, 100)
  const v = (dt * (p.inside ? 1.98 : run ? 5.69 : 3.11)) / Math.max(1, m)
  const { x, z } = world(p, h.right * v, -h.forward * v)
  if (p.inside) Object.assign(p, aboard({ x, z }))
  else {
    const solid = near(-p.z),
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
    for (const q of [to, { x: to.x, z: p.z }, { x: p.x, z: to.z }])
      if (open(q)) {
        p.x = q.x
        p.z = q.z
        break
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
  vehicleStep(b, inputs[b.driver] ?? idle(), g.grid, dt, g.storm)
  director(g, team, dt)
  for (const p of team) {
    for (const h of moves ? (moves[p.id] ?? []) : [inputs[p.id] ?? idle()]) walk(g, p, h, dt)
    const exposed = !p.inside && nearby(g, p) < 0
    if (p.lamp) {
      p.charge = Math.max(0, p.charge - dt * 0.24)
      if (p.charge <= 0) p.lamp = false
    }
    const loss = exposed
      ? (0.026 + g.storm * 0.058) * (p.coat ? 0.56 : 1)
      : p.inside && b.warm > 3
        ? -0.069
        : 0.0057
    p.temp = clamp(p.temp - loss * dt, 27, 37)
    if (p.temp < 33) p.health = Math.max(0, p.health - dt * (33 - p.temp) * 0.57)
    if (p.health <= 0 && !p.down) {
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
  if (team.every((p) => p.down) || b.body <= 0 || g.time >= 1440) {
    g.phase = 'lost'
    g.reason = b.body <= 0 ? 'crash' : g.time >= 1440 ? 'dawn' : 'cold'
  }
}
function director(g: Game, team: Player[], dt: number) {
  const t = g.time
  if (t >= g.next) {
    g.event = ['radio', 'gust', 'knock', 'alarm', 'footsteps', 'gust', 'dark'][g.round++ % 7]
    g.until = t + (g.event === 'gust' ? 41 : 12)
    g.next = t + 53 + Math.random() * 31
  }
  if (t >= g.until) g.event = ''
  g.storm += ((g.event === 'gust' ? 1 : 0.147 + 0.11 * Math.sin(t * 0.068)) - g.storm) * dt * 0.21
  const isolated = team.find(
    (p) => !p.inside && nearby(g, p) < 0 && team.every((q) => q === p || dist(p, position(g, q)) > 7),
  )
  const risk = isolated && !isolated.lamp && (!live(g.bus, g.grid) || dist(isolated, g.bus) > 9)
  g.tension = clamp(g.tension + dt * (risk ? 0.025 : -0.092), 0, 1)
  if (g.tension > 0.45 && isolated) {
    if (!g.ghost) g.ghost = world(isolated, 1, -17)
    const d = dist(g.ghost, isolated)
    if (d > 1) {
      g.ghost.x += (isolated.x - g.ghost.x) * dt * 0.11
      g.ghost.z += (isolated.z - g.ghost.z) * dt * 0.11
    }
    if (d < 3 && risk) isolated.temp -= dt * 0.34
  } else g.ghost = null
}
