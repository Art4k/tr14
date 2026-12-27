import { walletName, unused } from './wallet.ts'
import { fleet } from '../shared/fleet.ts'
import { canStore, type Game, type Player, type Item } from '../shared/game.ts'
import { mail, capacity, lockerCapacity, stocked, recipient } from '../shared/expedition.ts'
import { esc, term, tr } from './text.ts'
import { icon } from './icons.ts'

const hint = (item: Item) =>
  ({
    food: tr(
      'Restores 65 energy, 22 health and all stamina. Keep a slice for a shared meal.',
      'Grąžina 65 energijos, 22 sveikatos ir visas jėgas. Palikite riekę bendram valgiui.',
    ),
    med: tr(
      'Restores 60 health and stamina. Used automatically for a stronger revive.',
      'Grąžina 60 sveikatos ir jėgas. Atgaivinant pagerina draugo būklę.',
    ),
    tea: tr(
      'Warms you to 37°C. Combine with bread in a heated cabin to feed everyone aboard.',
      'Sušildo iki 37°C. Šiltame salone su duona pamaitinsite visus keleivius.',
    ),
    cell: tr(
      'Fully recharges the hand torch. Use F to light the way.',
      'Visiškai įkrauna žibintuvėlį. Įjunkite su F.',
    ),
    coat: tr(
      'Reduces heat loss by 44% outside for the rest of the shift.',
      'Lauke prarasite 44% mažiau šilumos iki reiso pabaigos.',
    ),
    parts: tr(
      'Restores bodywork inside 1615 with a toolbox. Also used for a breakdown.',
      'Su įrankiais salone atstato kėbulą. Praverčia ir gedimo metu.',
    ),
    fuse: tr(
      'At a relay, press E to open a warm room and recharge 1615.',
      'Relės patalpoje E įjungia šildymą ir įkrauna 1615.',
    ),
    key: tr(
      'Emergency reset aboard 1615. Refills the battery and clears a fault once.',
      'Avarinis paleidimas salone. Vieną kartą įkrauna bateriją ir pašalina gedimą.',
    ),
    tools: tr(
      'Keep these with spare parts. Use E by the left hatch during a breakdown.',
      'Laikykite su dalimis. Sugedus prie kairiojo liuko spauskite E.',
    ),
    radio: tr(
      'Scan for uncollected mail within 120 m for 18 seconds. Reusable.',
      '18 sekundžių rodo nepaimtą paštą 120 m spinduliu. Galima naudoti pakartotinai.',
    ),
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
        ? command('take:' + i, tr('Take', 'Imti'), p.inv.length >= capacity)
        : command(
            'use:' + i,
            item === 'coat'
              ? tr('Wear', 'Vilkėti')
              : item === 'radio'
                ? tr('Scan', 'Ieškoti')
                : tr('Use', 'Naudoti'),
            !usable(g, p, item),
          ) +
          (canStore(g, p)
            ? command('put:' + i, tr('Stow', 'Padėti'), g.store.length >= lockerCapacity)
            : '') +
          (friend ? command('give:' + i, tr('Give to ', 'Duoti · ') + esc(friend.name)) : '')) +
      '</div>'
    : '<h3>' + tr('Empty', 'Tuščia') + '</h3>'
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
    tr('Night mail', 'Naktinis paštas') +
    '</small><h2>' +
    (locker ? term('store') : tr('Inventory', 'Kuprinė')) +
    '</h2></div>' +
    command('back', '<kbd>TAB</kbd> ' + tr('Close', 'Uždaryti')) +
    '</header>' +
    '<div class="vitals">' +
    stat(tr('Health', 'Sveikata'), p.health) +
    stat(tr('Warmth', 'Šiluma'), (p.temp - 27) * 10, p.temp.toFixed(1) + '°C') +
    stat(tr('Energy', 'Energija'), p.energy) +
    stat(tr('Torch', 'Žibintas'), p.charge) +
    '</div>' +
    '<div class="loadout"><div><div class="rail">' +
    command('inventory', tr('Pack', 'Kuprinė') + ' ' + p.inv.length + '/' + capacity) +
    (canStore(g, p)
      ? command('store', term('store') + ' ' + g.store.length + '/' + lockerCapacity)
      : '') +
    command('wallet', '[Z] ' + walletName() + ' ' + unused(p)) +
    (!locker ? command('sort', tr('Sort', 'Rikiuoti')) : '') +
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
    (p.satchel >= 0 ? '✉ ' + mail[p.satchel].label : tr('Mail pouch empty', 'Pašto krepšys tuščias')) +
    '</div>' +
    '<div>' +
    icon('food') +
    ' + ' +
    icon('tea') +
    ' ' +
    command('cook', tr('Crew meal', 'Bendras valgis'), !stocked(g, p)) +
    '</div></footer>' +
    '<div class="pack-tip">' +
    (p.inside
      ? tr(
          'A crew meal needs bread, tea and a heated cabin above 3°C.',
          'Bendram valgiui reikia duonos, arbatos ir šiltesnio nei 3°C šildomo salono.',
        )
      : tr(
          'Stand beside a friend to give an item. Find the locker at the middle doors.',
          'Daiktą perduokite šalia esančiam draugui. Spintelė prie vidurinių durų.',
        )) +
    '</div>'
  )
}
