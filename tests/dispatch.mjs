import { launch, assertRenderer, graphicsError } from './launch.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const browser = await launch()
const out = process.env.SHOTS || '.tools/dispatch'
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
  let state,
    room,
    sockets = 0
  page.on('websocket', (ws) => {
    if (!ws.url().endsWith('/room')) return
    sockets++
    ws.on('framereceived', ({ payload }) => {
      const message = JSON.parse(payload)
      if (message.welcome) room = message.code
      state = message.state ?? state
    })
  })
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
    if (state) {
      const { power, lights, open, v, s, poles, fault, trip, damaged } = state.bus
      console.error({ phase: state.phase, power, lights, open, v, s, poles, fault, trip, damaged })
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
    await page.waitForSelector('#hud.play', { timeout: 100000 })
    await assertRenderer(page)
    await wait(() => state?.phase === 'play', 'shift did not start')
    assert(state.bus.district)
    assert(room)
  }

  const requests = []
  page.on('request', (req) => requests.push(new URL(req.url()).pathname))
  await page.addInitScript(() => {
    if (!localStorage.settings) localStorage.settings = JSON.stringify({ lt: true, perf: true })
    if (navigator.gpu) {
      const request = navigator.gpu.requestAdapter.bind(navigator.gpu)
      navigator.gpu.requestAdapter = (opts) => {
        window.probed = true
        return request(opts)
      }
    }
  })
  await page.goto(base)
  await ready()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert(await page.locator('#departure').isHidden())
  assert.equal(await page.locator('.screen-print, [data-cmd^="edition"], [data-cmd="lt"]').count(), 0)
  await snap('title')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('phone')
  await cmd('settings')
  await snap('phone-settings')
  await key('Escape')
  await page.setViewportSize({ width: 1280, height: 720 })
  await cmd('vehicle:ikarus')
  await cmd('create')
  await snap('crew')
  assert.match(await page.locator('form').innerText(), /Ikarus/)
  await cmd('back')
  await cmd('vehicle:skoda')
  await cmd('join')
  await cmd('back')
  await cmd('credits')
  await cmd('back')
  await cmd('settings')
  await snap('settings')
  assert.equal(
    await page.locator('[lang=lt], [data-key=perf], [data-key=lt], [data-cmd=lt]').count(),
    0,
  )
  await page.locator('select').selectOption(String(quality))
  await page.locator('[data-key="volume"]').fill('0.4')
  await cmd('back')
  assert.equal(
    await page.locator('canvas, [lang=lt], [data-key=perf], [data-cmd^="edition"]').count(),
    0,
  )
  assert.equal(await page.evaluate(() => !!window.probed), false)
  assert.equal(sockets, 0)
  const settings = await page.evaluate(() => JSON.parse(localStorage.settings))
  assert.equal(settings.volume, 0.4)
  assert.equal(settings.quality, quality)
  assert(!('lt' in settings || 'perf' in settings))
  console.log('Before starting', requests)
  assert(
    !requests.some((r) =>
      /baltupiai|\.glb|\.mp3|\.wav|three-|main-|scene-|renderer-|play-|text-/.test(r),
    ),
  )
  assert(!room)
  if (process.env.MENU_ONLY) process.exitCode = 0
  else {
    const loading = page.waitForSelector('#departure:not([hidden])')
    const shift = start('solo')
    await loading
    await snap('loading')
    await shift
    const code = room
    assert(Math.abs(state.bus.x + 92.5) < 2 && Math.abs(state.bus.z - 398) < 2)
    await snap('street')
    await key('m')
    await snap('map')
    await key('Escape')
    await key('Tab')
    await snap('kit')
    await key('Escape')
    await key('Escape')
    await snap('pause')
    await key('Escape')
    // A cold WebGPU cab can take longer than the interval between key
    // presses. Confirm each interaction before using the driver controls.
    await key('e')
    await wait(() => state.picked, 'dispatch kit')
    await key('e')
    await wait(() => Object.values(state.players).some((p) => p.inside), 'boarding')
    await key('e')
    await wait(() => state.bus.driver, 'driver')
    await page.waitForSelector('#hud.driving')
    await key('p')
    await wait(() => state.bus.power, 'switch on traction')
    for (const k of ['l', 'k', 'j', 'o']) await key(k)
    await wait(() => state.bus.driver && state.bus.open === 0 && state.bus.lights, 'cab controls')
    await snap('cab')
    await page.keyboard.down('w')
    await wait(() => state.bus.s > 16, 'driving')
    await key('v')
    await snap('drive')
    await page.keyboard.up('w')
    await leave()

    await start('continue')
    assert.equal(room, code)
    assert(state.picked)
    await snap('resumed')
    console.log('Cold title, settings, route, HUD, driving and resume passed')
  }
} finally {
  await browser.close()
}
