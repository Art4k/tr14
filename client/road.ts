import * as T from 'three'
import { canvas, rng } from './art.ts'
import { curb } from '../shared/obstacles.ts'

// Seamless multi-octave noise across 16 m road tiles.
export function noise(w: number, h: number, random: () => number) {
  const field = new Float32Array(w * h)
  for (const [nx, ny, weight] of [
    [16, 12, 0.43],
    [47, 30, 0.28],
    [114, 144, 0.18],
    [300, 312, 0.11],
  ]) {
    const sample = Float32Array.from({ length: nx * ny }, random)
    for (let y = 0; y < h; y++) {
      const v = (y / h) * ny,
        a = Math.floor(v),
        b = (a + 1) % ny
      for (let x = 0; x < w; x++) {
        const u = (x / w) * nx,
          i = Math.floor(u),
          j = (i + 1) % nx
        const top = sample[a * nx + i] * (1 - u + i) + sample[a * nx + j] * (u - i)
        const bottom = sample[b * nx + i] * (1 - u + i) + sample[b * nx + j] * (u - i)
        field[y * w + x] += weight * (top * (1 - v + a) + bottom * (v - a))
      }
    }
  }
  return field
}

// Deterministic 3D packed-snow elevation & deep carved tire-rut groove profile across the narrow road!
// dx is lateral offset from road centerline (-curb .. +curb), s is distance along route in metres.
export function roadSnowProfile(dx: number, s: number) {
  // Flat damp apron right inside the depot yard (s < 12), ramping organically into packed snow road
  const snowZone = T.MathUtils.smoothstep(s, 6, 18)
  // Gentle natural organic sway of the carved tire ruts along the street
  const swayR = 0.13 * Math.sin(s * 0.055) + 0.06 * Math.cos(s * 0.14 + 0.7)
  const swayL = 0.12 * Math.sin(s * 0.052 + 0.9) - 0.05 * Math.cos(s * 0.13)

  // Deep tire tracks carved down to slush/asphalt in both lanes (realistic European vehicle track gauge)
  const gR1 = Math.exp(-((dx - (0.64 + swayR)) ** 2) / 0.115)
  const gR2 = Math.exp(-((dx - (2.06 + swayR)) ** 2) / 0.135)
  const gL1 = Math.exp(-((dx - (-0.64 + swayL)) ** 2) / 0.115)
  const gL2 = Math.exp(-((dx - (-2.06 + swayL)) ** 2) / 0.135)
  const groove = Math.min(1, Math.max(gR1, gR2, gL1, gL2) * 1.18)

  // Lumpy packed winter snow undulations (multi-octave FBM so packed snow is NEVER flat!)
  const fbm =
    0.5 +
    0.26 * Math.sin(dx * 2.1 + s * 0.42) * Math.cos(dx * 1.3 - s * 0.29) +
    0.16 * Math.sin(dx * 4.4 - s * 0.95 + 1.1) +
    0.1 * Math.cos(dx * 7.8 + s * 1.85)

  // Raised center snow spine & between-wheel packed snow berms, dipping gently at the gutter so the
  // full 16-20 cm vertical concrete curb face (and broken chunks/joints) remain crisply visible!
  const centerCrown = Math.exp(-(dx * dx) / 0.34) * 0.048
  const midBerm = Math.exp(-((Math.abs(dx) - 1.35) ** 2) / 0.22) * 0.036
  const gutterShoulder = Math.exp(-((Math.abs(dx) - 2.68) ** 2) / 0.14) * 0.032
  const curbDrop = T.MathUtils.smoothstep(Math.abs(dx), curb - 0.36, curb)
  // Slight pushed-up slush/snow lips right on the edges of the deep tire grooves!
  const rutShoulder = Math.max(0, groove * (1 - groove) * 4.0) * 0.026

  const snowDepth =
    (0.052 + centerCrown + midBerm + gutterShoulder + 0.048 * fbm + rutShoulder) *
    (1 - groove * 0.9) *
    (1 - curbDrop * 0.72)
  const y = 0.008 + snowDepth * snowZone
  const snowCover = T.MathUtils.clamp(
    (1 - groove * 1.12) * snowZone + (fbm - 0.5) * 0.24 * snowZone - curbDrop * 0.35,
    0,
    1,
  )
  return { y, groove: groove * snowZone, snowCover, fbm }
}

