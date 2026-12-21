import * as T from 'three'
import { ground } from '../shared/baltGeo.ts'
import { pref } from './text.ts'
import { rng, fade } from './art.ts'
import { site, sites, elevation } from '../shared/route.ts'

// Builds 3 open-ended concentric cylindrical shells merged into one BufferGeometry for volumetric
// falling snow-veil curtains (zero seams, 1 draw call).
function buildSnowVeilGeometry(radii: number[], height: number, segs: number) {
  const pos: number[] = []
  const uv: number[] = []
  const shell: number[] = []
  const idx: number[] = []
  let baseVert = 0
  for (let si = 0; si < radii.length; si++) {
    const r = radii[si]
    const sVal = radii.length > 1 ? si / (radii.length - 1) : 0
    for (let j = 0; j <= 1; j++) {
      const y = (j - 0.5) * height
      for (let i = 0; i <= segs; i++) {
        const u = i / segs
        const a = u * Math.PI * 2
        pos.push(Math.cos(a) * r, y, Math.sin(a) * r)
        uv.push(u * Math.max(2, Math.round(r * 0.25)), j)
        shell.push(sVal)
      }
    }
    const stride = segs + 1
    for (let i = 0; i < segs; i++) {
      const a = baseVert + i
      const b = a + 1
      const c = a + stride
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
    baseVert += stride * 2
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('aShell', new T.Float32BufferAttribute(shell, 1))
  g.setIndex(idx)
  return g
}

// Realistic 3-layer winter snowfall (no flat white flying dots):
// 1. Velocity-aligned feathery instanced snow wisps (InstancedBufferGeometry, 1 draw call) stretched
//    along each flake's true screen-space motion vector, subtle in dark sky & glowing in lamp cones.
// 2. Volumetric swirling falling snow-veil curtains (3 concentric FBM shells, 1 draw call).
// 3. Low-lying ground-skimming spindrift sprites across snowbanks and the street.
export class Winter {
  // Subtle exponential Baltic night mist (#0b101b, density kept within 0.015–0.025)
  fog = new T.FogExp2(0x0b101b, 0.0185)
  snow: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  veil: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  mist: T.Sprite[] = []
  private lampVecs = Array.from({ length: 8 }, () => new T.Vector4(0, -100, 0, 0))
  private lampCols = Array.from({ length: 8 }, () => new T.Color(0xff9a3c))
  private lastBusPos = new T.Vector3()
  private lastTime = -1
  private moveVel = new T.Vector3()
  private resolution = new T.Vector2(1280, 720)
  private total = 44000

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
      uniforms: {
        t: { value: 0 },
        ground: { value: 0 },
        bus: { value: new T.Matrix4() },
        hut: { value: new T.Vector3() },
        light: { value: 0 },
        wind: { value: 0 },
        uMoveVel: { value: this.moveVel },
        uResolution: { value: this.resolution },
        lampPos: { value: this.lampVecs },
        lampCol: { value: this.lampCols },
      },
      vertexShader: `
        attribute vec3 aPos;
        attribute vec4 aSeed;
        uniform float t, ground, light, wind;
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
          float fallSpeed = mix(1.35, 2.85, speedSeed) * (1.0 + wind * 0.58);
          float baseWindX = 1.15 + wind * 3.15;
          float baseWindZ = 0.38 + wind * 0.85;
          float freqA = 0.96;
          float freqB = 0.42;
          float ampA = 0.72 + wind * 0.45;
          float ampB = 1.10;
          float freqZ = 0.78;
          float ampZ = 0.56 + wind * 0.36;

          float driftX = t * baseWindX
            + sin(phase + t * freqA) * ampA
            + sin(t * freqB + aPos.y * 5.2 + layer * 9.0) * ampB;
          float driftZ = t * baseWindZ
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

          // Exclude snow underground, inside the trolleybus cabin, or inside shelter huts
          vec3 b = (bus * vec4(v, 1.0)).xyz;
          if (v.y < ground - 0.8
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
          float skyAtten = smoothstep(16.0, 3.8, v.y - ground);

          float headBeam = clamp(1.0 - length(vec3(abs(b.x) - 0.712, b.y - 0.85, b.z + 8.5) * vec3(0.18, 0.28, 0.08)), 0.0, 1.0) * light;

          // Muted cool mist-blue in dark sky; warm amber-gold shimmer inside streetlamp & kiosk cones
          vec3 litColor = vec3(0.24, 0.31, 0.43);
          float lampBoost = 0.0;
          for (int i = 0; i < 8; i++) {
            float power = lampPos[i].w;
            if (power > 0.01) {
              vec3 d = v - lampPos[i].xyz;
              float distSq = dot(d, d);
              float cone = power / (1.0 + distSq * 0.015);
              litColor += lampCol[i] * cone * 1.85;
              lampBoost += cone * 1.05;
            }
          }
          litColor = mix(litColor, vec3(1.0, 0.91, 0.74), clamp(headBeam * 1.8, 0.0, 0.96));
          vTint = clamp(litColor, 0.0, 1.75);

          // Low translucent opacity in darkness; rich glowing whirls inside lamp/headlight pools
          float baseAlpha = mix(0.06, 0.18, pow(speedSeed, 0.85)) * mix(0.42, 1.0, skyAtten);
          float lightGain = min(0.56, lampBoost * 0.46 + headBeam * 0.52);
          vAlpha = edgeFade * (baseAlpha + lightGain * (0.68 + 0.32 * speedSeed)) * (0.85 + 0.35 * wind);

          // Project position and velocity-shifted endpoint to compute true screen-space motion streak
          vec3 relVel = vel - uMoveVel;
          float shutter = mix(0.048, 0.082, clamp(wind, 0.0, 1.0));
          vec4 clip0 = projectionMatrix * viewMatrix * vec4(v, 1.0);
          vec4 clip1 = projectionMatrix * viewMatrix * vec4(v + relVel * shutter, 1.0);
          if (clip0.w <= 0.15 || clip1.w <= 0.15) {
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

          // Delicate width (0.9–2.2 px typical; soft bokeh up to 4.2 px only when very close < 3.5 m)
          float nearBokeh = 1.0 - smoothstep(0.6, 3.6, distCam);
          float resScale = clamp(uResolution.y / 720.0, 0.65, 1.85);
          float fineW = mix(0.95, 2.25, pow(speedSeed, 1.65)) * resScale;
          float widthPx = mix(fineW, min(4.2 * resScale, fineW * 2.1), nearBokeh * 0.85);
          float stretchRatio = clamp(mix(1.5, 5.5, clamp(velLen / (10.5 * resScale), 0.0, 1.0)), 1.5, 5.5);
          // Very close bokeh flakes widen slightly & soften rather than sharp needles
          stretchRatio = mix(stretchRatio, max(1.6, stretchRatio * 0.58), nearBokeh * 0.72);
          float lenPx = max(widthPx * stretchRatio, min(velLen * 1.15, widthPx * 5.8));
          // Keep distant flakes ultra-delicate so they blend into atmospheric snow mist
          float distFadePx = mix(1.0, 0.62, smoothstep(12.0, 34.0, distCam));
          widthPx *= distFadePx;
          lenPx *= distFadePx;

          vStretch = clamp((lenPx / max(widthPx, 0.1) - 1.5) / 4.0, 0.0, 1.0);
          vBokeh = nearBokeh;

          vec2 quadOffsetPx = perp * (position.x * widthPx * 1.85) + dir * (position.y * lenPx * 1.35);
          vec2 finalNdc = ndc0 + quadOffsetPx * 2.0 / max(uResolution, vec2(1.0));
          gl_Position = vec4(finalNdc * clip0.w, clip0.z, clip0.w);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying float vAlpha;
        varying float vStretch;
        varying float vBokeh;
        varying vec4 vSeed;
        varying vec3 vTint;

        void main() {
          if (vAlpha < 0.008) discard;
          vec2 p = (vUv - 0.5) * 2.0; // [-1, 1], y along motion streak direction

          // Irregular multi-lobe feathery snow-wisp silhouette (never a uniform round dot!)
          float ang = atan(p.y, p.x);
          float phase = vSeed.w * 6.2831;
          float lobes = 0.76
            + 0.18 * sin(ang * 3.0 + phase)
            + 0.12 * cos(ang * 5.0 - phase * 1.7 + vSeed.z * 4.0)
            + 0.08 * sin(p.x * 4.5 + p.y * 3.2 + phase);

          // Soft directional motion-blur taper along the velocity axis (p.y)
          float taper = 1.0 - smoothstep(0.0, 1.0, abs(p.y));
          float crossWidth = mix(0.92, 0.58 + 0.36 * taper, vStretch);
          float d = length(vec2(p.x / max(crossWidth, 0.25), p.y));
          float wisp = 1.0 - smoothstep(0.05, clamp(lobes * 0.96, 0.42, 1.02), d);

          // Extra soft feathery falloff on close bokeh flakes
          float softPow = mix(1.35, 2.25, vBokeh * 0.65 + (1.0 - vStretch) * 0.35);
          float edgeBlur = pow(max(wisp, 0.0001), softPow) * mix(1.0, 0.35 + 0.65 * taper, vStretch);

          // Subtle crystalline core modulation so streaks feel airy & textured
          float grain = 0.78 + 0.22 * sin(p.y * 9.0 + phase * 2.1);
          float a = vAlpha * edgeBlur * grain;
          if (a < 0.005) discard;
          gl_FragColor = vec4(vTint, clamp(a, 0.0, 0.82));
        }
      `,
    })

    this.snow = new T.Mesh(g, snowMat)
    this.snow.frustumCulled = false
    this.snow.renderOrder = 10
    scene.add(this.snow)

    // Layer 2: Volumetric swirling falling snow-veil curtains (3 concentric shells, 1 draw call)
    const veilGeo = buildSnowVeilGeometry([9.5, 19.0, 33.0], 22.0, 32)
    const veilMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      uniforms: {
        uTime: { value: 0 },
        uWind: { value: 0 },
        uGround: { value: 0 },
        uLight: { value: 0 },
        bus: { value: new T.Matrix4() },
        hut: { value: new T.Vector3() },
        lampPos: { value: this.lampVecs },
        lampCol: { value: this.lampCols },
      },
      vertexShader: `
        attribute float aShell;
        uniform float uGround;
        varying vec3 vWorld;
        varying float vShell;
        varying vec2 vUv;
        void main() {
          vShell = aShell;
          vUv = uv;
          vec3 wp = vec3(position.x + cameraPosition.x, position.y + uGround + 10.0, position.z + cameraPosition.z);
          vWorld = wp;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uWind, uGround, uLight;
        uniform mat4 bus;
        uniform vec3 hut;
        uniform vec4 lampPos[8];
        uniform vec3 lampCol[8];
        varying vec3 vWorld;
        varying float vShell;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbmVeil(vec2 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 3; i++) {
            v += a * vnoise(p);
            p = p * 2.07 + vec2(7.3, 13.1);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          // Exclude veil inside the trolleybus cabin or inside shelter huts
          vec3 b = (bus * vec4(vWorld, 1.0)).xyz;
          if ((abs(b.x) < 1.32 && abs(b.z) < 5.65 && b.y < 3.28)
            || (abs(vWorld.x - hut.x) < 3.2 && abs(vWorld.z - hut.z) < 4.15 && vWorld.y < hut.y + 3.6)) {
            discard;
          }

          // Vertical fade near bottom ground & top edge + gentle sky attenuation
          float vFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
          float hFade = smoothstep(17.0, 2.5, vWorld.y - uGround);

          // Soft isotropic/turbulent falling snow-haze clouds (no straight diagonal laser stripes!)
          float slant = 0.08 + uWind * 0.12;
          vec2 uvA = vec2(vUv.x * 3.4 + vUv.y * slant + uTime * (0.045 + uWind * 0.08), vUv.y * 2.2 + uTime * (0.16 + uWind * 0.12));
          vec2 uvB = vec2(vUv.x * 6.2 - vUv.y * slant * 0.5 + 0.37 + uTime * (0.07 + uWind * 0.11), vUv.y * 3.8 + uTime * (0.24 + uWind * 0.16) + vShell * 4.7);
          float sheetA = fbmVeil(uvA);
          float sheetB = fbmVeil(uvB);
          float wisp = smoothstep(0.32, 0.85, sheetA * 0.58 + sheetB * 0.42);

          // Cool desaturated night haze color gently catching nearby sodium streetlamps & headlights
          vec3 col = vec3(0.10, 0.14, 0.22);
          float glowBoost = 0.0;
          for (int i = 0; i < 8; i++) {
            float power = lampPos[i].w;
            if (power > 0.01) {
              vec3 d = vWorld - lampPos[i].xyz;
              float cone = power / (1.0 + dot(d, d) * 0.016);
              col += lampCol[i] * cone * 0.88;
              glowBoost += cone * 0.65;
            }
          }
          float headBeam = clamp(1.0 - length(vec3(abs(b.x) - 0.712, b.y - 0.85, b.z + 10.0) * vec3(0.18, 0.28, 0.08)), 0.0, 1.0) * uLight;
          col = mix(col, vec3(0.92, 0.82, 0.66), clamp(headBeam * 0.85, 0.0, 0.65));
          glowBoost += headBeam * 0.42;

          // Subtle translucent mist (0.008–0.022 ambient, up to 0.042 extra inside lamp pools)
          float shellW = mix(0.65, 1.0, vShell);
          float baseOp = mix(0.008, 0.022, clamp(uWind, 0.0, 1.0)) * shellW;
          float litOp = min(0.042, glowBoost * 0.036);
          float alpha = wisp * vFade * mix(0.32, 1.0, hFade) * (baseOp + litOp);
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(clamp(col, 0.0, 1.05), clamp(alpha, 0.0, 0.068));
        }
      `,
    })
    this.veil = new T.Mesh(veilGeo, veilMat)
    this.veil.frustumCulled = false
    this.veil.renderOrder = 9
    scene.add(this.veil)

    // Layer 3: Low-lying ground-skimming spindrift sprites
    const tex = fade()
    for (let i = 0; i < 22; i++) {
      const f = new T.Sprite(
        new T.SpriteMaterial({
          map: tex,
          color: 0x2c3c56,
          transparent: true,
          opacity: 0.065,
          depthWrite: false,
        }),
      )
      f.scale.set(52, 3.2 + (i % 5), 1)
      scene.add(f)
      this.mist.push(f)
    }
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
    // Keep night mist density cleanly within 0.015–0.025 fading distant blocks into #0b101b.
    this.fog.density = focus
      ? Math.max(0.0078, (0.0134 - quality * 0.0018) / pref.range) + storm * 0.005
      : 0.0168 + storm * 0.0082
    this.fog.color.setHex(0x0b101b).lerp(new T.Color(0x131b2b), storm * 0.48)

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
    u.wind.value = storm
    u.t.value = t
    u.light.value = +lights
    const i = sites.findIndex((o) => Math.abs(o.s - s) < 32),
      p = site(Math.max(i, 0), b)
    u.hut.value.set(p.x, elevation(-p.z), p.z)
    if (focus) u.hut.value.set(0, -500, 0)
    u.ground.value = focus ? ground(focus.x, focus.z) : elevation(s)

    const vu = this.veil.material.uniforms
    vu.uTime.value = t
    vu.uWind.value = storm
    vu.uGround.value = u.ground.value
    vu.uLight.value = +lights
    vu.bus.value.copy(u.bus.value)
    vu.hut.value.copy(u.hut.value)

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
    // On integrated graphics keep instanced flakes and drifting mist but
    // skip the three full-screen fractal curtains. Medium uses one shell.
    this.veil.visible = pref.weather > 0 && (!focus || tier > 0)
    this.veil.geometry.setDrawRange(0, focus && tier === 1 ? 32 * 6 : Infinity)
    const baseCount = [focus ? 9500 : 18000, 24000, 34000, 44000][tier]
    const count = Math.min(this.total, Math.floor(baseCount * pref.weather * (0.85 + storm * 0.3)))
    this.snow.geometry.instanceCount = count

    this.mist.forEach((f, idx) => {
      const z = ((((idx * 97 + s + 150) % 300) + 300) % 300) - 150 - s
      f.position.set(
        (focus?.x ?? root.position.x) + 28 * Math.sin(t * 0.087 + idx * 8),
        (focus ? ground(focus.x, z) : elevation(-z)) + 0.55 + Math.sin(t * 0.069 + idx) * 0.52,
        z,
      )
      f.material.opacity = (0.065 + storm * 0.095) * Math.min(1, Math.abs(z + s) * 0.07)
    })
  }
}
