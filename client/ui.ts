import { firstFlat, kitchenLit, stairs, type StairCore } from '../shared/didlaukioStairs.ts'
import { nearRadiator, shelteredAt, stairLevel } from '../shared/baltGeo.ts'
import { loading } from './loading.ts'
import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import { stationary } from '../shared/busDynamics.ts'
import { settings, changeSetting, title, type Departure } from './menu.ts'
import { nearestPunch, tickets as slips, punchDuration } from '../shared/tickets.ts'
import { wallet, walletName, punchHint, unavailable, showPrint } from './wallet.ts'
import { dieselDrive, fleet } from '../shared/fleet.ts'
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
import { districtMode, pref, term, esc, objective } from './text.ts'
import { Link, Voice } from './net.ts'
import { named } from './icons.ts'
import { Sound } from './audio.ts'
import {
  type Game,
  type Player,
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
const actions = (html: string) => '<div class="actions">' + html + '</div>'
const back = () => button('back', 'Back')
// A random secret that names this browser's crew career on the server.
function stairStatus(core: StairCore, p: Player) {
  if (nearRadiator(core, p)) return 'Radiatorius · Radiator ↑'
  const floor = 1 + Math.round(100 * stairLevel(core, p)) / 100
  if (floor < 1) return 'Laiptinė · Stairwell'
  if (Number.isInteger(floor)) return 'Aukštas · Floor ' + floor
  return 'Aukštas · Floor ' + Math.floor(floor) + '–' + Math.ceil(floor)
}

function byKitchen(core: StairCore, p: Player) {
  if (p.z - core.z < stairs.rear - 0.76 || Math.abs(p.x - core.x - 0.821) > 0.46) return false
  return kitchenLit(firstFlat(core, Math.round(stairLevel(core, p))) + 1)
}

function careerKey() {
  const key = 'career'
  if (!/^[0-9a-f]{48}$/.test(localStorage[key] || ''))
    localStorage[key] = [...crypto.getRandomValues(new Uint8Array(24))]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  return localStorage[key] as string
}
const upgradeText: Record<UpgradeKey, [string, string]> = {
  heat: ['Heating', 'The saloon warms faster and 4 °C higher per level'],
  battery: ['Battery', 'Drains 22 % slower and charges faster per level'],
  poles: ['Pole catchers', 'Collectors hold on wider swings and faster switches'],
  tyres: ['Winter tyres', 'Better grip on ice and in storms'],
  body: ['Reinforced body', '20 % less damage per level'],
  motor: ['Traction motor', '12 % stronger pull per level'],
  kit: ['Depot stores', 'Extra tea, bread, first aid, coats and parts in the locker'],
  coats: ['Uniforms', 'The crew lose heat outside 10 % slower per level'],
}
const rankNames = [
  'Trainee',
  'Driver',
  'Experienced driver',
  'Senior driver',
  'Instructor',
  'Depot legend',
]
const slipText: Record<string, string> = {
  mail: 'Mailbags',
  rescue: 'Survivors',
  fares: 'Passenger fares',
  finish: 'Shift completed',
  time: 'Time to spare',
  body: 'Bus condition',
  safe: 'Nobody fell',
}
const earnings = (n: number) => n + ' ' + 'depot credits'
function standing(g: Game) {
  const c = g.career,
    r = rank(c.earned)
  return (
    row('Night', '<b class="accent">' + c.night + '</b>') +
    row('Rank', rankNames[r]) +
    row('Depot credits', '<b class="accent">' + c.cash + '</b>')
  )
}
function depot(g: Game) {
  const c = g.career,
    open = shopOpen(g)
  return (
    title('Depot workshop') +
    standing(g) +
    '<p>' +
    (open
      ? 'Spend depot credits on upgrades that stay with the crew.'
      : 'Upgrades are fitted at the depot before the kit is taken, or between shifts.') +
    '</p>' +
    upgradeKeys
      .filter((k) => g.bus.model !== 'ikarus' || k !== 'poles')
      .map((k) => {
        const level = c.up[k],
          cost = price(k, level),
          [name, description] = upgradeText[k]
        const dots = '●'.repeat(level) + '○'.repeat(maxLevel - level)
        return row(
          '<b>' +
            (k === 'motor' && g.bus.model === 'ikarus' ? 'Diesel engine' : name) +
            '</b> <span class="accent">' +
            dots +
            '</span><br><small class="dim">' +
            description +
            '</small>',
          level >= maxLevel
            ? '<span class="dim">' + 'Complete' + '</span>'
            : button('buy:' + k, earnings(cost), !open || c.cash < cost),
        )
      })
      .join('') +
    actions(back())
  )
}
export class UI {
  panel = 'connecting'
  last = ''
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
      '<div id="hud"><div id="objective"></div><div id="markers"></div><div id="prompt"></div><div id="bottom"></div><div id="team"></div><div id="log"></div></div><div id="panel"></div>'
    net.onError = (k) => {
      this.sound.stop()
      this.voice.close()
      history.replaceState({ menuError: term(k) }, '')
      location.reload()
    }
    by('panel').onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')
      if (b) this.cmd(b.dataset.cmd!)
    }
    by('panel').oninput = (e) => {
      const k = changeSetting(e)
      if (k) {
        if (
          k === 'assist' &&
          this.net.current?.bus.driver === this.net.id &&
          pref.assist !== this.net.current.bus.assist
        )
          this.net.act('assist')
        if ((k === 'abs' || k === 'tcs') && this.net.current?.bus.driver === this.net.id)
          this.net.act(k, pref[k] ? 1 : 2)
        this.onDisplay()
      }
    }
  }
  connect(intent: Departure) {
    // Wait for the authoritative route before choosing the first GLB.
    const first = new Promise<void>((resolve) => {
      this.net.onChange = () => {
        if (this.net.current) {
          this.net.onChange = () => this.sync()
          resolve()
        }
        this.sync()
      }
    })
    this.net.connect(
      intent.type === 'resume'
        ? intent
        : {
            ...intent,
            district: districtMode(),
            name: pref.name || 'Driver',
            ...(intent.type === 'create' ? { model: pref.model, career: careerKey() } : {}),
          },
    )
    return first
  }
  sync() {
    const g = this.net.current
    if (!g) return
    const p = g.players[this.net.id]
    if (!p) return
    if (g.phase === 'play' && this.panel === 'lobby') loading(98, 'Preparing departure')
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
  notify(s: string) {
    this.toast = s
    this.until = performance.now() + 2600
  }
  interact() {
    const g = this.net.current!,
      p = g.players[this.net.id],
      k = context(g, p)
    if (k === 'closed') {
      this.notify('Doors closed · only the driver controls doors [O]')
      return
    }
    if (k === 'store') {
      this.show('store')
      return
    }
    if (k === 'grid' && !p.inv.includes('fuse') && !(nearby(g, p) === 1 && g.bus.branch === 1))
      this.notify('Bring a fuse from the locker')
    if (k === 'repair' && !(p.inv.includes('tools') && p.inv.includes('parts')))
      this.notify('Bring tools and parts from the locker')
    if (
      k === 'rescue' &&
      (g.bus.district
        ? dist(g.bus, coord(nearby(g, p), g.bus.branch, true))
        : Math.abs(g.bus.z + sites[nearby(g, p)].s)) >= 70
    )
      this.notify('Bring the vehicle closer')
    if (k === 'evacuate')
      this.notify(
        readyToLeave(g)
          ? 'Stop and gather the crew near the vehicle'
          : 'Bring ' + mailQuota(g) + ' mailbags and one survivor',
      )
    if (k === 'search' && p.inv.length >= capacity) this.notify('Pack full')
    if (driving(g, p) && !stationary(g.bus)) this.notify('Stop first')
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
        this.voice.close()
        this.sound.stop()
        n.close()
        location.reload()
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
            : 'lobby',
        )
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
    document.body.classList.toggle('in-lobby', g?.phase === 'lobby')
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
        '<input autocomplete="off" maxlength="167" id="chat" placeholder="' + 'Message the crew…' + '">'
      by('chat').focus()
      return
    }
    let h = ''
    if (k === 'lobby') {
      const users = Object.values(g.players)
      h =
        title('Room ' + n.code) +
        '<p><b>' +
        fleet[g.bus.model].name +
        ' · ' +
        fleet[g.bus.model].number +
        '</b><br>' +
        'Everyone must be ready before departure.' +
        '</p>' +
        users
          .map((q) =>
            row(
              esc(q.name) + (q.id === n.host ? ' ★' : ''),
              '<span class="' +
                (q.ready ? 'accent' : 'dim') +
                '">' +
                (!q.online ? term('offline') : q.ready ? 'Ready' : 'Waiting') +
                (host && p.id !== q.id ? button('kick:' + q.id, ' &nbsp; ×') : '') +
                '</span>',
            ),
          )
          .join('') +
        standing(g) +
        actions(
          button('depot', 'Depot') +
            button('ready', p.ready ? 'Unready' : 'Ready') +
            (host ? button('start', 'Start', !users.every((q) => q.online && q.ready)) : '') +
            button('quit', 'Leave'),
        )
    }
    if (k === 'settings') h = settings()
    if (k === 'pause')
      h =
        title(n.solo ? fleet[g.bus.model].name : 'Room ' + n.code) +
        '<p>' +
        'The shift continues while this menu is open.' +
        '</p>' +
        actions(
          button('back', 'Resume') +
            button('controls', 'Controls') +
            button('settings', 'Settings') +
            button('depot', 'Depot') +
            button('voice', term(this.voice.status)) +
            (host ? button('restart', 'Restart') : '') +
            button('quit', 'Main menu'),
        )
    if (k === 'controls')
      h =
        title('Controls') +
        [
          ['WASD ⇧', 'Move / run · click to look'],
          ['E Q', 'Use / stand · leave at a door'],
          ['W S A D', 'Accelerate · brake · steer'],
          ['R+W Space', 'Reverse · emergency brake'],
          ['P O H', 'Driver · power · doors · heat'],
          ['L Y N C', 'Headlights · high beam · cabin light · horn'],
          ['K J V', 'Wipers · windscreen heat · camera'],
          ['Z X', 'Tickets · punch by a door'],
          ['F Tab M', 'Torch · pack · map'],
          ['T G B', 'Chat · signal · voice'],
          ['U', 'Hold electric retarder · Škoda'],
          ['Esc', 'Menu / back'],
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
        'Repeat the lit sequence from left to right with keys 1–4. A wrong pulse restarts the pattern.' +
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
    if (k === 'restart') h = title('Restart shift?') + actions(button('again', 'Restart') + back())
    if (k === 'won' || k === 'lost')
      h =
        title(k === 'won' ? 'Evacuated' : 'End of the line') +
        '<p>' +
        (k === 'won' ? 'The convoy waited.' : term(g.reason, g.bus.model)) +
        '</p>' +
        row('Night', String(g.night)) +
        row('Mailbags', delivered(g) + ' / ' + mailQuota(g)) +
        row('Rescued', String(g.rescued.filter(Boolean).length) + ' / 2') +
        row('Passengers', String(g.carried)) +
        row(fleet[g.bus.model].name, Math.floor(g.bus.travel) + ' m') +
        (g.settled
          ? '<h3>' +
            'Pay slip' +
            '</h3>' +
            g.career.last.map(([k, v]) => row(slipText[k] ?? k, '+' + v)).join('') +
            row(
              '<b>' + 'Total' + '</b>',
              '<b class="accent">' + earnings(g.career.last.reduce((s, [, v]) => s + v, 0)) + '</b>',
            ) +
            (g.career.unlocked
              ? '<p class="accent">' +
                'Night ' +
                g.career.night +
                ' unlocked: more mail, deeper cold, longer storms.' +
                '</p>'
              : '') +
            standing(g)
          : '') +
        actions(
          button('depot', 'Depot') +
            (host ? button('again', 'New shift') : '') +
            button('quit', 'Main menu'),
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
              ? ' · warm ride, good tip'
              : g.pay.mood < 0.25
                ? ' · cold and shaken, half fare'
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
      `<div class="run"><b>02</b><div><small>Night ${g.night} &nbsp; / &nbsp; ${tm} ${pref.nav && d > 4 ? ' &nbsp; · &nbsp; ' + d + ' m' : ''}</small><div>${esc(objective(g, p))}</div></div></div>
    <div class="tally">Mail ${delivered(g)}/${mailQuota(g)} <i></i> Saved ${g.rescued.filter(Boolean).length}/2 ${g.riders.length ? ' <i></i> Riders ' + g.riders.length : ''} ${g.fares ? ' <i></i> ' + earnings(g.fares) : ''}</div>`
    by('team').innerHTML =
      (this.net.retry ? 'Reconnecting…' : '') +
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
    by('prompt').innerHTML = this.panel
      ? ''
      : this.until > t
        ? esc(this.toast)
        : prompt && prompt !== 'down' && (!driver || look || stationary(b))
          ? !look && prompt === 'closed'
            ? term('closed')
            : keys(look ? 'LMB' : 'E') +
              (found ? 'Take ' + named(found) : term(prompt, b.model)) +
              (p.inside &&
              !driver &&
              !look &&
              p.seat < 0 &&
              b.doors &&
              stationary(b) &&
              fleet[b.model].doors.some((z) => Math.abs(p.z - z) < 1.55)
                ? ' &nbsp; ' + keys('Q') + 'Exit'
                : '')
          : ''
    const atPunch = nearestPunch(g, p) >= 0
    node.classList.toggle('at-punch', atPunch)
    if (!this.panel && atPunch && this.until <= t) {
      const prompt = by('prompt')
      if (g.time - p.stamped < punchDuration)
        prompt.innerHTML =
          g.time - p.stamped > 0.96 ? '✓ ' + slips[p.stub].series + ' · ' + 'Punched' : ''
      else {
        const ready = p.marks[this.ticket] === '0'
        prompt.innerHTML +=
          (prompt.innerHTML ? ' &nbsp; ' : '') +
          keys(look === 'punch' ? 'LMB Z' : 'Z') +
          walletName() +
          (ready ? ' &nbsp; ' + keys('X') + punchHint() + ' · ' + slips[this.ticket].series : '')
      }
    }
    const drive = dieselDrive(b.v)
    const motor =
      b.model === 'ikarus'
        ? b.power
          ? (drive.gear < 0 ? 'R' : 'D' + drive.gear) + ' · ' + Math.round(drive.rpm / 10) * 10 + ' RPM'
          : 'Diesel'
        : 'Motor ' + Math.ceil(b.electric) + '%'
    const warning =
      b.airBar < BUS_PHYSICS_CONFIG.air.warning
        ? '<strong>Low air ' + b.airBar.toFixed(1) + ' bar</strong>'
        : ''
    const core = b.district && !p.inside && shelteredAt(p, p.rise)
    const status = p.inside
      ? `${live(b, g.grid) ? '●' : '○'} ${Math.round(b.battery)}% &nbsp; Cabin ${Math.round(b.warm)}°C${b.heat ? ' ↑' : ''}`
      : core
        ? stairStatus(core, p)
        : '−28°C outside'
    by('bottom').innerHTML = `<div class="condition">
      <b>${p.temp.toFixed(1)}°C</b><span>${status} ${p.lamp ? ' · Lamp ' + Math.round(p.charge) + '%' : ''}</span>
      <section>${[
        ['Health', p.health],
        ['Stamina', p.stamina],
        ['Food', p.energy],
      ]
        .map(
          ([label, level]) =>
            `<div class="${Number(level) < 25 ? 'danger' : ''}">${label}<i style="--level:${Math.round(Number(level))}%"></i></div>`,
        )
        .join('')}</section>
      </div>
      ${
        driver
          ? `<div class="dashboard"><div>${warning}${b.highBeam ? '<strong>Y HIGH</strong>' : ''} ${motor}<br>Body ${Math.ceil(b.body)}%</div><b>${Math.round(b.v * 3.6)}</b>km/h</div>`
          : '<div class="shortcuts">' +
            keys('M') +
            'Map ' +
            keys('Tab') +
            'Pack ' +
            keys('Esc') +
            'Controls</div>'
      }`
    by('log').innerHTML =
      (g.time < g.mailTime + 7 && g.lastMail >= 0
        ? '<div class="accent">✉ ' +
          esc(placeName(g.lastMail + sites.length, b.branch, b.district)) +
          ' · +' +
          term(mail[g.lastMail].reward) +
          '</div>' +
          mail[g.lastMail].note +
          '<br>'
        : '') +
      (g.time < g.mealTime + 5 ? 'Hot meal · crew fed<br>' : '') +
      (departure - g.time < 120
        ? 'Convoy departs in ' + Math.ceil(departure - g.time) + ' s<br>'
        : '') +
      (p.signal > g.time ? 'Radio · ' + esc(objective(g, p)) + ' · ' + d + ' m<br>' : '') +
      (core && !g.event && byKitchen(core, p) ? 'Kvepia sriuba · Smells like soup<br>' : '') +
      (g.event && !(core && (g.event === 'warning' || g.event === 'gust'))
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
