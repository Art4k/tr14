import { stationary } from '../shared/busDynamics.ts'
import { fleet } from '../shared/fleet.ts'
// North-up field map. Survey coordinates are already in metres, with positive
// z pointing down on the page. All route and objective edits still go to the server.
import { branch, position, type Game, type Player } from '../shared/game.ts'
import { clamp, dist, sites, type Point } from '../shared/route.ts'
import { district, ground, limits, path } from '../shared/baltGeo.ts'
import { chainage, forkDistance, haltsAt, terminus, track } from '../shared/baltRoute.ts'
import {
  mail,
  mailQuota,
  marked,
  destination,
  delivered,
  loaded,
  coord,
  placeName,
  departure,
} from '../shared/expedition.ts'
import { esc, pref, tr } from './text.ts'

const ink = '#203b48',
  cream = '#fff9e8',
  orange = '#b94320',
  green = '#34705d'
const ids = Array.from({ length: sites.length + mail.length }, (_, i) => i)
const controls = [
  ['in', '+', 'Zoom in', 'Priartinti'],
  ['out', '−', 'Zoom out', 'Atitolinti'],
  ['locate', '◎', 'Find me', 'Mano vieta'],
  ['fit', '⤢', 'Show both routes', 'Abu maršrutai'],
]
const style = `
.balt-sheet{position:relative;overflow:hidden;background:#dcd8c7}
.balt-sheet canvas{position:static;z-index:auto;display:block;width:100%;height:clamp(312px,54vh,625px);cursor:grab;touch-action:none}
.balt-sheet nav{position:absolute;top:10px;right:10px;display:grid;box-shadow:0 2px 6px #0c20244a}
.balt-sheet button{background:#203b48;color:#fff9e8;font:500 21px/1 sans-serif;width:32px;height:32px;padding:0;text-align:center;border-bottom:1px solid #ffffff33}
.balt-sheet button:is(:hover,:focus-visible){color:#203b48;background:var(--gold)}
.balt-sheet a{position:absolute;bottom:0;right:0;font:11px/1.5 sans-serif;letter-spacing:0;padding:0 5px;background:#fff9e8e8;color:#213b47}
.map .waypoints button span{line-height:1.04;padding-right:.3em}
.map .waypoints button:is(:hover,:focus-visible){background:#355668;color:white}
`
function stops(b: number) {
  return ids
    .map((id) => {
      const point = coord(id, b, true)
      return { id, point, s: chainage(point, b), title: placeName(id, b, true) }
    })
    .sort((a, b) => a.s - b.s)
}

