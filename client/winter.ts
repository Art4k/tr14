import { screenPrint } from './edition.ts'
import { squall } from './squall.ts'
import * as T from 'three'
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
  snow: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  amount = 0
  drift = new T.Vector2()
  private lampVecs = Array.from({ length: 8 }, () => new T.Vector4(0, -100, 0, 0))
  private lampCols = Array.from({ length: 8 }, () => new T.Color(0xff9a3c))
  private lastBusPos = new T.Vector3()
  private lastTime = -1
  private moveVel = new T.Vector3()
  private resolution = new T.Vector2(1280, 720)
  private total = 62000

  constructor(scene: T.Scene) {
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

    const aPos = new Float32Array(this.total * 3)
    const aSeed = new Float32Array(this.total * 4)
    for (let i = 0; i < this.total; i++) {
      aPos[i * 3] = r()
      aPos[i * 3 + 1] = r()
      aPos[i * 3 + 2] = r()
      aSeed[i * 4] = r() // layer
      aSeed[i * 4 + 1] = r() // size / speed
      aSeed[i * 4 + 2] = r() // phase
      aSeed[i * 4 + 3] = r() // irregular wispy shape seed
    }
    g.setAttribute('aPos', new T.InstancedBufferAttribute(aPos, 3))
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(aSeed, 4))
    g.instanceCount = this.total

    const snowMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: {
        t: { value: 0 },
        ink: screenPrint,
        drift: { value: this.drift },
        ground: { value: 0 },
        bus: { value: new T.Matrix4() },
        hut: { value: new T.Vector3() },
        light: { value: 0 },
        mainBeam: { value: 0 },
        spacing: { value: 0.712 },
        wind: { value: 0 },
        uMoveVel: { value: this.moveVel },
        uResolution: { value: this.resolution },
        lampPos: { value: this.lampVecs },
        lampCol: { value: this.lampCols },
      },
      vertexShader: `
        attribute vec3 aPos;
        attribute vec4 aSeed;
        uniform float t, ground, light, wind, mainBeam, spacing;
        uniform vec2 drift;
        uniform bool ink;
        uniform mat4 bus;
        uniform vec3 hut;
        uniform vec3 uMoveVel;
        uniform vec2 uResolution;
        uniform vec4 lampPos[8];
        uniform vec3 lampCol[8];
        varying vec2 vUv;
        varying float vAlpha;
        varying float vStretch;
        varying float vBokeh;
        varying vec4 vSeed;
        varying vec3 vTint;

        void main() {
          vUv = uv;
          vSeed = aSeed;

          // 3 overlapping depth curtains: near (4.5–11.5 m, 28%), mid (11.5–24.0 m, 44%), far (24.0–42.0 m, 28%)
          float layer = aSeed.x;
          float size = layer < 0.28
            ? mix(4.5, 11.5, layer / 0.28)
            : layer < 0.72
              ? mix(11.5, 24.0, (layer - 0.28) / 0.44)
              : mix(24.0, 42.0, (layer - 0.72) / 0.28);

          float phase = aPos.z * 117.0 + aSeed.z * 6.2831;
          float speedSeed = aSeed.y;
          float fallSpeed = mix(1.24, 2.53, speedSeed);
          float baseWindX = 0.47 + wind * 5.3;
          float baseWindZ = 0.16 + wind * 1.48;
          float freqA = 0.96;
          float freqB = 0.42;
          float ampA = 0.72 + wind * 0.45;
          float ampB = 1.10;
          float freqZ = 0.78;
          float ampZ = 0.56 + wind * 0.36;

          float driftX = drift.x
            + sin(phase + t * freqA) * ampA
            + sin(t * freqB + aPos.y * 5.2 + layer * 9.0) * ampB;
          float driftZ = drift.y
            + cos(phase * 1.19 + t * freqZ) * ampZ;
          float fallY = -t * fallSpeed;

          // Analytical 3D velocity matching the exact position derivatives
          vec3 vel = vec3(
            baseWindX + cos(phase + t * freqA) * ampA * freqA + cos(t * freqB + aPos.y * 5.2 + layer * 9.0) * ampB * freqB,
            -fallSpeed,
            baseWindZ - sin(phase * 1.19 + t * freqZ) * ampZ * freqZ
          );

          vec3 camFocus = vec3(cameraPosition.x, max(cameraPosition.y + 1.4, size * 0.42 + ground), cameraPosition.z);
          vec3 p = aPos * size + vec3(driftX, fallY, driftZ);
          p = mod(p - camFocus + size * 0.5, size) - size * 0.5;
          vec3 v = p + camFocus;
          vec3 rel = v - cameraPosition;

          // Skip the per-lamp work outside the view. Leave a margin for
          // streaks and defocused flakes overlapping the screen edges.
          vec4 clip0 = projectionMatrix * viewMatrix * vec4(v, 1.0);
          vec3 b = (bus * vec4(v, 1.0)).xyz;
          if (clip0.w <= 0.15 || any(greaterThan(abs(clip0.xy), vec2(clip0.w * 1.15)))
            || v.y < ground - 0.8
            || (abs(b.x) < 1.26 && abs(b.z) < 5.56 && b.y < 3.22)
            || (abs(v.x - hut.x) < 3.15 && abs(v.z - hut.z) < 4.1 && v.y < hut.y + 3.59)) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          float distCam = length(rel);
          float edgeFade = (1.0 - smoothstep(0.28, 0.50, distCam / size)) * smoothstep(0.22, 0.95, distCam);
          if (edgeFade < 0.015) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          // Smooth sky-height attenuation so dark upper night sky isn't peppered with bright dots
          float skyAtten = 1.0 - smoothstep(5.0, 18.0, v.y - ground);

          // Only flakes in front of the bulbs catch the light. The higher
          // beam lights up a longer swathe of windblown snow.
          float reach = max(0.,-b.z-5.7);
          vec2 fromLamp = vec2(abs(b.x)-spacing,b.y-.83+reach*mix(.062,.016,mainBeam));
          float edge = length(fromLamp*vec2(1.,1.98))/(.21+.53*reach);
          float headBeam = light*smoothstep(.0,.48,reach)*(1.-smoothstep(.3,1.,edge))
                         * exp(-reach*mix(.111,.055,mainBeam));

          // Muted cool mist-blue in dark sky; warm amber-gold shimmer inside streetlamp & kiosk cones
          vec3 litColor = vec3(0.26, 0.31, 0.39);
          float lampBoost = 0.0;
          for (int i = 0; i < 8; i++) {
            float power = lampPos[i].w;
            if (power > 0.01) {
              vec3 d = v - lampPos[i].xyz;
              float distSq = dot(d, d);
              float below = 1.0 - smoothstep(-1.0, 2.2, d.y);
              float cone = below * power / (1.0 + distSq * 0.052 + dot(d.xz,d.xz) * 0.07);
              litColor += lampCol[i] * cone * 1.27;
              lampBoost += cone * 1.05;
            }
          }
          litColor = mix(litColor, vec3(1.0, 0.91, 0.74), clamp(headBeam * 1.8, 0.0, 0.96));
          vTint = clamp(litColor, 0.0, 1.75);

          // Low translucent opacity in darkness; rich glowing whirls inside lamp/headlight pools
          float baseAlpha = mix(0.135, 0.32, pow(speedSeed, 0.85)) * mix(0.42, 1.0, skyAtten);
          float lightGain = min(0.34, lampBoost * 0.30 + headBeam * 0.27);
          vAlpha = edgeFade * (baseAlpha + lightGain * (0.68 + 0.32 * speedSeed)) * (0.85 + 0.35 * wind);

          // Project position and velocity-shifted endpoint to compute true screen-space motion streak
          vec3 relVel = vel - uMoveVel;
          float shutter = mix(0.011, 0.029, wind);
          vec4 clip1 = projectionMatrix * viewMatrix * vec4(v + relVel * shutter, 1.0);
          if (clip1.w <= 0.15) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          vec2 ndc0 = clip0.xy / clip0.w;
          vec2 ndc1 = clip1.xy / clip1.w;
          vec2 pxVel = (ndc1 - ndc0) * uResolution * 0.5;
          float velLen = length(pxVel);
          vec2 dir = velLen > 0.01 ? pxVel / velLen : normalize(vec2(0.28 + wind * 0.25, -1.0));
          vec2 perp = vec2(-dir.y, dir.x);

          float nearBokeh = 1.0 - smoothstep(0.6, 3.6, distCam);
          float resScale = clamp(uResolution.y / 720.0, 0.65, 1.85);
          float fine = pow(speedSeed, 2.1);
          float widthPx = mix(1.08, 2.45, fine) * resScale * (1.0 + nearBokeh * .9);
          widthPx *= 1.0 - .34 * smoothstep(4., 17., distCam);
          float lenPx = widthPx + min(velLen, widthPx * (1.65 + 4.35 * wind));
          if (ink) {
            // Small, solid chips of unprinted paper against the petrol sky.
            widthPx = resScale * (1.55 + 3.9 * fine + nearBokeh * 1.8);
            lenPx = widthPx * 1.25;
            vTint = vec3(1.,.92,.78);
            vAlpha = edgeFade;
          }

          vStretch = clamp((lenPx / max(widthPx, 0.1) - 1.5) / 4.0, 0.0, 1.0);
          vBokeh = nearBokeh;

          vec2 quadOffsetPx = perp * (position.x * widthPx * 1.85) + dir * (position.y * lenPx * 1.35);
          vec2 finalNdc = ndc0 + quadOffsetPx * 2.0 / max(uResolution, vec2(1.0));
          gl_Position = vec4(finalNdc * clip0.w, clip0.z, clip0.w);
        }
      `,
      fragmentShader: `
        uniform bool ink;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vStretch;
        varying float vBokeh;
        varying vec4 vSeed;
        varying vec3 vTint;

        void main() {
          if (vAlpha < 0.008) discard;
          vec2 p = (vUv - 0.5) * 2.0; // [-1, 1], y along motion streak direction

          float d2 = dot(p,p);
          if (d2 > 1.) discard;
          if (ink) {
            float chip = dot(abs(p),vec2(.34,.21)) + d2;
            gl_FragColor = vec4(vTint, vAlpha * (1.-smoothstep(.59,.84,chip)));
            return;
          }
          // Motion softens the ends. Nearby flakes have broad, translucent edges.
          float taper = 1.0 - p.y*p.y;
          float d = p.x*p.x / (.66 + .33*taper) + p.y*p.y;
          float grain = .87 + .13 * sin(7.*p.y + vSeed.w * 6.28);
          float a = vAlpha * (1.-smoothstep(.0,.8,d)) * grain;
          a *= (1.-.48*vBokeh) * mix(1.,taper,.45*vStretch);
          if (a < 0.005) discard;
          gl_FragColor = vec4(vTint, clamp(a, 0.0, 0.82));
        }
      `,
    })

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
    lamps?: T.PointLight[],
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

    const u = this.snow.material.uniforms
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
          this.lampVecs[k].set(
            l.position.x,
            l.position.y,
            l.position.z,
            Math.min(1.8, l.intensity / 160),
          )
          this.lampCols[k].copy(l.color)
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
  }
}
