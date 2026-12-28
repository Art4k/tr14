import { loading, ready } from './loading.ts'
import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import { stationary } from '../shared/busDynamics.ts'
import { savedRoom, screenPrint, selectEdition, slot } from './edition.ts'
import { nearestPunch, tickets as slips, punchDuration } from '../shared/tickets.ts'
import { wallet, walletName, punchHint, unavailable, showPrint } from './wallet.ts'
import { dieselDrive, fleet, modelOf } from '../shared/fleet.ts'
import {
  delivered,
  capacity,
  mail,
  recipient,
  stocked,
  readyToLeave,
  departure,
  mailQuota,
} from '../shared/expedition.ts'
import { maxLevel, price, rank, shopOpen, upgradeKeys, type UpgradeKey } from '../shared/career.ts'
import { pack, usable } from './pack.ts'
import { baltAtlas, drawBaltMap } from './baltMap.ts'
import { placeName, coord } from '../shared/expedition.ts'
import { atlas } from './atlas.ts'
import './expedition.css'
import { districtMode, pref, save, setQuality, tr, term, esc, objective } from './text.ts'
import { Link, Voice } from './net.ts'
import { icon, named } from './icons.ts'
import { Sound } from './audio.ts'
import {
  type Game,
  type Player,
  atControls,
  driving,
  position,
  context,
  target,
  canStore,
  nearby,
} from '../shared/game.ts'
import { live } from '../shared/vehicle.ts'
import { dist, sites } from '../shared/route.ts'
export const by = (id: string) => document.getElementById(id)!
const button = (k: string, label: string, off = false, c = '') =>
  '<button data-cmd="' +
  k +
  '" class="' +
  c +
  '" ' +
  (off ? 'disabled' : '') +
  '>' +
  label +
  '</button>'
const row = (a: string, b: string) => '<div class="row"><span>' + a + '</span>' + b + '</div>'
const keys = (keys: string) =>
  keys
    .split(' ')
    .map((k) => '<kbd>' + k + '</kbd>')
    .join('')
const range = (key: string, value: number, min: number, max: number, step: number) =>
  '<input type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  value +
  '" data-key="' +
  key +
  '">'
const check = (k: string, on: boolean) =>
  '<input type="checkbox" data-key="' + k + '" ' + (on ? 'checked' : '') + '>'
const title = (t: string) =>
  '<div class="micro accent">02 &nbsp; / &nbsp; PASKUTINIS REISAS</div><h2>' + t + '</h2>'
const actions = (html: string) => '<div class="actions">' + html + '</div>'
const back = () => button('back', tr('Back', 'Grįžti'))
// A random secret that names this browser's crew career on the server.
function careerKey() {
  const key = slot('career')
  if (!/^[0-9a-f]{48}$/.test(localStorage[key] || ''))
    localStorage[key] = [...crypto.getRandomValues(new Uint8Array(24))]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  return localStorage[key] as string
}
const upgradeText: Record<UpgradeKey, [string, string, string, string]> = {
  heat: [
    'Heating',
    'Šildymas',
    'The saloon warms faster and 4 °C higher per level',
    'Salonas šyla greičiau ir kiekvienu lygiu 4 °C daugiau',
  ],
  battery: [
    'Battery',
    'Akumuliatorius',
    'Drains 22 % slower and charges faster per level',
    'Kiekvienu lygiu senka 22 % lėčiau ir kraunasi greičiau',
  ],
  poles: [
    'Pole catchers',
    'Ūsų gaudyklės',
    'Collectors hold on wider swings and faster switches',
    'Ūsai laikosi didesniuose nuokrypiuose ir greičiau pervažiuojant iešmus',
  ],
  tyres: [
    'Winter tyres',
    'Žieminės padangos',
    'Better grip on ice and in storms',
    'Geresnis sukibimas ant ledo ir per pūgą',
  ],
  body: [
    'Reinforced body',
    'Sustiprintas korpusas',
    '20 % less damage per level',
    'Kiekvienu lygiu 20 % mažiau žalos',
  ],
  motor: [
    'Traction motor',
    'Variklis',
    '12 % stronger pull per level',
    'Kiekvienu lygiu 12 % greičiau įsibėgėja',
  ],
  kit: [
    'Depot stores',
    'Depo atsargos',
    'Extra tea, bread, first aid, coats and parts in the locker',
    'Spintelėje papildomai arbatos, duonos, vaistų, striukių ir dalių',
  ],
  coats: [
    'Uniforms',
    'Uniformos',
    'The crew lose heat outside 10 % slower per level',
    'Kiekvienu lygiu lauke šąlama 10 % lėčiau',
  ],
}
const rankNames = [
  ['Trainee', 'Stažuotojas'],
  ['Driver', 'Vairuotojas'],
  ['Experienced driver', 'Patyręs vairuotojas'],
  ['Senior driver', 'Vyresnysis vairuotojas'],
  ['Instructor', 'Instruktorius'],
  ['Depot legend', 'Depo legenda'],
]
const slipText: Record<string, [string, string]> = {
  mail: ['Mailbags', 'Pašto krepšiai'],
  rescue: ['Survivors', 'Išgelbėti žmonės'],
  fares: ['Passenger fares', 'Keleivių bilietai'],
  finish: ['Shift completed', 'Pamaina įvykdyta'],
  time: ['Time to spare', 'Sutaupytas laikas'],
  body: ['Bus condition', 'Transporto priemonės būklė'],
  safe: ['Nobody fell', 'Niekas nenukrito'],
}
const earnings = (n: number) => n + ' ' + tr('depot credits', 'talonų')
function standing(g: Game) {
  const c = g.career,
    r = rank(c.earned)
  return (
    row(tr('Night', 'Naktis'), '<b class="accent">' + c.night + '</b>') +
    row(tr('Rank', 'Rangas'), tr(rankNames[r][0], rankNames[r][1])) +
    row(tr('Depot credits', 'Talonai'), '<b class="accent">' + c.cash + '</b>')
  )
}
function depot(g: Game) {
  const c = g.career,
    open = shopOpen(g)
  return (
    title(tr('Depot workshop', 'Depo dirbtuvės')) +
    standing(g) +
    '<p>' +
    (open
      ? tr(
          'Spend depot credits on upgrades that stay with the crew.',
          'Už talonus įsigykite patobulinimų. Jie lieka įgulai.',
        )
      : tr(
          'Upgrades are fitted at the depot before the kit is taken, or between shifts.',
          'Patobulinimai montuojami depe prieš paimant dėžę arba tarp pamainų.',
        )) +
    '</p>' +
    upgradeKeys
      .filter((k) => g.bus.model !== 'ikarus' || k !== 'poles')
      .map((k) => {
        const level = c.up[k],
          cost = price(k, level),
          [en, lt, enText, ltText] = upgradeText[k]
        const dots = '●'.repeat(level) + '○'.repeat(maxLevel - level)
        return row(
          '<b>' +
            (k === 'motor' && g.bus.model === 'ikarus'
              ? tr('Diesel engine', 'Dyzelinis variklis')
              : tr(en, lt)) +
            '</b> <span class="accent">' +
            dots +
            '</span><br><small class="dim">' +
            tr(enText, ltText) +
            '</small>',
          level >= maxLevel
            ? '<span class="dim">' + tr('Complete', 'Baigta') + '</span>'
            : button('buy:' + k, earnings(cost), !open || c.cash < cost),
        )
      })
      .join('') +
    actions(back())
  )
}
const nameInput = () =>
  row(
    tr('Nickname', 'Vardas'),
    '<input type="text" id="name" maxlength="18" value="' +
      esc(pref.name) +
      '" placeholder="Vairuotojas">',
  )
