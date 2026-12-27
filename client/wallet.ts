import type { Game, Player } from '../shared/game.ts'
import { nearestPunch, busy, tickets } from '../shared/tickets.ts'
import { tr } from './text.ts'
import { printTicket } from './print.ts'
import './wallet.css'

const machineNames = () => [tr('Front', 'Priekis'), tr('Middle', 'Vidurys'), tr('Rear', 'Galas')]
export const unused = (p: Player) => p.marks.split('0').length - 1
export const punchHint = () => tr('Punch ticket', 'Pažymėti bilietą')
export const walletName = () => tr('Tickets', 'Bilietai')
export function unavailable(g: Game, p: Player, i: number) {
  if (p.marks[i] !== '0') return tr('Already punched', 'Jau pažymėtas')
  if (!p.inside) return tr('Board a vehicle to punch a ticket.', 'Norėdami pažymėti bilietą, įlipkite.')
  if (p.seat >= 0 || g.bus.driver === p.id)
    return tr('Stand up beside a red punch.', 'Atsistokite šalia raudono komposterio.')
  const j = nearestPunch(g, p)
  if (j < 0)
    return tr(
      'Find a red punch on the left rail by a door.',
      'Prie durų ant kairiojo turėklo rasite raudoną komposterį.',
    )
  if (busy(g, p, j)) return tr('Punch in use', 'Komposteris užimtas')
  return ''
}

export function wallet(g: Game, p: Player, i: number) {
  const t = tickets[i],
    mark = +p.marks[i],
    blocked = unavailable(g, p, i)
  const machine = nearestPunch(g, p)
  return `<header class="folio-title"><h2>${walletName()}</h2>
  <span>${unused(p)} / ${tickets.length} ${tr('unused', 'nepažymėta')}</span>
  <button data-cmd="back">[Z] ${tr('Close', 'Uždaryti')}</button></header>
  <div class="folio">
  <div class="slips">${tickets.map((slip, n) => `<button data-cmd="ticket:${n}" aria-pressed="${i === n}" aria-label="${slip.series} ${slip.serial}" class="${p.marks[n] === '0' ? '' : 'used'}"><canvas></canvas><span>${slip.series}</span></button>`).join('')}</div>
  <aside class="sample">
  <div class="sample-title">${t.print === 'vilnius' ? 'VILNIUS  /  TROLEIBUSAS' : 'ŠIAULIAI  /  BUSTURAS'}</div>
  <div class="proof"><canvas></canvas></div>
  <strong>${t.series} &nbsp; · &nbsp; ${t.fare}</strong>
  <div class="serial">№ ${t.serial} &nbsp; / &nbsp; ${mark ? tr('Punched', 'Pažymėtas') + ' · ' + machineNames()[mark - 1] : tr('Unused', 'Nepažymėtas')}</div>
  ${blocked ? `<p>${blocked}</p>` : `<button class="validate" data-cmd="punch">[X] ${punchHint()} · ${machineNames()[machine]}</button>`}
  </aside></div>
  <footer class="folio-keys">← ↑ ↓ → &nbsp; ${tr('Select a ticket', 'Pasirinkti bilietą')} &nbsp; / &nbsp; ${tr('One use per ticket · new set each shift', 'Vienas žymėjimas · naujas rinkinys kas pamainą')}</footer>`
}

export function showPrint(panel: HTMLElement, p: Player, i: number) {
  panel
    .querySelectorAll<HTMLCanvasElement>('.slips canvas')
    .forEach((c, n) => printTicket(c, n, +p.marks[n], true))
  printTicket(panel.querySelector<HTMLCanvasElement>('.proof canvas')!, i, +p.marks[i])
}
