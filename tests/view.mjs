import { launch } from './launch.mjs'
import assert from 'node:assert/strict'
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('GL_INVALID_OPERATION')) errors.push(m.text())
  })
  await p.addInitScript(
    () => (localStorage.settings = JSON.stringify({ quality: 2, scale: 1, dynamic: false })),
  )
  await p.goto(process.env.BASE || 'http://127.0.0.1:1615')
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 45000 })
  await p.waitForTimeout(1400)
  await p.screenshot({ path: 'screenshots/menu.jpg', quality: 94 })
  if (process.env.DEPOT) {
    // Keep the high-quality solo views separate from the co-op test's
    // low-resolution, two-client captures.
    await p.locator('[data-cmd=solo]').click()
    await p.waitForSelector('#hud.play')
    await p.waitForTimeout(800)
    await p.screenshot({ path: 'screenshots/apron.jpg', quality: 94 })
    for (const key of ['e', 'e', 'e', 'p', 'l', 'o']) {
      await p.keyboard.press(key)
      await p.waitForTimeout(300)
    }
    await p.waitForSelector('#hud.driving')
    await p.waitForTimeout(750)
    await p.screenshot({ path: 'screenshots/driver.jpg', quality: 94 })
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
