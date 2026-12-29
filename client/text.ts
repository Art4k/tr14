import { fleet, type Model } from '../shared/fleet.ts'
import {
  metresTo,
  placeName,
  destination,
  coord,
  caseIndices,
  mail,
  delivered,
  mailQuota,
  readyToLeave,
} from '../shared/expedition.ts'
import { sites } from '../shared/route.ts'
import { type Game, type Player, goal, driving } from '../shared/game.ts'
export { pref, districtMode, esc } from './preferences.ts'
const terms: Record<string, string> = {
  occupied: 'Cab occupied',
  kit: 'Take dispatch kit',
  call: 'Make a call',
  hangup: 'Hang up',
  collect: 'Collect the mailbag',
  carrying: 'Return your bag to 1615 first',
  warning: 'Whiteout soon · find shelter',
  poles: 'Align a collector',
  open: 'Open doors',
  closed: 'Doors closed',
  enter: 'Board 1615',
  exit: 'Leave 1615',
  drive: 'Take the wheel',
  stand: 'Stand up',
  sit: 'Sit',
  revive: 'Revive',
  repair: 'Repair contactor',
  grid: 'Open a warm room',
  rescue: 'Escort survivor',
  search: 'Take supplies',
  store: 'Locker',
  evacuate: 'Evacuate',
  power: 'Line switch',
  heat: 'Heating',
  lights: 'Headlights',
  cabin: 'Cabin light',
  glass: 'Windscreen heater',
  horn: 'Horn',
  wipers: 'Wipers',
  doors: 'Doors',
  cell: 'Battery',
  tea: 'Hot tea',
  coat: 'Winter coat',
  med: 'First aid',
  food: 'Bread',
  fuse: 'Fuse',
  radio: 'Radio',
  tools: 'Toolbox',
  parts: 'Parts',
  key: 'Depot key',
  radioEvent: '“1615, you passed us twice.”',
  gust: 'Whiteout · stay together',
  knock: 'Three knocks at the back.',
  footsteps: 'There is a second set of steps.',
  alarm: 'A distant car alarm.',
  dark: 'The street went dark.',
  denied: 'Microphone blocked',
  muted: 'Muted',
  on: 'Voice on',
  off: 'Voice off',
  failed: 'Voice link failed',
  missing: 'Room or save unavailable',
  offline: 'Connection closed',
  locked: 'Room full or already started',
  cold: 'The crew succumbed to exposure or hunger.',
  crash: 'The trolleybus can no longer run.',
  dawn: 'The last convoy left without you.',
}
export function term(k: string, model: Model = 'skoda') {
  if (model === 'ikarus') {
    if (k === 'power') return 'Diesel ignition'
    if (k === 'crash') return 'The bus can no longer run.'
  }
  return (terms[k] ?? k).replace('1615', fleet[model].number)
}
export function objective(g: Game, p: Player) {
  const b = g.bus,
    id = fleet[b.model].number,
    k = goal(g)
  if (p.down) return 'Down · call for a teammate'
  const stop = destination(g),
    a = coord(stop, b.branch, b.district)
  if (p.satchel >= 0) return 'Mail collected · board ' + id + ' to stow it'
  if (p.energy < 18) return 'Running out of energy · eat bread [Tab]'
  if (p.temp < 33.8) return 'Freezing · use tea [Tab] or find warmth'
  if (k === 'kit') return 'Collect the kit by the front door'
  if (k === 'power' && b.model === 'ikarus')
    return driving(g, p)
      ? 'Start the diesel engine [P]'
      : p.inside
        ? 'Take the wheel [E] · start engine [P]'
        : 'Board at the front door [E]'
  if (k === 'power' && b.district && p.inside)
    return driving(g, p) ? 'Auxiliary drive [P] · collectors stowed' : 'Take the wheel [E] · power [P]'
  if (k === 'power')
    return driving(g, p)
      ? 'Driver cab · switch on line power [P]'
      : p.inside
        ? 'Take the wheel [E] · switch on line power [P]'
        : 'Board at the front door [E]'
  if (k === 'poles')
    return p.inside
      ? driving(g, p)
        ? 'Stop and stand [E] · leave [Q]'
        : 'Leave at a door [Q] · go behind the bus'
      : 'Align both collectors at the rear' + '  ' + b.poles.filter(Boolean).length + '/2'
  if (k === 'repair') return 'Left hatch · toolbox and parts required'
  if (k === 'map') return 'Choose a line on the route map [M]'
  if (!b.driver && p.inside && Math.abs(b.district ? b.s : b.z) < 30)
    return 'Walk to the front partition · take the wheel [E]'
  if (driving(g, p) && b.doors) return 'Close the doors [O] to depart'
  if (driving(g, p)) {
    const to =
      b.district || b.model === 'ikarus'
        ? undefined
        : [640, 1280].map((v) => v + b.z).find((v) => v > 0 && v < 105)
    if (to !== undefined) return 'Wire switch · below 40 km/h in ' + Math.round(to) + ' m'
    const distance = b.district ? metresTo(g, stop) : -a.z + b.z
    if (distance < -40) return 'Stop missed · reverse [R + W]'
    if (distance < 68 && distance > 0 && b.v > 6)
      return 'Brake [S] · stop in ' + Math.round(distance) + ' m'
    if (Math.abs(distance) < 29 && Math.abs(b.v) < 0.1) return 'Open doors [O] · stand [E] · leave [Q]'
    if (b.frost > 0.45 && !b.glass) return 'Windscreen iced over · heat it [J]'
    if (b.snow > 0.45 && !b.wipers) return 'Snow on the windscreen · wipers [K]'
  }
  if (b.district) {
    const name = placeName(stop, b.branch, true)
    if (k === 'post')
      return (
        name +
        (caseIndices.includes(stop - sites.length) ? ' · courier case [M]' : ' · parcel locker [M]')
      )
    if (k === 'supplies') return name + ' · rest and resupply'
    if (k === 'rescue') return name + ' · find ' + (stop === 2 ? 'Ona' : 'Jonas')
    if (readyToLeave(g)) return name + ' · gather by the shelter'
  }
  if (k === 'post') {
    const m = mail[stop - sites.length]
    return m.label + ' · ' + (m.dx > 0 ? '→' : '←') + ' yellow post box [M]'
  }
  if (k === 'supplies') return sites[stop].label + ' · ' + 'Rest and resupply'
  if (k === 'rescue')
    return stop === 2 ? 'Kalvarijų St. · find Ona in the pharmacy' : 'Šnipiškės · find Jonas in the shop'
  if (!readyToLeave(g))
    return delivered(g) < mailQuota(g)
      ? 'Return ' + mailQuota(g) + ' mailbags to ' + id + ' [M]'
      : 'Find a survivor [M]'
  return 'Saulėtekis · gather and enter the shelter'
}
