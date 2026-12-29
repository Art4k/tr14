import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { assertRenderer, graphicsError, launch } from './launch.mjs'

// A real room with an independent host. Hold back the vehicle on reload to
// verify that reclaiming a seat no longer depends on the renderer warming up.
const base = new URL(process.env.BASE ?? 'http://127.0.0.1:1615')
const host = new WebSocket(new URL('/room', base).href.replace(/^http/, 'ws'))
const send = (type, options = {}) => host.send(JSON.stringify({ type, ...options }))
let code, state
host.on('message', (raw) => {
  const message = JSON.parse(raw.toString())
  if (message.welcome) code = message.code
  if (message.state) state = message.state
})
async function wait(condition, label) {
  for (let i = 0; i < 200; i++) {
    if (condition()) return
    await delay(50)
  }
  throw Error('Timed out waiting for ' + label)
}
const errors = []
let browser
try {
  await once(host, 'open')
  send('create', { name: 'Rūta', district: true, model: 'skoda' })
  await wait(() => code, 'room')
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (graphicsError(m)) errors.push(m.text())
  })
  await page.addInitScript(() => {
    if (location.protocol === 'about:') return
    localStorage.settings = JSON.stringify({ quality: 0, scale: 0.56, dynamic: false })
  })
  const cmd = (k) => page.locator('[data-cmd="' + k + '"]').click()
  const ready = async () => {
    await page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 85000 })
  }
  await page.goto(base.href)
  await ready()
  await cmd('join')
  await page.fill('#name', 'Matas')
  await page.fill('#code', code)
  await cmd('connect')
  await page.waitForSelector('#ui:not([inert]) .lobby', { timeout: 90000 })
  await assertRenderer(page)
  await cmd('ready')
  send('ready')
  await wait(
    () => Object.keys(state.players).length === 2 && Object.values(state.players).every((p) => p.ready),
    'crew',
  )
  send('start')
  await page.waitForSelector('#hud.play', { timeout: 60000 })
  const guest = Object.values(state.players).find((p) => p.name === 'Matas')
  const id = guest.id
  // The second spawn faces the dispatch kit beside the front door.
  await page.keyboard.down('w')
  await wait(
    () => Math.hypot(state.players[id].x - guest.x, state.players[id].z - guest.z) > 2.4,
    'walk to the bus',
  )
  await page.keyboard.up('w')
  await page.keyboard.press('e')
  await wait(() => state.picked, 'collect the dispatch kit')
  await page.keyboard.press('e')
  await wait(() => state.players[id].inside, 'boarding')
  const pack = [...state.players[id].inv]
  await page.goto('about:blank')
  await wait(() => !state.players[id].online, 'disconnect')
  let release
  const pause = new Promise((resolve) => {
    release = resolve
  })
  await page.route(
    '**/1615.glb',
    async (route) => {
      await pause
      await route.continue()
    },
    { times: 1 },
  )
  try {
    await page.goto(base.href)
    await ready()
    await cmd('continue')
    await wait(() => state.players[id].online, 'rejoin before the vehicle loads')
    assert(state.players[id].inside)
    assert.deepEqual(state.players[id].inv, pack)
    assert(await page.locator('#departure').isVisible())
  } finally {
    release()
  }
  await page.waitForSelector('#hud.play', { timeout: 85000 })
  await page.waitForSelector('#departure', { state: 'hidden' })
  await assertRenderer(page)
  assert.deepEqual(errors, [])
  console.log(
    'Rejoined the same room and recovered position and inventory before vehicle loading finished',
  )
} finally {
  host.close()
  await browser?.close()
}
