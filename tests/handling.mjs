import { launch, assertRenderer, graphicsError } from './launch.mjs'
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
    if (graphicsError(m)) errors.push(m.text())
  })
  await p.addInitScript(
    (quality) => {
      localStorage.settings = JSON.stringify({
        quality,
        scale: quality === 3 ? 1.22 : 0.82,
        dynamic: false,
      })
    },
    Number(process.env.QUALITY ?? 1),
  )
  const url = new URL(process.env.BASE || 'http://127.0.0.1:1615')
  if (process.env.ULTRA) url.searchParams.set('ultra', '')
  await p.goto(url.href)
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 85000 })
  await assertRenderer(p)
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
  await wait(
    () => bus.payload.kg > 0 && bus.wipePhase > 0 && bus.glassHeat > 0 && bus.lights,
    'seat and glass',
  )
  await snap('dipped')
  await key('y')
  await wait(() => bus.highBeam, 'high beam')
  await p
    .locator('#bottom')
    .getByText(/Y HIGH/)
    .first()
    .waitFor()
  await snap('main-beam')
  await key('k')
  await wait(() => !bus.wipers && bus.wipePhase === 0, 'wiper park')
  await key('k')
  await key('y')
  await wait(() => bus.lights && !bus.highBeam, 'back to dipped')
  await key('Escape')
  await cmd('settings')
  if (process.env.ULTRA) {
    assert.equal(await p.locator('[data-key="quality"]').inputValue(), '3')
    assert.equal(await p.locator('[data-key="scale"]').inputValue(), '1.22')
    assert.equal(await p.locator('[data-key="dynamic"]').isChecked(), false)
  }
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
  assert.match(await panel.innerText(), /Air [0-9.]+ bar/)
  assert.match(await panel.innerText(), /kg \(\+\d+\)/)
  assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), 'clipped telemetry')
  assert.doesNotMatch(await panel.innerText(), /NaN|Infinity|undefined/)
  await p.keyboard.up('w')
  const speed = bus.v
  await p.keyboard.down('u')
  await wait(() => bus.v < speed - 0.8 && bus.dynamics.wheels[2].pressure > 0, 'electric retarder')
  assert.equal(bus.dynamics.wheels[0].pressure, 0)
  assert(bus.brakeLights)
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
  console.log(
    'Beam switch, wiper park, live mass and tyre HUD, rear retarder, brake lights and aid toggles passed',
  )
} finally {
  await browser.close()
}
