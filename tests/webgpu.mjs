import assert from 'node:assert/strict'
import { launch, assertRenderer, adapterName, graphicsError } from './launch.mjs'

const browser = await launch()
const base = new URL(process.env.BASE || 'http://127.0.0.1:1615')
const errors = []
const shots = process.env.SHOTS
async function open(scenario, width, height, ua) {
  const page = await browser.newPage({ viewport: { width, height }, userAgent: ua })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (graphicsError(m) && !m.text().startsWith('Graphics device lost')) errors.push(m.text())
  })
  page.on('websocket', (socket) => {
    if (socket.url().endsWith('/room')) errors.push('Joined a room before startup')
  })
  await page.addInitScript((scenario) => {
    if (location.protocol === 'about:') return
    localStorage.settings = JSON.stringify({ lt: scenario === 'device', name: 'Rūta' })
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      if (kind.startsWith('webgl')) console.error('Unexpected graphics context ' + kind)
      return get.call(this, kind, ...args)
    }
    if (scenario === 'loss') {
      // Let the real WebGPU device and inspector run, then inject loss at the API boundary.
      Object.defineProperty(GPUDevice.prototype, 'lost', {
        get: () =>
          new Promise((resolve) => {
            window.lose = () => resolve({ reason: 'unknown', message: 'test loss' })
          }),
      })
      return
    }
    if (scenario === 'insecure') Object.defineProperty(window, 'isSecureContext', { value: false })
    // Keep the real clipboard untouched during the address copy check.
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
    const gpu = {
      async requestAdapter() {
        if (scenario === 'insecure') throw Error('Should never request an adapter')
        if (scenario === 'denied') throw Error('Blocked')
        if (scenario === 'device')
          return {
            features: new Set(),
            limits: { maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16 },
            requestDevice: async () => {
              throw Error('Device unavailable')
            },
          }
        return null
      },
    }
    Object.defineProperty(navigator, 'gpu', { value: scenario === 'unavailable' ? undefined : gpu })
  }, scenario)
  return page
}

try {
  for (const [scenario, width, height, ua] of [
    ['adapter', 1366, 768],
    ['unavailable', 390, 844, 'Android Chrome/150'],
    ['device', 1280, 720, 'Windows Firefox/150'],
    ['insecure', 640, 360],
    ['denied', 320, 568, 'Windows Chrome/150 Edg/150'],
  ]) {
    const page = await open(scenario, width, height, ua)
    const issue = scenario === 'denied' ? 'adapter' : scenario
    const requests = []
    page.on('request', (r) => requests.push(new URL(r.url()).pathname))
    await page.goto(new URL(scenario === 'device' ? '?inspect' : '?style=print', base).href)
    await page.waitForSelector('body[data-gpu-issue="' + issue + '"] #gpu-guide', { timeout: 6500 })
    const guide = page.locator('#gpu-guide')
    assert.equal(await guide.locator('li').count(), 3)
    assert.equal(await page.locator('canvas,body[data-ready],body[data-renderer]').count(), 0)
    assert.equal(await page.locator('html').getAttribute('lang'), scenario === 'device' ? 'lt' : 'en')
    if (scenario === 'device') assert.match(await guide.textContent(), /Firefox/)
    if (scenario === 'insecure') assert.match(await guide.textContent(), /HTTPS/)
    if (scenario === 'denied')
      assert.equal(await guide.locator('code').textContent(), 'edge://settings/system')
    await page.evaluate(() => document.fonts.ready)
    if (shots) await page.screenshot({ path: shots + '/' + scenario + '.jpg', quality: 93 })
    if (scenario === 'denied') {
      await guide.getByRole('button', { name: 'Copy' }).click()
      assert.equal(await page.evaluate(() => window.copied), 'edge://settings/system')
      await guide.locator('[lang=lt]').click()
      await guide.locator('.retry').click()
      await page.waitForSelector('html[lang=lt] body[data-gpu-issue=adapter] #gpu-guide')
    }
    for (const lang of ['lt', 'en']) {
      await guide.locator('[lang=' + lang + ']').click()
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.equal(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
      await guide.locator('.retry').scrollIntoViewIfNeeded()
      await guide.locator('.retry').click({ trial: true })
    }
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.settings).name), 'Rūta')
    assert.deepEqual(
      requests.filter((path) => /\.glb|baltupiai|three-(render|addons|core)|main-|scene-/.test(path)),
      [],
    )
    console.log(scenario, width, height, 'setup visible, game assets skipped')
    await page.close()
  }
  if (!process.env.GUIDE_ONLY) {
    const page = await open('loss', 960, 600)
    const url = new URL('?inspect&clean&webgl', base).href
    await page.goto(url)
    const ready = async () => {
      await page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 35000 })
      await assertRenderer(page)
      console.log(await adapterName(page))
    }
    await ready()
    await page.evaluate(() => window.lose())
    await page.waitForSelector('body[data-gpu-issue="lost"] #gpu-guide')
    assert.equal(page.url(), url)
    await page.locator('#gpu-guide .retry').click()
    await ready()
    assert.equal(page.url(), url)
    assert.equal(await page.locator('#gpu-guide').isVisible(), false)
    console.log('device loss and manual retry passed')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
