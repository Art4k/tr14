import { launch, assertRenderer, graphicsError } from './launch.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const browser = await launch()
const out = process.env.SHOTS || '.tools/styles'
const quality = Number(process.env.QUALITY ?? 1)
const base = process.env.BASE ?? 'http://127.0.0.1:1615'
mkdirSync(out, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (graphicsError(m)) {
      errors.push(m.text())
      console.error(m.text().slice(-1100))
    }
  })
  let state, room
  page.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (!ws.url().endsWith('/room')) return
      const message = JSON.parse(payload)
      if (message.welcome) room = message.code
      state = message.state ?? state
    }),
  )
  const ready = () => page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 90000 })
  const cmd = async (k) => page.locator('[data-cmd="' + k + '"]').click({ timeout: 30000 })
  const snap = async (name) => {
    await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
    })
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
    console.log(name)
    assert.deepEqual(errors, [])
  }
  const wait = async (condition, label) => {
    for (let i = 0; i < 200; i++) {
      if (condition()) return
      await page.waitForTimeout(70)
    }
    throw Error(label)
  }
  const key = async (k) => {
    await page.keyboard.press(k)
    await page.waitForTimeout(280)
  }
  const leave = async () => {
    await key('Escape')
    await cmd('quit')
    await page.waitForSelector('[data-cmd="solo"]')
  }
  const start = async (mode) => {
    state = null
    room = null
    await cmd(mode)
    await page.waitForSelector('#hud.play')
    await wait(() => state?.phase === 'play', 'shift did not start')
    assert(state.bus.district)
    assert(room)
  }
  await page.addInitScript(
    ({ quality, scale }) => {
      localStorage.settings = JSON.stringify({ quality, scale, dynamic: false })
    },
    { quality, scale: [0.56, 0.75, 1, 1.22][quality] },
  )
  await page.goto(base)
  await ready()
  await assertRenderer(page)
  const rooms = {}
  for (const edition of ['winter', 'print']) {
    if (edition === 'print') {
      await cmd('edition:print')
      assert.equal(new URL(page.url()).searchParams.get('style'), 'print')
      assert(await page.locator('[data-cmd="continue"]').isDisabled())
    }
    await snap(edition + '-menu')
    await start('solo')
    rooms[edition] = room
    await snap(edition + '-street')
    // A cold WebGPU cab can take longer than the interval between key
    // presses. Confirm each interaction before using the driver controls.
    await key('e')
    await wait(() => state.picked, 'dispatch kit')
    await key('e')
    await wait(() => Object.values(state.players).some((p) => p.inside), 'boarding')
    await key('e')
    await wait(() => state.bus.driver, 'driver')
    for (const k of ['p', 'l', 'k', 'j', 'o']) await key(k)
    await wait(() => state.bus.driver && state.bus.open === 0 && state.bus.lights, 'cab controls')
    await snap(edition + '-cab')
    await page.keyboard.down('w')
    await wait(() => state.bus.s > 16, 'driving')
    await key('v')
    await snap(edition + '-drive')
    await page.keyboard.up('w')
    await leave()
  }
  assert.notEqual(rooms.print, rooms.winter)
  assert(
    await page.evaluate(
      () =>
        localStorage.career &&
        localStorage['print.career'] &&
        localStorage.career !== localStorage['print.career'] &&
        localStorage.lastRoom !== localStorage['print.lastRoom'] &&
        sessionStorage.rejoin === localStorage.lastRoom &&
        sessionStorage['print.rejoin'] === localStorage['print.lastRoom'],
    ),
  )
  await page.reload()
  await ready()
  await assertRenderer(page)
  assert(await page.locator('body.screen-print').count())
  await start('continue')
  assert.equal(room, rooms.print)
  assert(state.bus.s > 15)
  await leave()
  await cmd('edition:winter')
  assert(!new URL(page.url()).searchParams.has('style'))
  await start('continue')
  assert.equal(room, rooms.winter)
  assert(state.bus.s > 15)
  await leave()
  await page.setViewportSize({ width: 390, height: 844 })
  await cmd('lt')
  await cmd('edition:print')
  await snap('print-mobile')
  const [language, styles, vehicles, footer] = await Promise.all(
    ['.lang', '.edition', '.fleet-picker', '.footer'].map((selector) =>
      page.locator(selector).boundingBox(),
    ),
  )
  assert(language.y + language.height <= styles.y, 'style selector overlaps language buttons')
  assert(vehicles.y + vehicles.height <= footer.y, 'vehicle selector overlaps footer')
  assert.equal(await page.locator('[data-cmd="edition:print"]').innerText(), 'Šilkografija')
  assert.deepEqual(errors, [])
  console.log('Both editions drove and resumed independently')
} finally {
  await browser.close()
}
