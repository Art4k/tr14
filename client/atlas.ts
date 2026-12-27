import { stationary } from '../shared/busDynamics.ts'
import { fleet } from '../shared/fleet.ts'
import { position, type Game, type Player, branch } from '../shared/game.ts'
import { line, sites, elevation } from '../shared/route.ts'
import { obstacles, crossing, river } from '../shared/obstacles.ts'
import {
  mail,
  mailQuota,
  marked,
  destination,
  delivered,
  loaded,
  coord,
  departure,
} from '../shared/expedition.ts'
import { esc, pref, tr } from './text.ts'

const px = (s: number) => 36 + s * 0.374
const py = (x: number) => 195 + x * 1.65
const point = (x: number, z: number) => px(-z) + ',' + py(x)
const svgLine = (points: string[], color: string, width: number) =>
  '<polyline points="' +
  points.join(' ') +
  '" fill="none" stroke="' +
  color +
  '" stroke-width="' +
  width +
  '" stroke-linejoin="round"/>'
const ids = Array.from({ length: sites.length + mail.length }, (_, i) => i).sort(
  (a, b) => coord(b, 0).z - coord(a, 0).z,
)
const base: string[] = []
function paper(b: number) {
  if (base[b]) return base[b]
  const layer = ['<rect width="910" height="416" fill="#ddd9c7"/>']
  for (let i = 0; i < 910; i += 24)
    layer.push('<path d="M' + i + ' 0v416M0 ' + i + 'h910" stroke="#374139" opacity=".09"/>')
  layer.push(
    '<path d="M' + px(river[0] - 32) + ' 0l38 416h35L' + px(river[1] - 32) + ' 0" fill="#7ea7b0"/>',
  )
  for (let i = 0; i < 36; i++)
    for (const r of i >= 10 && i < 20 ? [0, 1] : [0]) {
      for (const o of obstacles(i, r)) {
        if (!['building', 'garage', 'kiosk'].includes(o.kind)) continue
        layer.push(
          '<rect transform="translate(' +
            point(o.x, o.z) +
            ') rotate(' +
            -o.yaw * 57.3 +
            ')" x="' +
            -o.d * 0.187 +
            '" y="' +
            -o.w * 0.825 +
            '" width="' +
            o.d * 0.374 +
            '" height="' +
            o.w * 1.65 +
            '" fill="#9d9a88" opacity=".43"/>',
        )
      }
      for (const s of [64 * i, 64 * i + 32])
        if (crossing(s))
          layer.push(
            '<path d="M' +
              px(s) +
              ' ' +
              py(line(s, r) - 55) +
              'v182" stroke="#f6f1dc" stroke-width="5"/>',
          )
    }
  for (const r of [1 - b, b]) {
    const path = Array.from({ length: 281 }, (_, i) => point(line(i * 8, r), -i * 8))
    layer.push(
      svgLine(path, '#fcf9eb', 11),
      svgLine(path, r === b ? '#2a4549' : '#a9a592', r === b ? 5 : 3),
    )
  }
  const graph = Array.from({ length: 281 }, (_, i) => px(8 * i) + ',' + (392 - 2.2 * elevation(8 * i)))
  layer.push(
    '<path d="M36 409L' + graph.join(' ') + 'L874 409Z" fill="#52766b" opacity=".32"/>',
    svgLine(graph, '#3f645b', 2),
  )
  return (base[b] = layer.join(''))
}
export function atlas(g: Game, p: Player) {
  const b = branch(g),
    dest = destination(g),
    route = paper(b),
    remaining = Math.max(0, Math.ceil(departure - g.time))
  const pins = ids
    .map((i, n) => {
      const a = coord(i, b),
        mid = line(-a.z, b)
      return (
        '<g data-cmd="mark:' +
        i +
        '"><path d="M' +
        point(mid, a.z) +
        ' L' +
        point(a.x, a.z) +
        '" stroke="#283d44" stroke-width="3"/><g transform="translate(' +
        point(a.x, a.z) +
        ')"><circle r="14" fill="' +
        (marked(g, i) ? '#397568' : dest === i ? '#bf4825' : '#253845') +
        '" stroke="#f7f1df" stroke-width="2"/><text y="5" text-anchor="middle" fill="#fff9e6">' +
        (n + 1) +
        '</text></g></g>'
      )
    })
    .join('')
  const actors = Object.values(g.players)
    .filter((q) => q.online && !q.inside)
    .map((q) => {
      const a = position(g, q)
      return (
        '<circle cx="' +
        px(-a.z) +
        '" cy="' +
        py(a.x) +
        '" r="6" stroke="#19262c" fill="' +
        (q === p ? '#ffd253' : '#aaf4fb') +
        '"><title>' +
        esc(q.name) +
        '</title></circle>'
      )
    })
    .join('')
  const rows = ids
    .map((i, n) => {
      const m = mail[i - sites.length],
        done = marked(g, i)
      const kind = m
        ? done
          ? loaded(g, i - sites.length)
            ? tr('Carried', 'Nešama')
            : tr('Aboard', 'Vežama')
          : tr('Mail', 'Paštas')
        : [
            tr('Depot', 'Parkas'),
            tr('Heat', 'Šiluma'),
            tr('Ona', 'Ona'),
            tr('Jonas', 'Jonas'),
            tr('Heat', 'Šiluma'),
            tr('Shelter', 'Slėptuvė'),
          ][i]
      return (
        '<button class="' +
        (done ? 'complete' : i === dest ? 'selected' : '') +
        '" data-cmd="mark:' +
        i +
        '"><b>' +
        (done ? '✓' : n + 1) +
        '</b><span>' +
        (m ? m.label : sites[i].label) +
        '</span><small>' +
        kind +
        '</small></button>'
      )
    })
    .join('')
  const latest =
    g.lastMail >= 0
      ? '<p class="letter">' +
        mail[g.lastMail].label +
        ' · “' +
        mail[g.lastMail].note[+pref.lt] +
        '”</p>'
      : ''
  const lock =
    !g.picked ||
    g.bus.z <= -580 ||
    !stationary(g.bus) ||
    (!p.inside && Math.hypot(p.x - g.bus.x, p.z - g.bus.z) > 9)
  return (
    '<header class="exp-title"><b>02</b><div><small>VILNIUS &nbsp; / &nbsp; ' +
    tr('LEFT ', 'LIKO ') +
    Math.floor(remaining / 60) +
    ':' +
    String(remaining % 60).padStart(2, '0') +
    '</small><h2>' +
    tr('Night mail', 'Naktinis paštas') +
    '</h2></div><button data-cmd="back"><kbd>M</kbd> ' +
    tr('Close', 'Uždaryti') +
    '</button></header>' +
    '<p>' +
    tr(
      'Bring any three mailbags and at least one survivor to Saulėtekis. Select a stop to guide the crew.',
      'Į Saulėtekį atvežkite tris pašto krepšius ir bent vieną žmogų. Pasirinkite bendrą kelionės tikslą.',
    ) +
    '</p>' +
    '<div class="atlas-body"><div><svg class="paper" viewBox="0 0 910 416" role="img" aria-label="' +
    tr('Route and elevation', 'Maršrutas ir aukštis') +
    '">' +
    route +
    pins +
    '<g transform="translate(' +
    point(g.bus.x, g.bus.z) +
    ')"><rect x="-16" y="-7" width="32" height="14" rx="3" fill="#efb44b" stroke="#101c27" stroke-width="2"/><text y="-15" text-anchor="middle">' +
    fleet[g.bus.model].number +
    '</text></g>' +
    actors +
    '<text x="34" y="29">N →</text><text x="655" y="45" transform="rotate(84 655 45)">NERIS</text><text x="34" y="357">' +
    tr('ELEVATION', 'AUKŠTIS') +
    ' · ' +
    elevation(-g.bus.z).toFixed(1) +
    ' m</text></svg>' +
    '<div class="rail">' +
    [0, 1]
      .map(
        (i) =>
          '<button data-cmd="route:' +
          i +
          '" aria-pressed="' +
          (i === b) +
          '" ' +
          (lock ? 'disabled' : '') +
          '>' +
          (i === b ? '● ' : '○ ') +
          (i ? tr('Western loop', 'Vakarų lankas') : tr('Direct', 'Tiesiai')) +
          '</button>',
      )
      .join('') +
    '<span>✉ ' +
    delivered(g) +
    '/' +
    mailQuota(g) +
    ' · ' +
    tr('Saved', 'Išgelbėta') +
    ' ' +
    g.rescued.filter(Boolean).length +
    '/2</span></div>' +
    '<div class="pack-tip">' +
    (g.bus.model === 'ikarus'
      ? tr('Choose a line while stopped before 580 m.', 'Liniją rinkitės sustoję iki 580 m.')
      : tr(
          'Choose a line while stopped before 580 m. At 640 and 1280 m keep below 40 km/h.',
          'Liniją rinkitės sustoję iki 580 m. Ties 640 ir 1280 m važiuokite lėčiau nei 40 km/h.',
        )) +
    '</div>' +
    latest +
    '</div><div class="waypoints">' +
    rows +
    '</div></div>'
  )
}
