// A room and its browsers on a virtual clock, joined by an ordered link with latency, jitter and stalls.
// It drives the real Link, Inbox and simulation. Only sockets, time and rendering are stand-ins.
import { fresh, newPlayer, step, position, type Game } from '../shared/game.ts'
import { idle, type Input } from '../shared/vehicle.ts'
import { line } from '../shared/route.ts'
import { Inbox, pack } from '../server/inbox.ts'
import { snowpack, snowPacket } from '../shared/snowpack.ts'
type Net = { oneWay: number; jitter: number; stallEvery?: number; stall?: number }
export type Frame = { t: number; view: Game; server: Game }
export function wan(
  Link: any,
  net: Net,
  opts: {
    seconds: number
    legacy?: boolean
    setup: (g: Game) => void
    keys: (id: string, t: number) => Partial<Input>
  },
) {
  let now = 1000,
    order = 0,
    seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const queue: { at: number; n: number; f: () => void }[] = []
  const at = (time: number, f: () => void) => queue.push({ at: time, n: order++, f })
  // TCP semantics: nothing overtakes, and a lost packet holds back everything behind it.
  const pipe = () => {
    let free = 0
    return (f: () => void) => {
      let due = now + net.oneWay + random() * net.jitter
      if (net.stallEvery && now % net.stallEvery < 40) due += net.stall!
      free = Math.max(free, due)
      at(free, f)
    }
  }
  const g = fresh()
  g.phase = 'play'
  for (const [i, id] of ['a', 'b'].entries()) g.players[id] = newPlayer(id, id, i)
  opts.setup(g)
  const inbox: Record<string, Inbox> = { a: new Inbox(), b: new Inbox() },
    held: Record<string, Input> = { a: idle(), b: idle() }
  const saved = { now: performance.now, socket: globalThis.WebSocket }
  performance.now = () => now
  Object.assign(globalThis, {
    location: { protocol: 'http:', host: 'test' },
    sessionStorage: {},
    localStorage: {},
  })
  const frames: Record<string, Frame[]> = { a: [], b: [] }
  const sockets: any[] = []
  try {
    for (const id of ['a', 'b']) {
      const up = pipe(),
        down = pipe()
      const socket: any = {
        readyState: 1,
        close() {},
        deliver: (text: string) => down(() => socket.onmessage({ data: text })),
        send: (text: string) =>
          up(() => {
            const { type, seq, t, ...input } = JSON.parse(text)
            if (type === 'echo') socket.deliver(JSON.stringify({ echo: t }))
            if (type !== 'input') return
            held[id] = input
            inbox[id].push(seq, input)
          }),
      }
      sockets.push(socket)
      globalThis.WebSocket = function () {
        return socket
      } as any
      const link = new Link()
      link.connect({})
      socket.deliver(JSON.stringify({ welcome: true, id, code: 'TEST', token: '' }))
      const read = () => ({ ...idle(), ...opts.keys(id, now) })
      const frame = () => {
        if (link.current) {
          link.pump?.(now, read)
          const view = link.sample(now)
          // Record the motion under test. Avoid copying the entire road into
          // every historical frame while still simulating it on both ends.
          const record = (g: Game) => structuredClone({ ...g, bed: snowpack() })
          frames[id].push({ t: now, view: record(view), server: record(g) })
        }
        at(now + 1000 / 60, frame)
      }
      at(now + (id === 'a' ? 3 : 11), frame)
      const echo = () => {
        link.send({ type: 'echo', t: now })
        at(now + 500, echo)
      }
      at(now, echo)
      if (opts.legacy) {
        const send = () => {
          link.send({ type: 'input', ...read() })
          at(now + 33, send)
        }
        at(now, send)
      }
    }
    // The service wakes on a coarse timer, as Node does on Windows.
    let owed = 0,
      tick = 0,
      last = now
    const serve = () => {
      owed += now - last
      last = now
      let ran = false
      while (owed >= 1000 / 30) {
        owed -= 1000 / 30
        tick++
        const moves = opts.legacy ? undefined : { a: inbox.a.take(), b: inbox.b.take() }
        step(g, held, 1 / 30, moves)
        if (opts.legacy && tick % 2 === 0)
          for (const s of sockets) s.deliver(JSON.stringify({ state: g }))
        ran = true
      }
      if (ran && !opts.legacy) {
        const { bed, ...state } = g
        const msg = pack({ state, snow: snowPacket(bed), ack: { a: inbox.a.ack, b: inbox.b.ack } })
        bed.dirty.clear()
        for (const s of sockets) s.deliver(msg)
      }
      at(now + 15.6, serve)
    }
    at(now, serve)
    const stop = now + opts.seconds * 1000
    while (true) {
      let k = 0
      for (let i = 1; i < queue.length; i++)
        if (queue[i].at < queue[k].at || (queue[i].at === queue[k].at && queue[i].n < queue[k].n)) k = i
      const [e] = queue.splice(k, 1)
      if (e.at > stop) break
      now = e.at
      e.f()
    }
  } finally {
    performance.now = saved.now
    globalThis.WebSocket = saved.socket
  }
  return { frames, g }
}
// A powered bus rolling down the first straight. Player a drives and b stands in the aisle.
export const cruise = (g: Game) => {
  const b = g.bus
  g.picked = true
  g.next = 1e9
  g.grid = [true, true]
  Object.assign(b, { power: true, poles: [true, true], doors: false, open: 0, branch: 0, driver: 'a' })
  Object.assign(b, { v: 10, z: -100, x: line(100) })
  Object.assign(g.players.a, { inside: true, x: -0.651, z: -4.457 })
  Object.assign(g.players.b, { inside: true, x: 0, z: 1 })
}
export const spot = (f: Frame, id: string) => position(f.view, f.view.players[id])
// Frame-to-frame speed of a rendered point, in metres per second.
export function speeds(frames: Frame[], point: (f: Frame) => { x: number; z: number }) {
  return frames.slice(1).map((f, i) => {
    const p = point(frames[i]),
      q = point(f)
    return (Math.hypot(q.x - p.x, q.z - p.z) * 1000) / (f.t - frames[i].t)
  })
}
// 99th percentile change of speed between consecutive frames: what the eye reads as stutter.
export function stutter(v: number[]) {
  const d = v.slice(1).map((x, i) => Math.abs(x - v[i]))
  return d.sort((a, b) => a - b)[Math.floor(d.length * 0.99)]
}