export function baltAtlas(g: Game, p: Player) {
  const b = branch(g),
    goal = destination(g),
    remaining = Math.max(0, Math.ceil(departure - g.time))
  const lock =
    !g.picked ||
    chainage(g.bus, b) >= forkDistance() - 20 ||
    !stationary(g.bus) ||
    (!p.inside && dist(p, g.bus) >= 9)
  // UI replaces the sheet on each snapshot update. Preserve a panned view
  // until the crew closes the map.
  if (!document.querySelector('.balt-sheet')) view = undefined
  const rows = stops(b)
    .map(({ id, title }, n) => {
      const done = marked(g, id)
      const role =
        [
          tr('Start', 'Pradžia'),
          tr('Heat', 'Šiluma'),
          'Ona',
          'Jonas',
          tr('Heat', 'Šiluma'),
          tr('Shelter', 'Slėptuvė'),
        ][id] ??
        (!done
          ? tr('Mail', 'Paštas')
          : loaded(g, id - sites.length)
            ? tr('Carried', 'Nešama')
            : tr('Aboard', 'Vežama'))
      return `<button data-cmd="mark:${id}" class="${done ? 'complete' : id === goal ? 'selected' : ''}">
      <b>${done ? '✓' : n + 1}</b><span>${esc(title)}</span><small>${role}</small></button>`
    })
    .join('')
  const choice = ['MRU', 'Kalvarijos']
    .map(
      (name, i) =>
        `<button data-cmd="route:${i}" aria-pressed="${g.bus.branch === i}" ${lock ? 'disabled' : ''}>${i === b ? '●' : '○'} ${name}</button>`,
    )
    .join('')
  const nav = controls
    .map(
      ([key, symbol, en, lt]) =>
        `<button data-view="${key}" aria-label="${tr(en, lt)}" title="${tr(en, lt)}">${symbol}</button>`,
    )
    .join('')
  const last = mail[g.lastMail]
  return `<style>${style}</style>
    <header class="exp-title"><b>02</b><div><small>VILNIUS &nbsp; / &nbsp; ${tr('LEFT', 'LIKO')} ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}</small>
      <h2>Baltupiai</h2></div><button data-cmd="back"><kbd>M</kbd> ${tr('Close', 'Uždaryti')}</button></header>
    <p>${tr(
      'Select a stop to guide the crew. Bring at least one survivor and the required mailbags to the final stop.',
      'Pasirinkite bendrą kelionės tikslą. Į galinę stotelę atvežkite bent vieną žmogų ir reikiamą skaičių pašto krepšių.',
    )}</p>
    <div class="atlas-body"><div>
      <div class="balt-sheet"><canvas role="img" aria-label="${tr('Baltupiai streets, route and crew', 'Baltupių gatvės, maršrutas ir įgula')}"></canvas>
        <nav>${nav}</nav><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap ${tr('contributors', 'autoriai')} · ODbL</a>
      </div>
      <div class="rail">${choice}<span>✉ ${delivered(g)}/${mailQuota(g)} · ${tr('Saved', 'Išgelbėta')} ${g.rescued.filter(Boolean).length}/2</span></div>
      <div class="pack-tip">${tr(
        'Drag to pan · Wheel to zoom · Change lines while stopped before the fork.',
        'Vilkite žemėlapį · Ratuku keiskite mastelį · Maršrutą keiskite sustoję prieš išsišakojimą.',
      )}</div>
      ${last ? `<p class="letter">${esc(placeName(g.lastMail + sites.length, b, true))} · “${esc(last.note[+pref.lt])}”</p>` : ''}
    </div><div class="waypoints">${rows}</div></div>`
}

type View = { x: number; z: number; scale: number }
let view: View | undefined
const zones: Record<string, string> = {
  park: '#c2d1af',
  grass: '#d2dabc',
  garden: '#cbd3ae',
  meadow: '#d2dabc',
  scrub: '#becba9',
  forest: '#a8c1a4',
  wood: '#a8c1a4',
  water: '#84b5c3',
  parking: '#d3cebc',
  pitch: '#acbf95',
  playground: '#ead2a4',
  school: '#e1d3b8',
  kindergarten: '#e1d3b8',
}
const roads = [
  'Kalvarijų g.',
  'Ateities g.',
  'Didlaukio g.',
  'Baltupio g.',
  'J. Kazlausko g.',
  'Geležinio Vilko g.',
]
type Label = { x: number; z: number; name: string; color: string; min: number; angle: number }
function centre(ring: number[], name: string, color: string, min: number): Label {
  const [x, z, r, d] = limits(ring)
  return { x: (x + r) / 2, z: (z + d) / 2, name, color, min, angle: 0 }
}

