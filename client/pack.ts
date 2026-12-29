import { walletName, unused } from './wallet.ts'
import { sites } from '../shared/route.ts'
import { fleet } from '../shared/fleet.ts'
import { canStore, type Game, type Player, type Item } from '../shared/game.ts'
import { placeName, capacity, lockerCapacity, stocked, recipient } from '../shared/expedition.ts'
import { esc, term } from './text.ts'
import { icon } from './icons.ts'

const hint = (item: Item) =>
  ({
    food: 'Restores 65 energy, 22 health and all stamina. Keep a slice for a shared meal.',
    med: 'Restores 60 health and stamina. Used automatically for a stronger revive.',
    tea: 'Warms you to 37°C. Combine with bread in a heated cabin to feed everyone aboard.',
    cell: 'Fully recharges the hand torch. Use F to light the way.',
    coat: 'Reduces heat loss by 44% outside for the rest of the shift.',
    parts: 'Restores bodywork inside 1615 with a toolbox. Also used for a breakdown.',
    fuse: 'At a relay, press E to open a warm room and recharge 1615.',
    key: 'Emergency reset aboard 1615. Refills the battery and clears a fault once.',
    tools: 'Keep these with spare parts. Use E by the left hatch during a breakdown.',
    radio: 'Scan for uncollected mail within 120 m for 18 seconds. Reusable.',
  })[item]

export function usable(g: Game, p: Player, i: Item) {
  switch (i) {
    case 'coat':
      return !p.coat
    case 'tools':
    case 'fuse':
      return false
    case 'key':
      return p.inside && (g.bus.battery < 95 || g.bus.fault)
    case 'parts':
      return p.inside && g.bus.body < 100 && p.inv.includes('tools')
    default:
      return true
  }
}

const command = (name: string, text: string, off = false) =>
  '<button data-cmd="' + name + '" ' + (off ? 'disabled' : '') + '>' + text + '</button>'
export function pack(g: Game, p: Player, locker: boolean, selected: number) {
  const inv = locker ? g.store : p.inv
  const i = Math.max(0, Math.min(inv.length - 1, selected))
  const item = inv[i],
    friend = recipient(g, p)
  const size = locker ? Math.max(lockerCapacity, Math.ceil(inv.length / 6) * 6) : capacity
  const slots = Array.from({ length: size }, (_, j) => {
    const it = inv[j]
    return (
      '<button class="slot" data-cmd="slot:' +
      j +
      '" aria-pressed="' +
      (!!it && i === j) +
      '" ' +
      (it ? 'aria-label="' + term(it) + '"' : 'disabled') +
      '><small>' +
      String(j + 1).padStart(2, '0') +
      '</small>' +
      (it ? icon(it) + '<span>' + term(it) + '</span>' : '<i></i>') +
      '</button>'
    )
  }).join('')
  const detail = item
    ? '<div class="specimen">' +
      icon(item) +
      '</div><h3>' +
      term(item) +
      '</h3><p>' +
      hint(item).replace('1615', fleet[g.bus.model].number) +
      '</p><div class="kit-actions">' +
      (locker
        ? command('take:' + i, 'Take', p.inv.length >= capacity)
        : command(
            'use:' + i,
            item === 'coat' ? 'Wear' : item === 'radio' ? 'Scan' : 'Use',
            !usable(g, p, item),
          ) +
          (canStore(g, p) ? command('put:' + i, 'Stow', g.store.length >= lockerCapacity) : '') +
          (friend ? command('give:' + i, 'Give to ' + esc(friend.name)) : '')) +
      '</div>'
    : '<h3>' + 'Empty' + '</h3>'
  const stat = (label: string, value: number, text = String(Math.round(value))) =>
    '<div><small>' +
    label +
    '</small><b>' +
    text +
    '</b><i style="--level:' +
    Math.max(0, Math.min(100, value)) +
    '%"></i></div>'
  return (
    '<header class="exp-title"><b>02</b><div><small>' +
    fleet[g.bus.model].number +
    ' &nbsp; / &nbsp; ' +
    'Night mail' +
    '</small><h2>' +
    (locker ? term('store') : 'Inventory') +
    '</h2></div>' +
    command('back', '<kbd>TAB</kbd> ' + 'Close') +
    '</header>' +
    '<div class="vitals">' +
    stat('Health', p.health) +
    stat('Warmth', (p.temp - 27) * 10, p.temp.toFixed(1) + '°C') +
    stat('Energy', p.energy) +
    stat('Torch', p.charge) +
    '</div>' +
    '<div class="loadout"><div><div class="rail">' +
    command('inventory', 'Pack' + ' ' + p.inv.length + '/' + capacity) +
    (canStore(g, p)
      ? command('store', term('store') + ' ' + g.store.length + '/' + lockerCapacity)
      : '') +
    command('wallet', '[Z] ' + walletName() + ' ' + unused(p)) +
    (!locker ? command('sort', 'Sort') : '') +
    '</div>' +
    '<div class="slots ' +
    (locker ? 'locker' : '') +
    '">' +
    slots +
    '</div></div><aside class="details">' +
    detail +
    '</aside></div>' +
    '<footer class="pack-foot"><div>' +
    (p.coat ? icon('coat') + ' ' + term('coat') + ' &nbsp; ' : '') +
    (p.satchel >= 0
      ? '✉ ' + esc(placeName(p.satchel + sites.length, g.bus.branch, g.bus.district))
      : 'Mail pouch empty') +
    '</div>' +
    '<div>' +
    icon('food') +
    ' + ' +
    icon('tea') +
    ' ' +
    command('cook', 'Crew meal', !stocked(g, p)) +
    '</div></footer>' +
    '<div class="pack-tip">' +
    (p.inside
      ? 'A crew meal needs bread, tea and a heated cabin above 3°C.'
      : 'Stand beside a friend to give an item. Find the locker at the middle doors.') +
    '</div>'
  )
}
