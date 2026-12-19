import { launch } from './launch.mjs'
const b = await launch()
const p = await b.newPage({ viewport: { width: 1254, height: 836 } })
p.on('pageerror', console.error)
p.on('console', (m) => {
  if (m.type() !== 'debug') console.log(m.text().slice(0, 480))
})
await p.goto((process.env.BASE || 'http://127.0.0.1:1615') + '/?inspect&clean')
await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 20000 })
for (const name of process.argv.slice(2)) {
  await p.evaluate(
    (name) =>
      Array.from(document.querySelectorAll('button'))
        .find((b) => b.dataset.view === name)
        .click(),
    name,
  )
  await p.waitForTimeout(200)
  await p.screenshot({ path: 'screenshots/' + name + '.jpg', quality: 94 })
}
await b.close()
