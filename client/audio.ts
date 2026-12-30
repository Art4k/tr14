import { dieselDrive } from '../shared/fleet.ts'
import type { Game } from '../shared/game.ts'
import { ground, shelteredAt } from '../shared/baltGeo.ts'
import { coord } from '../shared/expedition.ts'
import { position, nearby, phone, phoneAt } from '../shared/game.ts'
import { live } from '../shared/vehicle.ts'
import { elevation, dist, clamp } from '../shared/route.ts'

export class Sound {
  c?: AudioContext
  master!: GainNode
  noise!: AudioBuffer
  snowCrunch!: AudioBuffer
  winterAir!: AudioBuffer
  outside!: BiquadFilterNode
  source!: PannerNode
  reverb!: ConvolverNode
  reverbWet!: GainNode
  tracks: Record<string, { g: GainNode; o: OscillatorNode | BiquadFilterNode }> = {}
  last?: Game
  stride = 0
  lastWalk = 0
  lastTickT = 0
  stillFor = 0
  stepSide = 1
  stepCount = 0
  lastAbsClick = 0
  lastSignalTick = -1
  prevComp = [0, 0, 0, 0]
  // The clip for the first time 1615 moves in a shift.
  clip?: AudioBuffer
  playing?: AudioBufferSourceNode
  departed?: boolean
  // The payphone recording, heard from the booth while someone holds the receiver.
  call?: AudioBuffer
  line?: AudioBufferSourceNode
  booth?: PannerNode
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
    f.frequency.value = 11000
    f.connect(main)
    this.source = c.createPanner()
    this.source.refDistance = 4
    this.source.rolloffFactor = 1.4
    this.source.connect(f)
    // Short damped metallic-saloon impulse response for indoor/outdoor contrast.
    this.reverb = c.createConvolver()
    const irLen = Math.floor(c.sampleRate * 0.26)
    const ir = c.createBuffer(2, irLen, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const dst = ir.getChannelData(ch)
      for (let i = 0; i < irLen; i++) {
        const env = Math.exp((-i / irLen) * 6.5)
        dst[i] = (Math.random() * 2 - 1) * env * 0.35
      }
    }
    this.reverb.buffer = ir
    this.reverbWet = c.createGain()
    this.reverbWet.gain.value = 0
    this.source.connect(this.reverb)
    this.reverb.connect(this.reverbWet)
    this.reverbWet.connect(main)

    fetch('/departure.wav')
      .then((r) => r.arrayBuffer())
      .then((data) => c.decodeAudioData(data))
      .then((clip) => (this.clip = clip))
      .catch((e) => console.warn('departure.wav', e))
    fetch('/payphone.mp3')
      .then((r) => r.arrayBuffer())
      .then((data) => c.decodeAudioData(data))
      .then((clip) => (this.call = clip))
      .catch((e) => console.warn('payphone.mp3', e))
    this.booth = c.createPanner()
    this.booth.refDistance = 1.5
    this.booth.rolloffFactor = 1.6
    this.booth.positionX.value = phone.x
    this.booth.positionY.value = 1.5
    this.booth.positionZ.value = phone.z
    this.booth.connect(main)

    // Crisp noise buffer for short mechanical transients
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    // Granular cold-snow crunch buffer (3 s of stochastic ice-crystal micro-fractures + dry snow grain)
    const crunchLen = c.sampleRate * 3
    this.snowCrunch = c.createBuffer(1, crunchLen, c.sampleRate)
    const crunch = this.snowCrunch.getChannelData(0)
    let prev = 0,
      clusterEnv = 0.4,
      clusterHold = 0
    for (let i = 0; i < crunchLen; i++) {
      if (clusterHold <= 0) {
        // Collapsing pockets of snow crust every ~4–16 ms
        clusterHold = Math.floor(c.sampleRate * (0.004 + Math.random() * 0.012))
        clusterEnv = 0.22 + Math.pow(Math.random(), 1.8) * 0.95
      }
      clusterHold--
      const u = Math.random() * 2 - 1
      // Impulsive micro-fracture crackle + dry crystalline shear
      const snap = Math.sign(u) * Math.pow(Math.abs(u), 2.35) * 1.65
      const fine = (Math.random() * 2 - 1) * 0.35
      const raw = (snap + fine) * clusterEnv
      const crisp = raw - prev * 0.62
      prev = raw
      crunch[i] = clamp(crisp, -1, 1)
    }

