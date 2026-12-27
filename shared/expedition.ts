import { fleet } from './fleet.ts'
import { line, sites, site, dist, world, type Point } from './route.ts'
import { district, type Survey } from './baltGeo.ts'
import { chainage, haltsAt } from './baltRoute.ts'
import type { Game, Player, Item } from './game.ts'

// District collections lie down the side streets. The western loop has its own post box.
export const mail = [
  {
    s: 96,
    dx: 36,
    sign: 'SPAUDA',
    label: 'Klinikos',
    reward: 'coat',
    note: [
      'The night nurse left her spare coat. Look after each other.',
      'Budinti slaugytoja paliko paltą. Rūpinkitės vieni kitais.',
    ],
  },
  {
    s: 576,
    dx: -42,
    sign: 'KINO KASA',
    label: 'Kino teatras',
    reward: 'cell',
    note: [
      'The projector went out halfway through the film. Nobody left.',
      'Vidury filmo užgeso projektorius. Niekas neišėjo.',
    ],
  },
  {
    s: 896,
    dx: 41,
    sign: 'PAŠTAS',
    label: 'Turgavietė',
    reward: 'med',
    note: [
      'Ona is keeping the pharmacy open until the last bus.',
      'Ona laukia vaistinėje iki paskutinio troleibuso.',
    ],
  },
  {
    s: 1376,
    dx: 38,
    sign: 'KEPYKLA',
    label: 'Giedraičių g.',
    reward: 'food',
    note: [
      'The ovens went cold at two. We saved one loaf for the driver.',
      'Krosnys atvėso antrą. Vairuotojui palikome kepalą.',
    ],
  },
  {
    s: 1696,
    dx: -43,
    sign: 'GĖLĖS',
    label: 'Paupio sodai',
    reward: 'tea',
    note: [
      'I wrapped the tulips in yesterday’s paper. They might make it.',
      'Tulpes suvyniojau į vakarykštį laikraštį. Gal išgyvens.',
    ],
  },
  {
    s: 2016,
    dx: 39,
    sign: 'KNYGOS',
    label: 'Studentų miestelis',
    reward: 'parts',
    note: [
      'Leave the letters at the dormitory. We will read them aloud.',
      'Palikite laiškus bendrabutyje. Skaitysime balsu.',
    ],
  },
] as const
export const quota = 3
export const capacity = 12
export const lockerCapacity = 30
export const departure = 24 * 60
// The mail and rescue story is fictional. Bind its props to existing
// parcel lockers and the matching side of each public transport stop.
const boxes = [12367603924, 13357067832, 11637672369, 14383531216, 14399425449, 10297892924]
const names = [
  'Kalvarijų g. 206 A',
  'Kalvarijų g. 206 B',
  'IKI · Omniva',
  'Didlaukio g. 80A',
  'IKI · Baltupio g.',
  'Ateities g. · Omniva',
]
// Two lockers are mapped indoors. Meet the courier outside the building
// beside those locker locations. Do not shift the underlying OSM points.
export const handoffs = new Map<number, Point>([
  [13357067832, { x: 558.32, z: 1025.7 }],
  [14383531216, { x: -209.61, z: 418.35 }],
])
let source: Survey | undefined
let parcels: Point[] = []
function collection(i: number) {
  if (source !== district) {
    parcels = boxes.map((id) => {
      const mark = district.points.find((m) => m[3] === id && m[0] === 'parcel_locker')
      if (!mark) throw Error('Missing parcel locker ' + id)
      return handoffs.get(id) ?? { x: mark[1], z: mark[2] }
    })
    source = district
  }
  return parcels[i]
}
function halt(i: number, b: number) {
  const stops = haltsAt(b)
  return stops[i === 5 ? stops.length - 1 : i]
}
export const placeName = (i: number, b: number, real = false) =>
  i < sites.length
    ? real
      ? halt(i, b).name
      : sites[i].label
    : real
      ? names[i - sites.length]
      : mail[i - sites.length].label
