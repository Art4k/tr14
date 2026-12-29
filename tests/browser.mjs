import { mail, outpost } from '../shared/expedition.ts'
import { world, site } from '../shared/route.ts'
import { launch, assertRenderer, graphicsError } from './launch.mjs'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const b = await launch(),
  errors = []
const real = !!process.env.DISTRICT
const diesel = !!process.env.IKARUS
const address = new URL(process.env.BASE || 'http://127.0.0.1:1615')
if (!real) address.searchParams.set('classic', '')
const url = address.href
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
  if (real || process.env.LOW)
    await p.addInitScript(() => {
      if (!/^https?:$/.test(location.protocol) || origin === 'null') return
      localStorage.settings = JSON.stringify({ quality: 0, scale: 0.56, dynamic: false })
    })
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
    if (graphicsError(m)) errors.push(m.text())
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
  p.setDefaultTimeout(15000)
  p.setDefaultNavigationTimeout(65000)
  const cmd = async (cmd) => {
    await p.locator('button[data-cmd="' + cmd + '"]').click()
    if (['solo', 'connect', 'continue'].includes(cmd)) {
      await p.waitForSelector('body[data-renderer="webgpu"]', { state: 'attached', timeout: 85000 })
      await assertRenderer(p)
      await p.waitForSelector('#ui:not([inert]) :is(.lobby,#hud.play)', { timeout: 100000 })
    }
    await delay(165)
  }
  const key = async (k) => {
    await p.keyboard.press(k)
    await delay(183)
  }
  const snap = async (name) => {
    await delay(210)
    await p.screenshot({
      path: (process.env.SHOTS || 'screenshots') + '/' + name + '.jpg',
      quality: 94,
      timeout: 60000,
    })
  }
  const walk = async (x, z, limit = 0.39) => {
    const start = Date.now()
    const limitMs = 8000 + 500 * Math.hypot(info.me.x - x, info.me.z - z)
    const held = new Set()
    try {
      while (Math.hypot(info.me.x - x, info.me.z - z) > limit) {
        if (Date.now() > start + limitMs) throw new Error('walk ' + [x, z] + JSON.stringify(info.me))
        // Follow a short lookahead on long legs so a diagonal camera
        // does not drive the walker into the row of cars on the kerb.
        const dx = Math.max(-1.6, Math.min(1.6, x - info.me.x)),
          dz = Math.max(-1.6, Math.min(1.6, z - info.me.z)),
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
  await key('e')
  await wait(() => c.g.bus.driver === c.id, 'drive')
  await key('p')
  await key('l')
  await key('h')
  await key('k')
  await key('j')
  await key('m')
  await cmd('route:0')
  await key('o')
  await wait(() => c.g.bus.open === 0, 'close')
  assert(c.g.bus.poles.every(Boolean))
  for (const i of [6, 1, 8, 2, 9, 3, 4, 5]) {
    const box = i >= 6
    const o = box ? outpost(i - 6, 0) : site(i)
    const target = -o.z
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
    await key('o')
    await delay(800)
    await key('e')
    await key('q')
    await wait(() => !c.me.inside, 'disembark')
    if (box) {
      await walkTo(at(5.41, -4.56))
      await walk(o.x - mail[i - 6].dx + 7, o.z)
      await walk(o.x, o.z)
      const direction =
        Math.cos(c.me.yaw) < 0 ? (c.me.yaw > 0 ? 'ArrowLeft' : 'ArrowRight') : 'ArrowRight'
      await p.keyboard.down(direction)
      try {
        await wait(() => Math.cos(c.me.yaw) < -0.97, 'look toward mailbox')
      } finally {
        await p.keyboard.up(direction)
      }
      await snap('mail-' + (i - 6))
      await key('e')
      await wait(() => c.me.satchel === i - 6, 'satchel')
      await walk(o.x - mail[i - 6].dx + 7, o.z)
      await walkTo(at(5.07, -4.64))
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
    if (box) {
      assert(c.g.post[i - 6])
      console.log('Mail aboard', mail[i - 6].label)
    }
  }
  await wait(() => c.g.phase === 'won', 'victory')
  await snap('evacuation')
  assert(!errors.length)
  console.log('Real-time solo browser trip passed', c.g.time)
}
let a, d
try {
  if (real) {
    a = await client(1280, 720)
    const checkFleet = async (...clients) => {
      const expected = diesel ? 'ikarus' : 'skoda'
      for (const c of clients) {
        assert.equal(c.g.bus.model, expected)
        await c.p.waitForSelector('body[data-vehicle="' + expected + '"]', {
          state: 'attached',
          timeout: 45000,
        })
      }
    }
    if (diesel) {
      await a.cmd('vehicle:ikarus')
      await a.p.waitForSelector('[data-cmd="vehicle:ikarus"][aria-pressed=true]')
      await delay(500)
    }
    await a.snap('balt-menu')
    await a.cmd('create')
    await a.p.fill('#name', 'Rūta')
    await a.cmd('connect')
    await wait(() => a.code, 'created')
    d = await client(880, 550)
    await d.cmd('join')
    await d.p.fill('#code', a.code)
    await d.p.fill('#name', 'Matas')
    await d.cmd('connect')
    await wait(() => d.me, 'joined')
    await checkFleet(a, d)
    await Promise.all([a.cmd('ready'), d.cmd('ready')])
    await a.cmd('start')
    await wait(() => d.g.phase === 'play', 'start')
    await Promise.all(
      [a, d].map((c) => c.p.waitForSelector('#ui:not([inert]) #hud.play', { timeout: 85000 })),
    )
    await delay(1200)
    assert(a.g.bus.district && d.g.bus.district)
    await checkFleet(a, d)
    assert(Math.abs(a.g.bus.x + 92.5) < 2 && Math.abs(a.g.bus.z - 398) < 2)
    await a.snap('balt-start')
    await a.key('e')
    await wait(() => d.g.picked, 'shared dispatch kit')
    await a.key('e')
    await a.key('e')
    await wait(() => a.g.bus.driver === a.id, 'driver')
    const pt = world(a.g.bus, 2.4, -4.57)
    await d.walk(pt.x, pt.z, 0.44)
    await d.key('e')
    await wait(() => d.me.inside, 'board')
    await d.key('m')
    await d.p.waitForSelector('.balt-sheet canvas')
    await d.p.locator('.balt-sheet canvas').hover()
    await d.p.mouse.wheel(0, -150)
    await d.snap('balt-map')
    await d.cmd('mark:6')
    await wait(() => a.g.waypoint === 6, 'crew marker')
    await d.cmd('route:1')
    await wait(() => a.g.bus.branch === 1, 'Kalvarijos')
    await a.key('m')
    await a.snap('balt-branch')
    await a.cmd('route:0')
    await wait(() => d.g.bus.branch === 0, 'MRU')
    for (const key of ['p', 'h', 'l', 'k', 'j', 'o']) await a.key(key)
    await wait(() => d.g.bus.open === 0, 'doors closed')
    await a.snap('balt-cab')
    await a.p.keyboard.down('w')
    await wait(() => d.g.bus.s > 19, 'progress', 15000)
    if (diesel) await a.snap('balt-moving-cab')
    await a.key('v')
    if (diesel) {
      assert(!d.g.bus.poles.some(Boolean) && d.g.bus.power)
      assert.match(await a.p.locator('#bottom').innerText(), /RPM/)
      await delay(340)
    }
    await a.snap('balt-driving')
    await a.p.keyboard.up('w')
    await a.p.keyboard.down('Space')
    await wait(() => d.g.bus.v < 0.05, 'stop')
    await a.p.keyboard.up('Space')
    assert(d.g.bus.body === 100 && d.g.bus.heat)
    await d.key('g')
    await wait(() => a.g.ping, 'ping')
    const prev = d.id
    await d.p.reload()
    await d.p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 65000 })
    await d.cmd('continue')
    await wait(() => a.g.players[prev].online && d.id === prev && d.me.inside, 'resume')
    await checkFleet(a, d)
    await a.key('Escape')
    await a.cmd('restart')
    await a.cmd('again')
    await wait(() => !d.g.picked && d.g.bus.district && d.g.bus.s === 0, 'restart')
    await checkFleet(a, d)
    assert.deepEqual(errors, [])
    console.log(
      a.g.bus.model,
      'Baltupiai independent players, marker, both routes, boarding, driving, reconnect and restart passed',
    )
  } else if (process.env.TRIP) {
    a = await client(1120, 630)
    await a.cmd('solo')
    await wait(() => a.me, 'spawn')
    await delay(730)
    await trip(a)
  } else {
    a = await client(1280, 720)
    assert.equal(await a.p.locator('html').getAttribute('lang'), 'en')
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
    await Promise.all(
      [a, d].map((c) => c.p.waitForSelector('#ui:not([inert]) #hud.play', { timeout: 85000 })),
    )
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
    await wait(() => a.me.inv.includes('fuse'), 'kit inventory')
    await a.key('Tab')
    assert.equal(await a.p.locator('.slots .slot').count(), 12)
    await a.key('ArrowRight')
    assert.equal(await a.p.locator('.slot[aria-pressed=true]').getAttribute('data-cmd'), 'slot:1')
    await a.snap('inventory')
    await a.key('Tab')
    assert.equal(await a.p.locator('.inventory').count(), 0)
    await a.key('i')
    await a.cmd('slot:0')
    await a.cmd('give:0')
    await wait(() => d.me.inv.filter((v) => v === 'food').length === 2, 'item handoff')
    await a.key('i')
    console.log('Tab pack grid, selection and nearby gift passed')
    await d.walk(2.36, -4.58)
    await Promise.all([a.key('e'), d.key('e')])
    // Both clients must see both boarding actions before racing for the seat.
    await wait(
      () => [a, d].every((c) => c.g.players[a.id].inside && c.g.players[d.id].inside),
      'both players aboard',
    )
    await Promise.all([a.key('e'), d.key('e')])
    await wait(() => [a.id, d.id].includes(a.g.bus.driver), 'driver')
    const driver = a.g.bus.driver === a.id ? a : d,
      other = driver === a ? d : a
    if (!other.me.inside) await other.key('e')
    await other.key('p')
    await other.key('l')
    await other.key('h')
    await other.key('o')
    await delay(220)
    assert(!driver.g.bus.power && !driver.g.bus.lights && !driver.g.bus.heat && driver.g.bus.doors)
    await driver.key('p')
    await driver.key('l')
    await driver.key('h')
    await a.key('m')
    await a.snap('map')
    await a.cmd('mark:7')
    await wait(() => d.g.waypoint === 7, 'shared waypoint')
    await a.cmd('route:1')
    await wait(() => d.g.bus.branch === 1, 'western loop')
    await a.key('m')
    await a.cmd('route:0')
    await wait(() => d.g.bus.branch === 0, 'direct')
    assert.deepEqual(d.g.bus.poles, [true, true])
    await other.walk(0, 0.1)
    await other.key('i')
    await other.cmd('store')
    const prev = other.me.inv.length
    await other.snap('locker')
    await other.cmd('take:0')
    assert.equal(other.me.inv.length, prev + 1)
    await other.key('Tab')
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
    await wait(() => -driver.g.bus.z + driver.g.bus.v ** 2 / 8.7 >= 95, 'Klinikos', 32000)
    await driver.p.keyboard.up('w')
    await driver.p.keyboard.down('Space')
    await wait(() => Math.abs(driver.g.bus.v) < 0.03, 'stop at the post office', 11000)
    await delay(300)
    await driver.p.keyboard.up('Space')
    assert(Math.abs(driver.g.bus.z + 96) < 10)
    assert(Math.abs(driver.g.bus.z - other.g.bus.z) < 1)
    // The driver stays in the cab. The second player carries the first
    // bag through the snow and rejoins the bus at the front door.
    await driver.key('o')
    await wait(() => other.g.bus.open > 0.92, 'doors')
    await other.walk(0.06, 4.23)
    await other.key('q')
    await wait(() => !other.me.inside, 'scout leaves')
    const box = outpost(0, 0)
    const door = world(other.g.bus, 2.4, -4.57)
    const outside = world(other.g.bus, 5, 4.27)
    await other.walk(outside.x, outside.z)
    await other.walk(box.x - mail[0].dx + 7, box.z)
    await other.walk(box.x, box.z)
    await other.key('e')
    await wait(() => driver.g.players[other.id].satchel === 0, 'driver sees carrier')
    assert(!driver.g.post[0])
    await other.walk(box.x - mail[0].dx + 7, box.z)
    const path = world(other.g.bus, 5, -4.57)
    await other.walk(path.x, path.z)
    await other.walk(door.x, door.z)
    await other.key('e')
    await wait(() => other.me.inside && driver.g.post[0] && other.g.post[0], 'bag aboard')
    assert(other.me.inv.includes('coat'))
    console.log('Co-op delivery at Klinikos passed, one player stayed aboard')
    await driver.key('o')
    await wait(() => d.g.bus.warm > 3.1, 'heated cabin', 46000)
    await d.key('Tab')
    await d.cmd('cook')
    await wait(() => a.g.mealTime > 0 && a.me.energy > 98 && d.me.energy > 98, 'meal for both')
    await d.key('Tab')
    console.log('Shared hot meal passed')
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
    const original = other.id,
      originalPack = [...other.me.inv]
    await other.ctx.setOffline(true)
    await other.p.reload().catch(() => {})
    await other.ctx.setOffline(false)
    await wait(() => !driver.g.players[original].online, 'disconnect')
    await other.p.goto(url)
    await other.p.waitForSelector('body[data-ready]', { state: 'attached', timeout: 35000 })
    await other.cmd('continue')
    await wait(() => driver.g.players[original].online, 'reconnected')
    assert.equal(other.id, original)
    assert.deepEqual(other.me.inv, originalPack)
    assert.equal(driver.g.bus.driver, '')
    // Seat and inventory recovery happen on the server before the returning
    // browser finishes drawing its first view at Klinikos.
    await other.p.waitForSelector('#hud.play', { timeout: 60000 })
    const previousTime = driver.g.time
    const host = driver.host === driver.id ? driver : other
    await host.key('Escape')
    await host.cmd('restart')
    await host.cmd('again')
    await wait(
      () =>
        [a, d].every(
          ({ g }) =>
            g.time < previousTime &&
            !g.picked &&
            !g.bus.driver &&
            !g.post.some(Boolean) &&
            g.bus.travel === 0,
        ),
      'restart',
    )
    console.log('Chat, ping, disconnection, reconnect, driver release and synchronized restart passed')
    await d.ctx.close()
    await a.key('Escape')
    await a.cmd('quit')
    await a.cmd('solo')
    await wait(() => a.solo && a.g.phase === 'play', 'solo')
    await delay(400)
    await a.key('e')
    await a.key('e')
    await a.key('e')
    await a.key('p')
    await a.key('i')
    await a.cmd('slot:1')
    const beforeTea = a.me.inv.filter((v) => v === 'tea').length
    await a.cmd('use:1')
    await a.cmd('back')
    assert(a.g.bus.power)
    assert.equal(a.me.inv.filter((v) => v === 'tea').length, beforeTea - 1)
    await a.key('Escape')
    await a.cmd('quit')
    await a.cmd('continue')
    await wait(() => a.me?.inside, 'solo continue')
    assert.deepEqual(errors, [])
    console.log('Solo, continue, inventory use, English UI, settings and console passed')
  }
} catch (e) {
  console.log(a?.me, d?.me, a?.g?.bus, errors.slice(0, 4))
  if (a) await a.snap('error-test').catch(() => {})
  throw e
} finally {
  await b.close()
}
