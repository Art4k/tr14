// This entry point stays independent of the renderer, world and simulation.
import { fleet, modelOf, type Model } from '../shared/fleet.ts'
import { districtMode, esc, pref, save, setQuality } from './preferences.ts'

type Resume = { type: 'resume'; code: string; token: string }
export type Departure = Resume | { type: 'create'; solo: boolean } | { type: 'join'; code: string }
function savedRoom(): Resume | undefined {
  try {
    const data = JSON.parse(sessionStorage.rejoin || localStorage.lastRoom || 'null')
    if (data?.type === 'resume' && typeof data.code === 'string' && typeof data.token === 'string')
      return { type: 'resume', code: data.code, token: data.token }
  } catch {
    /* A damaged save must not block a new game. */
  }
}

export const title = (name: string) =>
  `<header class="slip-title"><span>02</span><h2>${name}</h2></header>`
const back = '<button type="button" data-cmd="back">Back</button>'
const route = () => (districtMode() ? 'Baltupiai' : 'Antakalnis')
const stop = () => (districtMode() ? 'Didlaukio St.' : 'Antakalnis depot')

const sliders = {
  range: ['View distance', 0.75, 1.3, 0.05],
  weather: ['Snowfall', 0, 1.5, 0.05],
  scale: ['Resolution', 0.42, 1.4, 0.01],
  fov: ['Field of view', 56, 105, 1],
  sensitivity: ['Mouse sensitivity', 0.0007, 0.005, 0.00005],
  volume: ['Sound volume', 0, 1, 0.01],
} as const
const switches = {
  baltupiai: 'Baltupiai route',
  dynamic: 'Adaptive resolution',
  nav: 'Navigation markers',
  assist: 'Steering assist',
  abs: 'Anti-lock brakes',
  tcs: 'Traction control',
}
function value(k: keyof typeof sliders) {
  return k === 'fov'
    ? pref.fov + '°'
    : Math.round((pref[k] * 100) / (k === 'sensitivity' ? 0.005 : 1)) + '%'
}
function range(k: keyof typeof sliders) {
  const [label, min, max, step] = sliders[k]
  return `<label>${label}<input type="range" min="${min}" max="${max}" step="${step}" value="${pref[k]}" data-key="${k}"><output>${value(k)}</output></label>`
}
const check = (k: keyof typeof switches) =>
  `<label>${switches[k]}<input type="checkbox" data-key="${k}" ${pref[k] ? 'checked' : ''}></label>`