    // Smooth, hushed pink/brown-filtered winter air bed (5 s seamless loop, zero harsh static)
    const airLen = c.sampleRate * 5
    this.winterAir = c.createBuffer(1, airLen, c.sampleRate)
    const air = this.winterAir.getChannelData(0)
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0
    for (let i = 0; i < airLen; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.969 * b2 + white * 0.153852
      b3 = 0.8665 * b3 + white * 0.3104856
      b4 = 0.55 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.016898
      air[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065
      b6 = white * 0.115926
    }
    // Crossfade loop seam so there is never an audible click every 5 seconds
    const fadeSamples = Math.floor(c.sampleRate * 0.25)
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      air[i] = air[i] * t + air[airLen - fadeSamples + i] * (1 - t)
    }

    for (const name of [
      'traction',
      'overtones',
      'thyristor',
      'diesel',
      'wind',
      'frost',
      'wireWind',
      'sleet',
      'tires',
      'slush',
      'hum',
      'breath',
      'tube',
      'compressor',
    ]) {
      const g = c.createGain()
      g.gain.value = 0
      let o: OscillatorNode | BiquadFilterNode
      if (['wind', 'frost', 'wireWind', 'sleet', 'tires', 'slush', 'breath'].includes(name)) {
        const n = c.createBufferSource()
        n.buffer =
          name === 'tires' || name === 'slush' || name === 'sleet' ? this.noise : this.winterAir
        n.loop = true
        o = c.createBiquadFilter()
        if (name === 'wind') {
          o.type = 'lowpass'
          o.Q.value = 0.65
        } else if (name === 'frost') {
          o.type = 'bandpass'
          o.Q.value = 2.4
        } else if (name === 'wireWind') {
          o.type = 'bandpass'
          o.Q.value = 6
        } else if (name === 'slush' || name === 'sleet') {
          o.type = 'bandpass'
          o.Q.value = 1.6
        } else {
          o.type = 'bandpass'
          o.Q.value = 1.1
        }
        n.connect(o)
        n.start()
      } else if (name === 'thyristor') {
        const osc = c.createOscillator()
        osc.type = 'sawtooth'
        osc.start()
        const bp = c.createBiquadFilter()
        bp.type = 'bandpass'
        bp.Q.value = 4.5
        osc.connect(bp)
        o = bp
        // Store base oscillator frequency coupling via a dedicated gain/offset by driving bp.frequency.
        osc.frequency.value = 240
      } else {
        o = c.createOscillator()
        if (name === 'diesel') {
          // A slightly uneven four-stroke cycle. Six firing pulses per two
          // revolutions, with strong second and third combustion harmonics.
          const real = new Float32Array(61),
            imag = new Float32Array(61)
          for (let k = 1; k < imag.length; k++) {
            for (let j = 0; j < 6; j++) {
              const phase = k * ((j * Math.PI) / 3 + 0.008 * Math.sin(j * 3.1))
              const weight = (1 + 0.09 * Math.sin(j * 2.7)) / (1 + (k / 13) ** 1.85)
              real[k] += weight * Math.cos(phase)
              imag[k] += weight * Math.sin(phase)
            }
          }
          o.setPeriodicWave(c.createPeriodicWave(real, imag))
        } else o.type = name === 'overtones' ? 'triangle' : 'sine'
        o.start()
      }
      o.connect(g)
      g.connect(
        name === 'wind' || name === 'frost' || name === 'wireWind'
          ? f
          : ['hum', 'breath', 'sleet'].includes(name)
            ? main
            : this.source,
      )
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
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.03)
    g.gain.setValueAtTime(0.28, t + 0.58)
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

