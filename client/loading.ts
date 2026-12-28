import { tr } from './text.ts'

const panel = document.getElementById('departure')!
const stage = panel.querySelector('footer span')!
const count = panel.querySelector('output')!
const cancel = panel.querySelector('button')!
const ui = document.getElementById('ui')!
export function loading(progress: number, en: string, lt: string, abort?: () => void) {
  cancel.hidden = !abort
  cancel.onclick = abort ?? null
  cancel.textContent = tr('Cancel', 'Atšaukti')
  ui.inert = true
  panel.hidden = false
  panel.style.setProperty('--travel', progress + '%')
  stage.textContent = tr(en, lt)
  count.textContent = progress + '%'
}
export function ready() {
  panel.hidden = true
  cancel.onclick = null
  ui.inert = false
}
export const paint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
