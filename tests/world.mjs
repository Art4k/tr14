import { graphicsError, launch } from './launch.mjs'
import { line, site } from '../shared/route.ts'
import assert from 'node:assert/strict'

// Fixed metric viewpoints in the game's existing world inspector. Include
// interiors and the river so a shader error off the depot path fails the run.
function stop(i, dx, dy, dz, tx, ty, tz, fov) {
  const { x, z } = site(i)
  return [x + dx, dy, z + dz, x + tx, ty, z + tz, fov]
}
const shots = {
  incline: [line(43), 1.6, -43, line(72), 1.7, -72, 54],
  descent: [line(601), 1.65, -601, line(637), 2.1, -637, 56],
  fork: [line(670) - 2, 8, -664, line(676) - 1.8, 0, -676, 68],
  merge: [line(1252) - 2, 7.5, -1259, line(1244) - 1.8, 0, -1244, 68],
  courtyard: [line(57) + 4.8, 1.66, -53, line(59) + 5.3, 0.1, -59, 71],
  press: [line(96) + 31, 1.66, -98, line(96) + 36, 1.63, -93, 65],
  cinema: [line(576) - 38, 1.65, -580, line(576) - 42, 2.04, -574, 58],
  market: [line(896) + 37, 1.55, -899, line(896) + 41, 1.95, -894, 62],
  bakery: [line(1376) + 35, 1.64, -1381, line(1376) + 38, 1.97, -1374, 53],
  garden: [line(1696) - 37, 1.68, -1699, line(1696) - 43, 2.07, -1694, 56],
  books: [line(2016) + 36.2, 1.68, -2020, line(2016) + 39, 2, -2014, 61],
  street: [line(96) + 6, 1.68, -96, line(96) + 38, 1.57, -96, 53],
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
    if (graphicsError(m)) errors.push(m.text())
  })
  await p.addInitScript(
    () => (localStorage.settings = JSON.stringify({ quality: 2, scale: 1, dynamic: false })),
  )
  for (const [i, name] of names.entries()) {
    assert(Object.hasOwn(shots, name), name)
    const camera = shots[name].join(',')
    if (i === 0) {
      await p.goto((process.env.BASE || 'http://127.0.0.1:1615') + '/?world=' + camera)
      await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 60000 })
    } else await p.evaluate((key) => (location.hash = key), camera)
    await p.waitForFunction((key) => document.body.dataset.camera === key, camera)
    const sections = Number(await p.getAttribute('body', 'data-sections'))
    // At most five 64 m sections each way plus the current one on each alignment.
    assert(sections > 0 && sections <= 22, 'retained scenery at ' + name)
    await p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    assert.deepEqual(errors, [])
    await p.screenshot({
      path: (process.env.SHOTS ?? 'screenshots') + '/' + name + '.jpg',
      quality: 94,
    })
    console.log(name, 'rendered, retained sections', sections)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
