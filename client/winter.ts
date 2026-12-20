import * as T from 'three'
import { rng, fade } from './art.ts'
import { site, sites, elevation } from '../shared/route.ts'

// Heavy, multi-layered realistic winter snowfall (96,000 GPU points in a single draw call)
// with organic swirling gusts, depth-layered flake sizes, soft bokeh discs, and real dynamic
// warm golden-amber illumination inside streetlamp, kiosk, and bus headlight cones!
export class Winter {
  // Subtle exponential Baltic night mist (#0b101b, density kept within 0.015–0.025)
  fog = new T.FogExp2(0x0b101b, 0.0185)
  snow: T.Points<T.BufferGeometry, T.ShaderMaterial>
  mist: T.Sprite[] = []
  private lampVecs = Array.from({ length: 8 }, () => new T.Vector4(0, -100, 0, 0))
  private lampCols = Array.from({ length: 8 }, () => new T.Color(0xff9a3c))

  constructor(scene: T.Scene) {
    scene.fog = this.fog
    scene.background = this.fog.color
    const r = rng(269),
      g = new T.BufferGeometry(),
      a: number[] = [],
      seed: number[] = []
    const total = 96000
    for (let i = 0; i < total; i++) {
      a.push(r(), r(), r())
      seed.push(r(), r())
    }
    g.setAttribute('position', new T.Float32BufferAttribute(a, 3))
    g.setAttribute('aSeed', new T.Float32BufferAttribute(seed, 2))

    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        t: { value: 0 },
        ground: { value: 0 },
        bus: { value: new T.Matrix4() },
        hut: { value: new T.Vector3() },
        light: { value: 0 },
        wind: { value: 0 },
        res: { value: 1 },
        lampPos: { value: this.lampVecs },
        lampCol: { value: this.lampCols },
      },
      vertexShader: `
        attribute vec2 aSeed;
        uniform float t, ground, light, wind, res;
        uniform mat4 bus;
        uniform vec3 hut;
        uniform vec4 lampPos[8];
        uniform vec3 lampCol[8];
        varying float alpha;
        varying float softness;
        varying float streak;
        varying vec3 tint;
        void main() {
          // 3 overlapping depth curtains: dense foreground flakes, heavy mid snowfall, deep storm veil
          float layer = aSeed.x;
          float size = layer < 0.30
            ? mix(5.5, 12.5, layer / 0.30)
            : layer < 0.74
              ? mix(12.5, 25.5, (layer - 0.30) / 0.44)
              : mix(25.5, 44.0, (layer - 0.74) / 0.26);

          float phase = position.z * 117.0 + aSeed.y * 6.2831;
          float fallSpeed = mix(1.45, 3.10, aSeed.y) * (1.0 + wind * 0.55);
          // Realistic slanted winter drift + organic turbulent eddies & side-to-side flutter
          float driftX = t * (1.05 + wind * 2.65)
            + sin(phase + t * 1.05) * (0.78 + wind * 0.48)
            + sin(t * 0.44 + position.y * 5.2 + aSeed.x * 9.0) * 1.25;
          float driftZ = t * (0.36 + wind * 0.78)
            + cos(phase * 1.19 + t * 0.84) * (0.64 + wind * 0.40);
          float fallY = -t * fallSpeed;

          // Shift vertical wrap upward so ~90% of flakes stay above ground instead of wasted underground!
          vec3 camFocus = vec3(cameraPosition.x, max(cameraPosition.y + 1.5, size * 0.42+ground), cameraPosition.z);
          vec3 p = position * size + vec3(driftX, fallY, driftZ);
          p = mod(p - camFocus + size * 0.5, size) - size * 0.5;
          vec3 v = p + camFocus;
          vec3 rel = v - cameraPosition;

          // Exclude snow underground, inside the trolleybus cabin, or inside shelter huts
          vec3 b = (bus * vec4(v, 1.0)).xyz;
          if (v.y < ground-1.2
            || (abs(b.x) < 1.26 && abs(b.z) < 5.56 && b.y < 3.22)
            || (abs(v.x - hut.x) < 3.15 && abs(v.z - hut.z) < 4.1 && v.y < hut.y+3.59)) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            alpha = 0.0;
            return;
          }

          float distCam = length(rel);
          float edgeFade = (1.0 - smoothstep(0.28, 0.50, distCam / size)) * smoothstep(0.24, 1.05, distCam);
          if (edgeFade < 0.02) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            alpha = 0.0;
            return;
          }

          float headBeam = clamp(1.0 - length(vec3(abs(b.x) - 0.712, b.y - 0.85, b.z + 8.5) * vec3(0.18, 0.28, 0.08)), 0.0, 1.0) * light;

          // Keep unlit snowflakes dim against the #070b14 night sky so sodium-lit flakes stand out naturally.
          vec3 litColor = vec3(0.42, 0.50, 0.66);
          float lampBoost = 0.0;
          for (int i = 0; i < 8; i++) {
            float power = lampPos[i].w;
            if (power > 0.01) {
              vec3 d = v - lampPos[i].xyz;
              float distSq = dot(d, d);
              float cone = power / (1.0 + distSq * 0.018);
              litColor += lampCol[i] * cone * 1.65;
              lampBoost += cone * 0.92;
            }
          }
          litColor = mix(litColor, vec3(1.0, 0.91, 0.74), clamp(headBeam * 1.75, 0.0, 0.95));
          tint = clamp(litColor, 0.0, 1.75);

          // Natural variation: fine flakes in dark sky stay subtle, illuminated flakes in lamp cones shimmer brightly
          alpha = edgeFade * (0.48 + pow(aSeed.y, 0.75) * 0.46) * (1.0 + min(1.20, lampBoost + headBeam * 0.85));

          gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.0);
          // Power-law distribution: dense cloud of fine snow crystals + occasional soft mid/close flakes
          float basePx = mix(1.85, 6.8, pow(aSeed.y, 1.85));
          float ptSize = res * basePx / max(0.55, gl_Position.w * 0.26);
          gl_PointSize = clamp(ptSize, 1.5, 7.6);
          softness = smoothstep(2.2, 6.4, gl_PointSize);
          streak = clamp(0.22 + wind * 0.30 + aSeed.y * 0.15, 0.14, 0.48);
        }
      `,
      fragmentShader: `
        varying float alpha;
        varying float softness;
        varying float streak;
        varying vec3 tint;
        void main() {
          // Subtle slanted wind-fall elongation so flakes read as falling winter snow in motion
          vec2 uv = gl_PointCoord - 0.5;
          vec2 tilted = vec2(uv.x * 0.95 + uv.y * 0.30, -uv.x * 0.30 + uv.y * 0.95);
          tilted.x *= 1.0 + streak * 0.85;
          float r = length(tilted);
          if (r > 0.5) discard;
          float inner = mix(0.10, 0.02, softness);
          float shape = 1.0 - smoothstep(inner, 0.5, r);
          float a = alpha * pow(max(shape, 0.0001), mix(1.18, 1.95, softness));
          gl_FragColor = vec4(tint, clamp(a, 0.0, 0.95));
        }
      `,
    })
    this.snow = new T.Points(g, m)
    this.snow.frustumCulled = false
    scene.add(this.snow)

    const tex = fade()
    for (let i = 0; i < 24; i++) {
      const f = new T.Sprite(
        new T.SpriteMaterial({
          map: tex,
          color: 0x30405a,
          transparent: true,
          opacity: 0.09,
          depthWrite: false,
        }),
      )
      f.scale.set(48, 3 + (i % 5), 1)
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
  ) {
    // Keep night mist density cleanly within 0.015–0.025 fading distant blocks into #0b101b.
    this.fog.density = 0.0168 + storm * 0.0082
    this.fog.color.setHex(0x0b101b).lerp(new T.Color(0x131b2b), storm * 0.48)
    const u = this.snow.material.uniforms
    root.updateMatrixWorld()
    u.bus.value.copy(root.matrixWorld).invert()
    u.wind.value = storm
    u.t.value = t
    u.light.value = +lights
    u.res.value = height / 705
    const i = sites.findIndex((o) => Math.abs(o.s - s) < 32),
      p = site(Math.max(i, 0), b)
    u.hut.value.set(p.x, elevation(-p.z), p.z)
    u.ground.value = elevation(s)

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

    // Upward-biased snow volume keeps ~90% of particles visible above ground (~2x denser per particle!)
    const tier = Math.max(0, Math.min(3, Math.round(quality)))
    const baseCount = [36000, 58000, 76000, 96000][tier]
    const count = Math.min(96000, Math.floor(baseCount * (1 + storm * 0.32)))
    this.snow.geometry.setDrawRange(0, count)

    this.mist.forEach((f, idx) => {
      const z = ((((idx * 97 + s + 150) % 300) + 300) % 300) - 150 - s
      f.position.set(
        root.position.x + 28 * Math.sin(t * 0.087 + idx * 8),
        elevation(-z) + 0.6 + Math.sin(t * 0.069 + idx) * 0.56,
        z,
      )
      f.material.opacity = (0.09 + storm * 0.13) * Math.min(1, Math.abs(z + s) * 0.07)
    })
  }
}
