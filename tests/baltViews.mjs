import { launch } from './launch.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { cameras, sources } = JSON.parse(readFileSync('geodata/references.json'))
const overhead = !!process.env.OVERHEAD
const shots = process.argv.slice(2)
if (overhead && !shots.length)
  shots.push(...cameras.filter((c) => c.source.startsWith('ortho-')).map((c) => c.id))
const browser = await launch()
try {
  const p = await browser.newPage({
    viewport: overhead
      ? { width: 780, height: 780 }
      : { width: Number(process.env.WIDTH || 1280), height: Number(process.env.HEIGHT || 720) },
  })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost/i.test(m.text())) {
      errors.push(m.text())
      console.error(m.text().slice(-800))
    }
  })
  await p.addInitScript((settings) => (localStorage.settings = JSON.stringify(settings)), {
    quality: Number(process.env.QUALITY ?? 2),
    scale: Number(process.env.SCALE ?? 1),
    dynamic: false,
  })
  const day = process.env.DAY || overhead ? 'day&' : ''
  for (const [i, id] of (shots.length ? shots : cameras.map((c) => c.id)).entries()) {
    const { x, z, bearing, eye, pitch, hfov, source } = cameras.find((c) => c.id === id) ?? { x: id }
    let camera = eye ? [x, z, bearing, eye, pitch, hfov].join(',') : id.split(',').map(Number).join(',')
    if (overhead) {
      const [a, b, u, v] = new URL(sources[source].url).searchParams.get('bbox').split(',').map(Number)
      camera = [(a + u) / 2 - 582000, 6067000 - (b + v) / 2, 0, (u - a) / 2, -90, 90].join(',')
    }
    if (!i)
      await p.goto(
        process.env.BASE + '/?' + (process.env.PRINT ? 'style=print&' : '') + day + 'balt=' + camera,
      )
    else await p.evaluate((k) => (location.hash = k), camera)
    await p.waitForFunction((k) => document.body.dataset.camera === k, camera, { timeout: 85000 })
    const data = await p.evaluate(
      async (frames) => {
        const tick = () => new Promise((r) => requestAnimationFrame(r))
        for (let i = 0; i < 5; i++) await tick()
        const start = performance.now()
        const dt = []
        let last = start
        for (let i = 0; i < frames; i++) {
          await tick()
          const t = performance.now()
          dt.push(t - last)
          last = t
        }
        dt.sort((a, b) => a - b)
        const gl = document.querySelector('canvas').getContext('webgl2')
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        return {
          ...document.body.dataset,
          adapter: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'masked',
          fps: (1000 * frames) / (last - start),
          p95: dt[Math.floor(0.95 * dt.length)],
        }
      },
      Number(process.env.FRAMES || 8),
    )
    assert.deepEqual(errors, [])
    assert(+data.sections > 0 && +data.sections < 95)
    console.log(id, JSON.stringify(data))
    await p.screenshot({
      path:
        (process.env.OUT || 'screenshots/baltupiai') +
        '/' +
        (overhead ? 'top-' : day ? 'day-' : '') +
        id +
        '.jpg',
      quality: 94,
    })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