// Retain paths in world coordinates across map refreshes. The two lane
// branches come from the same metre samples as the vehicle.
function vectorMap() {
  const areas = new Map<string, Path2D>(),
    lines = new Map<number, Path2D>(),
    labels: Label[] = []
  const streetLabels: Label[] = []
  function append(out: Path2D, ring: number[], closed = false) {
    out.moveTo(ring[0], ring[1])
    for (let i = 2; i < ring.length; i += 2) out.lineTo(ring[i], ring[i + 1])
    if (closed) out.closePath()
  }
  function layer<K>(layers: Map<K, Path2D>, key: K) {
    if (!layers.has(key)) layers.set(key, new Path2D())
    return layers.get(key)!
  }
  for (const [kind, ring, , name, holes] of district.areas) {
    const area = layer(areas, kind)
    append(area, ring, true)
    for (const hole of holes) append(area, hole, true)
    if (name && ['forest', 'water', 'park', 'school'].includes(kind))
      labels.push(
        centre(
          ring,
          name.replace(/^Vilniaus /, ''),
          kind === 'water' ? '#215469' : '#355342',
          kind === 'school' ? 0.52 : 0,
        ),
      )
  }
  const footprints = new Path2D(),
    shops = new Path2D(),
    streams = new Path2D(),
    trails = new Path2D()
  for (const house of district.houses) {
    const retail = house.kind === 'supermarket' || house.kind === 'retail'
    const out = retail ? shops : footprints
    append(out, house.ring, true)
    for (const hole of house.holes ?? []) append(out, hole, true)
    if (house.name && house.name.length < 29)
      labels.push(centre(house.ring, house.name, ink, retail ? 0.4 : 0.9))
    else if (house.address && house.levels > 1)
      labels.push(centre(house.ring, house.address.split(' ').at(-1)!, ink, 1.9))
  }
  for (const [kind, line] of district.linear) if (kind === 'stream') append(streams, line)
  for (const way of district.ways) {
    const [, , name, line, width] = way
    append(path(way) ? trails : layer(lines, Math.round(width)), line)
    if (!name || path(way)) continue
    for (let i = 2; i < line.length; i += 2) {
      const x = line[i - 2],
        z = line[i - 1],
        dx = line[i] - x,
        dz = line[i + 1] - z
      const length = Math.hypot(dx, dz)
      if (length < 20) continue
      const min = roads.includes(name) ? 0.12 : Math.max(0.45, 55 / length)
      streetLabels.push({
        x: x + dx / 2,
        z: z + dz / 2,
        name,
        color: '#515446',
        min,
        angle: Math.atan(dz / (dx || 0.001)),
      })
    }
  }
  labels.unshift(...streetLabels.sort((a, b) => a.min - b.min))
  const routes = [0, 1].map((b) => {
    const route = new Path2D(),
      end = terminus(b)
    for (let s = 0; s < end; s += 5) {
      const pt = track(s, b)
      route.lineTo(pt.x, pt.z)
    }
    const pt = track(end, b)
    route.lineTo(pt.x, pt.z)
    return route
  })
  const bounds = limits([0, 1].flatMap((b) => haltsAt(b).flatMap((p) => [p.x, p.z])))
  return { survey: district, areas, labels, lines, trails, footprints, shops, streams, routes, bounds }
}
let vectors: ReturnType<typeof vectorMap> | undefined

function base(
  ctx: CanvasRenderingContext2D,
  model: ReturnType<typeof vectorMap>,
  scale: number,
  b: number,
) {
  const [xmin, zmin, xmax, zmax] = district.bounds
  ctx.beginPath()
  ctx.rect(xmin, zmin, xmax - xmin, zmax - zmin)
  ctx.clip()
  ctx.fillStyle = '#e7e2cf'
  ctx.fill()
  ctx.lineJoin = ctx.lineCap = 'round'
  const stroke = (path: Path2D, color: string, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width / scale
    ctx.stroke(path)
  }
  for (const kind of Object.keys(zones)) {
    const zone = model.areas.get(kind)
    if (zone) {
      ctx.fillStyle = zones[kind]
      ctx.fill(zone)
    }
  }
  stroke(model.streams, '#77a3b4', Math.max(1, scale * 2))
  if (scale > 0.34) stroke(model.trails, '#fef9eb', Math.max(0.8, scale * 1.6))
  for (const outer of [true, false]) {
    for (const [width, road] of model.lines) {
      const major = width >= 6
      if (!major && scale < 0.24 && outer) continue
      stroke(
        road,
        outer ? '#b9b29f' : '#fffdf1',
        Math.max(width * scale, major ? 2.1 : 1) + (outer ? 1.38 : 0),
      )
    }
  }
  ctx.fillStyle = '#b9b5a5'
  ctx.fill(model.footprints)
  ctx.fillStyle = '#ba9475'
  ctx.fill(model.shops)
  if (scale > 0.5) stroke(model.footprints, '#948d7e', 0.65)
  const width = clamp(scale * 2.7, 4.2, 9)
  stroke(model.routes[1 - b], cream, width + 2)
  ctx.setLineDash([6 / scale, 5 / scale])
  stroke(model.routes[1 - b], '#6b8791', width - 1)
  ctx.setLineDash([])
  stroke(model.routes[b], cream, width + 2.6)
  stroke(model.routes[b], '#146072', width)
  for (const pt of haltsAt(b)) {
    ctx.beginPath()
    ctx.arc(pt.x, pt.z, 4.4 / scale, 0, Math.PI * 2)
    ctx.fillStyle = cream
    ctx.strokeStyle = ink
    ctx.lineWidth = 1.6 / scale
    ctx.fill()
    ctx.stroke()
  }
}

