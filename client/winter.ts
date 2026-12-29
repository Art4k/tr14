import { lightCone } from './districtLights.ts'
import * as N from 'three/tsl'
import { screenPrint } from './edition.ts'
import { squall } from './squall.ts'
import * as T from 'three/webgpu'
import { ground } from '../shared/baltGeo.ts'
import { pref } from './text.ts'
import { rng } from './art.ts'
import { site, sites, elevation } from '../shared/route.ts'

// One batch of velocity-aligned flakes. The denser windblown layer is
// integrated to the visible surface in finish.ts.
export class Winter {
  private windTime = 0
  fog = new T.FogExp2(0x0b101b, 0.0185)
  mist = 0
  snow: T.Mesh<T.InstancedBufferGeometry, T.MeshBasicNodeMaterial>
  amount = 0
  drift = new T.Vector2()
  private lampVecs = Array.from({ length: 8 }, () => new T.Vector4(0, -100, 0, 0))
  private lampCones = Array.from({ length: 8 }, () => new T.Vector4())
  private lampCols = Array.from({ length: 8 }, () => new T.Vector3())
  private lastBusPos = new T.Vector3()
  private lastTime = -1
  private moveVel = new T.Vector3()
  private resolution = new T.Vector2(1280, 720)
  private total = 62000

  private readonly advance: (count: number) => void
  readonly uniforms = {
    t: N.uniform(0),
    wind: N.uniform(0),
    drift: N.uniform(this.drift),
    ground: N.uniform(0),
    bus: N.uniform(new T.Matrix4()),
    hut: N.uniform(new T.Vector3()),
    light: N.uniform(0),
    mainBeam: N.uniform(0),
    spacing: N.uniform(0.712),
    motion: N.uniform(this.moveVel),
    resolution: N.uniform(this.resolution),
    lampPos: N.uniformArray(this.lampVecs, 'vec4' as const),
    lampCone: N.uniformArray(this.lampCones, 'vec4' as const),
    lampCol: N.uniformArray(this.lampCols, 'vec3' as const),
  }

  constructor(scene: T.Scene, renderer: T.WebGPURenderer) {
    scene.fog = this.fog
    scene.background = this.fog.color

    const r = rng(269)
    const g = new T.InstancedBufferGeometry()
    // Base quad [-0.5, 0.5]^2 centered on origin
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    )
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    g.setIndex([0, 1, 2, 0, 2, 3])

