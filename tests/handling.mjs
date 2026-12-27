import { launch } from './launch.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const browser = await launch()
const out = process.env.SHOTS || '.tools/handling'
mkdirSync(out, { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  let bus
  p.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (ws.url().endsWith('/room')) bus = JSON.parse(payload).state?.bus ?? bus
    }),
  )
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost/i.test(m.text())) errors.push(m.text())
  })
  await p.addInitScript(() => {
    localStorage.settings = JSON.stringify({ quality: 1, scale: 0.82, dynamic: false })
  })
  await p.goto(process.env.BASE || 'http://127.0.0.1:1615')
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 85000 })
  const cmd = (k) => p.locator('[data-cmd="' + k + '"]').click()
  const key = async (k) => {
    await p.keyboard.press(k)
    await p.waitForTimeout(300)
  }
  const wait = async (check, label) => {
    for (let i = 0; i < 240; i++) {
      if (check()) return
      await p.waitForTimeout(70)
    }
    throw Error(label)
  }
  const snap = (name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
  await cmd('solo')
  await p.waitForSelector('#hud.play')
  for (const k of ['e', 'e', 'e', 'p', 'l', 'k', 'j', 'o']) await key(k)
  await wait(() => bus?.driver && bus.open === 0, 'not in cab')
  assert(bus.abs && bus.tcs)
  await key('Escape')
  await cmd('settings')
  for (const k of ['assist', 'abs', 'tcs']) await p.locator('[data-key="' + k + '"]').uncheck()
  await wait(() => !bus.abs && !bus.tcs && !bus.assist, 'driver preferences')
  await snap('handling-settings')
  await key('Escape')
  await key('Escape')
  await key('F3')
  await p.waitForSelector('#tyres:visible')
  await p.keyboard.down('w')
  await wait(() => bus.v > 6, 'accelerate')
  await p.keyboard.down('a')
  await p.waitForTimeout(320)
  await p.keyboard.up('a')
  await snap('handling-cab')
  const panel = p.locator('#tyres')
  assert.equal(await panel.locator('.corner').count(), 4)
  assert.match(await panel.innerText(), /ABS OFF/)
  assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), 'clipped telemetry')
  assert.doesNotMatch(await panel.innerText(), /NaN|Infinity|undefined/)
  await p.keyboard.up('w')
  const speed = bus.v
  await p.keyboard.down('u')
  await wait(() => bus.v < speed - 0.8 && bus.dynamics.wheels[2].pressure > 0, 'electric retarder')
  assert.equal(bus.dynamics.wheels[0].pressure, 0)
  await p.keyboard.up('u')
  await p.keyboard.down('Space')
  await wait(() => bus.v === 0 && bus.dynamics.side === 0, 'full stop')
  await p.keyboard.up('Space')
  assert.equal(bus.body, 100)
  await key('F3')
  await p.waitForSelector('#tyres', { state: 'hidden' })
  await key('Escape')
  await cmd('settings')
  for (const k of ['assist', 'abs', 'tcs']) await p.locator('[data-key="' + k + '"]').check()
  await wait(() => bus.abs && bus.tcs && bus.assist, 'driver preferences restored')
  assert.deepEqual(errors, [])
  console.log('Driver controls, live tyre HUD, rear retarder, braking and aid toggles passed')
} finally {
  await browser.close()
}
