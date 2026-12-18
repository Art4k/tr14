import { launch } from './launch.mjs'
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
  p.on('pageerror', console.error)
  p.on('console', (m) => {
    if (m.type() !== 'debug') console.log(m.text().slice(0, 520))
  })
  await p.addInitScript(
    () => (localStorage.settings = JSON.stringify({ quality: 2, scale: 1, dynamic: false })),
  )
  await p.goto(process.env.BASE || 'http://127.0.0.1:1615')
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 45000 })
  await p.waitForTimeout(1400)
  await p.screenshot({ path: 'screenshots/menu.jpg', quality: 94 })
} finally {
  await b.close()
}
