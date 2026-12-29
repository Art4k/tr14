import type { Game, Player } from '../shared/game.ts'
import { nearestPunch, busy, tickets } from '../shared/tickets.ts'

import { printTicket } from './print.ts'
import './wallet.css'

const machineNames = () => ['Front', 'Middle', 'Rear']
export const unused = (p: Player) => p.marks.split('0').length - 1
export const punchHint = () => 'Punch ticket'
export const walletName = () => 'Tickets'
export function unavailable(g: Game, p: Player, i: number) {
  if (p.marks[i] !== '0') return 'Already punched'
  if (!p.inside) return 'Board a vehicle to punch a ticket.'
  if (p.seat >= 0 || g.bus.driver === p.id) return 'Stand up beside a red punch.'
  const j = nearestPunch(g, p)
  if (j < 0) return 'Find a red punch on the left rail by a door.'
  if (busy(g, p, j)) return 'Punch in use'
  return ''
}

export function wallet(g: Game, p: Player, i: number) {
  const t = tickets[i],
    mark = +p.marks[i],
    blocked = unavailable(g, p, i)
  const machine = nearestPunch(g, p)
  return `<header class="folio-title"><h2>${walletName()}</h2>
  <span>${unused(p)} / ${tickets.length} unused</span>
  <button data-cmd="back">[Z] Close</button></header>
  <div class="folio">
  <div class="slips">${tickets.map((slip, n) => `<button data-cmd="ticket:${n}" aria-pressed="${i === n}" aria-label="${slip.series} ${slip.serial}" class="${p.marks[n] === '0' ? '' : 'used'}"><canvas></canvas><span>${slip.series}</span></button>`).join('')}</div>
  <aside class="sample">
  <div class="sample-title">${t.print === 'vilnius' ? 'VILNIUS  /  TROLLEYBUS' : 'ŠIAULIAI  /  BUSTURAS'}</div>
  <div class="proof"><canvas></canvas></div>
  <strong>${t.series} &nbsp; · &nbsp; ${t.fare}</strong>
  <div class="serial">№ ${t.serial} &nbsp; / &nbsp; ${mark ? 'Punched' + ' · ' + machineNames()[mark - 1] : 'Unused'}</div>
  ${blocked ? `<p>${blocked}</p>` : `<button class="validate" data-cmd="punch">[X] ${punchHint()} · ${machineNames()[machine]}</button>`}
  </aside></div>
  <footer class="folio-keys">← ↑ ↓ → &nbsp; Select a ticket &nbsp; / &nbsp; One use per ticket · new set each shift</footer>`
}

export function showPrint(panel: HTMLElement, p: Player, i: number) {
  panel
    .querySelectorAll<HTMLCanvasElement>('.slips canvas')
    .forEach((c, n) => printTicket(c, n, +p.marks[n], true))
  printTicket(panel.querySelector<HTMLCanvasElement>('.proof canvas')!, i, +p.marks[i])
}
