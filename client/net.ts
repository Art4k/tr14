import { readSnow, snowpack } from '../shared/snowpack.ts'
import { applySnapshotDelta } from '../shared/snapshot.ts'
import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import { copyBus, interpolateBus } from './vehicleSample.ts'

import { gridBasis } from '../shared/expedition.ts'
import { dist, clamp, type Point } from '../shared/route.ts'
import { position, walk, type Game, type Player } from '../shared/game.ts'
import { idle, vehicleStep, type Bus, type Input } from '../shared/vehicle.ts'
const STEP = 1000 / 30
const mix = (a: number, b: number, f: number) => a + (b - a) * f
const turn = (a: number, b: number, f: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
const mode = (g: Game, p: Player) => [p.inside, p.seat, g.bus.driver === p.id, p.down > 0].join()
type Offset = { x: number; z: number; yaw: number }
export class Link {
  ws?: WebSocket
  id = ''
  code = ''
  host = ''
  solo = false
  latency = 0
  tickMs = 0
  retry = false
  private retries = 0
  private resume?: object
  private wireState?: Record<string, unknown>
  private lastState = 0
  private checking?: WebSocket
  current?: Game
  onChange = () => {}
  onError = (_s: string) => {}
  onSignal = (_id: string, _data: any) => {}
  // Server timeline. Seconds to subtract from the local clock to get a game time.
  private buffer: Game[] = []
  private arrivals: number[] = []
  private trips: number[] = []
  private behind = NaN // teammates and a bus someone else drives, shown slightly in the past
  private ahead = NaN // the bus we drive, shown at the time our input will reach the server
  private shown = 0
  private last = 0
  // Own movement
  private seq = 0
  private next = 0
  private pending: { seq: number; input: Input }[] = []
  private history: { t: number; input: Input }[] = []
  private from?: Player
  private to?: Player
  // Corrections still being blended out, by player id or 'bus'
  private offsets = new Map<string, Offset>()
  // Milliseconds of interpolation delay currently in use.
  get delay() {
    return this.arrivals.length ? Math.round((this.behind - Math.min(...this.arrivals)) * 1000) : 0
  }
  send(data: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(data))
  }
  act(key: string, n = 0) {
    const g = this.current,
      p = g?.players[this.id]
    if (g && p && !this.retry) this.send({ type: 'act', key, n, basis: gridBasis(g, p, key) })
  }
  connect(hello: object) {
    this.close()
    this.open(hello)
  }
  private open(hello: object) {
    const ws = (this.ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/room',
    ))
    const wantDelta = new URLSearchParams(location.search).has('delta')
    ws.onopen = () => {
      if (this.ws === ws) this.send(wantDelta ? { ...hello, delta: true } : hello)
    }
    ws.onmessage = (e) => {
      if (ws !== this.ws) return
      const m = JSON.parse(e.data)
      if (m.error) {
        this.close()
        this.onError(m.error)
        return
      }
      if (m.welcome) {
        Object.assign(this, { id: m.id, code: m.code, solo: m.solo, retry: false })
        this.retries = 0
        this.seq = this.next = 0
        this.pending = []
        this.trips = []
        this.lastState = performance.now()
        this.wireState = undefined
        this.rewind()
        this.resume = {
          type: 'resume',
          code: m.code,
          token: m.token,
          ...(wantDelta ? { delta: true } : {}),
        }
        const resume = JSON.stringify(this.resume)
        sessionStorage['rejoin'] = resume
        localStorage['lastRoom'] = resume
      }
      if (m.state || (m.delta && this.wireState)) {
        const state = m.state
          ? (m.state as Game)
          : (applySnapshotDelta(this.wireState!, m.delta) as unknown as Game)
        this.wireState = state as unknown as Record<string, unknown>
        this.lastState = performance.now()
        this.host = m.host
        this.tickMs = m.tickMs
        const bed = m.freshSnow || !this.current ? snowpack() : this.current.bed
        state.bed = readSnow(bed, m.snow ?? [])
        this.receive(state, m.ack?.[this.id] ?? 0, performance.now())
        this.onChange()
      }
      if (m.echo) {
        this.trips = [...this.trips, performance.now() - m.echo].slice(-7)
        this.latency = Math.round([...this.trips].sort((a, b) => a - b)[this.trips.length >> 1])
      }
      if (m.signal) this.onSignal(m.from, m.signal)
    }
    ws.onclose = (e) => {
      if (ws !== this.ws) return
      if (e.code >= 4000 || !this.resume) {
        this.close()
        this.onError('offline')
        return
      }
      this.retry = true
      this.onChange()
      // Keep the last snapshot visible. Failed attempts before a welcome
      // still retry. Closing the room invalidates the socket and its timer.
      setTimeout(
        () => {
          if (this.ws === ws && this.resume) this.open(this.resume)
        },
        Math.min(8000, 600 * 2 ** this.retries++),
      )
    }
  }
  close() {
    const old = this.ws
    this.ws = undefined
    old?.close()
    this.current = undefined
    this.resume = undefined
    this.wireState = undefined
    this.retries = 0
    this.latency = this.lastState = 0
    this.id = ''
    this.retry = false
    this.seq = 0
    this.pending = []
    this.trips = []
    this.rewind()
  }
  private rewind() {
    this.pending = []
    this.buffer = []
    this.arrivals = []
    this.history = []
    this.offsets.clear()
    this.from = this.to = undefined
    this.behind = this.ahead = NaN
    this.shown = 0
  }
  private receive(g: Game, ack: number, now: number) {
    const old = this.current
    if (!old || g.phase !== old.phase || g.time < old.time) this.rewind()
    const before = this.buffer.length ? this.view(now) : undefined
    this.current = g
    this.buffer.push(g)
    if (this.buffer.length > 40) this.buffer.shift()
    this.arrivals.push(now / 1000 - g.time)
    if (this.arrivals.length > 90) this.arrivals.shift()
    if (g.phase !== 'play') return
    if (Number.isNaN(this.behind)) this.tune(0)
    this.reconcile(g, ack)
    if (!before) return
    // Whatever this snapshot changed about the present moment is blended in, not jumped to.
    const after = this.view(now)
    this.carry('bus', before.bus, after.bus, 7)
    for (const [id, p] of Object.entries(after.players)) {
      const q = before.players[id]
      if (id === this.id) continue
      if (q && q.inside === p.inside && q.seat === p.seat) this.carry(id, q, p, 3)
      else this.offsets.delete(id)
    }
  }
  private carry(id: string, a: Offset, b: Offset, limit: number) {
    const o = this.offsets.get(id) ?? { x: 0, z: 0, yaw: 0 }
    o.x += a.x - b.x
    o.z += a.z - b.z
    if (id === 'bus') o.yaw += turn(0, a.yaw - b.yaw, 1)
    if (Math.hypot(o.x, o.z) > limit) this.offsets.delete(id)
    else this.offsets.set(id, o)
  }
  // Replay the commands the server has not simulated yet on top of its answer.
  private reconcile(g: Game, ack: number) {
    const p = g.players[this.id]
    if (!p) return
    this.pending = this.pending.filter((o) => o.seq > ack)
    const now = { ...p }
    for (const o of this.pending) walk(g, now, o.input, STEP / 1000)
    const { from, to } = this
    if (!from || !to || mode(g, to) !== mode(g, now) || dist(to, now) > 3) {
      this.from = this.to = now
      this.offsets.delete(this.id)
      return
    }
    const x = now.x - to.x,
      z = now.z - to.z
    // Reconcile height alongside the predicted horizontal step, including
    // flights where several landings share the same x and z.
    this.from = {
      ...from,
      x: from.x + x,
      z: from.z + z,
      rise: from.rise + now.rise - to.rise,
      walk: from.walk + now.walk - to.walk,
    }
    this.to = now
    const o = this.offsets.get(this.id) ?? { x: 0, z: 0, yaw: 0 }
    this.offsets.set(this.id, { x: o.x - x, z: o.z - z, yaw: 0 })
  }
  // Issue fixed-step commands on a steady schedule, independent of the frame rate.
  pump(now: number, read: () => Input) {
    const g = this.current
    if (!g || !this.to || this.retry) return
    if (now - this.lastState > 9000) {
      // Compiling a new cab view can block the main thread long enough
      // for this pump to run before queued WebSocket messages. Give those
      // messages time to arrive before releasing the driver's seat.
      const { ws, lastState } = this
      if (ws?.readyState === 1 && this.checking !== ws) {
        this.checking = ws
        setTimeout(() => {
          if (this.checking !== ws) return
          this.checking = undefined
          if (this.ws === ws && ws.readyState === 1 && this.lastState === lastState) ws.close()
        }, 500)
      }
      return
    }
    if (this.ws && this.ws.bufferedAmount > 8192) {
      this.next = now
      return
    }
    if (now - this.next > 250) this.next = now
    while (now >= this.next) {
      this.next += STEP
      const input = read()
      // Nothing confirmed for a second: stand still and avoid a long rubber band.
      if (this.pending.length > 30) {
        input.forward = input.right = 0
        input.brake = true
      }
      this.seq++
      this.send({ type: 'input', seq: this.seq, ...input })
      this.pending.push({ seq: this.seq, input })
      if (this.pending.length > 90) this.pending.shift()
      this.history.push({ t: now / 1000 - this.ahead, input })
      if (this.history.length > 60) this.history.shift()
      this.from = this.to
      this.to = { ...this.to! }
      walk(g, this.to, input, STEP / 1000)
    }
  }
  // Follow the observed jitter by running the two clocks slightly fast or slow.
  private tune(dt: number) {
    const sorted = [...this.arrivals].sort((a, b) => a - b),
      best = sorted[0],
      jitter = sorted[Math.floor((sorted.length - 1) * 0.95)] - best
    const follow = (at: number, goal: number) =>
      Math.abs(at - goal) < 0.5 ? at + clamp(goal - at, -0.08 * dt, 0.08 * dt) : goal
    this.behind = follow(this.behind, best + clamp(jitter + 0.04, 0.06, 0.35))
    this.ahead = follow(this.ahead, best - Math.min(this.latency / 1000, 0.4))
  }
  private predicted(g: Game, now: number) {
    const b = copyBus(g.bus)
    const terrain = snowpack(g.bed.cells)
    const dt = BUS_PHYSICS_CONFIG.step
    const elapsed = clamp(now / 1000 - this.ahead - g.time, 0, 0.6)
    // Only the presentation interpolates a fractional final tick. Never
    // mutate a buffered snapshot or pass a fractional dt to the solver.
    for (let i = 0; i * dt < elapsed; i++) {
      const end = (i + 1) * dt
      const input = this.history.findLast((h) => h.t <= g.time + end)?.input
      const before = end > elapsed ? copyBus(b) : undefined
      vehicleStep(b, input ?? idle(), g.grid, dt, g.storm, g.career?.up, terrain)
      if (before) return interpolateBus(before, b, (elapsed - i * dt) / dt)
    }
    return b
  }
  private view(now: number) {
    const g = this.current!,
      list = this.buffer,
      end = list[list.length - 1]
    const time = Math.min(now / 1000 - this.behind, end.time + 0.2)
    let i = list.findIndex((o) => o.time >= time)
    if (i < 0) i = list.length - 1
    const b = list[i],
      a = list[Math.max(0, i - 1)],
      span = b.time - a.time
    // Positions may run a little past the newest snapshot. Everything else stops there.
    const far = span > 0 ? Math.max(0, (time - a.time) / span) : 1,
      f = Math.min(1, far)
    const place = <P extends Point>(p: P, q: P, reach: number) =>
      dist(p, q) > reach
        ? { x: (f < 1 ? p : q).x, z: (f < 1 ? p : q).z }
        : { x: mix(p.x, q.x, far), z: mix(p.z, q.z, far) }
    let bus: Bus
    if (g.bus.driver === this.id) bus = this.predicted(g, now)
    else {
      bus = interpolateBus(a.bus, b.bus, f, g.bus)
      Object.assign(bus, place(a.bus, b.bus, 3 + 20 * span))
      bus.yaw = turn(a.bus.yaw, b.bus.yaw, far)
      bus.travel = mix(a.bus.travel, b.bus.travel, far)
    }
    const players: Record<string, Player> = {}
    for (const [id, p] of Object.entries(g.players)) {
      const from = a.players[id],
        to = b.players[id]
      if (id === this.id || !from || !to) players[id] = { ...p }
      else {
        const same = from.inside === to.inside && from.seat === to.seat
        const { inside, seat } = f < 1 ? from : to
        players[id] = {
          ...p,
          ...place(from, to, same ? 2 + 7 * span : -1),
          yaw: turn(from.yaw, to.yaw, f),
          rise: same ? mix(from.rise, to.rise, f) : p.rise,
          walk: mix(from.walk, to.walk, f),
          inside,
          seat,
        }
      }
    }
    return { ...g, time, bus, players }
  }
  // The state to draw: own movement predicted, everything else interpolated between snapshots.
  sample(now: number): Game {
    const g = this.current!
    if (g.phase !== 'play' || !this.buffer.length || this.retry) return g
    const dt = clamp((now - this.last) / 1000, 0, 1)
    this.last = now
    this.tune(dt)
    const out = this.view(now)
    out.time = this.shown = Math.max(this.shown, out.time)
    const me = out.players[this.id]
    if (me && this.from && this.to) {
      const f = clamp(1 - (this.next - now) / STEP, 0, 1)
      for (const k of ['x', 'z', 'rise', 'walk'] as const) me[k] = mix(this.from[k], this.to[k], f)
    }
    const fade = Math.exp(-dt / 0.12)
    for (const [id, o] of this.offsets) {
      o.x *= fade
      o.z *= fade
      o.yaw *= fade
      const body = id === 'bus' ? out.bus : out.players[id]
      if (!body) continue
      body.x += o.x
      body.z += o.z
      body.yaw += o.yaw
    }
    return out
  }
}
export class Voice {
  stream?: MediaStream
  peers = new Map<string, { pc: RTCPeerConnection; audio: HTMLAudioElement }>()
  status = 'off'
  constructor(private net: Link) {
    net.onSignal = (id, d) => this.receive(id, d)
  }
  link(id: string) {
    const old = this.peers.get(id)
    if (old) return old.pc
    const pc = new RTCPeerConnection({
      iceServers: JSON.parse(import.meta.env.VITE_ICE_SERVERS || '[]'),
    })
    const audio = new Audio()
    audio.autoplay = true
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0]
      audio.play().catch(() => {})
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) this.send(id, { ice: e.candidate })
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.status = 'failed'
    }
    this.stream!.getTracks().forEach((t) => pc.addTrack(t, this.stream!))
    this.peers.set(id, { pc, audio })
    return pc
  }
  send(to: string, signal: object) {
    this.net.send({ type: 'signal', to, signal })
  }
  async toggle() {
    if (this.stream) {
      const t = this.stream.getAudioTracks()[0]
      t.enabled = !t.enabled
      this.status = t.enabled ? 'on' : 'muted'
      return
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      this.status = 'on'
      for (const id in this.net.current?.players) if (id !== this.net.id) this.send(id, { hello: true })
    } catch {
      this.status = 'denied'
    }
  }
  async receive(id: string, d: any) {
    if (!this.stream) return
    try {
      if (d.hello && this.net.id > id) {
        this.send(id, { request: true })
        return
      }
      const pc = this.link(id)
      if (d.hello || d.request) {
        if (pc.signalingState !== 'stable') return
        await pc.setLocalDescription(await pc.createOffer())
        this.send(id, { sdp: pc.localDescription })
      } else if (d.sdp) {
        await pc.setRemoteDescription(d.sdp)
        if (d.sdp.type === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer())
          this.send(id, { sdp: pc.localDescription })
        }
      } else if (d.ice) await pc.addIceCandidate(d.ice)
    } catch {
      this.status = 'failed'
    }
  }
  update(g: Game) {
    for (const [id, { audio, pc }] of this.peers) {
      const q = g.players[id],
        p = g.players[this.net.id]
      if (!q?.online) {
        pc.close()
        this.peers.delete(id)
      } else if (p)
        audio.volume =
          clamp(1 - dist(position(g, p), position(g, q)) / 33, 0, 1) *
          (p.inside === q.inside ? 1 : 0.52)
    }
  }
  close() {
    for (const o of this.peers.values()) {
      o.pc.close()
      o.audio.srcObject = null
    }
    this.peers.clear()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = undefined
    this.status = 'off'
  }
}
