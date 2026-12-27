import { launch } from './launch.mjs'
const b = await launch()
const p = await b.newPage({ viewport: { width: 1254, height: 836 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error' || m.text().includes('GL_INVALID_OPERATION')) errors.push(m.text())
  if (m.type() !== 'debug') console.log(m.text().slice(0, 480))
})
await p.goto(
  (process.env.BASE || 'http://127.0.0.1:1615') +
    '/?inspect&clean' +
    (process.env.IKARUS ? '&model=ikarus' : ''),
)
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
  await p.screenshot({ path: (process.env.SHOTS || 'screenshots') + '/' + name + '.jpg', quality: 94 })
}
const model = await p.evaluate(() => document.body.dataset.vehicle)
await b.close()
if (model !== (process.env.IKARUS ? 'ikarus' : 'skoda')) throw Error('Incorrect model')
if (errors.length) throw Error(errors.join('\n'))
