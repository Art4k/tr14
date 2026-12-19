import { world, site } from '../shared/route.ts'
import { launch } from './launch.mjs'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const b = await launch(),
  errors = []
const url = process.env.BASE || 'http://127.0.0.1:1615'
const wait = async (f, label, t = 7000) => {
  const end = Date.now() + t
  while (!f()) {
    if (Date.now() > end) throw new Error('timeout ' + label)
    await delay(33)
  }
}
async function client(width = 1100, height = 660) {
  const ctx = await b.newContext({ viewport: { width, height } })
  const p = await ctx.newPage()
  const info = { p, ctx }
  if (process.env.VOICE)
    await p.addInitScript(() => {
      window.peers = []
      window.RTCPeerConnection = class extends RTCPeerConnection {
        constructor(config) {
          super(config)
          window.peers.push(this)
        }
      }
      if (navigator.mediaDevices)
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          value: async () => {
            const ac = new AudioContext(),
              tone = ac.createOscillator(),
              quiet = ac.createGain(),
              out = ac.createMediaStreamDestination()
            tone.connect(quiet)
            quiet.gain.value = 0.0001
            quiet.connect(out)
            tone.start()
            return out.stream
          },
        })
    })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('GL_INVALID_OPERATION')) errors.push(m.text())
  })
  p.on('websocket', (ws) => {
    if (!ws.url().endsWith('/room')) return
    ws.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload)
      if (m.welcome) Object.assign(info, m)
      if (m.state) {
        info.g = m.state
        info.me = m.state.players[info.id]
        info.host = m.host
      }
    })
  })
  await p.goto(url)
  await p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 45000 })
  p.setDefaultTimeout(7500)
  const cmd = async (cmd) => {
    await p.locator('[data-cmd="' + cmd + '"]').click()
    await delay(165)
  }
  const key = async (k) => {
    await p.keyboard.press(k)
    await delay(183)
  }
  const snap = async (name) => {
    await delay(210)
    await p.screenshot({ path: 'screenshots/' + name + '.jpg', quality: 94 })
  }
  const walk = async (x, z, limit = 0.39) => {
    const start = Date.now()
    const held = new Set()
    try {
      while (Math.hypot(info.me.x - x, info.me.z - z) > limit) {
        if (Date.now() > start + 11800) throw new Error('walk ' + [x, z] + JSON.stringify(info.me))
        const dx = x - info.me.x,
          dz = z - info.me.z,
          c = Math.cos(info.me.yaw),
          s = Math.sin(info.me.yaw),
          f = -dx * s - dz * c,
          r = dx * c - dz * s
        const keys = new Set()
        if (Math.abs(f) > 0.27) keys.add(f > 0 ? 'w' : 's')
        if (Math.abs(r) > 0.27) keys.add(r > 0 ? 'd' : 'a')
        for (const k of held)
          if (!keys.has(k)) {
            await p.keyboard.up(k)
            held.delete(k)
          }
        for (const k of keys)
          if (!held.has(k)) {
            await p.keyboard.down(k)
            held.add(k)
          }
        await delay(37)
      }
    } finally {
      for (const k of held) await p.keyboard.up(k)
    }
    await delay(210)
  }
  const puzzle = async () => {
    await key('e')
    await wait(() => info.me.puzzle, 'puzzle')
    for (const n of info.me.pattern) await key(String(n))
    await wait(() => !info.me.puzzle, 'aligned')
  }
  return Object.assign(info, { cmd, key, snap, walk, puzzle })
}
async function trip(c) {
  const { key, p, walk, snap, puzzle, cmd } = c
  const stopped = async () => {
    await p.keyboard.down('Space')
    await wait(() => Math.abs(c.g.bus.v) < 0.02, 'stop', 11000)
    await p.keyboard.up('Space')
    await delay(170)
  }
  const walkTo = async (pt, limit) => walk(pt.x, pt.z, limit)
  const at = (x, z) => world(c.g.bus, x, z)
  async function depart() {
    await walkTo(at(2.55, -4.57))
    await key('e')
    await wait(() => c.me.inside, 'board')
    await key('e')
    await wait(() => c.g.bus.driver === c.id, 'sit')
    await key('o')
    await wait(() => c.g.bus.open === 0, 'close')
  }
  await key('e')
  await key('e')
  await key('p')
  await key('l')
  await key('h')
  await key('m')
  await cmd('route:0')
  await key('q')
  await walk(2.53, 6.6)
  await walk(0.36, 6.6)
  await puzzle()
  await puzzle()
  await walk(2.53, 6.6)
  await depart()
  for (const i of [1, 2, -1, 3, 4, 5]) {
    const o = i < 0 ? null : site(i)
    const target = o ? -o.z : 1410
    const start = Date.now()
    await p.keyboard.down('w')
    while (-c.g.bus.z < target) {
      const { v, z, poles } = c.g.bus
      const junction = (z < -556 && z > -645) || (z < -1190 && z > -1288)
      if (!poles.every(Boolean) || Date.now() - start > 98000)
        throw Error('drive interrupted ' + JSON.stringify(c.g.bus))
      if (i > 0 && target + z < (v * v) / (2 * 4.08) + v * 0.19) break
      if (junction && v > 9.6) {
        await p.keyboard.up('w')
        await p.keyboard.down('s')
      } else if (!junction || v < 9) {
        await p.keyboard.up('s')
        await p.keyboard.down('w')
      }
      await delay(92)
    }
    await p.keyboard.up('s')
    await p.keyboard.up('w')
    await stopped()
    console.log('Station', i, Math.round(-c.g.bus.z), 'm · temp', c.me.temp)
    await key('e')
    await key('o')
    await delay(800)
    await key('q')
    await wait(() => !c.me.inside, 'disembark')
    if (i === -1) {
      await walkTo(at(2.39, -7.16))
      await walkTo(at(-3.9, -7.16))
      await walkTo(at(-3.48, -4.32))
      await walkTo(at(-2.14, -0.661))
      await snap('fault')
      await puzzle()
      await walkTo(at(-3.48, -4.32))
      await walkTo(at(-3.68, -7.16))
      await walkTo(at(2.63, -7.16))
    } else {
      await walkTo(at(5.41, -4.56))
      await walk(o.x - 4.34, o.z, 0.37)
      await walk(o.x - 1.42, o.z)
      if (i === 1 || i === 4) {
        await snap('relay-' + i)
        await puzzle()
      } else {
        await key('e')
        if (i !== 5) assert(c.g.rescued[i - 2])
      }
      if (i === 5) break
      await walk(o.x - 4.4, o.z)
      await walkTo(at(5.07, -4.64))
    }
    await depart()
  }
  await wait(() => c.g.phase === 'won', 'victory')
  await snap('evacuation')
  assert(!errors.length)
  console.log('Real-time solo browser trip passed', c.g.time)
}
let a, d
try {
  if (process.env.TRIP) {
    a = await client(1120, 630)
    await a.cmd('solo')
    await wait(() => a.me, 'spawn')
    await delay(730)
    await trip(a)
  } else {
    a = await client(1280, 720)
    await a.cmd('lt')
    assert((await a.p.innerText('body')).includes('ŽAIDIMAS'))
    await a.cmd('en')
    await a.cmd('settings')
    await a.p.locator('select').selectOption('0')
    await a.p.locator('[data-key="volume"]').fill('0.2')
    await a.cmd('back')
    await a.cmd('create')
    await a.p.fill('#name', 'Rūta')
    await a.cmd('connect')
    await wait(() => a.code, 'created')
    console.log('Room created')
    d = await client(880, 550)
    await d.cmd('join')
    await d.p.fill('#name', 'Matas')
    await d.p.fill('#code', a.code)
    await d.cmd('connect')
    await wait(() => d.me, 'joined')
    await Promise.all([a.cmd('ready'), d.cmd('ready')])
    await a.snap('lobby')
    await a.cmd('start')
    await wait(() => d.g.phase === 'play', 'start')
    await delay(1000)
    console.log('Both in depot', a.me.name, d.me.name)
    if (process.env.VOICE) {
      await a.key('b')
      await d.key('b')
      for (const user of [a, d])
        await user.p.waitForFunction(
          () =>
            window.peers.some(
              (pc) =>
                pc.connectionState === 'connected' && pc.getReceivers()[0]?.track.kind === 'audio',
            ),
          null,
          { timeout: 16000 },
        )
      await a.key('b')
      assert(await a.p.evaluate(() => !window.peers[0].getSenders()[0].track.enabled))
      console.log('Synthetic WebRTC track, peer connection and mute passed')
    }
    await d.snap('cooperative')
    await a.snap('depot')
    await a.key('e')
    assert(a.me.inv.includes('fuse'))
    await d.walk(2.36, -4.58)
    await Promise.all([a.key('e'), d.key('e')])
    assert(a.me.inside && d.me.inside)
    await a.key('p')
    await a.key('l')
    await a.key('h')
    await a.key('m')
    await a.snap('map')
    await a.cmd('route:0')
    await a.key('q')
    await wait(() => !a.me.inside, 'exit')
    await a.walk(2.35, 6.35)
    await a.walk(0.39, 6.45)
    await a.snap('collectors')
    await a.puzzle()
    await a.puzzle()
    assert.deepEqual(d.g.bus.poles, [true, true])
    await a.walk(2.5, 6.36)
    await a.walk(2.5, -4.57)
    await a.key('e')
    assert(a.me.inside)
    await Promise.all([a.key('e'), d.key('e')])
    assert([a.id, d.id].includes(a.g.bus.driver))
    const driver = a.g.bus.driver === a.id ? a : d,
      other = driver === a ? d : a
    if (!other.me.inside) await other.key('e')
    await other.walk(0, 0.1)
    await other.key('i')
    await other.cmd('store')
    const prev = other.me.inv.length
    await other.cmd('take:0')
    assert.equal(other.me.inv.length, prev + 1)
    await other.cmd('back')
    await driver.key('o')
    await driver.key('k')
    await delay(700)
    await driver.snap('cockpit')
    await driver.p.keyboard.down('w')
    await delay(2800)
    const at = other.me.z
    await other.walk(0.05, 2.52)
    assert(other.me.z > at + 1)
    await other.snap('moving-passenger')
    await other.key('e')
    await wait(() => other.me.seat >= 0, 'moving passenger sit')
    await other.key('e')
    await wait(() => other.me.seat < 0, 'moving passenger stand')
    assert(other.g.bus.wipers && other.g.bus.lights && other.g.bus.heat)
    await driver.key('v')
    await driver.snap('chase')
    await driver.p.keyboard.up('w')
    await driver.p.keyboard.down('Space')
    await delay(2800)
    await driver.p.keyboard.up('Space')
    assert(driver.g.bus.z < -4)
    assert(Math.abs(driver.g.bus.z - other.g.bus.z) < 1)
    await driver.key('e')
    await other.walk(0.04, -3.54)
    await other.key('e')
    assert.equal(driver.g.bus.driver, other.id)
    console.log('Driver handover, moving aisle, kit, storage, map and poles passed')
    await other.key('t')
    await other.p.fill('#chat', 'Žaliasis tiltas')
    await other.key('Enter')
    await wait(() => driver.g.messages.length, 'chat')
    assert.equal(driver.g.messages[0].text, 'Žaliasis tiltas')
    await other.key('g')
    await wait(() => driver.g.ping, 'ping')
    const original = other.id
    await other.ctx.setOffline(true)
    await other.p.reload().catch(() => {})
    await other.ctx.setOffline(false)
    await wait(() => !driver.g.players[original].online, 'disconnect')
    await other.p.goto(url)
    await other.p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 35000 })
    await other.cmd('continue')
    await wait(() => driver.g.players[original].online, 'reconnected')
    assert.equal(other.id, original)
    assert.equal(driver.g.bus.driver, '')
    const host = driver.host === driver.id ? driver : other
    await host.key('Escape')
    await host.cmd('restart')
    await host.cmd('again')
    await wait(() => a.g.time < 3 && !d.g.picked, 'restart')
    console.log('Chat, ping, disconnection, reconnect, driver release and synchronized restart passed')
    await d.ctx.close()
    await a.key('Escape')
    await a.cmd('quit')
    await a.cmd('solo')
    await wait(() => a.solo && a.g.phase === 'play', 'solo')
    await delay(400)
    await a.key('e')
    await a.key('e')
    await a.key('p')
    await a.key('i')
    await a.snap('inventory')
    await a.cmd('use:6')
    await a.cmd('back')
    assert(a.g.bus.power)
    assert(!a.me.inv.includes('tea'))
    await a.key('Escape')
    await a.cmd('quit')
    await a.cmd('continue')
    await wait(() => a.me?.inside, 'solo continue')
    assert.deepEqual(errors, [])
    console.log('Solo, continue, inventory use, localization, settings and console passed')
  }
} catch (e) {
  console.log(a?.me, d?.me, a?.g?.bus, errors.slice(0, 4))
  if (a) await a.snap('error-test').catch(() => {})
  throw e
} finally {
  await b.close()
}
