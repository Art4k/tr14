import { launch } from './launch.mjs'
const browser = await launch()
try {
  const p = await browser.newPage({
    viewport: { width: Number(process.env.WIDTH || 1920), height: Number(process.env.HEIGHT || 1080) },
  })
  const drive = !!process.env.DRIVE
  let bus
  p.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (ws.url().endsWith('/room')) bus = JSON.parse(payload).state?.bus ?? bus
    }),
  )
  p.on('pageerror', console.error)
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 600))
  })
  await p.addInitScript(
    ({ dynamic, model }) =>
      (localStorage.settings = JSON.stringify({ quality: 0, scale: 0.56, dynamic, model, perf: true })),
    { dynamic: !!process.env.DYNAMIC, model: process.env.IKARUS ? 'ikarus' : 'skoda' },
  )
  const url = new URL(process.env.BASE || 'http://127.0.0.1:1615')
  if (process.env.PRINT) url.searchParams.set('style', 'print')
  await p.goto(url.href)
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 45000 })
  console.log(
    await p.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  await p.locator('[data-cmd=solo]').click()
  await p.waitForSelector('#hud.play')
  if (bus?.model !== (process.env.IKARUS ? 'ikarus' : 'skoda')) throw Error('Wrong vehicle')
  console.log(bus.model)
  if (drive) {
    for (const key of ['e', 'e', 'e', 'p', 'h', 'l', 'k', 'j', 'o']) {
      await p.keyboard.press(key)
      await p.waitForTimeout(330)
    }
    await p.waitForTimeout(1200)
    if (!bus?.driver || bus.open !== 0) throw Error('Driver not ready')
  }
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
    const start = bus?.s
    if (drive) await p.keyboard.down('w')
    const r = await p.evaluate(
      (duration) =>
        new Promise((resolve) => {
          const dt = []
          let last = 0,
            start = 0
          function frame(t) {
            if (last) dt.push(t - last)
            else start = t
            last = t
            if (t - start >= duration) {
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
      Number(process.env.MS || (drive ? 20000 : 6000)),
    )
    if (drive) {
      await p.keyboard.up('w')
      if (!(bus.s > start)) throw Error('Vehicle did not advance')
    }
    console.log(JSON.stringify({ quality, scale, ...r, metres: bus?.s - start }))
  }
} finally {
  await browser.close()
}
