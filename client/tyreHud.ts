import type { VehicleTelemetry } from './telemetry.ts'
import { tr } from './text.ts'

const deg = 180 / Math.PI
const flag = (name: string, on: boolean, active: boolean) =>
  name + ' ' + (active ? tr('ACTIVE', 'VEIKIA') : on ? tr('ON', 'ĮJ.') : tr('OFF', 'IŠJ.'))

// Build once. Only text nodes and the two bar lengths change during play.
export function tyreHud() {
  const panel = document.createElement('section')
  panel.id = 'tyres'
  panel.hidden = true
  panel.innerHTML =
    '<header></header><div class="columns"><span></span><span></span><span></span><span>kN</span><span>RPM</span><span></span><span>°</span><span></span></div>' +
    '<div class="corner"><b></b><span></span><div><i><em></em></i><i><em></em></i></div><span></span><span></span><span></span><span></span><span></span></div>'.repeat(
      4,
    ) +
    '<footer></footer>'
  document.getElementById('hud')!.append(panel)
  const rows = Array.from(panel.querySelectorAll('.corner'), (row) => ({
    label: row.querySelector('b')!,
    values: row.querySelectorAll('span'),
    bars: row.querySelectorAll('em'),
  }))
  const title = panel.querySelector('header')!,
    legend = panel.querySelectorAll('.columns span'),
    status = panel.querySelector('footer')!
  return (t?: VehicleTelemetry) => {
    panel.hidden = !t
    if (!t) return
    const names = {
      ice: tr('Ice', 'Ledas'),
      snow: tr('Snow', 'Sniegas'),
      slush: tr('Slush', 'Šlapdriba'),
      cleared: tr('Clear', 'Nuvalyta'),
    }
    title.textContent =
      t.speedKmh.toFixed(1) +
      ' km/h  ·  ' +
      tr('Yaw ', 'Posūkis ') +
      (t.yawRate * deg).toFixed(1) +
      '°/s  ·  ' +
      t.massKg +
      ' kg (+' +
      t.payloadKg +
      ')'
    legend[1].textContent = tr('Road', 'Kelias')
    legend[2].textContent = tr('Grip/slip', 'Suk./slyd.')
    legend[5].textContent = tr('Slip', 'Slyd.')
    legend[7].textContent = tr('Sink cm', 'Gyl. cm')
    t.wheels.forEach((w, i) => {
      const row = rows[i]
      row.label.textContent = w.wheel
      row.label.classList.toggle('pulse', w.absActive)
      row.values[0].textContent = names[w.surface]
      row.bars[0].style.transform = 'scaleX(' + w.gripUsed + ')'
      row.bars[1].style.transform = 'scaleX(' + Math.min(1, Math.abs(w.slipRatio)) + ')'
      row.values[1].textContent = (w.verticalLoad / 1000).toFixed(1)
      row.values[2].textContent = String(Math.round(w.rpm))
      row.values[3].textContent = Math.round(100 * w.slipRatio) + '%'
      row.values[4].textContent = (deg * w.slipAngle).toFixed(1)
      row.values[5].textContent = (100 * w.sinkage).toFixed(1)
    })
    status.textContent =
      flag('ABS', t.absEnabled, t.absActive) +
      '    ' +
      flag('TCS', t.tcsEnabled, t.tcsActive) +
      '    ' +
      tr('Snow drag ', 'Sniegas ') +
      (t.wheels.reduce((f, w) => f + w.snowDrag, 0) / 1000).toFixed(1) +
      ' kN  ·  ' +
      tr('Air ', 'Oras ') +
      t.airBar.toFixed(1) +
      ' bar'
  }
}
