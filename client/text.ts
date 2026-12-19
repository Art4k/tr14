import { type Game, type Player, context, goal, driving } from '../shared/game.ts'
export const pref = Object.assign(
  {
    lt: false,
    volume: 0.64,
    quality: 1,
    scale: 0.75,
    dynamic: true,
    fov: 78,
    sensitivity: 0.00235,
    nav: true,
    perf: false,
    name: '',
    assist: true,
  },
  JSON.parse(localStorage.settings || '{}'),
)
export function save() {
  localStorage.settings = JSON.stringify(pref)
}
export const tr = (en: string, lt: string): string => (pref.lt ? lt : en)
const terms: Record<string, string[]> = {
  occupied: ['Cab occupied', 'Kabina užimta'],
  kit: ['Take depot kit', 'Paimti įrankius'],
  poles: ['Align a collector', 'Sulygiuoti ūsą'],
  open: ['Open doors', 'Atverti duris'],
  enter: ['Board 1615', 'Įlipti į 1615'],
  exit: ['Open / leave', 'Atverti / išlipti'],
  drive: ['Take the wheel', 'Sėsti prie vairo'],
  stand: ['Stand up', 'Atsistoti'],
  sit: ['Sit', 'Atsisėsti'],
  revive: ['Revive', 'Atgaivinti'],
  repair: ['Repair contactor', 'Sutaisyti kontaktorių'],
  grid: ['Restore relay', 'Atkurti ryšį'],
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
  gust: ['Whiteout incoming', 'Artėja pūga'],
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
  cold: ['The cold took the crew.', 'Įgula sušalo.'],
  crash: ['The trolleybus can no longer run.', 'Troleibusas nebevažiuoja.'],
  dawn: ['The last convoy left without you.', 'Paskutinė kolona išvyko.'],
}
export function term(k: string) {
  return terms[k]?.[+pref.lt] ?? k
}
export function objective(g: Game, p: Player) {
  const b = g.bus,
    k = goal(g)
  if (p.down) return tr('Down · call for a teammate', 'Parkritote · kvieskite pagalbą')
  if (g.tension > 0.42)
    return tr(
      'Stay together or turn on your torch [F]',
      'Laikykitės kartu arba įjunkite žibintuvėlį [F]',
    )
  if (k === 'kit')
    return tr('Collect the depot kit by the front door', 'Paimkite įrankius prie priekinių durų')
  if (k === 'power')
    return p.inside
      ? tr('Front cab · switch on line power [P]', 'Priekyje įjunkite tinklą [P]')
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
  if (!b.driver && p.inside && Math.abs(b.z) < 30)
    return tr(
      'Walk to the front partition · take the wheel [E]',
      'Eikite į priekį · sėskite prie vairo [E]',
    )
  if (driving(g, p) && b.doors) return tr('Close the doors [O] to depart', 'Uždarykite duris [O]')
  if (driving(g, p)) {
    const to = [640, 1280].map((v) => v + b.z).find((v) => v > 0 && v < 105)
    if (to !== undefined)
      return tr('Wire switch · below 40 km/h in ', 'Iešmas · iki 40 km/h už ') + Math.round(to) + ' m'
    const distance = (k === 'grid1' ? 416 : k === 'rescue' ? 960 : k === 'grid2' ? 1920 : 2240) + b.z
    if (distance < -40) return tr('Stop missed · reverse [R + W]', 'Pravažiavote · atgal [R + W]')
    if (distance < 68 && distance > 0 && b.v > 6)
      return tr('Brake [S] · stop in ', 'Stabdykite [S] · už ') + Math.round(distance) + ' m'
    if (Math.abs(distance) < 29 && Math.abs(b.v) < 0.1)
      return tr('Stand [E] · open [O] · leave [Q]', 'Atsistoti [E] · durys [O] · išlipti [Q]')
    if (b.frost > 0.45 && !b.glass)
      return tr('Windscreen iced over · heat it [J]', 'Stiklas apšalo · įjunkite jo šildymą [J]')
    if (b.snow > 0.45 && !b.wipers)
      return tr('Snow on the windscreen · wipers [K]', 'Stiklas užsnigtas · įjunkite valytuvus [K]')
  }
  if (k === 'grid1' || k === 'grid2')
    return (
      (k === 'grid1' ? 'Žirmūnai' : 'Žaliasis tiltas') +
      tr(' · restore power inside TP', ' · atkurkite tiekimą TP viduje')
    )
  if (k === 'rescue')
    return tr('Kalvarijų g. · find Ona in the pharmacy', 'Kalvarijų g. · raskite Oną vaistinėje')
  return tr('Saulėtekis · gather and enter the shelter', 'Saulėtekis · susirinkite prie slėptuvės')
}
export const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
