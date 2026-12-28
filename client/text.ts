import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import { fleet, type Model } from '../shared/fleet.ts'
import {
  metresTo,
  placeName,
  destination,
  coord,
  mail,
  delivered,
  mailQuota,
  readyToLeave,
} from '../shared/expedition.ts'
import { sites } from '../shared/route.ts'
import { type Game, type Player, goal, driving } from '../shared/game.ts'
const renderScale = [0.56, 0.75, 1, 1.22]
export const pref = Object.assign(
  {
    lt: false,
    volume: 0.64,
    quality: 3,
    range: 1,
    weather: 1,
    baltupiai: true,
    model: 'skoda',
    scale: renderScale[3],
    dynamic: false,
    fov: 78,
    sensitivity: 0.00235,
    nav: true,
    perf: false,
    name: '',
    assist: true,
    abs: Boolean(BUS_PHYSICS_CONFIG.aids.abs),
    tcs: Boolean(BUS_PHYSICS_CONFIG.aids.tcs),
  },
  JSON.parse(localStorage.settings || '{}'),
)
export function setQuality(quality: number) {
  pref.quality = quality
  pref.scale = renderScale[quality]
  if (quality === 3) pref.dynamic = false
}
export const districtMode = () => pref.baltupiai && !new URLSearchParams(location.search).has('classic')
export function save() {
  localStorage.settings = JSON.stringify(pref)
}
export const tr = (en: string, lt: string): string => (pref.lt ? lt : en)
const terms: Record<string, string[]> = {
  occupied: ['Cab occupied', 'Kabina užimta'],
  kit: ['Take dispatch kit', 'Paimti siuntų rinkinį'],
  call: ['Make a call', 'Skambinti'],
  hangup: ['Hang up', 'Padėti ragelį'],
  collect: ['Collect the mailbag', 'Paimti pašto krepšį'],
  carrying: ['Return your bag to 1615 first', 'Pirma grąžinkite krepšį į 1615'],
  warning: ['Whiteout soon · find shelter', 'Artėja pūga · raskite pastogę'],
  poles: ['Align a collector', 'Sulygiuoti ūsą'],
  open: ['Open doors', 'Atverti duris'],
  closed: ['Doors closed', 'Durys uždarytos'],
  enter: ['Board 1615', 'Įlipti į 1615'],
  exit: ['Leave 1615', 'Išlipti iš 1615'],
  drive: ['Take the wheel', 'Sėsti prie vairo'],
  stand: ['Stand up', 'Atsistoti'],
  sit: ['Sit', 'Atsisėsti'],
  revive: ['Revive', 'Atgaivinti'],
  repair: ['Repair contactor', 'Sutaisyti kontaktorių'],
  grid: ['Open a warm room', 'Įjungti šildymą'],
  rescue: ['Escort survivor', 'Palydėti žmogų'],
  search: ['Take supplies', 'Paimti atsargas'],
  store: ['Locker', 'Spintelė'],
  evacuate: ['Evacuate', 'Evakuotis'],
  power: ['Line switch', 'Tinklas'],
  heat: ['Heating', 'Šildymas'],
  lights: ['Headlights', 'Žibintai'],
  cabin: ['Cabin light', 'Salono šviesa'],
  glass: ['Windscreen heater', 'Stiklo šildymas'],
  horn: ['Horn', 'Signalas'],
  wipers: ['Wipers', 'Valytuvai'],
  doors: ['Doors', 'Durys'],
  cell: ['Battery', 'Baterija'],
  tea: ['Hot tea', 'Karšta arbata'],
  coat: ['Winter coat', 'Žieminė striukė'],
  med: ['First aid', 'Vaistinėlė'],
  food: ['Bread', 'Duona'],
  fuse: ['Fuse', 'Saugiklis'],
  radio: ['Radio', 'Racija'],
  tools: ['Toolbox', 'Įrankiai'],
  parts: ['Parts', 'Dalys'],
  key: ['Depot key', 'Depo raktas'],
  radioEvent: ['“1615, you passed us twice.”', '„1615, jūs jau dukart pravažiavote.“'],
  gust: ['Whiteout · stay together', 'Pūga · laikykitės kartu'],
  knock: ['Three knocks at the back.', 'Kažkas beldžia gale.'],
  footsteps: ['There is a second set of steps.', 'Girdėti svetimi žingsniai.'],
  alarm: ['A distant car alarm.', 'Tolumoje kaukia signalizacija.'],
  dark: ['The street went dark.', 'Gatvė užtemo.'],
  denied: ['Microphone blocked', 'Mikrofonas užblokuotas'],
  muted: ['Muted', 'Nutildyta'],
  on: ['Voice on', 'Balsas įjungtas'],
  off: ['Voice off', 'Balsas išjungtas'],
  failed: ['Voice link failed', 'Balso ryšio klaida'],
  missing: ['Room or save unavailable', 'Kambarys nepasiekiamas'],
  offline: ['Connection closed', 'Ryšys nutrūko'],
  locked: ['Room full or already started', 'Kambarys pilnas arba žaidimas prasidėjo'],
  cold: ['The crew succumbed to exposure or hunger.', 'Įgula sušalo arba išseko.'],
  crash: ['The trolleybus can no longer run.', 'Troleibusas nebevažiuoja.'],
  dawn: ['The last convoy left without you.', 'Paskutinė kolona išvyko.'],
}
export function term(k: string, model: Model = 'skoda') {
  if (model === 'ikarus') {
    if (k === 'power') return tr('Diesel ignition', 'Variklio užvedimas')
    if (k === 'crash') return tr('The bus can no longer run.', 'Autobusas nebevažiuoja.')
  }
  return (terms[k]?.[+pref.lt] ?? k).replace('1615', fleet[model].number)
}
export function objective(g: Game, p: Player) {
  const b = g.bus,
    id = fleet[b.model].number,
    k = goal(g)
  if (p.down) return tr('Down · call for a teammate', 'Parkritote · kvieskite pagalbą')
  const stop = destination(g),
    a = coord(stop, b.branch, b.district)
  if (p.satchel >= 0)
    return tr('Mail collected · board ' + id + ' to stow it', 'Paštas paimtas · įlipkite į ' + id)
  if (p.energy < 18)
    return tr('Running out of energy · eat bread [Tab]', 'Trūksta energijos · suvalgykite duonos [Tab]')
  if (p.temp < 33.8)
    return tr(
      'Freezing · use tea [Tab] or find warmth',
      'Šąlate · išgerkite arbatos [Tab] arba sušilkite',
    )
  if (k === 'kit')
    return tr(
      'Take the front-door kit · 3 mailbags + 1 survivor [M]',
      'Paimkite rinkinį · 3 krepšiai ir 1 žmogus [M]',
    )
  if (k === 'power' && b.model === 'ikarus')
    return driving(g, p)
      ? tr('Start the diesel engine [P]', 'Užveskite dyzelinį variklį [P]')
      : p.inside
        ? tr('Take the wheel [E] · start engine [P]', 'Sėskite prie vairo [E] · užveskite variklį [P]')
        : tr('Board at the front door [E]', 'Įlipkite pro priekines duris [E]')
  if (k === 'power' && b.district && p.inside)
    return driving(g, p)
      ? tr('Auxiliary drive [P] · collectors stowed', 'Papildoma pavara [P] · ūsai nuleisti')
      : tr('Take the wheel [E] · power [P]', 'Sėskite prie vairo [E] · pavara [P]')
  if (k === 'power')
    return driving(g, p)
      ? tr('Driver cab · switch on line power [P]', 'Kabinoje įjunkite tinklą [P]')
      : p.inside
        ? tr(
            'Take the wheel [E] · switch on line power [P]',
            'Sėskite prie vairo [E] · įjunkite tinklą [P]',
          )
        : tr('Board at the front door [E]', 'Įlipkite pro priekines duris [E]')
  if (k === 'poles')
    return p.inside
      ? driving(g, p)
        ? tr('Stop and stand [E] · leave [Q]', 'Sustokite ir atsistokite [E] · išlipkite [Q]')
        : tr('Leave at a door [Q] · go behind the bus', 'Išlipkite pro duris [Q] · eikite į galą')
      : tr('Align both collectors at the rear', 'Gale prijunkite abu ūsus') +
          '  ' +
          b.poles.filter(Boolean).length +
          '/2'
  if (k === 'repair')
    return tr('Left hatch · toolbox and parts required', 'Kairysis dangtis · reikia įrankių ir dalių')
  if (k === 'map') return tr('Choose a line on the route map [M]', 'Pasirinkite liniją žemėlapyje [M]')
  if (!b.driver && p.inside && Math.abs(b.district ? b.s : b.z) < 30)
    return tr(
      'Walk to the front partition · take the wheel [E]',
      'Eikite į priekį · sėskite prie vairo [E]',
    )
  if (driving(g, p) && b.doors) return tr('Close the doors [O] to depart', 'Uždarykite duris [O]')
  if (driving(g, p)) {
    const to =
      b.district || b.model === 'ikarus'
        ? undefined
        : [640, 1280].map((v) => v + b.z).find((v) => v > 0 && v < 105)
    if (to !== undefined)
      return tr('Wire switch · below 40 km/h in ', 'Iešmas · iki 40 km/h už ') + Math.round(to) + ' m'
    const distance = b.district ? metresTo(g, stop) : -a.z + b.z
    if (distance < -40) return tr('Stop missed · reverse [R + W]', 'Pravažiavote · atgal [R + W]')
    if (distance < 68 && distance > 0 && b.v > 6)
      return tr('Brake [S] · stop in ', 'Stabdykite [S] · už ') + Math.round(distance) + ' m'
    if (Math.abs(distance) < 29 && Math.abs(b.v) < 0.1)
      return tr(
        'Open doors [O] · stand [E] · leave [Q]',
        'Atverkite duris [O] · atsistokite [E] · išlipkite [Q]',
      )
    if (b.frost > 0.45 && !b.glass)
      return tr('Windscreen iced over · heat it [J]', 'Stiklas apšalo · įjunkite jo šildymą [J]')
    if (b.snow > 0.45 && !b.wipers)
      return tr('Snow on the windscreen · wipers [K]', 'Stiklas užsnigtas · įjunkite valytuvus [K]')
  }
  if (b.district) {
    const name = placeName(stop, b.branch, true)
    if (k === 'post')
      return (
        name +
        ([1, 3].includes(stop - sites.length)
          ? tr(' · courier case [M]', ' · kurjerio dėžė [M]')
          : tr(' · parcel locker [M]', ' · paštomatas [M]'))
      )
    if (k === 'supplies') return name + tr(' · rest and resupply', ' · poilsis ir atsargos')
    if (k === 'rescue')
      return (
        name + tr(' · find ', ' · raskite ') + (stop === 2 ? tr('Ona', 'Oną') : tr('Jonas', 'Joną'))
      )
    if (readyToLeave(g)) return name + tr(' · gather by the shelter', ' · susirinkite prie stoginės')
  }
  if (k === 'post') {
    const m = mail[stop - sites.length]
    return (
      m.label + ' · ' + (m.dx > 0 ? '→' : '←') + tr(' yellow post box [M]', ' geltona pašto dėžutė [M]')
    )
  }
  if (k === 'supplies')
    return sites[stop].label + ' · ' + tr('Rest and resupply', 'Poilsis ir atsargos')
  if (k === 'rescue')
    return stop === 2
      ? tr('Kalvarijų g. · find Ona in the pharmacy', 'Kalvarijų g. · raskite Oną vaistinėje')
      : tr('Šnipiškės · find Jonas in the shop', 'Šnipiškės · raskite Joną parduotuvėje')
  if (!readyToLeave(g))
    return delivered(g) < mailQuota(g)
      ? tr(
          'Return ' + mailQuota(g) + ' mailbags to ' + id + ' [M]',
          'Atneškite ' + mailQuota(g) + ' pašto krepšius į ' + id + ' [M]',
        )
      : tr('Find a survivor [M]', 'Raskite žmogų [M]')
  return tr('Saulėtekis · gather and enter the shelter', 'Saulėtekis · susirinkite prie slėptuvės')
}
export const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