  // Realistic multi-layer winter snow-crunch footstep (heel compression + granular crystal crunch +
  // cold-snow forefoot squeak + light toe brush), or muffled rubber-floor step inside the bus.
  footstep(inside: boolean, fast = false, concrete = false) {
    this.stepCount++
    if (!this.c || this.c.state === 'closed') return
    const c = this.c,
      t = c.currentTime
    this.stepSide = -this.stepSide
    const pitch = (this.stepSide < 0 ? 0.94 : 1.06) * (0.93 + Math.random() * 0.14)
    const spd = fast ? 0.84 : 1.0
    const amp = fast ? 1.16 : 1.0

    if (inside || concrete) {
      // Harder heels and a brighter reflected scuff on the stair treads.
      const off = Math.random() * 3.5
      const thud = c.createBufferSource()
      thud.buffer = this.winterAir
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime((concrete ? 490 : 220) * pitch, t)
      const g1 = c.createGain()
      g1.gain.setValueAtTime(0.0001, t)
      g1.gain.exponentialRampToValueAtTime(0.32 * amp, t + 0.008)
      g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.09 * spd)
      thud.connect(lp)
      lp.connect(g1)
      g1.connect(this.master)
      lp.connect(this.reverb)
      thud.start(t, off, 0.11)

      const scuff = c.createBufferSource()
      scuff.buffer = this.noise
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime((concrete ? 1630 : 680) * pitch, t + 0.012)
      bp.Q.value = 1.4
      const g2 = c.createGain()
      g2.gain.setValueAtTime(0.0001, t + 0.012)
      g2.gain.exponentialRampToValueAtTime(0.08 * amp, t + 0.024)
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.08 * spd)
      scuff.connect(bp)
      bp.connect(g2)
      g2.connect(this.master)
      if (concrete) g2.connect(this.reverb)
      scuff.start(t + 0.012, Math.random() * 2.4, 0.09)
      return
    }

    const off = Math.random() * 2.1

    // 1. Soft packed-snow heel compression thump (gives weight without synthetic tone)
    const thumpSrc = c.createBufferSource()
    thumpSrc.buffer = this.winterAir
    const thumpLP = c.createBiquadFilter()
    thumpLP.type = 'lowpass'
    thumpLP.frequency.setValueAtTime(215 * pitch, t)
    thumpLP.frequency.exponentialRampToValueAtTime(108 * pitch, t + 0.09 * spd)
    const thumpG = c.createGain()
    thumpG.gain.setValueAtTime(0.0001, t)
    thumpG.gain.exponentialRampToValueAtTime(0.32 * amp, t + 0.014)
    thumpG.gain.exponentialRampToValueAtTime(0.0001, t + 0.095 * spd)
    thumpSrc.connect(thumpLP)
    thumpLP.connect(thumpG)
    thumpG.connect(this.master)
    thumpSrc.start(t, Math.random() * 3.8, 0.12)

    // 2. Primary heel-strike granular snow crunch (pitch sweeps down as snow compacts beneath the boot)
    const heelSrc = c.createBufferSource()
    heelSrc.buffer = this.snowCrunch
    const heelBP = c.createBiquadFilter()
    heelBP.type = 'bandpass'
    heelBP.Q.value = 1.55
    heelBP.frequency.setValueAtTime(2250 * pitch, t + 0.005)
    heelBP.frequency.exponentialRampToValueAtTime(1420 * pitch, t + 0.115 * spd)
    const heelG = c.createGain()
    heelG.gain.setValueAtTime(0.0001, t + 0.005)
    heelG.gain.exponentialRampToValueAtTime(0.46 * amp, t + 0.022)
    heelG.gain.setValueAtTime(0.34 * amp, t + 0.044 * spd)
    heelG.gain.exponentialRampToValueAtTime(0.0001, t + 0.125 * spd)
    heelSrc.connect(heelBP)
    heelBP.connect(heelG)
    heelG.connect(this.master)
    heelSrc.start(t + 0.005, off, 0.14)

    // 3. Forefoot roll / cold-snow crystalline crunch-squeak
    const tFore = t + 0.046 * spd
    const foreSrc = c.createBufferSource()
    foreSrc.buffer = this.snowCrunch
    const foreBP = c.createBiquadFilter()
    foreBP.type = 'bandpass'
    foreBP.Q.value = 2.25
    foreBP.frequency.setValueAtTime(3550 * pitch, tFore)
    foreBP.frequency.exponentialRampToValueAtTime(2480 * pitch, tFore + 0.115 * spd)
    const foreG = c.createGain()
    foreG.gain.setValueAtTime(0.0001, tFore)
    foreG.gain.exponentialRampToValueAtTime(0.3 * amp, tFore + 0.024 * spd)
    foreG.gain.exponentialRampToValueAtTime(0.0001, tFore + 0.12 * spd)
    foreSrc.connect(foreBP)
    foreBP.connect(foreG)
    foreG.connect(this.master)
    foreSrc.start(tFore, (off + 0.65) % 2.4, 0.14)

    // 4. Subtle toe-lift loose powder brush
    const tToe = t + 0.108 * spd
    const toeSrc = c.createBufferSource()
    toeSrc.buffer = this.snowCrunch
    const toeHP = c.createBiquadFilter()
    toeHP.type = 'bandpass'
    toeHP.Q.value = 1.15
    toeHP.frequency.setValueAtTime(2900 * pitch, tToe)
    const toeG = c.createGain()
    toeG.gain.setValueAtTime(0.0001, tToe)
    toeG.gain.exponentialRampToValueAtTime(0.11 * amp, tToe + 0.018 * spd)
    toeG.gain.exponentialRampToValueAtTime(0.0001, tToe + 0.075 * spd)
    toeSrc.connect(toeHP)
    toeHP.connect(toeG)
    toeG.connect(this.master)
    toeSrc.start(tToe, (off + 1.35) % 2.4, 0.09)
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
    this.payphone(g)
    const c = this.c,
      t = c.currentTime,
      p = g.players[id],
      b = g.bus,
      point = position(g, p),
      before = this.last,
      old = before?.bus
    if (p.inside && before && before.time <= g.time) {
      for (const q of Object.values(g.players)) {
        if (q.stamped <= 0 || g.time - q.stamped > 1.3 || !before.players[q.id]) continue
        const strike = q.stamped + 0.89
        if (before.time < strike && g.time >= strike) {
          this.fx(1110, 0.17, 0.043, true, 0, true)
          this.fx(347, 0.075, 0.09, false, 0, true)
          this.fx(740, 0.12, 0.064, true, 0.125, true)
        }
      }
    }
    const a = (key: string, f: number, v: number) => {
      const { g, o } = this.tracks[key]
      g.gain.setTargetAtTime(v, t, 0.22)
      o.frequency.setTargetAtTime(f, t, 0.16)
    }
    this.master.gain.setTargetAtTime(volume, t, 0.05)
    const landing = b.district && !p.inside && !!shelteredAt(point, p.rise)
    this.outside.frequency.setTargetAtTime(
      landing ? 640 : p.inside ? 1150 : nearby(g, p) >= 0 ? 2200 : 10500,
      t,
      0.12,
    )
    this.reverbWet.gain.setTargetAtTime(landing ? 0.37 : p.inside ? 0.24 : 0, t, 0.1)
    const height = (x: number, z: number) => (b.district ? ground(x, z) : elevation(-z))
    const booth = phoneAt(g)
    this.booth?.setPosition(booth.x, 1.5 + height(booth.x, booth.z), booth.z)
    c.listener.setPosition(point.x, 1.6 + height(point.x, point.z) + (landing ? p.rise : 0), point.z)
    c.listener.setOrientation(-Math.sin(yaw), 0, -Math.cos(yaw), 0, 1, 0)
    this.source.setPosition(b.x, 1 + height(b.x, b.z), b.z)

    const speed = Math.abs(b.v),
      on = live(b, g.grid),
      gain = on ? 0.004 + clamp(b.acc, 0, 1) * 0.044 : 0

    // Slow, gentle breathing swells for silent winter night atmosphere (no harsh hiss or drones)
    const breeze = 0.55 + 0.45 * Math.sin(g.time * 0.21) * Math.cos(g.time * 0.09)
    const gust = 0.5 + 0.5 * Math.sin(g.time * 0.37 + 1.4)

    const diesel = b.model === 'ikarus'
    const rpm = diesel ? dieselDrive(b.v).rpm : 0
    const wobble = 1 + 0.008 * Math.sin(t * 21) + 0.006 * Math.sin(t * 7)
    a('diesel', (rpm * wobble) / 120, diesel && on ? 0.062 + gain * 2.4 + speed * 0.001 : 0)
    a(
      'traction',
      diesel ? (rpm * wobble) / 20 : 59 + speed * 21,
      diesel && on ? 0.021 + gain * 0.6 : gain,
    )
    a('overtones', diesel ? rpm / 10 : 112 + speed * 35, gain * 0.34)
    a(
      'thyristor',
      180 + speed * 78,
      !diesel && on ? Math.min(0.022, (0.004 + gain * 0.36) * Math.min(1, speed / 3 + 0.25)) : 0,
    )
    if (diesel && old && !old.power && b.power) {
      this.fx(314, 0.128, 0.39, true)
      this.fx(67, 0.102, 0.41)
    }
    if (!diesel && on && old && old.acc <= 0.28 && b.acc > 0.28) {
      this.fx(920, 0.06, 0.035, true)
    }
    const avgWet = b.dynamics.wheels.reduce((sum, w) => sum + w.wet, 0) / 4
    const avgDrag = b.dynamics.wheels.reduce((sum, w) => sum + w.drag, 0) / 4
    // Hushed low winter air + delicate distant snowfall whisper in the trees
    a('wind', 165 + breeze * 80 + g.storm * 120, (0.014 + g.storm * 0.048) * (0.72 + 0.28 * breeze))
    a('frost', 780 + gust * 260, (0.004 + g.storm * 0.015) * gust)
    a(
      'wireWind',
      640 + g.storm * 280,
      !p.inside && !b.district && !diesel ? Math.min(0.008, g.storm * 0.008 * gust) : 0,
    )
    a('sleet', 3100 + speed * 40, p.inside ? Math.min(0.014, g.storm * (0.004 + speed * 0.0008)) : 0)
    a('tires', 490 + speed * 22, speed * (0.009 + Math.min(0.008, avgDrag / 600000)))
    a('slush', 1350 + speed * 32, Math.min(0.035, avgWet * speed * 0.0032))
    a('tube', 101, b.cabin ? 0.002 : 0)
    a('compressor', 48 + Math.sin(t * 18) * 1.5, b.power && b.compressor ? 0.018 : 0)
    if (b.dynamics.wheels.some((w) => w.abs) && t - this.lastAbsClick > 0.085) {
      this.lastAbsClick = t
      this.fx(1850, 0.085, 0.032, true)
    }
    if (b.signal !== 0 && p.inside) {
      const tick = Math.floor(g.time * 3.2)
      if (tick !== this.lastSignalTick) {
        this.lastSignalTick = tick
        this.fx(tick % 2 === 0 ? 1420 : 1120, 0.055, 0.022, true, 0, true)
      }
    } else this.lastSignalTick = -1
    for (let i = 0; i < 4; i++) {
      const cVal = b.dynamics.wheels[i].compression
      if (before && cVal - this.prevComp[i] > 0.032) {
        this.fx(74, clamp((cVal - this.prevComp[i]) * 4, 0.05, 0.24), 0.14)
      }
      this.prevComp[i] = cVal
    }
    a(
      'hum',
      50,
      0.006 / (1 + dist(point, coord(Math.max(0, nearby(g, p)), b.branch, b.district)) * 0.8),
    )
    a('breath', 420, p.stamina < 58 || p.temp < 34.8 ? 0.018 * (1 + Math.sin(t * 2.8)) : 0)

    // Realistic snow-crunch footsteps synchronized with walking & sprinting cadence
    if (!before || p.walk < this.stride) {
      this.stride = p.walk
      this.lastWalk = p.walk
      this.lastTickT = t
      this.stillFor = 0
    } else {
      const dtReal = Math.max(0, t - this.lastTickT)
      const moved = p.walk - this.lastWalk
      if (moved > 0.002) {
        const fast = !p.inside && dtReal > 0.005 && moved / dtReal > 4.2
        const stepDist = landing ? 0.58 : p.inside ? 0.86 : fast ? 1.16 : 0.9
        if (this.stillFor > 0.32 && p.walk - this.stride < stepDist * 0.55) {
          this.stride = p.walk - stepDist * 0.58
        }
        this.stillFor = 0
        if (p.walk - this.stride >= stepDist) {
          this.footstep(p.inside, fast, landing)
          this.stride = p.walk
        }
      } else {
        this.stillFor += dtReal
      }
      this.lastWalk = p.walk
      this.lastTickT = t
    }
    if (before && old) {
      if (old.doors !== b.doors) {
        this.fx(1620, 0.24, 0.85, true)
        this.fx(86, 0.16, 0.19, false, 0.49)
      }
      if (
        old.power !== b.power ||
        old.lights !== b.lights ||
        old.highBeam !== b.highBeam ||
        old.cabin !== b.cabin ||
        old.glass !== b.glass
      ) {
        this.fx(484, 0.2, 0.08, true)
        this.fx(135, 0.15, 0.11)
      }
      if (b.horn > old.horn) this.honk()
      if (old.lineBar >= 0.6 && b.lineBar < 0.6) {
        const drop = clamp((old.lineBar - b.lineBar) / 4, 0.35, 1)
        this.fx(1380, 0.1 + 0.08 * drop, 0.28 + 0.26 * drop, true)
      }
      if (old.compressor && !b.compressor) this.fx(1760, 0.09, 0.32, true)
      if (b.poles.some((v, i) => old.poles[i] !== v)) {
        this.fx(3120, 0.42, 0.3, true)
        this.fx(260, 0.12, 0.16)
      }
      if (Math.floor(old.wipePhase * 2) !== Math.floor(b.wipePhase * 2)) this.fx(540, 0.065, 0.45, true)
      if (speed > 4 && Math.floor(old.travel / 12) !== Math.floor(b.travel / 12)) {
        this.fx(90, 0.04, 0.16)
        this.fx(1120, 0.042, 0.08, true)
      }
      if (g.mailTime > before.mailTime || g.mealTime > before.mealTime) {
        this.fx(619, 0.08, 0.23)
        this.fx(829, 0.06, 0.36, false, 0.125)
      }
      if (p.satchel >= 0 && before.players[id]?.satchel === -1) this.fx(234, 0.125, 0.23, true)
      if (g.event && g.event !== before.event) {
        if (g.event === 'warning')
          for (let j = 0; j < 3; j++) this.fx(732, 0.055, 0.15, false, j * 0.4, true)
        if (g.event === 'radio') this.fx(1640, 0.13, 2.2, true, 0, true)
        if (g.event === 'knock' || g.event === 'footsteps')
          for (let j = 0; j < 3; j++) this.fx(108, 0.11, 0.24, false, j * 0.448)
        if (g.event === 'alarm')
          for (let j = 0; j < 7; j++) this.fx(j % 2 ? 697 : 511, 0.02, 0.8, false, j * 0.67, true)
        if (g.event === 'dark') this.fx(210, 0.06, 1.5)
      }
    }
    this.last = g
  }

  stop() {
    this.master?.gain.setTargetAtTime(0, this.c!.currentTime, 0.05)
    this.silence()
    this.departed = undefined
    this.line?.stop()
    this.line = undefined
    this.clock = 0
    this.last = undefined
    this.stride = 0
    this.lastWalk = 0
    this.lastTickT = 0
    this.stillFor = 0
    this.lastAbsClick = 0
    this.lastSignalTick = -1
    this.prevComp.fill(0)
  }
  // Starts the recording when a receiver is lifted and stops it when the last one is put down.
  payphone(g: Game) {
    const c = this.c
    if (!c || !this.call || !this.booth) return
    const ringing = Object.values(g.players).some((p) => p.online && p.call)
    if (ringing && !this.line) {
      const src = (this.line = c.createBufferSource())
      src.buffer = this.call
      src.connect(this.booth)
      src.onended = () => {
        if (this.line === src) this.line = undefined
      }
      src.start()
    } else if (!ringing && this.line) {
      const src = this.line
      this.line = undefined
      src.stop()
    }
  }
}
