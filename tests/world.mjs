import { launch } from './launch.mjs'
import { line, site } from '../shared/route.ts'
import assert from 'node:assert/strict'

// Fixed metric viewpoints in the game's existing world inspector. Include
// interiors and the river so a shader error off the depot path fails the run.
function stop(i, dx, dy, dz, tx, ty, tz, fov) {
  const { x, z } = site(i)
  return [x + dx, dy, z + dz, x + tx, ty, z + tz, fov]
}
const shots = {
  workshop: [-7, 1.6, 4, 0, 3.8, 14, 52],
  antakalnis: [0, 1.7, -10, 2, 3.45, -43, 61],
  zirmunai: stop(1, -11, 1.63, 12, -4, 1.78, 4, 51),
  kalvariju: [line(876), 1.75, -876, line(894), 3, -894, 58],
  vaistine: stop(2, -10, 1.73, 3, -2, 1.85, 1.6, 55),
  pharmacy: stop(2, -2.95, 1.66, 0, 0.4, 1.43, 0.04, 74),
  snipiskes: stop(3, -9.6, 1.9, 4, -2, 1.87, 0, 61),
  neris: [line(1834) + 22, 4.2, -1834, line(1837), 1, -1848, 59],
  tiltas: [line(1828), 1.9, -1828, line(1850) - 2, 2.56, -1850, 58],
  sauletekis: [line(2227), 1.9, -2227, line(2240) + 10, 2, -2239, 64],
}
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(shots)
const browser = await launch()
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost/i.test(m.text())) errors.push(m.text())
  })
  await p.addInitScript(
    () => (localStorage.settings = JSON.stringify({ quality: 2, scale: 1, dynamic: false })),
  )
  for (const name of names) {
    assert(Object.hasOwn(shots, name), name)
    const url = (process.env.BASE || 'http://127.0.0.1:1615') + '/?world=' + shots[name].join(',')
    await p.goto(url)
    await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 60000 })
    await p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    assert.deepEqual(errors, [])
    await p.screenshot({ path: 'screenshots/' + name + '.jpg', quality: 94 })
    console.log(name, 'rendered')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
