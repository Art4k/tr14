import { dist, clamp } from '../shared/route.ts'
import { position, type Game } from '../shared/game.ts'
export class Link {
  ws?: WebSocket
  id = ''
  code = ''
  host = ''
  solo = false
  latency = 0
  tickMs = 0
  retry = false
  current?: Game
  previous?: Game
  stamp = 0
  onChange = () => {}
  onError = (s: string) => {}
  onSignal = (id: string, data: any) => {}
  send(data: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(data))
  }
  act(key: string, n = 0) {
    this.send({ type: 'act', key, n })
  }
  connect(hello: object) {
    this.close()
    const ws = (this.ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/room',
    ))
    ws.onopen = () => this.send(hello)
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
        const resume = JSON.stringify({ type: 'resume', code: m.code, token: m.token })
        sessionStorage.rejoin = resume
        localStorage.lastRoom = resume
      }
      if (m.state) {
        this.previous = this.current
        this.stamp = performance.now()
        this.current = m.state
        this.host = m.host
        this.tickMs = m.tickMs
        this.onChange()
      }
      if (m.echo) this.latency = Math.round(performance.now() - m.echo)
      if (m.signal) this.onSignal(m.from, m.signal)
    }
    ws.onclose = (e) => {
      if (ws !== this.ws) return
      if (e.code >= 4000 || !this.id) {
        this.close()
        this.onError('offline')
        return
      }
      this.retry = true
      this.onChange()
      setTimeout(() => {
        if (this.ws === ws) this.connect(JSON.parse(sessionStorage.rejoin))
      }, 1100)
    }
  }
  close() {
    const old = this.ws
    this.ws = undefined
    old?.close()
    this.current = this.previous = undefined
    this.id = ''
    this.retry = false
  }
  // Delayed remote interpolation, bounded extrapolation of our own last step.
  sample(now: number) {
    const g = this.current!,
      old = this.previous
    if (!old || g.phase !== old.phase) return g
    const a = clamp((now - this.stamp) / 66.667, 0, 1.35)
    function smooth<P extends { x: number; z: number }>(x: P, y: P, f: number) {
      if (!y || dist(x, y) > 3) return x
      return { ...x, x: y.x + (x.x - y.x) * f, z: y.z + (x.z - y.z) * f }
    }
    const bus = smooth(g.bus, old.bus, a)
    bus.yaw = old.bus.yaw + (g.bus.yaw - old.bus.yaw) * a
    const players = { ...g.players }
    for (const [id, p] of Object.entries(players)) {
      const q = old.players[id]
      if (q?.inside === p.inside && q.seat === p.seat)
        players[id] = smooth(p, q, id === this.id ? a + 0.65 : a)
    }
    return { ...g, players, bus }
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