    const aPos = new Float32Array(this.total * 4)
    const aSeed = new Float32Array(this.total * 4)
    for (let i = 0; i < this.total; i++) {
      aPos[i * 4] = r()
      aPos[i * 4 + 1] = r()
      aPos[i * 4 + 2] = r()
      aSeed[i * 4] = r() // layer
      aSeed[i * 4 + 1] = r() // size / speed
      aSeed[i * 4 + 2] = r() // phase
      aSeed[i * 4 + 3] = r() // irregular wispy shape seed
    }
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(aSeed, 4))
    g.instanceCount = this.total
    const u = this.uniforms
    // Analytic advection is deterministic across variable render rates, pause,
    // and changes of view. Differentiate the gusts for shutter-length streaks.
    function advect(pos: T.Node<'vec4'>, seed: T.Node<'vec4'>) {
      const size = N.float(4.5)
        .add(seed.x.min(0.28).mul(7 / 0.28))
        .add(
          seed.x
            .sub(0.28)
            .clamp(0, 0.44)
            .mul(12.5 / 0.44),
        )
        .add(
          seed.x
            .sub(0.72)
            .max(0)
            .mul(18 / 0.28),
        )
      const phase = pos.z.mul(117).add(seed.z.mul(2 * Math.PI))
      const fall = N.mix(1.24, 2.53, seed.y).negate()
      const a = phase.add(u.t.mul(0.96)),
        b = u.t.mul(0.42).add(pos.y.mul(5.2)).add(seed.x.mul(9))
      const c = phase.mul(1.19).add(u.t.mul(0.78))
      const ax = u.wind.mul(0.45).add(0.72),
        az = u.wind.mul(0.36).add(0.56)
      const shift = N.vec3(
        u.drift.x.add(a.sin().mul(ax)).add(b.sin().mul(1.1)),
        u.t.mul(fall),
        u.drift.y.add(c.cos().mul(az)),
      )
      const velocity = N.vec3(
        u.wind.mul(5.3).add(0.47).add(a.cos().mul(ax).mul(0.96)).add(b.cos().mul(0.462)),
        fall,
        u.wind.mul(1.48).add(0.16).sub(c.sin().mul(az).mul(0.78)),
      )
      return { location: N.vec4(pos.xyz.mul(size).add(shift), size), velocity }
    }
    const seed = N.attribute('aSeed', 'vec4')
    // A single dispatch feeds all cameras. Use aligned storage and bind
    // the output directly as instanced vertex data, without CPU readback.
    const positions = N.instancedArray(aPos, 'vec4'),
      seeds = N.instancedArray(aSeed, 'vec4')
    const locations = N.instancedArray(this.total, 'vec4'),
      velocities = N.instancedArray(this.total, 'vec4')
    const move = N.Fn(() => {
      const i = N.instanceIndex
      const flake = advect(positions.element(i), seeds.element(i))
      locations.element(i).assign(flake.location)
      velocities.element(i).assign(N.vec4(flake.velocity, 0))
    })().compute(this.total)
    this.advance = (count) => {
      move.count = count
      renderer.compute(move)
    }
    g.setAttribute('aLocation', locations.value)
    g.setAttribute('aVelocity', velocities.value)
    const state = {
      location: N.attribute('aLocation', 'vec4'),
      velocity: N.attribute('aVelocity', 'vec4').xyz,
    }
    const snowMat = new T.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      fog: false,
    })
    const size = state.location.w
    const camera = N.cameraPosition
    const focus = N.vec3(camera.x, camera.y.add(1.4).max(size.mul(0.42).add(u.ground)), camera.z)
    const world = state.location.xyz.sub(focus).div(size).add(0.5).fract().sub(0.5).mul(size).add(focus)
    const project = (point: T.Node<'vec3'>) =>
      N.cameraProjectionMatrix.mul(N.cameraViewMatrix.mul(N.vec4(point, 1)))
    const clip = project(world)
    const end = project(world.add(state.velocity.sub(u.motion).mul(N.mix(0.011, 0.029, u.wind))))
    const bus = u.bus.mul(N.vec4(world, 1)).xyz
    const hut = world.sub(u.hut)
    const indoors = bus.x
      .abs()
      .lessThan(1.26)
      .and(bus.z.abs().lessThan(5.56))
      .and(bus.y.lessThan(3.22))
      .or(hut.x.abs().lessThan(3.15).and(hut.z.abs().lessThan(4.1)).and(hut.y.lessThan(3.59)))
    const distance = world.sub(camera).length()
    const fade = N.smoothstep(0.28, 0.5, distance.div(size))
      .oneMinus()
      .mul(N.smoothstep(0.22, 0.95, distance))
    const visible = clip.w
      .min(end.w)
      .greaterThan(0.15)
      .and(indoors.not())
      .and(world.y.greaterThan(u.ground.sub(0.8)))
      .and(fade.greaterThan(0.015))
    const reach = bus.z.negate().sub(5.7).max(0)
    const fromLamp = N.vec2(
      bus.x.abs().sub(u.spacing),
      bus.y
        .sub(0.83)
        .add(reach.mul(N.mix(0.062, 0.016, u.mainBeam)))
        .mul(1.98),
    )
    const beamEdge = fromLamp.length().div(reach.mul(0.53).add(0.21))
    const head = u.light
      .mul(N.smoothstep(0, 0.48, reach))
      .mul(N.smoothstep(0.3, 1, beamEdge).oneMinus())
      .mul(reach.mul(N.mix(-0.111, -0.055, u.mainBeam)).exp())
    let lit: T.Node<'vec3'> = N.vec3(0.26, 0.31, 0.39),
      boost: T.Node<'float'> = N.float(0)
    for (let i = 0; i < this.lampVecs.length; i++) {
      const lamp = u.lampPos.element(i)
      const delta = world.sub(lamp.xyz)
      const axis = u.lampCone.element(i)
      const direction = delta.mul(N.inverseSqrt(delta.dot(delta).max(0.01)))
      const cone = N.smoothstep(0, 1, direction.dot(axis.xyz).sub(axis.w))
        .mul(lamp.w)
        .div(delta.dot(delta).mul(0.052).add(delta.xz.dot(delta.xz).mul(0.07)).add(1))
      lit = lit.add(u.lampCol.element(i).mul(cone.mul(1.27)))
      boost = boost.add(cone.mul(1.05))
    }
    const light = N.mix(lit, N.vec3(1, 0.91, 0.74), head.mul(1.8).min(0.96)).min(N.vec3(1.75))
    const sky = N.smoothstep(5, 18, world.y.sub(u.ground)).oneMinus()
    const base = N.mix(0.135, 0.32, seed.y.pow(0.85)).mul(N.mix(0.42, 1, sky))
    const gain = boost.mul(0.3).add(head.mul(0.27)).min(0.34).mul(seed.y.mul(0.32).add(0.68))
    const opacity = base.add(gain).mul(u.wind.mul(0.35).add(0.85))
    const tint = N.varying(screenPrint.select(N.vec3(1, 0.92, 0.78), light))
    const alpha = N.varying(fade.mul(screenPrint.select(N.float(1), opacity)))

    const delta = end.xy
      .div(end.w.max(0.15))
      .sub(clip.xy.div(clip.w.max(0.15)))
      .mul(u.resolution)
      .mul(0.5)
    const velocity = delta.length(),
      dir = velocity
        .greaterThan(0.01)
        .select(delta.div(velocity.max(0.01)), N.vec2(0.28, -1).normalize())
    const perp = N.vec2(dir.y.negate(), dir.x)
    const bokeh = N.smoothstep(0.6, 3.6, distance).oneMinus(),
      scale = u.resolution.y.div(720).clamp(0.65, 1.85)
    const fine = seed.y.pow(2.1)
    const natural = N.mix(1.08, 2.45, fine)
      .mul(bokeh.mul(0.9).add(1))
      .mul(N.smoothstep(4, 17, distance).mul(-0.34).add(1))
    const width = scale.mul(screenPrint.select(fine.mul(3.9).add(1.55).add(bokeh.mul(1.8)), natural))
    const length = width.add(
      screenPrint.select(width.mul(0.25), velocity.min(width.mul(u.wind.mul(4.35).add(1.65)))),
    )
    const offset = perp
      .mul(N.positionGeometry.x.mul(width).mul(1.85))
      .add(dir.mul(N.positionGeometry.y.mul(length).mul(1.35)))
    const xy = clip.xy.add(
      offset
        .mul(2)
        .div(u.resolution.max(N.vec2(1)))
        .mul(clip.w),
    )
    snowMat.vertexNode = visible.select(N.vec4(xy, clip.zw), N.vec4(2, 2, 2, 1))
    const stretch = N.varying(length.div(width.max(0.1)).sub(1.5).mul(0.25).saturate())
    const p = N.uv().sub(0.5).mul(2),
      taper = p.y.pow2().oneMinus()
    const chip = p.abs().dot(N.vec2(0.34, 0.21)).add(p.dot(p))
    const d = p.x.pow2().div(taper.mul(0.33).add(0.66)).add(p.y.pow2())
    const grain = p.y.mul(7).add(N.varying(seed.w).mul(6.28)).sin().mul(0.13).add(0.87)
    const softness = N.smoothstep(0, 0.8, d)
      .oneMinus()
      .mul(grain)
      .mul(N.varying(bokeh).mul(-0.48).add(1))
      .mul(N.mix(1, taper, stretch.mul(0.45)))
    snowMat.outputNode = N.vec4(
      tint,
      alpha.mul(screenPrint.select(N.smoothstep(0.59, 0.84, chip).oneMinus(), softness)).saturate(),
    )

    this.snow = new T.Mesh(g, snowMat)
    this.snow.frustumCulled = false
    this.snow.renderOrder = 10
    scene.add(this.snow)
  }

  update(
    t: number,
    storm: number,
    s: number,
    b: number,
    root: T.Object3D,
    lights: boolean,
    height: number,
    quality: number,
    lamps?: T.Light[],
    width?: number,
    focus?: { x: number; z: number },
  ) {
    const ink = screenPrint.value
    const { snow, wind, density, flakes, mist } = squall(storm, pref.weather, ink)
    const baseFog = focus ? Math.max(0.008, (0.0134 - quality * 0.0018) / pref.range) : 0.0168
    // Part of the distance fade now comes from the low mist in finish.ts.
    // Keep the original clear-air range when the player turns snowfall off.
    this.fog.density = baseFog * (ink ? 1 : 1 - 0.18 * snow) + density
    // Fully obscured geometry converges on the night horizon. Brightening
    // this colour in a gust used to paint solid white cutouts against clouds.
    this.fog.color.setHex(ink ? 0x213f4a : 0x1c2432)
    this.mist = mist
    // Integrate speed. Multiplying current wind by the entire shift duration
    // caused flakes to teleport each time a late-game gust began.
    const delta = t - this.lastTime
    this.windTime += delta > 0 && delta < 1 ? delta * wind : 0

    this.amount = snow
    this.drift.set(0.47 * t + 5.3 * this.windTime, 0.16 * t + 1.48 * this.windTime)
    root.updateMatrixWorld()

    // Smoothed clamped bus motion velocity for true screen-space snow motion blur while driving
    if (this.lastTime >= 0) {
      const dt = t - this.lastTime
      if (dt > 0.0001 && dt <= 0.25) {
        const dx = root.position.x - this.lastBusPos.x
        const dy = root.position.y - this.lastBusPos.y
        const dz = root.position.z - this.lastBusPos.z
        const distSq = dx * dx + dy * dy + dz * dz
        if (distSq > 25.0) {
          this.moveVel.set(0, 0, 0)
        } else {
          const invDt = 1 / dt
          const tx = T.MathUtils.clamp(dx * invDt, -12, 12)
          const ty = T.MathUtils.clamp(dy * invDt, -12, 12)
          const tz = T.MathUtils.clamp(dz * invDt, -12, 12)
          this.moveVel.x += (tx - this.moveVel.x) * 0.35
          this.moveVel.y += (ty - this.moveVel.y) * 0.35
          this.moveVel.z += (tz - this.moveVel.z) * 0.35
        }
      } else {
        this.moveVel.set(0, 0, 0)
      }
    }
    this.lastBusPos.copy(root.position)
    this.lastTime = t

    this.resolution.set(width ?? Math.round(height * (16 / 9)), Math.max(1, height))

    const u = this.uniforms
    u.bus.value.copy(root.matrixWorld).invert()
    u.wind.value = wind
    u.t.value = t
    u.light.value = +lights
    u.mainBeam.value = Number(!!root.userData.highBeam)
    u.spacing.value = root.userData.model === 'ikarus' ? 0.975 : 0.712
    const i = sites.findIndex((o) => Math.abs(o.s - s) < 32),
      p = site(Math.max(i, 0), b)
    u.hut.value.set(p.x, elevation(-p.z), p.z)
    if (focus) u.hut.value.set(0, -500, 0)
    u.ground.value = focus ? ground(focus.x, focus.z) : elevation(s)

    if (lamps) {
      for (let k = 0; k < 8; k++) {
        const l = lamps[k]
        if (l && l.intensity > 1) {
          lightCone(l, this.lampCones[k])
          this.lampVecs[k].set(
            l.position.x,
            l.position.y,
            l.position.z,
            Math.min(1.8, l.intensity / 160),
          )
          this.lampCols[k].set(l.color.r, l.color.g, l.color.b)
        } else {
          this.lampVecs[k].set(0, -100, 0, 0)
        }
      }
    }

    const tier = Math.max(0, Math.min(3, Math.round(quality)))
    const baseCount = [14000, 29500, 39800, 46500][tier]
    const count = Math.min(this.total, Math.floor(baseCount * flakes))
    this.snow.visible = count > 0
    this.snow.geometry.instanceCount = count
    if (count) this.advance(count)
  }
}
