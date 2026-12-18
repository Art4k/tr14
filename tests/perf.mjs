import { launch } from './launch.mjs'
const browser = await launch()
try {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  p.on('pageerror', console.error)
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 600))
  })
  await p.addInitScript(
    () =>
      (localStorage.settings = JSON.stringify({ quality: 0, scale: 0.56, dynamic: false, perf: true })),
  )
  await p.goto(process.env.BASE || 'http://127.0.0.1:1615')
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 45000 })
  console.log(
    await p.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  await p.locator('[data-cmd=solo]').click()
  await p.waitForSelector('#hud.play')
  for (const [quality, scale] of [
    [0, 0.56],
    [1, 0.75],
    [2, 1],
    [3, 1.22],
  ]) {
    if (process.env.ONLY && Number(process.env.ONLY) !== quality) continue
    if (quality) {
      await p.keyboard.press('Escape')
      await p.locator('[data-cmd=settings]').click()
      await p.selectOption('select', String(quality))
      await p.keyboard.press('Escape')
      await p.keyboard.press('Escape')
    }
    await p.waitForTimeout(2100)
    const r = await p.evaluate(
      () =>
        new Promise((resolve) => {
          const dt = []
          let last = 0,
            start = 0
          function frame(t) {
            if (last) dt.push(t - last)
            else start = t
            last = t
            if (t - start >= 6000) {
              dt.sort((a, b) => a - b)
              const c = document.querySelector('canvas')
              resolve({
                width: c.width,
                height: c.height,
                frames: dt.length,
                seconds: (t - start) / 1000,
                meanFPS: (dt.length * 1000) / (t - start),
                p95ms: dt[Math.floor(dt.length * 0.95)],
                overlay: document.getElementById('stats').textContent,
              })
            } else requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
        }),
    )
    console.log(JSON.stringify({ quality, scale, ...r }))
  }
} finally {
  await browser.close()
}