type Pin = { id: number; x: number; y: number }
const cache = { key: '', paper: undefined as HTMLCanvasElement | undefined }

function render(
  canvas: HTMLCanvasElement,
  model: ReturnType<typeof vectorMap>,
  v: View,
  g: Game,
  p: Player,
  points: ReturnType<typeof stops>,
) {
  const b = branch(g),
    goal = destination(g),
    ctx = canvas.getContext('2d')!
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2)
  const { scale } = v
  const screen = (pt: Point) => ({ x: w / 2 + (pt.x - v.x) * scale, y: h / 2 + (pt.z - v.z) * scale })
  const key = [w, h, dpr, v.x, v.z, scale, b].join()
  const sheet = (cache.paper ??= document.createElement('canvas'))
  if (cache.key !== key) {
    sheet.width = w * dpr
    sheet.height = h * dpr
    const paper = sheet.getContext('2d')!
    paper.scale(dpr, dpr)
    paper.fillStyle = '#cecbbb'
    paper.fillRect(0, 0, w, h)
    paper.strokeStyle = '#888b772b'
    paper.beginPath()
    for (let i = -h; i < w; i += 8) {
      paper.moveTo(i, 0)
      paper.lineTo(i + h, h)
    }
    paper.stroke()
    paper.translate(w / 2 - v.x * scale, h / 2 - v.z * scale)
    paper.scale(scale, scale)
    base(paper, model, scale, b)
    cache.key = key
  }
  if (canvas.width !== sheet.width || canvas.height !== sheet.height) {
    canvas.width = sheet.width
    canvas.height = sheet.height
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(sheet, 0, 0)
  ctx.scale(dpr, dpr)
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const dot = (x: number, y: number, r: number, fill: string, stroke = cream) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.strokeStyle = stroke
    ctx.lineWidth = 2
    ctx.fill()
    ctx.stroke()
  }
  const tag = (x: number, y: number, name: string, color: string) => {
    ctx.strokeStyle = '#fff9e8dd'
    ctx.lineWidth = 3.5
    ctx.strokeText(name, x, y)
    ctx.fillStyle = color
    ctx.fillText(name, x, y)
  }
  // Place the badges beside the stop, so neighbouring objectives sharing
  // a platform remain independently selectable even at the overview scale.
  const occupied: number[][] = [
    [0, 0, 56, 66],
    [w - 50, 0, w, 149],
    [0, h - 50, 150, h],
    [w - 190, h - 22, w, h],
  ]
  function reserve(x: number, y: number, rx: number, ry: number) {
    if (
      x - rx < 3 ||
      x + rx > w - 3 ||
      y - ry < 3 ||
      y + ry > h - 3 ||
      occupied.some(([l, t, r, d]) => r > x - rx && l < x + rx && d > y - ry && t < y + ry)
    )
      return false
    occupied.push([x - rx, y - ry, x + rx, y + ry])
    return true
  }
  const bus = screen(g.bus),
    crew = Object.values(g.players).filter((q) => q.online && !q.inside)
  reserve(bus.x, bus.y, 14, 18)
  for (const q of crew) {
    const a = screen(q)
    reserve(a.x, a.y, 9, 9)
  }
  const pins: Pin[] = []
  points.forEach(({ point, id, s }, i) => {
    const a = screen(point)
    if (a.x < 0 || a.x > w || a.y < 0 || a.y > h) return
    const course = track(s, b)
    const start = Math.atan2(point.z - course.z, point.x - course.x)
    const fill = marked(g, id) ? green : id === goal ? orange : ink
    for (const radius of [18, 31, 43]) {
      for (const offset of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const theta = start + (offset * Math.PI) / 4
        const x = a.x + radius * Math.cos(theta),
          y = a.y + radius * Math.sin(theta)
        if (!reserve(x, y, 12, 12)) continue
        ctx.strokeStyle = fill
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(x, y)
        ctx.stroke()
        dot(a.x, a.y, 2.4, fill)
        dot(x, y, id === goal ? 12 : 10.8, fill)
        ctx.fillStyle = cream
        ctx.font = 'bold 12px Arial,sans-serif'
        ctx.fillText(String(i + 1), x, y + 0.6)
        pins.push({ id, x, y })
        return
      }
    }
  })
  function place(x: number, y: number, name: string, color: string, angle = 0) {
    const c = Math.abs(Math.cos(angle)),
      s = Math.abs(Math.sin(angle)),
      len = ctx.measureText(name).width / 2 + 3
    if (!reserve(x, y, c * len + s * 8, s * len + c * 8)) return false
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    tag(0, 0, name, color)
    ctx.restore()
    return true
  }
  ctx.font = 'bold 12px Arial,sans-serif'
  place(bus.x, bus.y - 25, fleet[g.bus.model].number, ink) ||
    place(bus.x, bus.y + 25, fleet[g.bus.model].number, ink)
  for (const q of crew) {
    const a = screen(q),
      isMe = q.id === p.id
    dot(a.x, a.y, isMe ? 6 : 5, isMe ? '#ffbf43' : '#84eef6', ink)
    place(a.x, a.y - 15, isMe ? tr('You', 'Jūs') : q.name, ink)
  }
  for (const halt of haltsAt(b)) {
    const a = screen(halt),
      name = halt.name.replace(/ st\.$/, '')
    if (a.x < 0 || a.y < 0 || a.x > w || a.y > h) continue
    for (const dy of [-16, 16, -32, 32]) {
      if (place(a.x, a.y + dy, name, ink)) break
    }
  }
  const seen = new Set<string>()
  ctx.font = '12px Arial,sans-serif'
  for (const label of model.labels) {
    if (label.min > scale || ((!label.min || label.min < 1.9) && seen.has(label.name))) continue
    const a = screen(label)
    if (a.x < 0 || a.x > w || a.y < 0 || a.y > h) continue
    const offset = label.angle ? 10 : 0
    if (
      place(
        a.x + Math.sin(label.angle) * offset,
        a.y - Math.cos(label.angle) * offset,
        label.name,
        label.color,
        label.angle,
      )
    )
      seen.add(label.name)
  }

  ctx.save()
  ctx.translate(bus.x, bus.y)
  ctx.rotate(-g.bus.yaw)
  ctx.fillStyle = '#f9b743'
  ctx.strokeStyle = ink
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -14)
  ctx.lineTo(7, -7)
  ctx.lineTo(7, 11)
  ctx.lineTo(-7, 11)
  ctx.lineTo(-7, -7)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = ink
  ctx.fillRect(-4, -6, 8, 4)
  ctx.fillRect(-4, 6, 8, 2)
  ctx.restore()

  ctx.font = 'bold 13px Arial,sans-serif'
  tag(27, 17, tr('N', 'Š'), ink)
  ctx.beginPath()
  ctx.moveTo(27, 26)
  ctx.lineTo(35, 51)
  ctx.lineTo(27, 46)
  ctx.lineTo(19, 51)
  ctx.fillStyle = ink
  ctx.fill()
  const meters = [10, 20, 50, 100, 200, 500, 1000, 2000].find((m) => m * scale >= 40) ?? 2000
  ctx.font = 'bold 11px Arial,sans-serif'
  ctx.textAlign = 'left'
  tag(
    14,
    h - 27,
    meters + ' m  ·  ' + Math.round(ground(g.bus.x, g.bus.z)) + ' m ' + tr('ASL', 'v.j.l.'),
    ink,
  )
  const half = meters * scale * 0.5
  ctx.fillStyle = ink
  ctx.fillRect(14, h - 16, half * 2, 5)
  ctx.fillStyle = cream
  ctx.fillRect(15, h - 15, half - 1, 3)
  return pins
}

