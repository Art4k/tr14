import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { launch, assertRenderer, graphicsError } from './launch.mjs'

// Looking along Didlaukio g. from behind the Ikarus. The upper floors of
// number 19 used to turn into a uniformly bright rectangle during a gust.
const base = process.env.BASE || 'http://127.0.0.1:1615'
const out = process.env.SHOTS || '.tools/skyline'
mkdirSync(out, { recursive: true })
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (graphicsError(m)) errors.push(m.text())
  })
  await page.addInitScript(
    (quality) => {
      localStorage.settings = JSON.stringify({ quality, model: 'ikarus', scale: 1, dynamic: false })
    },
    Number(process.env.QUALITY ?? 1),
  )
  let clear
  for (const [name, gust] of [
    ['snow', 0.16],
    ['whiteout', 1],
  ]) {
    const camera = '128.3,434.7,-59,4,0,90,119.9,425.8,-59.5,' + gust
    if (!clear) {
      const url = new URL(base)
      url.searchParams.set('balt', camera)
      if (process.env.WEBGL) url.searchParams.set('webgl', '')
      await page.goto(url.href)
    } else await page.evaluate((pose) => (location.hash = pose), camera)
    await page.waitForFunction(
      (pose) => document.body.dataset.ready && document.body.dataset.camera === pose,
      camera,
      { timeout: 85000 },
    )
    if (!clear) await assertRenderer(page)
    const shot = await page.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
    const sample = await page.evaluate(async (jpg) => {
      const img = new Image()
      img.src = 'data:image/jpeg;base64,' + jpg
      await img.decode()
      const canvas = new OffscreenCanvas(img.width, img.height)
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      // Medians ignore passing flakes. Compare sky and wall at the same
      // elevation, plus the lit windows and the much lower street haze.
      function luma(x, y, quantile = 0.5) {
        const { data } = ctx.getImageData(x, y, 48, 38)
        const values = []
        for (let i = 0; i < data.length; i += 4)
          values.push(Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]))
        return values.sort((a, b) => a - b)[Math.floor(values.length * quantile)]
      }
      return {
        sky: luma(504, 123),
        wall: luma(574, 123),
        lit: luma(656, 154, 0.95),
        road: luma(407, 265),
      }
    }, shot.toString('base64'))
    console.log(name, sample)
    assert.deepEqual(errors, [])
    assert(sample.wall < sample.sky + 15, 'distant block brighter than the sky')
    if (!clear) {
      assert(sample.lit > sample.wall + 15, 'missing lit windows')
      clear = sample
    } else assert(sample.road > clear.road + 32, 'missing street-level whiteout')
  }
} finally {
  await browser.close()
}
