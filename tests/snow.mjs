import { launch, assertRenderer, graphicsError } from './launch.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const browser = await launch()
const out = process.env.SHOTS || '.tools/ruts'
mkdirSync(out, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  const surfaces = []
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (url.pathname.startsWith('/assets/ground/') && response.ok()) surfaces.push(url.pathname)
  })
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (graphicsError(m)) {
      errors.push(m.text())
      console.error(m.text().slice(-800))
    }
  })
  let resetKeys = [],
    b,
    firstFull = 0,
    updates = 0,
    resumeCells = 0,
    maxSink = 0
  page.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (!ws.url().endsWith('/room')) return
      const m = JSON.parse(payload)
      if (!m.state) return
      if (m.freshSnow) {
        firstFull++
        resumeCells = m.snow.length / 2
        resetKeys = m.snow.filter((_, k) => k % 2 === 0)
      } else if (m.snow?.length) updates++
      b = m.state.bus
      for (const w of b.dynamics.wheels) maxSink = Math.max(maxSink, w.sink)
    }),
  )
  const wait = async (test, label) => {
    for (let i = 0; i < 320; i++) {
      if (test()) return
      await page.waitForTimeout(70)
    }
    throw Error(label)
  }
  const key = async (k) => {
    await page.keyboard.press(k)
    await page.waitForTimeout(265)
  }
  const cmd = async (k) => page.locator('[data-cmd="' + k + '"]').click()
  const snap = async (name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
  const base = process.env.BASE ?? 'http://127.0.0.1:1615'
  await page.addInitScript(() => {
    localStorage.settings = JSON.stringify({ quality: 1, scale: 0.9, dynamic: false, nav: false })
    const stages = (window.stages = [])
    new MutationObserver(() => {
      const o = document.querySelector('#departure:not([hidden]) output')
      if (o && stages.at(-1) !== o.textContent) stages.push(o.textContent)
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['hidden'],
    })
  })
  // Hold a real asset until the loader has painted. This also tests slow disks.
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
  await page.goto(base + (process.env.CLASSIC ? '/?classic' : '/'), { waitUntil: 'domcontentloaded' })
  assert(await page.locator('#departure').isHidden())
  assert.deepEqual(surfaces, [])
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      () => {
        window.clicked = performance.now()
      },
      { once: true, capture: true },
    )
    new MutationObserver(() => {
      if (
        !window.firstFrame &&
        document.querySelector('#hud.play') &&
        !document.querySelector('#ui').inert
      )
        window.firstFrame = performance.now() - window.clicked
    }).observe(document, { subtree: true, attributes: true })
  })
  await cmd('solo')
  await page.waitForFunction(
    () => parseInt(document.querySelector('#departure output').textContent) > 12,
  )
  await page.evaluate(() => document.fonts.ready)
  await snap('loading')
  assert(await page.locator('#ui').evaluate((node) => node.inert))
  release()
  await page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 85000 })
  await assertRenderer(page)
  await page.waitForSelector('#hud.play', { timeout: 90000 })
  await page.waitForSelector('#departure', { state: 'hidden' })
  assert.deepEqual(
    surfaces.sort(),
    ['asphalt', 'footsteps', 'paving', 'snow', 'traffic'].map(
      (name) => '/assets/ground/' + name + '.webp',
    ),
  )
  const stages = await page.evaluate(() => window.stages)
  console.log(
    'New game to HUD (ms)',
    Math.round(await page.evaluate(() => window.firstFrame)),
    'stages',
    stages.join(' '),
  )
  assert(stages.includes('25%') && stages.includes('98%'))
  assert(!(await page.locator('#ui').evaluate((node) => node.inert)))
  for (const k of ['e', 'e', 'e', 'p', 'l', 'k', 'j', 'o']) await key(k)
  await wait(() => b?.driver && b.open === 0, 'cab')
  await key('v')
  await page.keyboard.down('w')
  await wait(() => (b.district ? b.s : -b.z) > 44, 'travel')
  await snap('driving')
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await wait(() => b.v === 0, 'stop')
  await page.keyboard.up('Space')
  await snap('tracks')
  console.log({ maxSink, updates, body: b.body })
  assert(maxSink > 0.015 && updates > 30)
  assert.equal(firstFull, 1)
  await key('Escape')
  await cmd('quit')
  await cmd('continue')
  await wait(() => firstFull >= 2, 'resume terrain')
  await page.waitForSelector('#hud.play', { timeout: 90000 })
  assert(resumeCells > 300)
  console.log('Restored', resumeCells, 'snow cells')
  await key('Escape')
  await cmd('restart')
  await cmd('again')
  await wait(() => firstFull >= 3, 'fresh terrain')
  // Two physics ticks can already have settled the tyres at spawn.
  // Every remaining node must lie inside one of the four fresh patches.
  const wheels = b.dynamics.wheels
  assert(resumeCells < 120)
  for (const key of resetKeys) {
    const dx = ((key % 65536) - 32768) / 8 - b.x
    const dz = ((Math.floor(key / 65536) % 65536) - 32768) / 8 - b.z
    const x = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)
    const z = dz * Math.cos(b.yaw) + dx * Math.sin(b.yaw)
    assert(
      wheels.some((_, i) => Math.hypot(x - (i % 2 ? 1.05 : -1.05), z - (i < 2 ? -3 : 2.42)) < 0.57),
    )
  }
  assert.deepEqual(errors, [])
  console.log('Startup, rutting, save, reconnect and reset passed')
} finally {
  await browser.close()
}