export const outpost = (i: number, route: number, real = false) => {
  if (real) return collection(i)
  const { s, dx } = mail[i]
  return { x: line(s, route) + dx, z: -s }
}
export const delivered = (g: Game) => g.post.filter(Boolean).length
export const loaded = (g: Game, i: number) => Object.values(g.players).some((p) => p.satchel === i)
// Later nights ask for more mail.
export const mailQuota = (g: Game) => Math.min(mail.length, quota + Math.floor((g.night - 1) / 2))
export const readyToLeave = (g: Game) => delivered(g) >= mailQuota(g) && g.rescued.some(Boolean)
export const streetBox = (g: Game, p: Player) =>
  p.inside ? -1 : mail.findIndex((_, i) => dist(p, outpost(i, g.bus.branch, g.bus.district)) < 2.45)
export const together = (g: Game, p: Player) =>
  Object.values(g.players)
    .filter((q) => q.online && q !== p && q.inside === p.inside && dist(q, p) < 2.7)
    .sort((a, b) => dist(p, a) - dist(p, b))
export const recipient = (g: Game, p: Player) =>
  together(g, p).find((q) => !q.down && q.inv.length < capacity)
export const stocked = (g: Game, p: Player) =>
  p.inside && g.bus.heat && g.bus.warm > 3 && p.inv.includes('tea') && p.inv.includes('food')
export const coord = (id: number, route: number, real = false): Point =>
  id < sites.length
    ? real
      ? halt(id, route).platform
      : site(id, route)
    : outpost(id - sites.length, route, real)
export function metresTo(g: Game, i: number) {
  const b = g.bus
  if (!b.district) return -coord(i, b.branch).z + b.z
  const to = i < sites.length ? halt(i, b.branch).s : chainage(coord(i, b.branch, true), b.branch)
  return to - b.s
}
export const marked = (g: Game, id: number) =>
  id >= sites.length
    ? g.post[id - sites.length] || loaded(g, id - sites.length)
    : id === 1 || id === 4
      ? g.relays[id === 1 ? 0 : 1]
      : id === 2 || id === 3
        ? g.rescued[id - 2]
        : false

// Choose a stop ahead while there is still a choice. Never lose a missed last opportunity.
export function destination(g: Game) {
  if (g.waypoint >= 0 && !marked(g, g.waypoint)) return g.waypoint
  const needed =
    mailQuota(g) -
    delivered(g) -
    Object.values(g.players).filter((p) => p.online && p.satchel >= 0).length
  const options = []
  if (needed > 0)
    for (let i = 0; i < mail.length; i++)
      if (!marked(g, i + sites.length)) options.push(i + sites.length)
  if (!g.rescued.some(Boolean)) options.push(2, 3)
  const distance = (i: number) => metresTo(g, i)
  const cost = (i: number) => (distance(i) < -32 ? 5000 - distance(i) : distance(i))
  return options.sort((a, b) => cost(a) - cost(b))[0] ?? 5
}

export function embark(g: Game, p: Player) {
  const i = p.satchel
  if (i < 0) return
  p.satchel = -1
  if (g.post[i]) return
  g.post[i] = true
  g.lastMail = i
  g.mailTime = g.time
  const reward: Item = mail[i].reward
  if (p.inv.length < capacity) p.inv.push(reward)
  else g.store.push(reward)
}
export function supply(g: Game, p: Player, a: string, n: number) {
  if (a === 'give') {
    const q = recipient(g, p)
    if (q && p.inv[n]) q.inv.push(...p.inv.splice(n, 1))
  } else if (a === 'cook' && stocked(g, p)) {
    p.inv.splice(p.inv.indexOf('tea'), 1)
    p.inv.splice(p.inv.indexOf('food'), 1)
    // Share a hot meal with everyone aboard. A solo player can cook too.
    for (const q of Object.values(g.players)) {
      if (q.online && q.inside && !q.down) {
        q.energy = 100
        q.temp = 37
        q.health = Math.min(100, q.health + 25)
      }
    }
    g.mealTime = g.time
  } else if (a === 'mark' && n < sites.length + mail.length) {
    g.waypoint = g.waypoint === n || marked(g, n) ? -1 : n
  } else if (a === 'sort') p.inv.sort()
}

export const frontDoor = (g: Game): Point => world(g.bus, 2.1, fleet[g.bus.model].doors[0])

// A command must still refer to the grid that the client clicked. A stale
// row index alone could transfer the next person's item from a shared locker.
export function gridBasis(g: Game, p: Player, key: string) {
  if (key === 'take') return g.store.join()
  if (key === 'give') return p.inv.join() + '|' + (recipient(g, p)?.id ?? '')
  if (['use', 'put', 'sort', 'cook'].includes(key)) return p.inv.join()
}
