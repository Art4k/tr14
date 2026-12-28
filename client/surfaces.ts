import {
  abs,
  clamp,
  dot,
  equirectUV,
  exp,
  float,
  materialAO,
  materialColor,
  max,
  min,
  mix,
  normalGeometry,
  normalView,
  output,
  positionGeometry,
  positionViewDirection,
  reflectVector,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { screenPrint } from './edition.ts'
import * as T from 'three/webgpu'
import { canvas, grit, rng } from './art.ts'

// A distant reflection probe for the winter skyline. Windows and overhead
// cables are drawn in angular coordinates, separate from dirt on the panes.
function skyline() {
  const rand = rng(301)
  const map = canvas(2048, 1024, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 1024)
    for (const [pos, color] of [
      [0, '#7291ab'],
      [0.44, '#e1e9f2'],
      [0.5, '#fff6ed'],
      [0.51, '#8e8881'],
      [1, '#595960'],
    ] as const)
      sky.addColorStop(pos, color)
    g.fillStyle = sky
    g.fillRect(0, 0, 2048, 1024)
    for (let x = 0; x < 2048;) {
      const w = 48 + rand() * 152,
        h = 24 + rand() * 151
      g.fillStyle = ['#a0978b', '#625958', '#434246', '#b8b2ad'][Math.floor(rand() * 4)]
      g.fillRect(x, 520 - h, w, h)
      g.fillStyle = '#414046'
      g.fillRect(x, 517 - h, w, 4)
      for (let j = 0; j < w - 15; j += 16)
        for (let y = 530 - h; y < 506; y += 18) {
          g.fillStyle = rand() > 0.94 ? '#ffe5b8' : rand() > 0.32 ? '#292e38' : '#6b7981'
          g.fillRect(x + j + 4, y, 11, 12)
        }
      x += w + rand() * 57
    }
    for (let x = -70; x < 2100; x += 193) {
      const h = 352 + rand() * 65
      g.strokeStyle = '#252027'
      g.lineWidth = 5
      g.beginPath()
      g.moveTo(x, 533)
      g.lineTo(x, h)
      g.stroke()
      for (const d of [0, 6]) {
        g.beginPath()
        g.moveTo(x, h + d)
        g.quadraticCurveTo(x + 127, h + 95 + d, x + 310, h + 9 + d)
        g.lineWidth = 1.3
        g.stroke()
      }
    }
  })
  map.wrapS = T.RepeatWrapping
  return map
}

function lampLens() {
  return canvas(256, 160, (g) => {
    const tint = g.createLinearGradient(0, 0, 0, 160)
    for (const [p, c] of [
      [0, '#494c4d'],
      [0.17, '#eae6d9'],
      [0.46, '#535459'],
      [0.55, '#8e8f91'],
      [0.76, '#fcf2d5'],
      [1, '#282d38'],
    ] as const)
      tint.addColorStop(p, c)
    g.fillStyle = tint
    g.fillRect(0, 0, 256, 160)
    for (let j = 0; j < 256; j += 9) {
      g.fillStyle = '#24252455'
      g.fillRect(j, 6, 2, 148)
      g.fillStyle = '#fff9'
      g.fillRect(j + 2, 6, 1, 148)
    }
    const bulb = g.createRadialGradient(127, 83, 4, 127, 83, 72)
    bulb.addColorStop(0, '#fffceb')
    bulb.addColorStop(0.24, '#ede2c193')
    bulb.addColorStop(1, '#6f655e00')
    g.fillStyle = bulb
    g.fillRect(0, 0, 256, 160)
  })
}