export function drawBaltMap(g: Game, p: Player) {
  const root = document.querySelector<HTMLElement>('.balt-sheet')!
  const canvas = root.querySelector('canvas')!
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  if (vectors?.survey !== district) {
    vectors = vectorMap()
    cache.key = ''
    view = undefined
  }
  const model = vectors
  const [a, c, r, d] = model.bounds
  const fit = {
    x: (a + r) / 2,
    z: (c + d) / 2,
    scale: Math.min((w - 86) / (r - a), (h - 86) / (d - c)),
  }
  const v = (view ??= { ...fit })
  const points = stops(branch(g))
  const repaint = () => render(canvas, model, v, g, p, points)
  let pins = repaint(),
    pending = false
  const refresh = () => {
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      if (!canvas.isConnected) return
      const [x, z, r, d] = district.bounds
      v.x = clamp(v.x, x, r)
      v.z = clamp(v.z, z, d)
      pins = repaint()
    })
  }
  const zoom = (factor: number, x = w / 2, y = h / 2) => {
    const scale = clamp(v.scale * factor, fit.scale * 0.52, 4)
    v.x += (x - w / 2) * (1 / v.scale - 1 / scale)
    v.z += (y - h / 2) * (1 / v.scale - 1 / scale)
    v.scale = scale
    refresh()
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    button.onclick = () => {
      const key = button.dataset.view
      if (key === 'fit') Object.assign(v, fit)
      if (key === 'locate') {
        const { x, z } = position(g, p)
        Object.assign(v, { x, z, scale: Math.max(v.scale, 1.3) })
      }
      if (key === 'in' || key === 'out') zoom(key === 'in' ? 1.5 : 1 / 1.5)
      refresh()
    }
  }
  const pinAt = (e: PointerEvent) =>
    pins.find((pt) => Math.hypot(pt.x - e.offsetX, pt.y - e.offsetY) < 14)
  let drag: { x: number; y: number; origin: View } | undefined
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-clamp(e.deltaY * 0.0025, -0.65, 0.65)), e.offsetX, e.offsetY)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, origin: { ...v } }
  }
  canvas.onpointermove = (e) => {
    if (!drag || !e.isPrimary) {
      const pin = pinAt(e)
      canvas.style.cursor = pin ? 'pointer' : 'grab'
      canvas.title = pin ? points.find((pt) => pt.id === pin.id)!.title : ''
      return
    }
    canvas.style.cursor = 'grabbing'
    v.x = drag.origin.x - (e.clientX - drag.x) / v.scale
    v.z = drag.origin.z - (e.clientY - drag.y) / v.scale
    refresh()
  }
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      const pin = pinAt(e)
      if (pin)
        document.querySelector<HTMLButtonElement>(`.waypoints [data-cmd="mark:${pin.id}"]`)?.click()
    }
    drag = undefined
    canvas.style.cursor = 'grab'
  }
  canvas.onpointercancel = () => {
    drag = undefined
  }
}
