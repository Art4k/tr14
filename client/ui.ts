import { pref, save, tr, term, esc, objective } from './text.ts'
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
  goal,
} from '../shared/game.ts'
import { live } from '../shared/vehicle.ts'
import { dist, sites, doors } from '../shared/route.ts'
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
      this.sound.stop()
      this.voice.close()
      this.error = term(k)
      this.show('home')
    }
    net.onChange = () => this.sync()
    by('panel').onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (b) this.cmd(b.dataset.cmd!)
    }
    by('panel').oninput = (e) => {
      const o = e.target as HTMLInputElement
      if (o.dataset.key) {
        const k = o.dataset.key
        pref[k] = o.type === 'checkbox' ? o.checked : +o.value
        if (k === 'quality') {
          pref.scale = [0.56, 0.75, 1, 1.22][pref.quality]
          this.show('settings')
        }
        if (
          k === 'assist' &&
          this.net.current?.bus.driver === this.net.id &&
          pref.assist !== this.net.current.bus.assist
        )
          this.net.act('assist')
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
    const sig = [
      g.phase,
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
    if (g.phase !== 'play') this.show(g.phase)
    else if (p.puzzle) this.show('puzzle')
    else if (
      ['inventory', 'store', 'chat', 'map', 'pause', 'settings', 'controls', 'restart'].includes(
        this.panel,
      )
    ) {
      if (['inventory', 'store'].includes(this.panel)) this.show(this.panel)
    } else this.show('')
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
    if (k === 'store') {
      this.show('store')
      return
    }
    if (k === 'grid' && !p.inv.includes('fuse') && !(nearby(g, p) === 1 && g.bus.branch === 1))
      this.notify(tr('Bring a fuse from the locker', 'Paimkite saugiklį iš spintelės'))
    if (k === 'repair' && !(p.inv.includes('tools') && p.inv.includes('parts')))
      this.notify(tr('Bring tools and parts from the locker', 'Paimkite įrankius ir dalis'))
    if (k === 'rescue' && dist(g.bus, p) > 72)
      this.notify(tr('Bring 1615 closer', 'Privažiuokite arčiau'))
    if (k === 'evacuate')
      this.notify(tr('Bring the entire crew and Ona here', 'Surinkite įgulą ir Oną'))
    if (k === 'search' && p.inv.length >= 8) this.notify(tr('Pack full', 'Kuprinė pilna'))
    if (driving(g, p) && Math.abs(g.bus.v) > 0.08) this.notify(tr('Stop first', 'Pirmiausia sustokite'))
    this.net.act('interact')
  }
  cmd(k: string) {
    const n = this.net,
      g = n.current
    const [op, v] = k.split(':')
    switch (op) {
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
        this.show('connecting')
        n.connect(
          op === 'continue'
            ? JSON.parse(sessionStorage.rejoin || localStorage.lastRoom)
            : {
                type: mode === 'join' ? 'join' : 'create',
                solo: op === 'solo',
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
      case 'again':
        n.send({ type: 'restart' })
        this.last = ''
        this.show('')
        break
      case 'quit':
        this.voice.close()
        this.sound.stop()
        n.close()
        this.error = ''
        this.last = ''
        this.show('home')
        break
      case 'back':
        if (this.panel === 'puzzle') n.act('cancel')
        this.show(
          g?.phase === 'play'
            ? ['settings', 'controls', 'restart'].includes(this.panel)
              ? 'pause'
              : ''
            : 'home',
        )
        break
      case 'inspect':
        location.href = '/?inspect'
        break
      case 'voice':
        this.voice.toggle().then(() => {
          if (this.panel === 'pause') this.show('pause')
        })
        break
      case 'digit':
      case 'use':
      case 'take':
      case 'put':
        n.act(op, +v)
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
    if (k === 'home') {
      hud.className = ''
      const resume = !!(sessionStorage.rejoin || localStorage.lastRoom)
      panel.innerHTML =
        '<main class="layer"><div class="mast"><b>2</b> VILNIUS &nbsp; / &nbsp; 03:17 <span>−28°C</span></div><div class="lang micro">' +
        button('en', 'EN', false, pref.lt ? '' : 'active') +
        '<span></span>' +
        button('lt', 'LT', false, pref.lt ? 'active' : '') +
        '</div><h1>PASKUTINIS<br><em>REISAS</em></h1><div class="sub micro">' +
        tr('The last trolleybus', 'Paskutinis troleibusas') +
        '</div><nav class="mainNav">' +
        button('continue', tr('Continue', 'Tęsti'), !resume, resume ? 'active' : '') +
        button('solo', tr('New game', 'Naujas žaidimas'), false, resume ? '' : 'active') +
        button('create', tr('Create lobby', 'Sukurti kambarį')) +
        button('join', tr('Join lobby', 'Prisijungti')) +
        button('settings', tr('Settings', 'Nustatymai')) +
        button('credits', tr('Credits', 'Kūrėjai')) +
        '</nav>' +
        (this.error ? '<div class="error">' + esc(this.error) + '</div>' : '') +
        '<div class="footer"><span class="dim">ANTAKALNIS <i></i> ' +
        tr('DEPOT 01', 'PARKAS 01') +
        '</span><span>' +
        button(
          'inspect',
          '<span class="hide">' +
            tr('Inspect vehicle', 'Apžiūrėti') +
            '</span> &nbsp; ŠKODA 14Tr &nbsp; / &nbsp; <b class="accent">1615 ↗</b>',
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
          : '<p>' +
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
        '<p>' +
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
        actions(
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
        row(tr('Resolution', 'Raiška'), range('scale', pref.scale, 0.42, 1.4, 0.02)) +
        row(tr('Adaptive scale', 'Dinaminė raiška'), check('dynamic', pref.dynamic)) +
        row(tr('Field of view', 'Matymo kampas'), range('fov', pref.fov, 56, 105, 1)) +
        row(tr('Mouse', 'Pelė'), range('sensitivity', pref.sensitivity, 0.0007, 0.005, 0.0001)) +
        row(tr('Volume', 'Garsumas'), range('volume', pref.volume, 0, 1, 0.01)) +
        row(tr('Navigation', 'Navigacija'), check('nav', pref.nav)) +
        row(tr('Steering assist', 'Vairavimo pagalba'), check('assist', pref.assist)) +
        row(tr('Performance', 'Našumas'), check('perf', pref.perf)) +
        actions(back())
    }
    if (k === 'credits')
      h =
        title(tr('Credits', 'Kūrėjai')) +
        '<h3>Škoda 14Tr13/6 · BNA 615</h3><p>' +
        tr(
          'Original Blender model, city, lettering and synthesized audio created for this game. The winter route is a fictional composite of Vilnius districts.',
          'Šiam žaidimui sukurti modeliai, miestas ir garsai. Žiemos maršrutas jungia Vilniaus rajonus išgalvota tvarka.',
        ) +
        '</p><p>Three.js · Blender · Web Audio · ws<br>Oswald · Barlow Condensed · IBM Plex Mono</p>' +
        actions(button('inspect', tr('Inspect 1615', 'Apžiūrėti 1615')) + back())
    if (k === 'pause')
      h =
        title(n.solo ? '1615' : tr('Room ', 'Kambarys ') + n.code) +
        '<p>' +
        tr('The shift continues while this menu is open.', 'Pamaina tęsiasi ir atvėrus meniu.') +
        '</p>' +
        actions(
          button('back', tr('Resume', 'Tęsti')) +
            button('controls', tr('Controls', 'Valdymas')) +
            button('settings', tr('Settings', 'Nustatymai')) +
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
          ['P O H', tr('Power · doors · heat', 'Tinklas · durys · šildymas')],
          ['L N C', tr('Headlights · cabin light · horn', 'Žibintai · salono šviesa · signalas')],
          ['K J V', tr('Wipers · heat glass · camera', 'Valytuvai · stiklo šildymas · kamera')],
          ['F I M', tr('Torch · pack · map', 'Žibintas · kuprinė · žemėlapis')],
          ['T G B', tr('Chat · signal · voice', 'Žinutės · žyma · balsas')],
          ['Esc F3', tr('Menu · performance', 'Meniu · našumas')],
        ]
          .map((v) => row(keys(v[0]), v[1]))
          .join('') +
        actions(back())
    if (k === 'map')
      h =
        title(tr('Line 2', '2 maršrutas')) +
        '<div class="route">' +
        sites
          .map(
            (o, i) =>
              '<div class="' +
              ((i === 1 && g.grid[0]) || (i === 4 && g.grid[1]) || (i > 1 && i < 4 && g.rescued[i - 2])
                ? 'accent'
                : '') +
              '">' +
              o.label +
              '<small>' +
              o.s +
              ' m</small></div>',
          )
          .join('') +
        '</div><p>' +
        tr(
          'Take the direct line or the longer western loop to save one fuse. Switches at 640 and 1280 m require less than 40 km/h. Slow down before each stop.',
          'Rinkitės tiesų kelią arba ilgesnį lanką ir sutaupykite saugiklį. Ties 640 ir 1280 m važiuokite lėčiau nei 40 km/h. Prieš stoteles sulėtinkite.',
        ) +
        '</p><p>' +
        tr(
          'Find Ona at the pharmacy. A second call comes from Šnipiškės.',
          'Raskite Oną vaistinėje. Antrasis signalas iš Šnipiškių.',
        ) +
        '</p>' +
        actions(
          [0, 1]
            .map((i) =>
              button(
                'route:' + i,
                (g.bus.branch === i ? '✓ ' : '') +
                  (i ? tr('Western loop', 'Vakarų lankas') : tr('Direct', 'Tiesiai')),
                g.bus.z < -580 || Math.abs(g.bus.v) > 0.08 || (!p.inside && dist(p, g.bus) > 9),
              ),
            )
            .join('') + back(),
        )
    if (k === 'store' || k === 'inventory') {
      const store = k === 'store'
      h =
        title(store ? term('store') : tr('Pack', 'Kuprinė')) +
        '<div class="micro">' +
        tr('Pack', 'Kuprinė') +
        ' ' +
        p.inv.length +
        '/8 · ' +
        tr('Torch', 'Žibintas') +
        ' ' +
        Math.round(p.charge) +
        '% · ' +
        (p.coat ? icon('coat') + ' ' + term('coat') : '') +
        '</div>' +
        p.inv
          .map((it, i) =>
            row(
              named(it, it === 'tools' ? ' ×' + p.durability : ''),
              '<span>' +
                (store
                  ? button('put:' + i, tr('Stow', 'Padėti'))
                  : ['key', 'tools', 'fuse'].includes(it)
                    ? '—'
                    : button('use:' + i, tr('Use', 'Naudoti'))) +
                '</span>',
            ),
          )
          .join('') +
        (store
          ? '<h3>1615</h3>' +
            g.store
              .map((it, i) =>
                row(named(it), button('take:' + i, tr('Take', 'Imti'), p.inv.length >= 8)),
              )
              .join('')
          : '') +
        actions(back() + (canStore(g, p) && !store ? button('store', term('store')) : ''))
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
    if (k === 'restart')
      h =
        title(tr('Restart shift?', 'Pradėti iš naujo?')) +
        actions(button('again', tr('Restart', 'Pradėti')) + back())
    if (k === 'won' || k === 'lost')
      h =
        title(k === 'won' ? tr('Evacuated', 'Evakuota') : tr('End of the line', 'Reiso pabaiga')) +
        '<p>' +
        (k === 'won' ? tr('The convoy waited.', 'Kolona palaukė.') : term(g.reason)) +
        '</p>' +
        row(tr('Rescued', 'Išgelbėta'), String(g.rescued.filter(Boolean).length) + ' / 2') +
        row('1615', Math.floor(g.bus.travel) + ' m') +
        actions(
          (host ? button('again', tr('New shift', 'Nauja pamaina')) : '') +
            button('quit', tr('Main menu', 'Meniu')),
        )
    panel.innerHTML =
      '<section class="layer secondary ' + k + '"><div class="sheet">' + h + '</div></section>'
  }
  hud(g: Game, p: Player, look: string) {
    const b = g.bus,
      driver = driving(g, p),
      k = context(g, p),
      t = performance.now()
    const node = by('hud')
    node.classList.add('play')
    node.classList.toggle('cold', p.temp < 34.5)
    const dest = target(g),
      d = Math.round(dist(position(g, p), dest))
    const tm = new Date((3 * 3600 + 17 * 60 + g.time) * 1000).toISOString().slice(11, 16)
    by('objective').innerHTML =
      '<div class="micro accent">02 &nbsp; / &nbsp; ' +
      tm +
      ' &nbsp; · &nbsp; −28°C' +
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
    const prompt = look || k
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
        : prompt && prompt !== 'down' && (!driver || look || Math.abs(b.v) < 0.1)
          ? keys(look ? 'LMB' : 'E') +
            (found ? tr('Take: ', 'Paimti: ') + named(found) : term(prompt)) +
            (p.inside &&
            !driver &&
            !look &&
            p.seat < 0 &&
            Math.abs(b.v) < 0.08 &&
            doors.some((z) => Math.abs(p.z - z) < 1.55)
              ? ' &nbsp; ' + keys('Q') + tr('Exit', 'Išlipti')
              : '')
          : ''
    const clock = driver
      ? '<span class="big">' +
        Math.round(b.v * 3.6) +
        '</span> km/h &nbsp; ' +
        Math.max(0, Math.round(-b.z)) +
        ' m &nbsp; '
      : ''
    const line = live(b, g.grid) ? '●' : '○'
    const sys = p.inside
      ? ' &nbsp; ' +
        line +
        ' ' +
        Math.round(b.battery) +
        '% &nbsp; ' +
        Math.round(b.warm) +
        '°C' +
        (b.heat ? ' ↑' : '') +
        (driver ? ' &nbsp; ⚙ ' + Math.ceil(b.body) + '% &nbsp; ϟ ' + Math.ceil(b.electric) + '%' : '')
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
      (p.lamp ? '☀ ' + Math.round(p.charge) + '%' : '') +
      sys +
      '</span></div><div class="stat">' +
      (atControls(g, p)
        ? tr(
            'P line · O doors · H heat · L lamps · N cabin<br>K wipers · J glass · C horn · V view',
            'P srovė · O durys · H šiluma · L žibintai · N salonas<br>K valytuvai · J stiklas · C signalas · V kamera',
          )
        : tr(
            'F torch · I pack · M map · T chat · Esc help',
            'F šviesa · I krepšys · M planas · T žinutė · Esc pagalba',
          )) +
      '</div>'
    by('log').innerHTML =
      (p.signal > g.time ? tr('Radio · ', 'Radijas · ') + objective(g, p) + ' · ' + d + ' m<br>' : '') +
      (g.event
        ? '<div class="accent">' + term(g.event === 'radio' ? 'radioEvent' : g.event) + '</div>'
        : '') +
      (t < this.chatUntil || this.panel === 'chat'
        ? g.messages
            .slice(-4)
            .map((m) => '<div>' + esc(m.name) + ' · ' + esc(m.text) + '</div>')
            .join('')
        : '')
  }
}