export function surfaces(mats: Record<string, T.MeshStandardNodeMaterial>, diesel = false) {
  const paint = grit('cream'),
    metal = grit('metal'),
    glass = grit('glass')
  const night = uniform(1)
  const probe = skyline()
  const bodyInk = diesel ? new T.Vector3(0.69, 0.32, 0.022) : new T.Vector3(0.32, 0.29, 0.23)
  const trimInk = diesel ? new T.Vector3(0.031, 0.051, 0.097) : new T.Vector3(0.51, 0.037, 0.019)
  for (const name of ['Skirt', 'Ivory', 'Scarlet']) {
    const m = mats[name]
    Object.assign(m, paint)
    m.roughness = 0.49
    const pigment = texture(paint.map).rgb
    const y = positionGeometry.y
    const soil = texture(paint.map, uv().mul(vec2(0.61, 0.33))).g.oneMinus()
    const runoff = exp(abs(y.sub(1.76)).mul(-12)).add(exp(abs(y.sub(0.84)).mul(-15)))
    const splash = smoothstep(0.31, 1.05, y).oneMinus().mul(step(0.26, y))
    const roof = smoothstep(3.04, 3.13, y.add(soil.mul(0.08)))
    const ledge = smoothstep(0, 0.034, abs(y.sub(1.55))).oneMinus()
    const rime = max(
      smoothstep(0.1, 0.83, normalGeometry.y.add(soil.mul(0.66))).mul(max(roof, ledge)),
      roof.mul(smoothstep(0.03, 0.29, soil)),
    )
    const grime = soil.mul(runoff.mul(2.13).add(splash.mul(0.88))).add(splash.mul(0.17))
    const base = uniform(m.color).rgb.mul(
      mix(vec3(1), pigment, splash.mul(0.23).add(runoff.mul(0.17)).add(0.29)),
    )
    m.colorNode = mix(
      base.mul(max(vec3(0.29), vec3(0.52, 0.73, 0.92).mul(grime).oneMinus())),
      vec3(0.77, 0.8, 0.83).mul(pigment),
      night.mul(rime),
    )
    if (m instanceof T.MeshPhysicalNodeMaterial) {
      // Salt and rime interrupt the top specular lobe.
      m.clearcoat = 0.36
      m.clearcoatNode = clamp(rime.add(splash.mul(0.62)).add(runoff.mul(soil)))
        .oneMinus()
        .mul(0.36)
      m.clearcoatRoughnessNode = soil.mul(0.19).add(0.25)
    }
    const plate = mix(uniform(name === 'Ivory' ? bodyInk : trimInk), vec3(0.62, 0.67, 0.72), rime)
    m.outputNode = screenPrint.select(vec4(mix(plate, output.rgb, 0.13), output.a), output)
  }
  for (const name of [
    'Steel',
    'Rim',
    'Rust',
    'Floor',
    'Vinyl',
    'Tire',
    'Leather',
    'Console',
    'Liner',
  ]) {
    const m = mats[name]
    Object.assign(m, metal)
    m.normalScale.setScalar(name === 'Tire' ? 1.8 : 0.48)
  }
  mats.Rim.color.set(0x75614e)
  mats.Liner.map = null
  mats.Steel.normalScale.setScalar(0.29)
  mats.Console.roughness = 0.38
  // The atlas represents short-range visibility near adjacent parts. Also
  // attenuate local fill light in crevices, without dimming the emissive lamps.
  for (const m of Object.values(mats)) {
    // Closed extrusions can cull their hidden faces. The wheel profiles
    // and flaked paint also contain open strips and need both sides.
    if (!['Tire', 'Rim', 'Salt', 'Rust', 'Scarlet'].includes(m.name)) m.side = T.FrontSide
    if (!m.aoMap) continue
    m.colorNode = (m.colorNode ? vec4(m.colorNode as T.Node<'vec3'>, 1) : materialColor).mul(
      vec4(vec3(mix(1, materialAO, 0.65)), 1),
    )
  }
  const m = mats.Glass
  Object.assign(m, glass)
  m.depthWrite = false
  m.transparent = true
  // Each pane is a closed thin solid. Blending its far face as well doubles
  // extinction and turns a row of otherwise clear windows opaque.
  m.side = T.FrontSide
  m.roughness = 0.165
  m.color.set(0x263336)
  // A noisy normal at this scale makes the reflected skyline shimmer.
  m.normalMap = null
  const pane = positionGeometry
  const outside = step(0, dot(pane.xz, normalGeometry.xz))
  const rim = clamp(dot(normalView, positionViewDirection)).oneMinus().pow(3)
  const dirt = texture(glass.map).g.oneMinus().saturate()
  const frost = smoothstep(0, 0.185, min(abs(pane.y.sub(1.785)), abs(pane.y.sub(2.89)))).oneMinus()
  const front = step(diesel ? -5.2 : -5.4, pane.z).oneMinus()
  const edge = outside
    .mul(night)
    .mul(smoothstep(0, dirt.mul(0.065).add(0.043), abs(pane.y.sub(1.755))).oneMinus())
  const film = clamp(dirt.mul(0.4).add(frost.mul(dirt.mul(0.78).add(0.12))))
    .mul(front.mul(0.86).oneMinus())
    .add(edge.mul(dirt.mul(0.48).add(0.34)))
  const visor = front.mul(smoothstep(2.67, 2.69, pane.y))
  const reflection = mix(rim.mul(0.48).add(0.29), rim.mul(0.34).add(0.34), front).mul(
    mix(0.26, 1, outside),
  )
  const image = texture(probe, equirectUV(reflectVector)).rgb.mul(visor.mul(0.73).oneMinus())
  const tint = mix(vec3(0.94, 0.94, 1), vec3(0.14, 0.2, 0.33), night)
  const light = output.rgb
    .mul(0.43)
    .add(tint.mul(image.mul(reflection).add(vec3(0.39, 0.42, 0.44).mul(film))))
    .add(vec3(0.16, 0.18, 0.19).mul(edge))
  const alpha = clamp(
    float(0.31)
      .add(outside.mul(0.19))
      .sub(front.mul(0.16))
      .add(rim.mul(0.39))
      .add(film)
      .add(visor.mul(0.25)),
    0.14,
    0.87,
  )
  m.outputNode = diesel
    ? vec4(
        light.mul(outside.mul(front.mul(0.12).add(0.28)).oneMinus()),
        mix(alpha, rim.mul(0.25).add(0.52).add(visor.mul(0.12)), outside.mul(front)),
      )
    : vec4(light, alpha)
  return { night, lens: lampLens() }
}

// One soft chassis footprint with tight contact patches under all four tyres.
export function footprint() {
  return canvas(256, 768, (g) => {
    g.scale(256 / 5.5, 768 / 15)
    g.translate(2.75, 7.5)
    const patch = (x: number, z: number, w: number, h: number, blur: number, alpha: number) => {
      g.filter = 'blur(' + blur + 'px)'
      g.fillStyle = 'rgba(4,5,8,' + alpha + ')'
      g.fillRect(x - w / 2, z - h / 2, w, h)
    }
    patch(0, 0, 3.39, 11.6, 22, 0.57)
    patch(0, 0, 2.5, 10.96, 9, 0.78)
    for (const z of [-3, 2.42])
      for (const x of [-1.06, 1.06]) {
        patch(x, z, 0.67, 1.07, 5, 0.82)
        patch(x, z, 0.41, 0.53, 1.7, 1)
      }
  })
}
