import { stationary } from './busDynamics.ts'
import { haltsAt, track } from './baltRoute.ts'
import { sites, clamp, dist } from './route.ts'
import { mail, departure, delivered } from './expedition.ts'
import type { Game } from './game.ts'

// A crew career outlives the shift: nights won, tickets earned and depot upgrades bought.
// The server keeps it under a secret key that never enters a snapshot.

export const upgradeKeys = [
  'heat',
  'battery',
  'poles',
  'tyres',
  'body',
  'motor',
  'kit',
  'coats',
] as const
export type UpgradeKey = (typeof upgradeKeys)[number]
export type Upgrades = Record<UpgradeKey, number>
export const noUpgrades = (): Upgrades => ({
  heat: 0,
  battery: 0,
  poles: 0,
  tyres: 0,
  body: 0,
  motor: 0,
  kit: 0,
  coats: 0,
})
export const maxLevel = 3
// Tickets for the next level. Comfort costs less than the parts that keep the bus running.
const prices: Record<UpgradeKey, number[]> = {
  heat: [60, 150, 320],
  battery: [70, 170, 340],
  poles: [90, 200, 400],
  tyres: [80, 190, 380],
  body: [80, 180, 360],
  motor: [110, 240, 460],
  kit: [50, 130, 280],
  coats: [70, 160, 330],
}
export const price = (k: UpgradeKey, level: number) => prices[k][level] ?? Infinity
export const newCareer = () => ({
  night: 1,
  cash: 0,
  earned: 0,
  shifts: 0,
  wins: 0,
  best: 0,
  up: noUpgrades(),
  // The last shift's pay slip: label and tickets.
  last: [] as [string, number][],
  unlocked: false,
})
export type Career = ReturnType<typeof newCareer>
const lastNight = 12
const ranks = [0, 300, 900, 2000, 4000, 8000]
export const rank = (earned: number) => ranks.filter((r) => earned >= r).length - 1

// Harder nights: more mail, deeper cold, longer and more frequent storms, fewer spare supplies.
export const chill = (night: number) => Math.min(1.7, 1 + 0.08 * (night - 1))
export const gustLength = (night: number) => Math.min(60, 38 + 4 * (night - 1))
export const calm = (night: number) => Math.max(26, 47 - 3 * (night - 1))
export function prepare(g: Game) {
  const n = g.night
  const thin = n >= 6 ? 2 : n >= 3 ? 1 : 0
  for (const list of g.loot) list.splice(Math.max(1, list.length - thin))
  // Allocate both alternate branches. A late line change must keep
  // existing passenger seat assignments and the longer branch's queue.
  const stops = g.bus.district ? haltsAt(1).slice(1) : halts
  g.waiting = stops.map((_, i) =>
    i === stops.length - 1 ? 0 : 1 + ((i * 7 + n) % 3) + Math.floor(n / 4),
  )
}

// Stops where people wait: the six stations and the six post streets, the depot excluded.
export const halts = [...new Set([...sites.slice(1).map((o) => o.s), ...mail.map((m) => m.s)])].sort(
  (a, b) => a - b,
)
export const fare = (from: number, to: number, mood: number, stops: readonly number[] = halts) =>
  Math.round((8 + 0.02 * (stops[to] - stops[from])) * (mood > 0.6 ? 1.5 : mood < 0.25 ? 0.5 : 1))

export function payout(g: Game): [string, number][] {
  const won = g.phase === 'won',
    rescued = g.rescued.filter(Boolean).length,
    // A failed shift still pays the fares and half for the mail and survivors.
    share = won ? 1 : 0.5
  const lines: [string, number][] = [
    ['mail', Math.round(30 * delivered(g) * share)],
    ['rescue', Math.round(60 * rescued * share)],
    ['fares', g.fares],
  ]
  if (won)
    lines.push(
      ['finish', 100 + 25 * (g.night - 1)],
      ['time', Math.max(0, Math.floor((departure - g.time) / 6))],
      ['body', Math.floor(g.bus.body / 2)],
      ['safe', g.falls ? 0 : 40],
    )
  return lines.filter(([, v]) => v > 0)
}
export function settle(c: Career, g: Game) {
  c.last = payout(g)
  const total = c.last.reduce((a, [, v]) => a + v, 0)
  c.cash += total
  c.earned += total
  c.best = Math.max(c.best, total)
  c.shifts++
  c.unlocked = false
  if (g.phase === 'won') {
    c.wins++
    if (g.night === c.night && c.night < lastNight) {
      c.night++
      c.unlocked = true
    }
  }
}
// Upgrades are bought between shifts, or at the depot before the kit is taken.
export const shopOpen = (g: Game) =>
  g.phase !== 'play' || (!g.picked && (g.bus.district ? g.bus.s : -g.bus.z) < 25)