export class UI {
  panel = 'home'
  last = ''
  error = ''
  chatUntil = 0
  lastMessage = ''
  toast = ''
  until = 0
  onDisplay = () => {}
  constructor(
    public net: Link,
    public sound: Sound,
    public voice: Voice,
  ) {
    by('ui').innerHTML =
      '<div id="hud"><div id="objective"></div><div id="markers"></div><div id="prompt"></div><div id="bottom"></div><div id="team"></div><div id="pack"></div><div id="log"></div><div id="stats"></div></div><div id="panel"></div>'
    net.onError = (k) => {
      ready()
      this.sound.stop()
      this.voice.close()
      this.error = term(k)
      this.show('home')
    }
    net.onChange = () => this.sync()
    by('panel').onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')
      if (b) this.cmd(b.dataset.cmd!)
    }
    by('panel').oninput = (e) => {
      const o = e.target as HTMLInputElement
      if (o.dataset.key) {
        const k = o.dataset.key
        pref[k] = o.type === 'checkbox' ? o.checked : +o.value
        if (k === 'quality') {
          setQuality(pref.quality)
          this.show('settings')
        }
        if (
          k === 'assist' &&
          this.net.current?.bus.driver === this.net.id &&
          pref.assist !== this.net.current.bus.assist
        )
          this.net.act('assist')
        if ((k === 'abs' || k === 'tcs') && this.net.current?.bus.driver === this.net.id)
          this.net.act(k, pref[k] ? 1 : 2)
        save()
        this.onDisplay()
      }
    }
    by('panel').onmouseover = (e) => {
      const b = (e.target as HTMLElement).closest('.mainNav button')
      if (b) {
        document.querySelector('.mainNav .active')?.classList.remove('active')
        b.classList.add('active')
      }
    }
    this.show('home')
  }
  sync() {
    const g = this.net.current
    if (!g) return
    const p = g.players[this.net.id]
    if (!p) return
    if (g.phase === 'play' && (this.panel === 'connecting' || this.panel === 'lobby'))
      loading(85, 'Preparing departure', 'Ruošiamasi išvykti')
    const packOpen = this.panel === 'inventory' || this.panel === 'store'
    const sig = [
      this.panel === 'wallet' ? [p.marks, unavailable(g, p, this.ticket)].join() : '',
      g.post.join(),
      g.rescued.join(),
      g.relays.join(),
      g.waypoint,
      p.satchel,
      ...Object.values(g.players).map((q) => q.satchel),
      packOpen
        ? [
            recipient(g, p)?.id,
            canStore(g, p),
            stocked(g, p),
            p.coat,
            Math.floor(p.temp * 10),
            Math.round(p.health),
            Math.round(p.energy),
            Math.round(p.charge),
            g.bus.battery >= 95,
            g.bus.fault,
            g.bus.body < 100,
          ].join()
        : '',
      this.panel === 'map' ? [Math.floor(g.time), g.bus.branch, !stationary(g.bus)].join() : '',
      g.phase,
      JSON.stringify(g.career.up) + g.career.cash + shopOpen(g),
      p.puzzle,
      p.cursor,
      p.inv.join(),
      g.store.join(),
      this.net.host,
      this.net.retry,
      g.phase === 'lobby'
        ? Object.values(g.players)
            .map((p) => p.id + p.ready + p.online)
            .join()
        : '',
    ].join('|')
    const message = g.messages.at(-1)
    const stamp = message ? message.name + ' ' + message.text + ' ' + g.messages.length : ''
    if (this.lastMessage !== stamp) {
      this.lastMessage = stamp
      this.chatUntil = performance.now() + 8000
    }
    if (this.last === sig) return
    this.last = sig
    if (g.phase !== 'play') this.show(this.panel === 'depot' ? 'depot' : g.phase)
    else if (p.puzzle) this.show('puzzle')
    else if (
      [
        'inventory',
        'wallet',
        'store',
        'chat',
        'map',
        'pause',
        'settings',
        'controls',
        'restart',
        'depot',
      ].includes(this.panel)
    ) {
      if (['inventory', 'store', 'map', 'depot', 'wallet'].includes(this.panel)) this.show(this.panel)
    } else this.show('')
  }
  ticket = 0
  walletKey(k: string) {
    const step: Record<string, number> = { ArrowDown: 5, ArrowUp: -5, ArrowRight: 1, ArrowLeft: -1 }
    if (k === 'KeyX' || k === 'Enter') this.cmd('punch')
    else if (k === 'KeyZ' || k === 'Escape') this.show('')
    else if (k === 'Tab' || k === 'KeyI') this.show('inventory')
    else if (k in step) this.cmd('ticket:' + ((this.ticket + step[k] + slips.length) % slips.length))
    else return false
    return true
  }
  selected = 0
  packKey(key: string) {
    const g = this.net.current,
      p = g?.players[this.net.id]
    if (!g || !p) return false
    const store = this.panel === 'store',
      list = store ? g.store : p.inv,
      cols = store ? 6 : 4
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -cols,
      ArrowDown: cols,
    }
    if (key === 'Tab' || key === 'KeyI') this.cmd('back')
    else if (key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
      if (list[this.selected] && (store || usable(g, p, list[this.selected])))
        this.cmd((store ? 'take:' : 'use:') + this.selected)
    } else if (key in delta || /^Digit[1-9]$/.test(key)) {
      const next = key in delta ? this.selected + delta[key] : Number(key.at(-1)) - 1
      if (list[next]) this.cmd('slot:' + next)
    } else return false
    return true
  }
  packed = ''
  notify(s: string) {
    this.toast = s
    this.until = performance.now() + 2600
  }
  interact() {
    const g = this.net.current!,
      p = g.players[this.net.id],
      k = context(g, p)
    if (k === 'closed') {
      this.notify(
        tr(
          'Doors closed · only the driver controls doors [O]',
          'Durys uždarytos · duris valdo tik vairuotojas [O]',
        ),
      )
      return
    }
    if (k === 'store') {
      this.show('store')
      return
    }
    if (k === 'grid' && !p.inv.includes('fuse') && !(nearby(g, p) === 1 && g.bus.branch === 1))
      this.notify(tr('Bring a fuse from the locker', 'Paimkite saugiklį iš spintelės'))
    if (k === 'repair' && !(p.inv.includes('tools') && p.inv.includes('parts')))
      this.notify(tr('Bring tools and parts from the locker', 'Paimkite įrankius ir dalis'))
    if (
      k === 'rescue' &&
      (g.bus.district
        ? dist(g.bus, coord(nearby(g, p), g.bus.branch, true))
        : Math.abs(g.bus.z + sites[nearby(g, p)].s)) >= 70
    )
      this.notify(tr('Bring the vehicle closer', 'Privažiuokite arčiau'))
    if (k === 'evacuate')
      this.notify(
        readyToLeave(g)
          ? tr(
              'Stop and gather the crew near the vehicle',
              'Sustokite ir surinkite įgulą prie transporto priemonės',
            )
          : tr(
              'Bring ' + mailQuota(g) + ' mailbags and one survivor',
              'Atvežkite ' + mailQuota(g) + ' pašto krepšius ir vieną žmogų',
            ),
      )
    if (k === 'search' && p.inv.length >= capacity) this.notify(tr('Pack full', 'Kuprinė pilna'))
    if (driving(g, p) && !stationary(g.bus)) this.notify(tr('Stop first', 'Pirmiausia sustokite'))
    this.net.act('interact')
  }
  cmd(k: string) {
    const n = this.net,
      g = n.current
    const [op, v] = k.split(':')
    switch (op) {
      case 'ticket':
        if (this.panel === 'wallet' && Number.isInteger(+v) && slips[+v]) {
          this.ticket = +v
          this.show('wallet')
        }
        break
      case 'punch': {
        const p = g?.players[n.id]
        if (!g || !p) break
        const reason = unavailable(g, p, this.ticket)
        if (reason) {
          if (!this.panel) this.notify(reason + ' [Z] ' + walletName())
          return
        }
        n.act('punch', this.ticket)
        this.show('')
        break
      }
      case 'edition':
        if (this.panel !== 'home') return
        selectEdition(v === 'print')
        this.show('home')
        break
      case 'vehicle':
        if (this.panel !== 'home') return
        pref.model = modelOf(v)
        save()
        this.show('home')
        break
      case 'lt':
      case 'en':
        pref.lt = op === 'lt'
        save()
        this.show(this.panel)
        break
      case 'connect':
      case 'solo':
      case 'continue': {
        this.sound.begin()
        const mode = this.panel
        const code = (by('code') as HTMLInputElement)?.value.toUpperCase().trim()
        if (op === 'connect') {
          pref.name = (by('name') as HTMLInputElement).value
          save()
        }
        this.error = ''
        this.last = ''
        if (op !== 'connect')
          loading(38, 'Opening the shift', 'Pradedama pamaina', () => this.cmd('quit'))
        this.show('connecting')
        n.connect(
          op === 'continue'
            ? JSON.parse(savedRoom())
            : {
                type: mode === 'join' ? 'join' : 'create',
                solo: op === 'solo',
                district: districtMode(),
                model: mode === 'join' ? undefined : modelOf(pref.model),
                career: mode === 'join' ? undefined : careerKey(),
                name: pref.name || 'Vairuotojas',
                code,
              },
        )
        break
      }
      case 'ready':
      case 'start':
      case 'kick':
        n.send({ type: op, id: v })
        break
      case 'buy':
        n.send({ type: 'buy', item: v })
        break
      case 'depot':
        this.show('depot')
        break
      case 'again':
        n.send({ type: 'restart' })
        this.last = ''
        this.show('')
        break
      case 'quit':
        ready()
        this.voice.close()
        this.sound.stop()
        n.close()
        this.error = ''
        this.last = ''
        this.show('home')
        break
      case 'back':
        if (this.panel === 'puzzle') n.act('cancel')
        if (this.panel === 'depot' && g) {
          this.show(g.phase === 'play' ? 'pause' : g.phase)
          break
        }
        this.show(
          g?.phase === 'play'
            ? ['settings', 'controls', 'restart'].includes(this.panel)
              ? 'pause'
              : ''
            : 'home',
        )
        break
      case 'inspect':
        location.href = '/?inspect&model=' + modelOf(pref.model)
        break
      case 'voice':
        this.voice.toggle().then(() => {
          if (this.panel === 'pause') this.show('pause')
        })
        break
      case 'slot':
        this.selected = +v
        this.show(this.panel)
        break
      case 'mark':
        n.act(op, +v)
        break
      case 'sort':
      case 'cook':
      case 'give':
      case 'digit':
      case 'use':
      case 'take':
      case 'put':
        n.act(op, +(v || 0))
        break
      case 'route':
        n.act('map', +v)
        this.show('')
        break
      default:
        this.show(op)
    }
  }
  show(k: string) {
    if (k !== this.panel) this.selected = 0
    const previous = this.panel
    this.panel = k
    const n = this.net,
      g = n.current!,
      p = g?.players[n.id],
      host = n.host === n.id
    const panel = by('panel'),
      hud = by('hud')
    if (k && document.pointerLockElement) document.exitPointerLock()
    hud.classList.toggle('obscure', !!k)
    if (!k) {
      panel.innerHTML = ''
      return
    }
    if (k === 'chat') {
      panel.innerHTML =
        '<input autocomplete="off" maxlength="167" id="chat" placeholder="' +
        tr('Message the crew…', 'Žinutė įgulai…') +
        '">'
      by('chat').focus()
      return
    }
    const chosen = modelOf(pref.model)
    const vehicle = fleet[chosen]
    if (k === 'home') {
      const selector = (['skoda', 'ikarus'] as const)
        .map(
          (m) =>
            '<button class="fleet-option" data-cmd="vehicle:' +
            m +
            '" aria-pressed="' +
            (m === chosen) +
            '"><i class="' +
            m +
            '"></i>' +
            fleet[m].name +
            '</button>',
        )
        .join('')
      hud.className = ''
      const resume = !!savedRoom()
      panel.innerHTML =
        '<main class="layer"><div class="mast"><b>2</b> VILNIUS &nbsp; / &nbsp; ' +
        (districtMode() ? '23:17' : '03:17') +
        ' <span>−28°C</span></div><div class="lang micro">' +
        button('en', 'EN', false, pref.lt ? '' : 'active') +
        '<span></span>' +
        button('lt', 'LT', false, pref.lt ? 'active' : '') +
        '</div><h1>PASKUTINIS<br><em>REISAS</em></h1><div class="sub micro">' +
        (chosen === 'ikarus'
          ? tr('The last bus', 'Paskutinis autobusas')
          : tr('The last trolleybus', 'Paskutinis troleibusas')) +
        '</div><nav class="mainNav">' +
        button('continue', tr('Continue', 'Tęsti'), !resume, resume ? 'active' : '') +
        button('solo', tr('New game', 'Naujas žaidimas'), false, resume ? '' : 'active') +
        button('create', tr('Create lobby', 'Sukurti kambarį')) +
        button('join', tr('Join lobby', 'Prisijungti')) +
        button('settings', tr('Settings', 'Nustatymai')) +
        button('credits', tr('Credits', 'Kūrėjai')) +
        '</nav>' +
        (this.error ? '<div class="error">' + esc(this.error) + '</div>' : '') +
        '<div class="edition" role="group" aria-label="' +
        tr('Game style · separate saves', 'Žaidimo stilius · atskiri įrašai') +
        '"><button data-cmd="edition:winter" aria-pressed="' +
        !screenPrint.value +
        '"><i></i>' +
        tr('Winter squall', 'Pūga') +
        '</button><button data-cmd="edition:print" aria-pressed="' +
        screenPrint.value +
        '"><i></i>' +
        tr('Screen print', 'Šilkografija') +
        '</button></div>' +
        '<div class="fleet-picker" role="group" aria-label="' +
        tr('Vehicle for new games', 'Transporto priemonė naujam žaidimui') +
        '"><div class="micro">' +
        tr('Vehicle · new games', 'Transportas · nauji žaidimai') +
        '</div><div>' +
        selector +
        '</div></div>' +
        '<div class="footer"><span class="dim">' +
        (districtMode()
          ? 'BALTUPIAI <i></i> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>'
          : 'ANTAKALNIS <i></i> ' + tr('DEPOT 01', 'PARKAS 01')) +
        '</span><span>' +
        button(
          'inspect',
          '<span class="hide">' +
            tr('Inspect vehicle', 'Apžiūrėti') +
            '</span> &nbsp; ' +
            vehicle.name.toUpperCase() +
            ' &nbsp; / &nbsp; <b class="accent">' +
            vehicle.number +
            ' ↗</b>',
        ) +
        '</span></div></main>'
      return
    }
    let h = ''
    if (k === 'connecting')
      h = title(tr('Connecting…', 'Jungiamasi…')) + button('quit', tr('Cancel', 'Atšaukti'))
    if (k === 'create' || k === 'join')
      h =
        title(
          k === 'create' ? tr('Private lobby', 'Privatus kambarys') : tr('Join lobby', 'Prisijungti'),
        ) +
        nameInput() +
        (k === 'join'
          ? row(
              tr('Room code', 'Kodas'),
              '<input type="text" id="code" maxlength="5" autocomplete="off" placeholder="ABCDE">',
            )
          : '<p><b>' +
            vehicle.name +
            ' · ' +
            vehicle.number +
            '</b><br>' +
            tr(
              '1–4 crew. Give your five-character code to friends.',
              '1–4 žmonės. Pasidalykite penkių ženklų kodu su draugais.',
            ) +
            '</p>') +
        actions(
          button('connect', k === 'join' ? tr('Join', 'Prisijungti') : tr('Create', 'Sukurti')) +
            back(),
        )
    if (k === 'lobby') {
      const users = Object.values(g.players)
      h =
        title(tr('Room ', 'Kambarys ') + n.code) +
        '<p><b>' +
        fleet[g.bus.model].name +
        ' · ' +
        fleet[g.bus.model].number +
        '</b><br>' +
        tr('Everyone must be ready before departure.', 'Visi turi pasiruošti prieš išvykstant.') +
        '</p>' +
        users
          .map((q) =>
            row(
              esc(q.name) + (q.id === n.host ? ' ★' : ''),
              '<span class="' +
                (q.ready ? 'accent' : 'dim') +
                '">' +
                (!q.online
                  ? term('offline')
                  : q.ready
                    ? tr('Ready', 'Pasiruošė')
                    : tr('Waiting', 'Laukia')) +
                (host && p.id !== q.id ? button('kick:' + q.id, ' &nbsp; ×') : '') +
                '</span>',
            ),
          )
          .join('') +
        standing(g) +
        actions(
          button('depot', tr('Depot', 'Depas')) +
            button('ready', p.ready ? tr('Unready', 'Atšaukti') : tr('Ready', 'Pasiruošti')) +
            (host
              ? button('start', tr('Start', 'Pradėti'), !users.every((q) => q.online && q.ready))
              : '') +
            button('quit', tr('Leave', 'Išeiti')),
        )
    }
    if (k === 'settings') {
      h =
        title(tr('Settings', 'Nustatymai')) +
        row(tr('Language', 'Kalba'), button(pref.lt ? 'en' : 'lt', pref.lt ? 'English' : 'Lietuvių')) +
        row(
          tr('Quality', 'Kokybė'),
          '<select data-key="quality">' +
            (pref.lt
              ? ['Žema', 'Vidutinė', 'Aukšta', 'Aukščiausia']
              : ['Low', 'Medium', 'High', 'Ultra']
            )
              .map(
                (s, i) =>
                  '<option value="' +
                  i +
                  '" ' +
                  (pref.quality === i ? 'selected' : '') +
                  '>' +
                  s +
                  '</option>',
              )
              .join('') +
            '</select>',
        ) +
        row(
          tr('Baltupiai · new games', 'Baltupiai · nauji žaidimai'),
          check('baltupiai', pref.baltupiai),
        ) +
        row(tr('View distance', 'Matomumas'), range('range', pref.range, 0.75, 1.3, 0.05)) +
        row(tr('Snowfall', 'Snygis'), range('weather', pref.weather, 0, 1.5, 0.05)) +
        row(tr('Resolution', 'Raiška'), range('scale', pref.scale, 0.42, 1.4, 0.02)) +
        row(tr('Adaptive scale', 'Dinaminė raiška'), check('dynamic', pref.dynamic)) +
        row(tr('Field of view', 'Matymo kampas'), range('fov', pref.fov, 56, 105, 1)) +
        row(tr('Mouse', 'Pelė'), range('sensitivity', pref.sensitivity, 0.0007, 0.005, 0.0001)) +
        row(tr('Volume', 'Garsumas'), range('volume', pref.volume, 0, 1, 0.01)) +
        row(tr('Navigation', 'Navigacija'), check('nav', pref.nav)) +
        row(tr('Steering assist', 'Vairavimo pagalba'), check('assist', pref.assist)) +
        row(tr('Anti-lock brakes · ABS', 'Stabdžių antiblokavimas · ABS'), check('abs', pref.abs)) +
        row(tr('Traction control · TCS', 'Praslydimo kontrolė · TCS'), check('tcs', pref.tcs)) +
        row(tr('Performance and tires · F3', 'Našumas ir padangos · F3'), check('perf', pref.perf)) +
        actions(back())
    }
    if (k === 'credits')
      h =
        title(tr('Credits', 'Kūrėjai')) +
        '<h3>Škoda 14Tr13/6 · 1615 &nbsp; / &nbsp; Ikarus 260 · 617</h3><p>' +
        tr(
          'Baltupiai uses mapped streets and terrain. The shift, auxiliary drive, survivors and mail assignments are fiction. Turn off Baltupiai in Settings to play the original composite route.',
          'Baltupių gatvės ir reljefas atkurti pagal žemėlapius. Pamaina, papildoma pavara, žmonės ir pašto užduotys išgalvoti. Išjungę Baltupius nustatymuose žaisite pradiniu maršrutu.',
        ) +
        '</p><p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL</a> / Geofabrik<br>© SSVA, Lithuania · NŽT GDR50LT · ' +
        tr('modified', 'pakeista') +
        ' · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p><p>Three.js · Blender · Web Audio · ws<br>Oswald · Barlow Condensed · IBM Plex Mono</p>' +
        actions(button('inspect', tr('Inspect ', 'Apžiūrėti ') + vehicle.name) + back())
    if (k === 'pause')
      h =
        title(n.solo ? fleet[g.bus.model].name : tr('Room ', 'Kambarys ') + n.code) +
        '<p>' +
        tr('The shift continues while this menu is open.', 'Pamaina tęsiasi ir atvėrus meniu.') +
        '</p>' +
        actions(
          button('back', tr('Resume', 'Tęsti')) +
            button('controls', tr('Controls', 'Valdymas')) +
            button('settings', tr('Settings', 'Nustatymai')) +
            button('depot', tr('Depot', 'Depas')) +
            button('voice', term(this.voice.status)) +
            (host ? button('restart', tr('Restart', 'Iš naujo')) : '') +
            button('quit', tr('Main menu', 'Meniu')),
        )
    if (k === 'controls')
      h =
        title(tr('Controls', 'Valdymas')) +
        [
          ['WASD ⇧', tr('Move / run · click to look', 'Judėti / bėgti · spustelėkite dairytis')],
          ['E Q', tr('Use / stand · leave at a door', 'Veiksmas / atsistoti · išlipti')],
          ['W S A D', tr('Accelerate · brake · steer', 'Greitis · stabdis · vairas')],
          ['R+W Space', tr('Reverse · emergency brake', 'Atbulinė eiga · stabdys')],
          ['P O H', tr('Driver · power · doors · heat', 'Vairuotojas · maitinimas · durys · šildymas')],
          [
            'L Y N C',
            tr(
              'Headlights · high beam · cabin light · horn',
              'Žibintai · tolimosios · salonas · signalas',
            ),
          ],
          [
            'K J V',
            tr('Driver: wipers · heat glass · camera', 'Vairuotojas: valytuvai · stiklas · kamera'),
          ],
          ['Z X', tr('Tickets · punch by a door', 'Bilietai · žymėti prie durų')],
          ['F Tab M', tr('Torch · pack · map', 'Žibintas · kuprinė · žemėlapis')],
          ['T G B', tr('Chat · signal · voice', 'Žinutės · žyma · balsas')],
          ['U', tr('Hold electric retarder · Škoda', 'Elektrinis stabdys · Škoda (laikyti)')],
          ['Esc F3', tr('Menu · telemetry', 'Meniu · telemetrija')],
        ]
          .map((v) => row(keys(v[0]), v[1]))
          .join('') +
        actions(back())
    if (k === 'wallet') h = wallet(g, p, this.ticket)
    if (k === 'map') h = g.bus.district ? baltAtlas(g, p) : atlas(g, p)
    if (k === 'inventory' || k === 'store') {
      const locker = k === 'store'
      this.selected = Math.max(0, Math.min(this.selected, (locker ? g.store : p.inv).length - 1))
      h = pack(g, p, locker, this.selected)
    }
    if (k === 'puzzle')
      h =
        title(term(p.puzzle)) +
        '<p>' +
        tr(
          'Repeat the lit sequence from left to right with keys 1–4. A wrong pulse restarts the pattern.',
          'Kartokite seką iš kairės į dešinę klavišais 1–4. Klaida grąžina į pradžią.',
        ) +
        '</p><div class="sequence">' +
        p.pattern
          .map((v, i) =>
            button(
              'digit:' + v,
              String(v),
              false,
              i < p.cursor ? 'done' : i === p.cursor ? 'active' : '',
            ),
          )
          .join('') +
        '</div>' +
        actions(back())
    if (k === 'depot') h = depot(g)
    if (k === 'restart')
      h =
        title(tr('Restart shift?', 'Pradėti iš naujo?')) +
        actions(button('again', tr('Restart', 'Pradėti')) + back())
    if (k === 'won' || k === 'lost')
      h =
        title(k === 'won' ? tr('Evacuated', 'Evakuota') : tr('End of the line', 'Reiso pabaiga')) +
        '<p>' +
        (k === 'won' ? tr('The convoy waited.', 'Kolona palaukė.') : term(g.reason, g.bus.model)) +
        '</p>' +
        row(tr('Night', 'Naktis'), String(g.night)) +
        row(tr('Mailbags', 'Pašto krepšiai'), delivered(g) + ' / ' + mailQuota(g)) +
        row(tr('Rescued', 'Išgelbėta'), String(g.rescued.filter(Boolean).length) + ' / 2') +
        row(tr('Passengers', 'Keleiviai'), String(g.carried)) +
        row(fleet[g.bus.model].name, Math.floor(g.bus.travel) + ' m') +
        (g.settled
          ? '<h3>' +
            tr('Pay slip', 'Atlyginimo lapelis') +
            '</h3>' +
            g.career.last.map(([k, v]) => row(tr(...(slipText[k] ?? [k, k])), '+' + v)).join('') +
            row(
              '<b>' + tr('Total', 'Iš viso') + '</b>',
              '<b class="accent">' + earnings(g.career.last.reduce((s, [, v]) => s + v, 0)) + '</b>',
            ) +
            (g.career.unlocked
              ? '<p class="accent">' +
                tr('Night ', 'Atrakinta ') +
                g.career.night +
                tr(
                  ' unlocked: more mail, deeper cold, longer storms.',
                  ' naktis: daugiau pašto, šalčiau, ilgesnės pūgos.',
                ) +
                '</p>'
              : '') +
            standing(g)
          : '') +
        actions(
          button('depot', tr('Depot', 'Depas')) +
            (host ? button('again', tr('New shift', 'Nauja pamaina')) : '') +
            button('quit', tr('Main menu', 'Meniu')),
        )
    const scroll = previous === k ? panel.querySelector('.sheet')?.scrollTop : 0
    panel.innerHTML =
      '<section class="layer secondary ' + k + '"><div class="sheet">' + h + '</div></section>'
    if (k === 'wallet') showPrint(panel, p, this.ticket)
    if (k === 'map' && g.bus.district) drawBaltMap(g, p)
    if (scroll) panel.querySelector('.sheet')!.scrollTop = scroll
  }
  paid = -100
  hud(g: Game, p: Player, look: string) {
    if (g.pay.time !== this.paid) {
      if (this.paid !== -100 && g.time - g.pay.time < 3)
        this.notify(
          '+' +
            earnings(g.pay.amount) +
            (g.pay.mood > 0.6
              ? tr(' · warm ride, good tip', ' · šilta kelionė, arbatpinigiai')
              : g.pay.mood < 0.25
                ? tr(' · cold and shaken, half fare', ' · sušalęs ir išsigandęs, pusė kainos')
                : ''),
        )
      this.paid = g.pay.time
    }
    const b = g.bus,
      driver = driving(g, p),
      k = context(g, p),
      t = performance.now()
    const node = by('hud')
    node.classList.add('play')
    node.classList.toggle('cold', p.temp < 34.5)
    const dest = target(g, p),
      d = Math.round(dist(position(g, p), dest))
    const tm = new Date(((b.district ? 23 : 3) * 3600 + 17 * 60 + g.time) * 1000)
      .toISOString()
      .slice(11, 16)
    by('objective').innerHTML =
      '<div class="micro accent">02 &nbsp; / &nbsp; ' +
      tm +
      ' &nbsp; · &nbsp; ' +
      tr('Night ', 'Naktis ') +
      g.night +
      ' &nbsp; · &nbsp; ✉ ' +
      delivered(g) +
      '/' +
      mailQuota(g) +
      ' · ' +
      tr('Riders ', 'Keleiviai ') +
      g.riders.length +
      ' · ' +
      earnings(g.fares) +
      ' · ' +
      tr('Saved ', 'Išgelbėta ') +
      g.rescued.filter(Boolean).length +
      '/2' +
      (pref.nav ? ' &nbsp; / &nbsp; ' + d + ' m' : '') +
      '</div>' +
      objective(g, p)
    by('team').innerHTML =
      (this.net.retry ? tr('Reconnecting…', 'Jungiamasi…') : '') +
      Object.values(g.players)
        .filter((q) => q.id !== p.id)
        .map(
          (q) =>
            '<div class="micro">' +
            esc(q.name) +
            ' ' +
            (!q.online
              ? '○'
              : q.down
                ? '✚'
                : driving(g, q)
                  ? '◆'
                  : Math.round(dist(position(g, p), position(g, q))) + ' m') +
            '</div>',
        )
        .join('') +
      (this.voice.stream ? term(this.voice.status) : '')
    node.classList.toggle('driving', driver)
    const prompt = look === 'punch' ? '' : look || k
    // Name what is on top of the pile before it is taken.
    const found = !look && k === 'search' ? g.loot[nearby(g, p)]?.[0] : undefined
    const pack = p.inv.map(icon).join('')
    if (this.packed !== pack + pref.lt) {
      this.packed = pack + pref.lt
      by('pack').innerHTML = pack
    }
    by('prompt').innerHTML = this.panel
      ? ''
      : this.until > t
        ? esc(this.toast)
        : prompt && prompt !== 'down' && (!driver || look || stationary(b))
          ? !look && prompt === 'closed'
            ? term('closed')
            : keys(look ? 'LMB' : 'E') +
              (found ? tr('Take: ', 'Paimti: ') + named(found) : term(prompt, b.model)) +
              (p.inside &&
              !driver &&
              !look &&
              p.seat < 0 &&
              b.doors &&
              stationary(b) &&
              fleet[b.model].doors.some((z) => Math.abs(p.z - z) < 1.55)
                ? ' &nbsp; ' + keys('Q') + tr('Exit', 'Išlipti')
                : '')
          : ''
    const atPunch = nearestPunch(g, p) >= 0
    node.classList.toggle('at-punch', atPunch)
    if (!this.panel && atPunch && this.until <= t) {
      const prompt = by('prompt')
      if (g.time - p.stamped < punchDuration)
        prompt.innerHTML =
          g.time - p.stamped > 0.96
            ? '✓ ' + slips[p.stub].series + ' · ' + tr('Punched', 'Pažymėtas')
            : ''
      else {
        const ready = p.marks[this.ticket] === '0'
        prompt.innerHTML +=
          (prompt.innerHTML ? ' &nbsp; ' : '') +
          keys(look === 'punch' ? 'LMB Z' : 'Z') +
          walletName() +
          (ready ? ' &nbsp; ' + keys('X') + punchHint() + ' · ' + slips[this.ticket].series : '')
      }
    }
    const clock = driver
      ? '<span class="big">' +
        Math.round(b.v * 3.6) +
        '</span> km/h &nbsp; ' +
        Math.max(0, Math.round(b.district ? b.s : -b.z)) +
        ' m &nbsp; '
      : ''
    const line = live(b, g.grid) ? '●' : '○'
    const drive = dieselDrive(b.v)
    const sys = p.inside
      ? ' &nbsp; ' +
        line +
        ' ' +
        Math.round(b.battery) +
        '% &nbsp; ' +
        Math.round(b.warm) +
        '°C' +
        (b.heat ? ' ↑' : '') +
        (driver
          ? (b.highBeam
              ? ' &nbsp; <span style="color:#80c8ff">Y ' + tr('HIGH', 'TOL.') + '</span>'
              : '') +
            (b.airBar < BUS_PHYSICS_CONFIG.air.warning
              ? ' &nbsp; <span class="accent">' +
                tr('LOW AIR ', 'ORO SLĖGIS ') +
                b.airBar.toFixed(1) +
                ' bar</span>'
              : '') +
            ' &nbsp; ⚙ ' +
            Math.ceil(b.body) +
            '%' +
            (b.model === 'ikarus'
              ? ' &nbsp; ' +
                (b.power
                  ? (drive.gear < 0 ? 'R' : 'D' + drive.gear) +
                    ' · ' +
                    Math.round(drive.rpm / 10) * 10 +
                    ' RPM'
                  : tr('DIESEL', 'DYZELIS'))
              : ' &nbsp; ϟ ' + Math.ceil(b.electric) + '%')
          : '')
      : ' &nbsp; −28°C'
    by('bottom').innerHTML =
      '<div>' +
      clock +
      '<span class="stat">' +
      p.temp.toFixed(1) +
      '°C &nbsp; ♥ ' +
      Math.ceil(p.health) +
      ' &nbsp; ' +
      Math.ceil(p.stamina) +
      '% ' +
      ' · ' +
      tr('Food ', 'Maistas ') +
      Math.round(p.energy) +
      '% ' +
      (p.lamp ? '☀ ' + Math.round(p.charge) + '%' : '') +
      sys +
      '</span></div><div class="stat">' +
      (atControls(g, p)
        ? b.model === 'ikarus'
          ? tr(
              'P engine · O doors · H heat · L lamps · Y high · N cabin<br>K wipers · J glass · C horn · V view',
              'P variklis · O durys · H šiluma · L žibintai · Y tol. · N salonas<br>K valytuvai · J stiklas · C signalas · V kamera',
            )
          : tr(
              'P line · O doors · H heat · L lamps · Y high · N cabin<br>K wipers · J glass · C horn · V view',
              'P srovė · O durys · H šiluma · L žibintai · Y tol. · N salonas<br>K valytuvai · J stiklas · C signalas · V kamera',
            )
        : tr(
            'F torch · Tab pack · Z tickets · M map · T chat · Esc help',
            'F šviesa · Tab kuprinė · Z bilietai · M planas · T žinutė · Esc pagalba',
          )) +
      '</div>'
    by('log').innerHTML =
      (g.time < g.mailTime + 7 && g.lastMail >= 0
        ? '<div class="accent">✉ ' +
          esc(placeName(g.lastMail + sites.length, b.branch, b.district)) +
          ' · +' +
          term(mail[g.lastMail].reward) +
          '</div>' +
          mail[g.lastMail].note[+pref.lt] +
          '<br>'
        : '') +
      (g.time < g.mealTime + 5
        ? tr('Hot meal · crew fed<br>', 'Šiltas valgis · įgula pavalgiusi<br>')
        : '') +
      (departure - g.time < 120
        ? tr('Convoy departs in ', 'Kolona išvyks po ') + Math.ceil(departure - g.time) + ' s<br>'
        : '') +
      (p.signal > g.time ? tr('Radio · ', 'Radijas · ') + objective(g, p) + ' · ' + d + ' m<br>' : '') +
      (g.event
        ? '<div class="accent">' +
          term(g.event === 'radio' ? 'radioEvent' : g.event, b.model) +
          (g.event === 'warning' ? ' · ' + Math.ceil(g.until - g.time) + ' s' : '') +
          '</div>'
        : '') +
      (t < this.chatUntil || this.panel === 'chat'
        ? g.messages
            .slice(-4)
            .map((m) => '<div>' + esc(m.name) + ' · ' + esc(m.text) + '</div>')
            .join('')
        : '')
  }
}
