import { launch } from './launch.mjs'
import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'

const browser = await launch()
try {
  const model = process.env.IKARUS ? 'ikarus' : 'skoda'
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  let g
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('GL_INVALID_OPERATION'))
      errors.push(m.text().slice(-600))
  })
  page.on('websocket', (ws) => {
    if (ws.url().endsWith('/room'))
      ws.on('framereceived', ({ payload }) => {
        const data = JSON.parse(payload)
        if (data.state) g = data.state
      })
  })
  const player = () => Object.values(g?.players || {})[0]
  async function wait(fn, label) {
    for (let i = 0; i < 240; i++) {
      if (fn()) return
      if (errors.length) throw Error(errors.join('\n'))
      await delay(50)
    }
    throw Error('timeout ' + label)
  }
  const key = async (k) => {
    await page.keyboard.press(k)
    await delay(275)
  }
  const cmd = async (k) => page.locator('[data-cmd="' + k + '"]').click({ timeout: 8000 })
  const snap = async (name) => {
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + '/' + model + '-' + name + '.jpg',
        quality: 94,
      })
  }
  const ready = async () =>
    page.waitForSelector('body[data-vehicle="' + model + '"][data-ready]', {
      state: 'attached',
      timeout: 90000,
    })
  await page.addInitScript(
    (model) =>
      (localStorage.settings = JSON.stringify({ quality: 1, scale: 1, dynamic: false, model })),
    model,
  )
  await page.goto(process.env.BASE)
  await ready()
  await cmd('solo')
  await wait(() => g?.phase === 'play' && player()?.online, 'spawn')
  assert.equal(g.bus.model, model)
  await page.waitForSelector('#hud.play')
  await delay(700)
  await snap('walk')
  await key('Tab')
  await cmd('wallet')
  const slips = page.locator('.slips button')
  assert.equal(await slips.count(), 20)
  await cmd('ticket:15')
  await snap('outside')
  assert.equal(await page.locator('.validate').count(), 0)
  await key('z')
  await key('e')
  await key('e')
  await wait(() => player()?.inside, 'board')
  await delay(500)
  await snap('onboard')
  await key('z')
  await snap('wallet')
  for (let i = 0; i < 20; i++) {
    await cmd('ticket:' + i)
    const print = await page
      .locator('.proof canvas')
      .evaluate((c) => [c.width, c.height, c.toDataURL().length])
    assert.equal(print[0] > print[1], i >= 15)
    assert(print[2] > 5000)
  }
  await cmd('ticket:0')
  await cmd('punch')
  await wait(() => player().marks[0] === '1', 'validate')
  const start = player().stamped
  await wait(() => g.time - start > 0.55, 'paper in')
  await snap('punch')
  await wait(() => g.time - start > 0.91, 'lever pressed')
  await snap('pressed')
  await wait(() => g.time - start > 1.17, 'paper out')
  await snap('out')
  await wait(() => g.time - start > 2, 'release')
  await key('z')
  assert.equal(await page.locator('.validate').count(), 0)
  assert.equal(await page.locator('.slips .used').count(), 1)
  await snap('punched')
  await key('ArrowRight')
  await key('x')
  await wait(() => player().marks.startsWith('11'), 'keyboard punch')
  await delay(2100)
  await key('e')
  await wait(() => g.bus.driver === player().id, 'sit')
  for (const k of ['p', 'l', 'n', 'k', 'o']) await key(k)
  await wait(() => g.bus.open === 0, 'close')
  await page.keyboard.down('w')
  await wait(() => g.bus.s > 13, 'drive')
  await snap('wheel')
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await wait(() => Math.abs(g.bus.v) < 0.05, 'brake')
  await page.keyboard.up('Space')
  assert.deepEqual(errors, [])
  const id = player().id
  g = undefined
  await page.reload()
  await ready()
  await cmd('continue')
  await wait(() => player()?.online && player()?.id === id, 'resume')
  assert.equal(player().marks, '11' + '0'.repeat(18))
  await page.waitForSelector('#hud.play')
  await wait(() => player()?.inside && player().yaw > 1 && player().yaw < 1.5, 'front aisle view')
  for (const [index, z, name, mark] of [
    [15, 0, 'middle', '2'],
    [19, 3.18, 'rear', '3'],
  ]) {
    await page.keyboard.down('a')
    await wait(() => player().z > z, 'walk to ' + name)
    await page.keyboard.up('a')
    await key('z')
    await cmd('ticket:' + index)
    await cmd('punch')
    await wait(() => player().marks[index] === mark, name + ' validator')
    await wait(() => g.time - player().stamped > 0.75, 'press')
    await snap(name)
    await wait(() => g.time - player().stamped > 2, 'release')
  }
  await key('z')
  assert.equal(await page.locator('.slips .used').count(), 4)
  await snap('collection')
  assert.deepEqual(errors, [])
  console.log(
    model,
    '20 printed tickets, boarding, three validators, keyboard, driving, persistent marks and clean console passed',
  )
} finally {
  await browser.close()
}
