import type { Game, Player } from './game.ts'
import type { Model } from './fleet.ts'

function ticket(
  series: string,
  serial: string,
  fare: string,
  print: string,
  paper: string,
  ink: string,
  wide = false,
) {
  return { series, serial, fare, print, paper: '#' + paper, ink: '#' + ink, wide }
}

// In reading order on the supplied sheet. Serial numbers distinguish the two HJL slips.
// Saved wallets index this list, so new designs belong at the end.
export const tickets = [
  ticket('TRA-38', '014987', '85 ct', 'script', 'e0ebeb', '087967'),
  ticket('LKA-18', '020306', '80 ct', 'script', 'd5e5e3', '078773'),
  ticket('URA-23', '015938', '70 ct', 'script', 'd5e5e3', '008a77'),
  ticket('TUR-2', '020948', '80 ct', 'script', 'd6e7e4', '108675'),
  ticket('HJL', '710388', '0,85 Lt', 'seal', 'dfdfd8', 'c98e50'),
  ticket('HJK', '483038', '0,85 Lt', 'seal', 'dee3e0', 'd89343'),
  ticket('HJL', '710387', '0,85 Lt', 'seal', 'e5e5da', 'c88840'),
  ticket('KUB-18', '003568', '90 ct', 'script', 'f3e7ae', '047356'),
  ticket('KLC', '565835', '1,70 Lt', 'bank', 'ece2bc', '086342'),
  ticket('PKA-28', '004975', '1,60 Lt', 'wave', 'ebebe4', '18598f'),
  ticket('GHJ', '660677', '0,90 Lt', 'seal', 'edebe0', '2490b1'),
  ticket('TRA-33', '002095', '85 ct', 'script', 'efbec9', '12675f'),
  ticket('RS-23', '010563', '50 ct', 'coach', 'e1d6ac', '443226'),
  ticket('RUZ-23', '015281', '1,00 Lt', 'wave', 'e2e4d9', '1a5987'),
  ticket('SET-16', '009039', '1,70 Lt', 'wave', 'f1bdc5', '263e79'),
  ticket('T-B', '342863', '30 ct', 'vilnius', 'dbeae7', '166598', true),
  ticket('AB-10', '006726', '50 ct', 'Gubernija', 'f7e5df', '8d3257', true),
  ticket('AB-17', '027823', '50 ct', 'BUS TOUR', 'e3e7d4', '206444', true),
  ticket('AB-34', '050548', '50 ct', 'DŽINSAI', 'f2e7d3', '355777', true),
  ticket('PR 1-49', '0012189', '50 ct', 'gradient', '233623', 'ffedb5', true),
]
export const newWallet = () => ({ marks: '0'.repeat(tickets.length), stub: -1, stamped: -10 })
export const punchDuration = 1.85
export const patterns = [
  [0, 2, 4, 7],
  [1, 3, 5, 6],
  [0, 4, 5, 8],
]
// Actual left-hand grab rail locations in each Blender saloon. Local metres.
export const machines = {
  skoda: [-3.57, 0.435, 3.513].map((z) => ({ x: -0.581, z })),
  ikarus: [-3.61, 0.437, 3.593].map((z) => ({ x: -0.548, z })),
} satisfies Record<Model, { x: number; z: number }[]>
export function nearestPunch(g: Game, p: Player) {
  if (
    !p.online ||
    !p.inside ||
    p.seat >= 0 ||
    p.down ||
    p.puzzle ||
    g.bus.driver === p.id ||
    g.phase !== 'play'
  )
    return -1
  return machines[g.bus.model].findIndex((m) => (p.x - m.x) ** 2 + (p.z - m.z) ** 2 <= 1.19 ** 2)
}
export function stamp(g: Game, p: Player, index: number) {
  const machine = nearestPunch(g, p)
  if (machine < 0 || !Number.isInteger(index) || p.marks[index] !== '0') return
  if (busy(g, p, machine)) return
  p.marks = p.marks.slice(0, index) + (machine + 1) + p.marks.slice(index + 1)
  p.stub = index
  p.stamped = g.time
}
// Enforce a single stroke per machine across all clients.
export function busy(g: Game, p: Player, machine: number) {
  return Object.values(g.players).some(
    (q) => g.time - q.stamped < punchDuration && (p === q || +q.marks[q.stub] === machine + 1),
  )
}
