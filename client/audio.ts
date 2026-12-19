import type { Game } from '../shared/game.ts'
import { position, nearby, driving } from '../shared/game.ts'
import { live } from '../shared/vehicle.ts'
import { dist, site, clamp } from '../shared/route.ts'
export class Sound {
  c?: AudioContext
  master!: GainNode
  noise!: AudioBuffer
  outside!: BiquadFilterNode
  source!: PannerNode
  tracks: Record<string, { g: GainNode; o: OscillatorNode | BiquadFilterNode }> = {}
  last?: Game
  stride = 0
  // The clip for the first time 1615 moves in a shift.
  clip?: AudioBuffer
  playing?: AudioBufferSourceNode
  departed?: boolean
  clock = 0
  volume = 0.64
  begin() {
    if (this.c) {
      void this.c.resume()
      return
    }
    const c = (this.c = new AudioContext())
    const main = (this.master = c.createGain())
    main.connect(c.destination)
    main.gain.value = this.volume
    const f = (this.outside = c.createBiquadFilter())
    f.type = 'lowpass'
    f.frequency.value = 13000
    f.connect(main)
    this.source = c.createPanner()
    this.source.refDistance = 4
    this.source.rolloffFactor = 1.35
    this.source.connect(f)
    fetch('/departure.wav')
      .then((r) => r.arrayBuffer())
      .then((data) => c.decodeAudioData(data))
      .then((clip) => (this.clip = clip))
      .catch((e) => console.warn('departure.wav', e))
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    for (const name of [
      'traction',
      'overtones',
      'wind',
      'tires',
      'hum',
      'breath',
      'tube',
      'compressor',
    ]) {
      const g = c.createGain()
      g.gain.value = 0
      let o: OscillatorNode | BiquadFilterNode
      if (['wind', 'tires', 'breath'].includes(name)) {
        const n = c.createBufferSource()
        n.buffer = this.noise
        n.loop = true
        o = c.createBiquadFilter()
        o.type = 'bandpass'
        n.connect(o)
        n.start()
      } else {
        o = c.createOscillator()
        o.type = name === 'overtones' ? 'triangle' : 'sine'
        o.start()
      }
      o.connect(g)
      g.connect(name === 'wind' ? f : ['hum', 'breath'].includes(name) ? main : this.source)
      this.tracks[name] = { g, o }
    }
  }
  // True once per shift. Someone who joins a bus already under way does not hear it late.
  departs(g: Game) {
    const moved = Math.abs(g.bus.travel) > 0.05
    if (g.time < this.clock) {
      this.departed = false
      this.silence()
    }
    this.clock = g.time
    const first = this.departed === false && moved
    this.departed = this.departed || moved
    return first
  }
  silence() {
    this.playing?.stop()
    this.playing = undefined
  }
  // Straight to the master bus, so the whole crew hears it wherever they stand.
  depart() {
    if (!this.c || !this.clip) return
    this.silence()
    const n = (this.playing = this.c.createBufferSource())
    n.buffer = this.clip
    n.connect(this.master)
    n.start()
  }
  // A two-tone electric horn, held for as long as the simulation sounds it.
  honk() {
    if (!this.c) return
    const t = this.c.currentTime,
      g = this.c.createGain(),
      f = this.c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1900
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.03)
    g.gain.setValueAtTime(0.3, t + 0.58)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
    f.connect(g)
    g.connect(this.source)
    for (const hz of [349, 440]) {
      const o = this.c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = hz
      o.connect(f)
      o.start(t)
      o.stop(t + 0.7)
    }
  }
  fx(freq: number, vol = 0.14, len = 0.19, noise = false, delay = 0, local = false) {
    if (!this.c) return
    const c = this.c,
      g = c.createGain(),
      t = c.currentTime + delay
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.009)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    g.connect(local ? this.master : this.source)
    if (noise) {
      const n = c.createBufferSource(),
        f = c.createBiquadFilter()
      n.buffer = this.noise
      f.type = 'bandpass'
      f.frequency.value = freq
      n.connect(f)
      f.connect(g)
      n.start(t)
      n.stop(t + len)
    } else {
      const o = c.createOscillator()
      o.frequency.value = freq
      o.connect(g)
      o.start(t)
      o.stop(t + len)
    }
  }
  update(g: Game, id: string, yaw: number, volume: number) {
    if (!this.c) return
    if (this.departs(g)) this.depart()
    const c = this.c,
      t = c.currentTime,
      p = g.players[id],
      b = g.bus,
      point = position(g, p),
      before = this.last,
      old = before?.bus
    const a = (key: string, f: number, v: number) => {
      const { g, o } = this.tracks[key]
      g.gain.setTargetAtTime(v, t, 0.12)
      o.frequency.setTargetAtTime(f, t, 0.074)
    }
    this.master.gain.setTargetAtTime(volume, t, 0.04)
    this.outside.frequency.setTargetAtTime(p.inside ? 1650 : nearby(g, p) >= 0 ? 2850 : 15000, t, 0.08)
    c.listener.setPosition(point.x, 1.6, point.z)
    c.listener.setOrientation(-Math.sin(yaw), 0, -Math.cos(yaw), 0, 1, 0)
    this.source.setPosition(b.x, 1, b.z)
    const speed = Math.abs(b.v),
      on = live(b, g.grid),
      gain = on ? 0.009 + clamp(b.acc, 0, 1) * 0.056 : 0
    a('traction', 59 + speed * 21, gain)
    a('overtones', 112 + speed * 35, gain * 0.39)
    a('wind', 365 + Math.sin(g.time * 0.68) * 108, 0.084 + g.storm * 0.21)
    a('tires', 560 + speed * 24, speed * 0.013)
    a('tube', 101, b.cabin ? 0.012 : 0)
    a('compressor', 48 + Math.sin(t * 21) * 2, b.power && g.time % 32 < 4 ? 0.06 : 0)
    a('hum', 50, 0.06 / (1 + dist(point, site(nearby(g, p) < 0 ? 0 : nearby(g, p), b.branch))))
    a('breath', 666, p.stamina < 62 || p.temp < 35 ? 0.064 * (1 + Math.sin(t * 3)) : 0)
    if (p.walk - this.stride > 0.824) {
      this.fx(p.inside ? 194 : 1050, 0.24, 0.31, true, 0, true)
      this.fx(79, 0.04, 0.12, false, 0, true)
      this.stride = p.walk
    }
    if (before && old) {
      if (old.doors !== b.doors) {
        this.fx(1838, 0.36, 0.91, true)
        this.fx(86, 0.23, 0.197, false, 0.491)
      }
      if (
        old.power !== b.power ||
        old.lights !== b.lights ||
        old.cabin !== b.cabin ||
        old.glass !== b.glass
      ) {
        this.fx(484, 0.26, 0.08, true)
        this.fx(135, 0.2, 0.11)
      }
      if (b.horn > old.horn) this.honk()
      if (old.v > 1 && b.v <= 1) this.fx(1456, 0.29, 0.69, true)
      if (b.poles.some((v, i) => old.poles[i] !== v)) {
        this.fx(3240, 0.6, 0.34, true)
        this.fx(260, 0.16, 0.17)
      }
      if (b.wipers && Math.floor(before.time * 1.6) !== Math.floor(g.time * 1.6))
        this.fx(620, 0.105, 0.51, true)
      if (speed > 4 && Math.floor(old.travel / 12) !== Math.floor(b.travel / 12)) {
        this.fx(93, 0.059, 0.19)
        this.fx(1271, 0.065, 0.09, true)
      }
      if (g.event && g.event !== before.event) {
        if (g.event === 'radio') this.fx(1843, 0.213, 2.4, true, 0, true)
        if (g.event === 'knock' || g.event === 'footsteps')
          for (let j = 0; j < 3; j++) this.fx(112, 0.139, 0.24, false, j * 0.448)
        if (g.event === 'alarm')
          for (let j = 0; j < 7; j++) this.fx(j % 2 ? 697 : 511, 0.029, 0.84, false, j * 0.67, true)
        if (g.event === 'dark') this.fx(221, 0.08, 1.6)
      }
    }
    this.last = g
  }
  stop() {
    this.master?.gain.setTargetAtTime(0, this.c!.currentTime, 0.05)
    this.silence()
    this.departed = undefined
    this.clock = 0
    this.last = undefined
    this.stride = 0
  }
}
