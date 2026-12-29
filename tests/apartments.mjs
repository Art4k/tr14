import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { assertRenderer, graphicsError, launch } from './launch.mjs'

// Check final pixels, including the shader's address lookup, rather than
// relying on the CPU schedule or on light counts reported by the scene.
const classic = !!process.env.CLASSIC
const out = process.env.SHOTS || '.tools/apartments'
mkdirSync(out, { recursive: true })
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (graphicsError(m)) errors.push(m.text())
  })
  await page.addInitScript(() => {
    localStorage.settings = JSON.stringify({ quality: 3, model: 'ikarus', scale: 1, dynamic: false })
  })
  const url = new URL(process.env.BASE || 'http://127.0.0.1:1615')
  if (classic) {
    url.searchParams.set('classic', '')
    url.searchParams.set('world', '-3,9,-128,-27,16,-136,71')
  } else url.searchParams.set('balt', '74,391,-48,5,9,84')
  url.searchParams.set('lightTime', '0')
  await page.goto(url.href)
  await page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 120000 })
  await assertRenderer(page)
  const frames = []
  for (const [label, t] of [
    ['start', 0],
    ['later', 120],
    ['restored', 0],
  ]) {
    await page.evaluate(async (seconds) => {
      const url = new URL(location.href)
      url.searchParams.set('lightTime', seconds)
      history.replaceState(history.state, '', url)
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
    }, t)
    assert.deepEqual(errors, [])
    const shot = await page.screenshot({
      path: out + '/' + label + '.jpg',
      quality: 96,
      timeout: 30000,
    })
    frames.push(shot.toString('base64'))
  }
  const result = await page.evaluate(async (frames) => {
    const canvas = new OffscreenCanvas(1152, 648)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const framesRGB = []
    for (const frame of frames) {
      const img = new Image()
      img.src = 'data:image/jpeg;base64,' + frame
      await img.decode()
      ctx.drawImage(img, 0, 0)
      framesRGB.push(ctx.getImageData(0, 0, 1152, 648).data)
    }
    // A window changes a whole patch. Ignore small moving flakes, noise
    // and slight shifts of camera history by averaging 8 by 8 px regions.
    const counts = { on: 0, off: 0, stable: 0, restored: 0 }
    for (let y = 0; y < 408; y += 8)
      for (let x = 0; x < 1152; x += 8) {
        const [a, b, c] = framesRGB.map((data) => {
          let v = 0
          for (let j = 0; j < 8; j++)
            for (let i = 0; i < 8; i++) {
              const k = 4 * ((y + j) * 1152 + x + i)
              v += data[k] * 0.3 + data[k + 1] * 0.59 + data[k + 2] * 0.11
            }
          return v / 64
        })
        if (a > 100 && b > 100) counts.stable++
        if (Math.max(a, b) < 100 || Math.abs(a - b) < 45) continue
        if (a > b) counts.off++
        else counts.on++
        if (Math.abs(a - c) < 18) counts.restored++
      }
    return counts
  }, frames)
  console.log(classic ? 'Classic' : 'Baltupiai', result)
  assert(
    result.on > 4 && result.off > 4 && result.stable > 4,
    'expected lit, darkened and steady windows',
  )
  assert(result.restored > 0.9 * (result.on + result.off), 'room schedule changed on rewind')
  // The other Classic walls have different UV layouts and share their
  // material across instances. Compile them on the same adapter.
  if (classic) {
    for (const [name, camera] of [
      ['town', '47,4,-704,67,8,-704,66'],
      ['wood', '25,3,-1415,5,6,-1428,62'],
    ]) {
      await page.evaluate((pose) => (location.hash = pose), camera)
      await page.waitForFunction((pose) => document.body.dataset.camera === pose, camera, {
        timeout: 60000,
      })
      await page.screenshot({ path: out + '/' + name + '.jpg', quality: 94, timeout: 30000 })
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
