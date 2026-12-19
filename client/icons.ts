import type { Item } from '../shared/game.ts'
import { term } from './text.ts'
// Flat pictures on a 32-unit grid. A dark outline keeps them legible over snow and over panels.
const art: Record<Item, string> = {
  cell: '<path fill="#8d969c" d="M13 3h6v4h-6z"/><rect x="9" y="6" width="14" height="23" rx="2" fill="#2f3a40"/><path fill="#e9a338" d="M9 10h14v6H9z"/><path fill="#ffe27a" d="m17 15-5 7h4l-1 5 5-7h-4z"/>',
  tea: '<path fill="none" stroke="#dfe8ec" stroke-width="2" stroke-linecap="round" d="M11 9c-2-2 2-3 0-6M17 9c-2-2 2-3 0-6"/><path fill="none" stroke="#c9543b" stroke-width="3" d="M22 15h3q3 0 3 4t-4 4h-3"/><path fill="#c9543b" d="M5 12h18v11q0 6-6 6h-6q-6 0-6-6z"/><ellipse cx="14" cy="13" rx="8" ry="2.2" fill="#6b3314"/>',
  med: '<path fill="none" stroke="#c8ccce" stroke-width="2.5" d="M11 9V5h10v4"/><rect x="3" y="9" width="26" height="19" rx="3" fill="#f2f1ea"/><path fill="#d8322b" d="M13.5 12h5v4h4v5h-4v4h-5v-4h-4v-5h4z"/>',
  food: '<path fill="#c98136" d="M3 17q0-9 13-9t13 9q0 3-2 4v5H5v-5q-2-1-2-4z"/><path fill="#f0c98b" d="M6 18q0-7 10-7t10 7q0 2-2 2v4H8v-4q-2 0-2-2z"/><path fill="none" stroke="#b87430" stroke-width="1.8" stroke-linecap="round" d="m11 14 2 4m3-5 2 4m3-3 1 3"/>',
  fuse: '<path fill="none" stroke="#c9ced1" stroke-width="2.5" d="M1 16h5m20 0h5"/><rect x="8" y="10" width="16" height="12" fill="#bfe3ee"/><path fill="none" stroke="#e8742c" stroke-width="2" d="M9 16q3-5 5 0t5 0 4 0"/><rect x="4" y="8" width="6" height="16" rx="1.5" fill="#d9a13b"/><rect x="22" y="8" width="6" height="16" rx="1.5" fill="#d9a13b"/>',
  coat: '<path fill="#356fa3" d="m11 5-8 6-1 15h6V16v13h16V16v10h6l-1-15-8-6q-5 4-10 0z"/><path fill="#e8dcc4" d="M10 4q6-3 12 0l1 4q-7 4-14 0z"/><path fill="none" stroke="#e9c15a" stroke-width="2" d="M16 11v18"/><path fill="none" stroke="#24507a" stroke-width="2" d="M10 22h4m4 0h4"/>',
  parts:
    '<path fill="#aab3b8" d="M14 2h5l1 4 3 1 3-2 3 4-2 3 1 3 3 1v5l-4 1-1 3 2 3-4 3-3-2-3 1-1 3h-4l-1-4-3-1-3 2-4-4 2-3-1-3-3-1v-5l4-1 1-3-2-3 4-3 3 2 3-1z"/><circle cx="16" cy="17" r="5.2" fill="#2a3237"/><circle cx="16" cy="17" r="2" fill="#e9a338"/>',
  tools:
    '<path fill="none" stroke="#d5d9db" stroke-width="2.6" d="M11 12V7h10v5"/><path fill="#c5392c" d="M3 12h26v6H3z"/><path fill="#9c2a21" d="M3 19h26v9H3z"/><rect x="13" y="16" width="6" height="6" rx="1" fill="#f0c04f"/>',
  key: '<circle cx="9.5" cy="16" r="5.5" fill="none" stroke="#efc14e" stroke-width="4"/><path fill="none" stroke="#efc14e" stroke-width="4" d="M15 16h15"/><path fill="none" stroke="#efc14e" stroke-width="3.6" d="M22 16v7m6-7v6"/>',
  radio:
    '<path stroke="#c9ced1" stroke-width="2.4" stroke-linecap="round" d="M11 10V2"/><rect x="8" y="8" width="16" height="22" rx="2.5" fill="#3c5a45"/><rect x="11" y="11" width="10" height="5" fill="#b9e08b"/><path stroke="#14211a" stroke-width="1.8" d="M11 20h10m-10 3h10m-10 3h10"/><circle cx="20" cy="7" r="2" fill="#e8742c"/>',
}
export const icon = (k: Item) =>
  '<svg class="icon" viewBox="0 0 32 32" role="img" aria-label="' + term(k) + '">' + art[k] + '</svg>'
export const named = (k: Item, note = '') =>
  '<span class="item">' + icon(k) + term(k) + note + '</span>'