export function road() {
  const w = 1024,
    h = 1024,
    r = rng(423)
  const field = noise(w, h, r)
  const dirtField = noise(w, h, rng(817))
  const fineSnow = noise(w, h, rng(929))
  const surface = new Uint8ClampedArray(w * h * 4)

  // Procedural baked potholes sitting right inside the carved tire ruts
  const potholes = Array.from({ length: 10 }, (_, idx) => {
    const lanePick = [0.64, 2.06, -0.64, -2.06][idx % 4]
    const px = (lanePick / (curb * 2) + 0.5) * w + (r() - 0.5) * 28
    return {
      x: px,
      y: ((idx + 0.35 + r() * 0.42) / 10) * h,
      rx: 18 + r() * 24,
      ry: 22 + r() * 30,
      phase: r() * 6.28,
    }
  })

  // Darker weathered asphalt patch repairs peeking through tire grooves
  const patches = Array.from({ length: 5 }, (_, idx) => ({
    x: 120 + r() * 720,
    y: ((idx + 0.25) / 5) * h,
    pw: 70 + r() * 110,
    ph: 80 + r() * 130,
  }))

  const map = canvas(w, h, (g) => {
    const img = g.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const sTile = (y / h) * 16
      const sway = 0.09 * Math.sin((y / h) * Math.PI * 2) + 0.04 * Math.cos((y / h) * Math.PI * 4)
      for (let x = 0; x < w; x++) {
        const i = w * y + x,
          patch = field[i] - 0.5,
          dirtN = dirtField[i],
          snowGrain = fineSnow[i] - 0.5,
          grain = r() - 0.5

        // Map texture x (0..w) directly to real road lateral coordinate (-curb .. +curb)!
        const dx = (x / w - 0.5) * (curb * 2)
        const absDx = Math.abs(dx)

        // Deep carved wheel ruts matching roadSnowProfile(dx, s)
        const gR1 = Math.exp(-((dx - (0.64 + sway)) ** 2) / 0.115)
        const gR2 = Math.exp(-((dx - (2.06 + sway)) ** 2) / 0.135)
        const gL1 = Math.exp(-((dx - (-0.64 + sway * 0.7)) ** 2) / 0.115)
        const gL2 = Math.exp(-((dx - (-2.06 + sway * 0.7)) ** 2) / 0.135)
        const groove = Math.min(1, Math.max(gR1, gR2, gL1, gL2) * 1.18)
        const rutWall = Math.max(0, groove * (1 - groove) * 4.0)

        const centerSpine = Math.exp(-(dx * dx) / 0.42) * 0.62
        const gutterSnow = Math.pow(absDx / curb, 3.0) * 0.95

        // Natural packed winter snow covers ~65-75% of the road, broken deeply along the tire grooves!
        let snowPack = T.MathUtils.smoothstep(
          0.59 +
            patch * 1.28 +
            snowGrain * 0.53 +
            centerSpine * 0.68 +
            gutterSnow -
            groove * 0.93 +
            grain * 0.26,
          0.18,
          0.66,
        )

        // Dirty brown-grey road slush & salt grit churned into rut walls & gutter edges
        const gutterDirt = T.MathUtils.smoothstep(absDx, curb * 0.68, curb) * (0.45 + 0.55 * dirtN)
        const slushWall = rutWall * (0.55 + 0.45 * dirtN)
        const dirt = Math.min(1, gutterDirt + slushWall * (0.32 + 0.65 * dirtN))

        let inPatch = 0
        for (const pa of patches) {
          if (x > pa.x && x < pa.x + pa.pw && y > pa.y && y < pa.y + pa.ph) {
            inPatch = 1
            break
          }
        }

        // Baked potholes peeking through the carved wheel ruts
        let potDepth = 0,
          potRimX = 0,
          potRimY = 0
        for (const ph of potholes) {
          const pdx = x - ph.x
          let pdy = y - ph.y
          if (pdy > h * 0.5) pdy -= h
          if (pdy < -h * 0.5) pdy += h
          if (Math.abs(pdx) > ph.rx * 1.5 || Math.abs(pdy) > ph.ry * 1.5) continue
          const ang = Math.atan2(pdy, pdx)
          const jag = 1 + 0.22 * Math.sin(ang * 3 + ph.phase) + 0.12 * Math.cos(ang * 5 - ph.phase)
          const rn = Math.hypot(pdx / (ph.rx * jag), pdy / (ph.ry * jag))
          if (rn < 1.22) {
            if (rn < 0.85) {
              potDepth = Math.max(potDepth, 1 - rn / 0.85)
              snowPack *= 0.08
            } else {
              const rim = 1 - Math.abs(rn - 0.96) / 0.26
              if (rim > 0) {
                potRimX += (pdx / (ph.rx + 1)) * rim * 68
                potRimY += (pdy / (ph.ry + 1)) * rim * 68
              }
            }
          }
        }

        // Subtle worn center dashed road marking barely peeking through snow gaps
        const stripe =
          sTile % 8 < 3.2 &&
          Math.abs(dx) < 0.075 &&
          snowPack < 0.45 &&
          patch + grain > -0.18 &&
          !inPatch

        // Base coarse damp asphalt underneath (dark charcoal grey, NOT black glass)
        const asphaltV = 55 - inPatch * 8 + patch * 32 + grain * 32 + (stripe ? 76 : 0)
        // Packed snowy surface (bright frosty winter white-blue with subtle lumpy shadow grain)
        const snowV = 194 + snowGrain * 42 + patch * 28 + grain * 18

        let rr = asphaltV * (1 - snowPack) + (snowV - 6) * snowPack
        let gg = (asphaltV + 2) * (1 - snowPack) + (snowV + 1) * snowPack
        let bb = (asphaltV + 6) * (1 - snowPack) + (snowV + 12) * snowPack

        // Blend realistic muddy brown-grey winter slush & sand/salt grit along rut lips and curbs!
        if (dirt > 0.02) {
          const dMix = dirt * (0.38 + 0.36 * snowPack)
          rr = rr * (1 - dMix) + 86 * dMix
          gg = gg * (1 - dMix) + 78 * dMix
          bb = bb * (1 - dMix) + 70 * dMix
        }
        // Damp dark slush/water inside potholes
        if (potDepth > 0.01) {
          const pMix = Math.min(1, potDepth * 1.3)
          rr = rr * (1 - pMix) + 28 * pMix
          gg = gg * (1 - pMix) + 32 * pMix
          bb = bb * (1 - pMix) + 38 * pMix
        }

        img.data[i * 4] = Math.max(0, Math.min(255, rr))
        img.data[i * 4 + 1] = Math.max(0, Math.min(255, gg))
        img.data[i * 4 + 2] = Math.max(0, Math.min(255, bb))
        img.data[i * 4 + 3] = 255

        // ULTRA-REALISTIC MATTE WINTER ROAD ROUGHNESS (no glossy mirror sheen!):
        // Packed snow: 0.90..0.97, slush walls: 0.76..0.88, damp gritty asphalt inside carved ruts: 0.62..0.76
        let roughVal =
          0.66 +
          0.3 * snowPack +
          0.12 * slushWall +
          0.08 * dirt +
          0.07 * patch +
          0.05 * grain -
          0.06 * groove
        if (potDepth > 0.05) roughVal = Math.min(roughVal, 0.38 + (1 - potDepth) * 0.16)

        // Deep normal-map slopes for carved groove walls + lumpy snow grain + tire tread ripples!
        const treadRipple = groove * Math.sin(y * 0.9 + x * 0.08) * 18
        const snowSlopeX =
          (field[y * w + ((x + 3) % w)] - field[y * w + ((x - 3 + w) % w)]) * (75 + 110 * snowPack)
        const snowSlopeY =
          (field[((y + 3) % h) * w + x] - field[((y - 3 + h) % h) * w + x]) * (75 + 110 * snowPack)
        // Lateral groove-wall normal slope so tire grooves visually carve deep shadows!
        const gSlopeX =
          ((-2 * (dx - (0.64 + sway))) / 0.115) * gR1 +
          ((-2 * (dx - (2.06 + sway))) / 0.135) * gR2 +
          ((-2 * (dx - (-0.64 + sway * 0.7))) / 0.115) * gL1 +
          ((-2 * (dx - (-2.06 + sway * 0.7))) / 0.135) * gL2

        surface.set(
          [
            Math.max(0, Math.min(255, 128 + snowSlopeX + gSlopeX * 18 + grain * 24 + potRimX)),
            Math.max(0, Math.min(255, 128 + snowSlopeY + treadRipple + (r() - 0.5) * 28 + potRimY)),
            240,
            Math.max(58, Math.min(248, 255 * roughVal)),
          ],
          i * 4,
        )
      }
    }
    g.putImageData(img, 0, 0)

    // Longitudinal tire tread striations, slush tracks & grit streaks carved along the grooves!
    for (let j = 0; j < 5600; j++) {
      const lanePick = [0.64, 2.06, -0.64, -2.06][j % 4]
      const nearRut = r() < 0.72
      const x = nearRut ? (lanePick / (curb * 2) + 0.5) * w + (r() - 0.5) * 145 : r() * w
      const y = r() * h
      g.fillStyle = r() < 0.42 ? '#1e232a36' : r() < 0.75 ? '#5c524730' : '#dde6f028'
      g.fillRect(x, y, 1.2 + r() * 3.0, 6 + r() * 110)
    }
    // Weathered tar-sealed winter asphalt cracks peeking through the carved grooves
    g.strokeStyle = '#12151a78'
    g.lineWidth = 2.0
    for (let c = 0; c < 44; c++) {
      let cx = 64 + r() * (w - 128),
        cy = r() * h
      g.beginPath()
      g.moveTo(cx, cy)
      for (let s = 0; s < 7; s++) {
        cx += (r() - 0.5) * 52
        cy += (r() - 0.18) * 38
        g.lineTo(cx, cy)
      }
      g.stroke()
    }
  })

  const normalMap = new T.DataTexture(new Uint8Array(surface.buffer), w, h)
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.anisotropy = 8
    texture.generateMipmaps = true
    texture.magFilter = T.LinearFilter
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.needsUpdate = true
  }
  normalMap.flipY = true

  const mat = new T.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new T.Vector2(1.06, 1.16),
    roughness: 0.78,
    metalness: 0.02,
    vertexColors: true,
  })
  const target = new T.WebGLRenderTarget(640, 360)
  const mirror = new T.PerspectiveCamera()
  const projection = { value: new T.Matrix4() },
    enabled = { value: false }

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.streetReflection = { value: target.texture }
    shader.uniforms.reflectStreet = enabled
    shader.uniforms.streetProject = projection
    shader.vertexShader =
      'uniform mat4 streetProject; varying vec4 streetUv;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
     #include <project_vertex>
     streetUv = streetProject * vec4(position,1.);
   `,
      )
    shader.fragmentShader =
      'uniform sampler2D streetReflection; uniform bool reflectStreet; varying vec4 streetUv;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      vec4 asphalt = texture2D(normalMap,vNormalMapUv);
      float roughnessFactor = asphalt.a;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if (reflectStreet && streetUv.w > 0.05) {
        vec2 screen = .5+.5*streetUv.xy/streetUv.w;
        vec2 shake = (asphalt.xy-.5)*vec2(.12,.45);
        vec2 sampleUv = clamp(screen + shake, vec2(0.002), vec2(0.998));
        float edgeFade = smoothstep(0.0, 0.30, screen.y) * (1.-smoothstep(0.72,1.0,screen.y))
                       * smoothstep(0.0, 0.08, screen.x) * (1.-smoothstep(0.92,1.0,screen.x));
        float glancing = 1.-max(0.,dot(normal,normalize(vViewPosition)));
        // Subtle damp-slush reflection ONLY inside dark bare tire grooves/puddles (0 on packed snow!)
        float wet = (1.-smoothstep(.47,.73,asphalt.a)) * (.03+.25*glancing*glancing) * edgeFade;
        vec3 reflection = texture2D(streetReflection,sampleUv).rgb;
        outgoingLight = mix(outgoingLight, reflection, wet);
      }
      #include <opaque_fragment>
    `,
        )
  }

  let last = -1
  function reflect(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    ground: T.Mesh,
    time: number,
  ) {
    enabled.value = time >= 0
    if (!enabled.value || (time >= last && time - last < 0.33 && mirror.aspect === camera.aspect))
      return
    last = time
    mirror.copy(camera)
    mirror.position.y = 0.018 - camera.position.y
    const dir = camera.getWorldDirection(new T.Vector3())
    dir.y *= -1
    mirror.lookAt(dir.add(mirror.position))
    mirror.updateMatrixWorld()
    projection.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    mat.visible = ground.visible = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    mat.visible = ground.visible = true
  }
  return { material: mat, reflect }
}