export function buy(c: Career, g: Game, k: string) {
  if (!(upgradeKeys as readonly string[]).includes(k) || !shopOpen(g)) return false
  if (k === 'poles' && g.bus.model === 'ikarus') return false
  const key = k as UpgradeKey,
    cost = price(key, c.up[key])
  if (c.up[key] >= maxLevel || c.cash < cost) return false
  c.cash -= cost
  c.up[key]++
  return true
}
// Supplies in the locker for each level of the stores upgrade.
export const kitBonus = [
  [],
  ['tea', 'food'],
  ['tea', 'food', 'med', 'coat'],
  ['tea', 'food', 'med', 'coat', 'cell', 'parts', 'fuse'],
] as const

export type Rider = { seat: number; from: number; to: number; mood: number }
// Passengers board one at a time through open doors at a stop and pay where they leave.
// taken lists the seats that crew members occupy.
// Survey routes persist until a different map is loaded. Reuse their distances on every tick.
const distances = new WeakMap<ReturnType<typeof haltsAt>, number[]>()
function districtDistances(branch: number) {
  const stops = haltsAt(branch)
  let result = distances.get(stops)
  if (!result) {
    result = stops.slice(1).map((h) => h.s)
    distances.set(stops, result)
  }
  return result
}
export function traffic(g: Game, dt: number, taken: number[], seatCount: number) {
  const b = g.bus,
    s = b.district ? b.s : -b.z
  const stops = b.district ? districtDistances(b.branch) : halts
  for (const r of g.riders)
    r.mood = clamp(r.mood + dt * (b.warm > 12 ? 0.004 : b.warm < 3 ? -0.006 : 0), 0, 1)
  // More people come out to the stops ahead as the night goes on.
  if (g.time >= g.crowd) {
    g.crowd = g.time + 50
    const ahead = stops.map((_, i) => i).filter((i) => stops[i] > s + 120 && i < stops.length - 1)
    if (ahead.length) {
      const i = ahead[Math.floor(Math.random() * ahead.length)]
      g.waiting[i] = Math.min(5, g.waiting[i] + 1)
    }
  }
  const here = stops.findIndex(
    (h) => Math.abs(h - s) < 24 && (!b.district || dist(b, track(h, b.branch)) < 24),
  )
  if (here < 0 || !stationary(b) || b.open < 0.7) {
    g.boarded = g.time
    return
  }
  if (g.time - g.boarded < 0.9) return
  g.boarded = g.time
  const leaving = g.riders.findIndex((r) => r.to === here || here === stops.length - 1)
  if (leaving >= 0) {
    const [r] = g.riders.splice(leaving, 1)
    const paid = fare(r.from, here, r.mood, stops)
    g.fares += paid
    g.carried++
    g.pay = { amount: paid, mood: r.mood, time: g.time }
    return
  }
  if (g.waiting[here] <= 0 || here >= stops.length - 1) return
  const free = Array.from({ length: seatCount }, (_, i) => i).filter(
    (i) => !taken.includes(i) && !g.riders.some((r) => r.seat === i),
  )
  if (!free.length) return
  g.waiting[here]--
  g.riders.push({
    seat: free[Math.floor(Math.random() * free.length)],
    from: here,
    to: here + 1 + Math.floor(Math.random() * (stops.length - 1 - here)),
    mood: b.warm > 10 ? 0.8 : 0.6,
  })
}
