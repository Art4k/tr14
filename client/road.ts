import { pref } from './text.ts'
import { screenPrint } from './edition.ts'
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
  // Procedural puddle/dew noise field for damp Baltic evening asphalt reflections (roughness 0.15 in shallow puddles)
  const puddleField = noise(w, h, rng(541))
  const crackField = new Float32Array(w * h)
  const surface = new Uint8ClampedArray(w * h * 4)

  // Rasterize procedural asphalt cracks into crackField so normal mapping carves crisp worn crevices
  const crackRng = rng(733)
  for (let c = 0; c < 48; c++) {
    let cx = 48 + crackRng() * (w - 96)
    let cy = crackRng() * h
    for (let seg = 0; seg < 9; seg++) {
      const nx = cx + (crackRng() - 0.5) * 58
      const ny = cy + (crackRng() - 0.18) * 44
      const steps = 48
      for (let st = 0; st <= steps; st++) {
        const px = Math.floor(cx + (nx - cx) * (st / steps))
        const py = ((Math.floor(cy + (ny - cy) * (st / steps)) % h) + h) % h
        if (px >= 1 && px < w - 1) {
          crackField[py * w + px] = 1.0
          if (px + 1 < w) crackField[py * w + px + 1] = Math.max(crackField[py * w + px + 1], 0.65)
        }
      }
      cx = nx
      cy = ny
    }
  }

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

        // Dirty brown-grey road slush & salt grit churned into rut walls & gutter berms (Photo 3!)
        const gutterDirt = T.MathUtils.smoothstep(absDx, curb * 0.62, curb) * (0.52 + 0.55 * dirtN)
        const slushWall = rutWall * (0.64 + 0.45 * dirtN)
        const dirt = Math.min(1, gutterDirt + slushWall * (0.36 + 0.65 * dirtN))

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

        // Shallow Baltic evening dew / meltwater puddles pooled in wheel ruts, potholes & low noise basins
        const puddleMask = T.MathUtils.smoothstep(
          puddleField[i] * 0.72 + groove * 0.45 + potDepth * 0.9 - snowPack * 0.88,
          0.56,
          0.78,
        )

        // Base coarse crushed-stone damp asphalt underneath (charcoal slate + warm mineral aggregate flecks)
        const fleck = grain > 0.34 ? 18 : grain < -0.36 ? -14 : 0
        const asphaltV = 48 - inPatch * 8 + patch * 28 + grain * 26 + fleck + (stripe ? 72 : 0)
        // Packed snowy surface (cold night blue-violet crevices vs bright sugary crests)
        const snowV = 188 + snowGrain * 48 + patch * 32 + grain * 22

        let rr = asphaltV * (1 - snowPack) + (snowV - 10) * snowPack
        let gg = (asphaltV + 2) * (1 - snowPack) + (snowV + 1) * snowPack
        let bb = (asphaltV + 6) * (1 - snowPack) + (snowV + 16) * snowPack

        // Blend crusty dirty brown-grey winter slush & sand/salt grit along rut lips and curbs
        if (dirt > 0.02) {
          const dMix = dirt * (0.44 + 0.38 * snowPack)
          rr = rr * (1 - dMix) + 86 * dMix
          gg = gg * (1 - dMix) + 76 * dMix
          bb = bb * (1 - dMix) + 66 * dMix
        }
        // Dampen & darken shallow puddle asphalt so wet puddles read richly against matte dry asphalt
        if (puddleMask > 0.01) {
          const darken = 1.0 - 0.36 * puddleMask
          rr *= darken
          gg *= darken
          bb *= darken
        }
        // Damp dark slush/water inside potholes
        if (potDepth > 0.01) {
          const pMix = Math.min(1, potDepth * 1.3)
          rr = rr * (1 - pMix) + 22 * pMix
          gg = gg * (1 - pMix) + 26 * pMix
          bb = bb * (1 - pMix) + 32 * pMix
        }

        img.data[i * 4] = Math.max(0, Math.min(255, rr))
        img.data[i * 4 + 1] = Math.max(0, Math.min(255, gg))
        img.data[i * 4 + 2] = Math.max(0, Math.min(255, bb))
        img.data[i * 4 + 3] = 255

        // Physical roughness map stored in normalMap.alpha:
        // - Damp worn aggregate ruts: 0.58–0.80
        // - Packed snow: 0.89–0.96
        // - Shallow puddles & potholes: 0.18–0.30 (gritty Baltic tarmac, never plastic mirror!)
        let roughVal =
          0.68 + 0.22 * snowPack + 0.06 * slushWall + 0.05 * dirt + 0.08 * patch + 0.05 * grain
        roughVal = Math.max(0.58, Math.min(0.96, roughVal))
        roughVal = T.MathUtils.lerp(roughVal, 0.18 + 0.12 * (1 - puddleMask), puddleMask)
        if (potDepth > 0.05) roughVal = Math.min(roughVal, 0.18 + (1 - potDepth) * 0.14)

        // Normal-map slopes for carved groove walls, lumpy snow grain, tire ripples & asphalt crack crevices
        const crackSlopeX =
          (crackField[y * w + ((x + 1) % w)] - crackField[y * w + ((x - 1 + w) % w)]) *
          54 *
          (1 - snowPack * 0.75)
        const crackSlopeY =
          (crackField[((y + 1) % h) * w + x] - crackField[((y - 1 + h) % h) * w + x]) *
          54 *
          (1 - snowPack * 0.75)
        const treadRipple = groove * Math.sin(y * 0.9 + x * 0.08) * 18
        const snowSlopeX =
          (field[y * w + ((x + 3) % w)] - field[y * w + ((x - 3 + w) % w)]) * (78 + 108 * snowPack)
        const snowSlopeY =
          (field[((y + 3) % h) * w + x] - field[((y - 3 + h) % h) * w + x]) * (78 + 108 * snowPack)
        // Lateral groove-wall normal slope so tire grooves visually carve deep shadows
        const gSlopeX =
          ((-2 * (dx - (0.64 + sway))) / 0.115) * gR1 +
          ((-2 * (dx - (2.06 + sway))) / 0.135) * gR2 +
          ((-2 * (dx - (-0.64 + sway * 0.7))) / 0.115) * gL1 +
          ((-2 * (dx - (-2.06 + sway * 0.7))) / 0.135) * gL2

        surface.set(
          [
            Math.max(
              0,
              Math.min(255, 128 + snowSlopeX + gSlopeX * 18 + crackSlopeX + grain * 24 + potRimX),
            ),
            Math.max(
              0,
              Math.min(255, 128 + snowSlopeY + treadRipple + crackSlopeY + (r() - 0.5) * 28 + potRimY),
            ),
            240,
            Math.max(38, Math.min(248, Math.round(255 * roughVal))),
          ],
          i * 4,
        )
      }
    }
    g.putImageData(img, 0, 0)

    // Curved overlapping winter tire tread arcs & chevron sipes along the grooves (no uniform bars!)
    for (let laneIdx = 0; laneIdx < 4; laneIdx++) {
      const lanePick = [0.64, 2.06, -0.64, -2.06][laneIdx]
      const baseX = (lanePick / (curb * 2) + 0.5) * w
      for (let arc = 0; arc < 10; arc++) {
        const ox = baseX + (r() - 0.5) * 90
        const phase = r() * 6.28
        const amp = 14 + r() * 24
        const dark = r() < 0.55
        g.strokeStyle = dark ? '#1c212832' : '#584e4328'
        g.lineWidth = 4 + r() * 6
        g.beginPath()
        for (let yy = 0; yy <= h; yy += 16) {
          const xx = ox + Math.sin((yy / h) * Math.PI * 2 + phase) * amp
          if (yy === 0) g.moveTo(xx, yy)
          else g.lineTo(xx, yy)
        }
        g.stroke()
        // Subtle chevron winter-tire sipe marks
        if (arc % 2 === 0) {
          g.lineWidth = 1.6
          g.strokeStyle = '#181c222a'
          for (let yy = 0; yy < h; yy += 22) {
            const xx = ox + Math.sin((yy / h) * Math.PI * 2 + phase) * amp
            g.beginPath()
            g.moveTo(xx - 10, yy - 5)
            g.lineTo(xx, yy + 3)
            g.lineTo(xx + 10, yy - 5)
            g.stroke()
          }
        }
      }
    }
    // Fine grit & slush streaks batched across 3 fixed fillStyle passes
    const gritX = () => {
      const lanePick = [0.64, 2.06, -0.64, -2.06][Math.floor(r() * 4)]
      return r() < 0.65 ? (lanePick / (curb * 2) + 0.5) * w + (r() - 0.5) * 165 : r() * w
    }
    g.fillStyle = '#1e232a36'
    for (let j = 0; j < 1764; j++) g.fillRect(gritX(), r() * h, 1.5 + r() * 3.5, 4 + r() * 28)
    g.fillStyle = '#64584a34'
    for (let j = 0; j < 1512; j++) g.fillRect(gritX(), r() * h, 1.5 + r() * 3.5, 4 + r() * 28)
    g.fillStyle = '#dde6f02a'
    for (let j = 0; j < 924; j++) g.fillRect(gritX(), r() * h, 1.5 + r() * 3.5, 4 + r() * 28)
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
    normalScale: new T.Vector2(1.42, 1.52),
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 1.32,
    vertexColors: true,
  })
  const target = new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const mirror = new T.PerspectiveCamera()
  const projection = { value: new T.Matrix4() },
    district = { value: false },
    enabled = { value: false }

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.streetReflection = { value: target.texture }
    shader.uniforms.reflectStreet = enabled
    shader.uniforms.streetProject = projection
    shader.uniforms.winterArterial = district
    shader.uniforms.ink = screenPrint
    shader.vertexShader =
      'uniform mat4 streetProject; varying vec4 streetUv; varying vec2 streetXZ;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
     #include <project_vertex>
     streetUv = streetProject * modelMatrix * vec4(transformed,1.);
     streetXZ = position.xz;
   `,
      )
    shader.fragmentShader =
      'uniform sampler2D streetReflection; uniform bool reflectStreet; varying vec4 streetUv; varying vec2 streetXZ; uniform bool winterArterial, ink;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec3 rNear = texture2D(map, vMapUv).rgb;
      vec3 rWide = texture2D(map, vMapUv * 0.23 + 0.37).rgb;
      // Salt and grime on arterial roads break the white ridges between
      // tracks. World-space variation stays continuous across adjoining ways.
      if(winterArterial) {
        vec3 churn = texture2D(map,streetXZ * vec2(.077,.059)).rgb;
        float coverage = smoothstep(.065,.48,rNear.b);
        float brine = clamp(.56+churn.r*.54+rWide.g*.34,.58,1.);
        rNear = mix(rNear*.84+vec3(.016,.017,.019),rNear*brine*.7+.032*churn,coverage);
        // Fresh snow settles between tyre paths. The original roughness mask
        // keeps the exposed wheel tracks wet where the lane is compacted.
        float crust = smoothstep(.10,.51,coverage*(.62 + churn.r));
        rNear = mix(rNear,vec3(.56,.60,.66),crust*(.37+.36*churn.b));
        rNear += .012*churn;
      }
      diffuseColor.rgb *= rNear * mix(vec3(1.0), rWide / 0.45, 0.24);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      vec4 asphalt = texture2D(normalMap,vNormalMapUv);
      float roughnessFactor = ink ? .89 : asphalt.a;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if (reflectStreet && streetUv.w > 0.05) {
        vec2 screen = .5+.5*streetUv.xy/streetUv.w;
        // The snow shader has already changed roughness for compressed
        // tracks, water and berms. Rougher films stretch highlights along
        // the road, still ice has a much sharper grazing reflection.
        float rough = smoothstep(.16,.60,roughnessFactor);
        float puddle = 1.-smoothstep(.21,.57,roughnessFactor);
        float edgeFade = smoothstep(.0,.18,screen.y)*(1.-smoothstep(.78,1.,screen.y))
                       * smoothstep(.0,.08,screen.x)*(1.-smoothstep(.92,1.,screen.x));
        float cosTheta = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float fresnel = .035 + .63 * pow(1.-cosTheta, 4.);
        float wet = puddle * fresnel * edgeFade;
        if (wet > .0001) {
          vec2 uv = screen + (asphalt.xy-.5)*vec2(.045,.15)*(1.+rough);
          float lod = .4 + 3.8*rough;
          vec2 dy = vec2(0., .0015+.026*rough);
          vec3 reflected = textureLod(streetReflection,uv,lod).rgb*.5;
          reflected += textureLod(streetReflection,uv+dy,lod).rgb*.25;
          reflected += textureLod(streetReflection,uv-dy,lod).rgb*.25;
          outgoingLight = mix(outgoingLight,min(reflected,vec3(6.)),wet);
        }
      }
      if (ink) {
        // Dark, relatively flat asphalt with broken ochre reflections.
        float lit = smoothstep(.025,.16,outgoingLight.r - outgoingLight.b);
        vec3 tar = vec3(.004,.01,.015) + rNear.g * vec3(.045,.065,.063);
        outgoingLight = mix(tar,vec3(.72,.37,.025),lit);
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
    ground: T.Object3D,
    time: number,
    datum = 0,
  ) {
    district.value = datum !== 0
    enabled.value = time >= 0 && pref.quality > 0 && !screenPrint.value
    if (!enabled.value) {
      last = -1
      return
    }
    const width = Math.min(renderer.domElement.width, [0, 640, 1024, 1920][pref.quality])
    const height = Math.max(2, Math.round(width / camera.aspect))
    const resized = target.width !== width || target.height !== height
    if (!resized && pref.quality === 1 && time >= last && time - last < 0.33) return
    if (resized) target.setSize(width, height)
    last = time
    mirror.copy(camera)
    mirror.position.y = 2 * datum + 0.018 - camera.position.y
    const dir = camera.getWorldDirection(new T.Vector3())
    dir.y *= -1
    // Preserve camera roll on a camber. Reflect the camera's up axis and
    // negate it to keep a right-handed camera basis.
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    mirror.up.x *= -1
    mirror.up.z *= -1
    mirror.lookAt(dir.add(mirror.position))
    mirror.updateMatrixWorld()
    projection.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const previous = renderer.getRenderTarget()
    const roadVisible = mat.visible,
      groundVisible = ground.visible
    mat.visible = ground.visible = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, mirror)
    } finally {
      renderer.setRenderTarget(previous)
      mat.visible = roadVisible
      ground.visible = groundVisible
    }
  }
  return { material: mat, reflect }
}