export function settings() {
  return `${title('Settings')}<div class="tuning">
 <fieldset><legend>01 &nbsp; Picture</legend>
 <label>Quality<select data-key="quality">${['Low', 'Medium', 'High', 'Ultra'].map((s, i) => `<option value="${i}" ${i === pref.quality ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
 ${range('scale')}${check('dynamic')}${range('range')}${range('weather')}${range('fov')}</fieldset>
 <fieldset><legend>02 &nbsp; Controls &amp; sound</legend>
 ${range('volume')}${range('sensitivity')}${check('nav')}${check('assist')}${check('abs')}${check('tcs')}</fieldset>
 </div><div class="nextRoute">${check('baltupiai')}<small>Next game starts at ${stop()}</small></div>
 <div class="actions">${back}<small>Changes save automatically</small></div>`
}
export function changeSetting(e: Event) {
  const o = e.target as HTMLInputElement
  const k = o.dataset.key
  if (!k) return
  if (k === 'quality') {
    setQuality(+o.value)
    const sheet = o.closest('.sheet')!
    const scale = sheet.querySelector<HTMLInputElement>('[data-key="scale"]')!
    scale.value = String(pref.scale)
    scale.nextElementSibling!.textContent = value('scale')
    sheet.querySelector<HTMLInputElement>('[data-key="dynamic"]')!.checked = pref.dynamic
  } else if (Object.hasOwn(switches, k)) {
    pref[k as keyof typeof switches] = o.checked
    if (k === 'baltupiai')
      o.closest('.nextRoute')!.querySelector('small')!.textContent = 'Next game starts at ' + stop()
  } else if (Object.hasOwn(sliders, k)) {
    const key = k as keyof typeof sliders
    pref[key] = +o.value
    o.nextElementSibling!.textContent = value(key)
  } else return
  save()
  return k
}
function vehicle(m: Model) {
  const skoda = m === 'skoda'
  const body = skoda ? '#ae4133' : '#d99d37'
  const stripe = skoda ? '#e4dbbd' : '#3e6794'
  return `<button data-cmd="vehicle:${m}" aria-pressed="${m === pref.model}">
 <svg viewBox="0 0 124 44" aria-hidden="true">
 ${skoda ? '<path stroke="currentColor" stroke-width="1.7" d="M37 14L10 2m46 13L27 2"/><path fill="#aaa59c" d="M32 10h29v5H32zm52 1h16v4H84z"/>' : ''}
 <path d="M4 37V16Q4 14 8 14H113Q117 14 118 18L120 31V37Z" fill="${body}"/>
 <path d="M4 16h112l3 13H4zM4 34h116v2H4z" fill="${stripe}"/>
 <path d="M7 18h108l2 9H7z" fill="#192932"/>
 <path stroke="${stripe}" d="M18 18v10m16-10v10m16-10v10m10-10v10m15-10v10m15-10v10m12-10v10"/>
 <path fill="none" stroke="#1b2931" stroke-width="2" d="M9 35V18h8v17zM51 35V18h8v17zM92 35V18h8v17z"/>
 <path stroke="#fff1cd" stroke-width="2.5" d="M116 31h4"/>
 ${[31, 82].map((x) => `<circle cx="${x}" cy="36" r="6" fill="#11212b"/><circle cx="${x}" cy="36" r="3" fill="#aaa9a1"/>`).join('')}
 </svg>${fleet[m].name}</button>`
}
const credits = `${title('Credits')}
<h3>Vilnius &nbsp; / &nbsp; Baltupiai</h3><p>Škoda 14Tr13/6 · 1615 &nbsp; / &nbsp; Ikarus 260 · 617</p>
<p>The streets and terrain follow Baltupiai. The night shift, relief stops, survivors and mail runs are fictional.</p>
<p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL</a> / Geofabrik<br>© SSVA, Lithuania · NŽT GDR50LT · modified · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
<p>Three.js · Blender · Web Audio · ws<br>Oswald · Barlow Condensed · IBM Plex Mono</p><div class="actions">${back}</div>`

function lobby(join: boolean) {
  return `<form>${title(join ? 'Join lobby' : 'Create lobby')}
 <p>${join ? 'Ask the host for the five-character room code.' : `${stop()} &nbsp; / &nbsp; ${fleet[pref.model].name}<br>Share the private room code with up to three friends.`}</p>
 <label>Nickname<input type="text" id="name" maxlength="18" value="${esc(pref.name)}" placeholder="Driver"></label>
 ${join ? '<label>Room code<input type="text" id="code" maxlength="5" minlength="5" required autocomplete="off" placeholder="ABCDE"></label>' : ''}
 <div class="actions"><button type="submit" data-cmd="connect">${join ? 'Join crew' : 'Create room'}</button>${back}</div></form>`
}

export function openMenu(launch: (intent: Departure) => void) {
  const root = document.getElementById('ui')!
  const resume = savedRoom()
  const error = typeof history.state?.menuError === 'string' ? history.state.menuError : ''
  if (error) history.replaceState({ ...history.state, menuError: undefined }, '')
  const options = [
    ['solo', 'New game'],
    ['create', 'Create lobby'],
    ['join', 'Join lobby'],
    ['settings', 'Settings'],
    ['credits', 'Credits'],
  ]
  if (resume) options.unshift(['continue', 'Continue'])
  let current = 'home'
  let active = options[0][0]
  function focus(cmd: string) {
    active = cmd
    for (const b of root.querySelectorAll<HTMLButtonElement>('.mainNav button'))
      b.classList.toggle('active', b.dataset.cmd === cmd)
  }
  function show(page: string) {
    current = page
    if (page === 'home') {
      root.innerHTML = `<main class="terminal">
      <div class="forecourt">
      <header class="service"><b>02</b>Vilnius<i></i>${route()}</header>
      <h1>The last<br>Trolleybus</h1>
      <nav class="mainNav" aria-label="Main menu">${options.map(([cmd, label]) => `<button data-cmd="${cmd}" class="${cmd === active ? 'active' : ''}">${label}<span aria-hidden="true">➜</span></button>`).join('')}</nav>
      ${error ? `<p role="alert" class="error">${esc(error)}</p>` : ''}</div>
      <aside class="fleet-picker" aria-label="Vehicle for new games"><header>Vehicle <span>New game</span></header>
      <div>${vehicle('skoda')}${vehicle('ikarus')}</div></aside>
      <footer><span><kbd>↑</kbd><kbd>↓</kbd> Select &nbsp; <kbd>Enter</kbd> Confirm</span>${districtMode() ? '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>' : ''}</footer></main>`
    } else {
      const content =
        page === 'settings' ? settings() : page === 'credits' ? credits : lobby(page === 'join')
      root.innerHTML = `<div class="terminal"><section class="layer secondary ${page}"><div class="sheet">${content}</div></section></div>`
      root.querySelector<HTMLElement>('#name,select,button')?.focus({ preventScroll: true })
    }
  }
  const events = new AbortController()
  const signal = events.signal
  function begin(intent: Departure) {
    events.abort()
    root.replaceChildren()
    delete document.body.dataset.ready
    launch(intent)
  }
  root.addEventListener('input', changeSetting, { signal })
  root.addEventListener(
    'submit',
    (e) => {
      e.preventDefault()
      pref.name = root.querySelector<HTMLInputElement>('#name')!.value.trim()
      save()
      begin(
        current === 'join'
          ? {
              type: 'join',
              code: root.querySelector<HTMLInputElement>('#code')!.value.trim().toUpperCase(),
            }
          : { type: 'create', solo: false },
      )
    },
    { signal },
  )
  root.addEventListener(
    'click',
    (e) => {
      const cmd = (e.target as HTMLElement).closest('button')?.dataset.cmd
      if (!cmd || cmd === 'connect') return
      if (cmd === 'solo') return begin({ type: 'create', solo: true })
      if (cmd === 'continue' && resume) return begin(resume)
      if (cmd.startsWith('vehicle:')) {
        pref.model = modelOf(cmd.split(':')[1])
        save()
        for (const b of root.querySelectorAll<HTMLButtonElement>('.fleet-picker button'))
          b.setAttribute('aria-pressed', String(b.dataset.cmd === cmd))
      } else show(cmd === 'back' ? 'home' : cmd)
    },
    { signal },
  )
  for (const event of ['pointerover', 'focusin'])
    root.addEventListener(
      event,
      (e) => {
        const cmd = (e.target as HTMLElement).closest<HTMLButtonElement>('.mainNav button')?.dataset.cmd
        if (cmd) focus(cmd)
      },
      { signal },
    )
  window.addEventListener(
    'keydown',
    (e) => {
      if (current !== 'home') {
        if (e.key === 'Escape') show('home')
        return
      }
      if (
        e.key === 'Enter' &&
        (!document.activeElement?.matches('button,a') || document.activeElement.closest('.mainNav'))
      ) {
        e.preventDefault()
        root.querySelector<HTMLButtonElement>('.mainNav .active')!.click()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const i = options.findIndex(([op]) => op === active)
        root
          .querySelectorAll<HTMLButtonElement>('.mainNav button')
          [(i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length].focus()
      }
    },
    { signal },
  )
  show('home')
  document.body.dataset.ready = 'true'
}
