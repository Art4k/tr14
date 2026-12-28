import { screenPrint } from './edition.ts'
import * as T from 'three'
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

export function surfaces(mats: Record<string, T.MeshStandardMaterial>, diesel = false) {
  const paint = grit('cream'),
    metal = grit('metal'),
    glass = grit('glass')
  const night = { value: 1 }
  const probe = skyline()
  const bodyInk = diesel ? new T.Vector3(0.69, 0.32, 0.022) : new T.Vector3(0.32, 0.29, 0.23)
  const trimInk = diesel ? new T.Vector3(0.031, 0.051, 0.097) : new T.Vector3(0.51, 0.037, 0.019)
  for (const name of ['Skirt', 'Ivory', 'Scarlet']) {
    const m = mats[name]
    Object.assign(m, paint)
    m.roughness = 0.49
    m.onBeforeCompile = (shader) => {
      shader.uniforms.night = night
      shader.uniforms.ink = screenPrint
      shader.uniforms.enamel = { value: name === 'Ivory' ? bodyInk : trimInk }
      shader.vertexShader =
        'varying vec2 exposed;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n exposed=vec2(position.y, normal.y);',
        )
      shader.fragmentShader =
        'varying vec2 exposed; uniform float night; uniform vec3 enamel; uniform bool ink;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        vec3 pigment = texture2D(map,vMapUv).rgb;
        // The authoring UVs are planar projections at two metres per tile.
        float y = exposed.x;
        float soil = 1.0 - texture2D(map, vMapUv*vec2(.61,.33)).g;
        float runoff = exp(-12.*abs(1.76-y)) + exp(-15.*abs(.84-y));
        float splash = (1.0-smoothstep(.31,1.05,y)) * step(.26,y);
        diffuseColor.rgb *= mix(vec3(1.),pigment,.29+.23*splash+.17*runoff);
        diffuseColor.rgb *= max(vec3(.29),1.-vec3(.52,.73,.92)*(soil*(runoff*2.13+splash*.88)+splash*.17));
        // Wind strips the crown irregularly and leaves crust on the gutters.
        float roof = smoothstep(3.04,3.13,y + .08*soil);
        float ledge = 1.-smoothstep(.0,.034,abs(y-1.55));
        float rime = smoothstep(.1,.83,exposed.y + soil*.66) * max(roof,ledge);
        rime = max(rime,roof*smoothstep(.03,.29,soil));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.77,.8,.83)*pigment,night*rime);
      `,
          )
          .replace(
            '#include <lights_physical_fragment>',
            `
            #include <lights_physical_fragment>
            #ifdef USE_CLEARCOAT
              // Salt, road spray and accumulated rime break the top reflection.
              material.clearcoat *= 1.-clamp(rime+splash*.62+runoff*soil,0.,1.);
              material.clearcoatRoughness += .19*soil;
            #endif
          `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        if (ink) {
          vec3 plate = mix(enamel,vec3(.62,.67,.72),rime);
          outgoingLight = mix(plate,outgoingLight,.13);
        }
        #include <opaque_fragment>
      `,
          )
    }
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
    const base = m.onBeforeCompile
    m.onBeforeCompile = function (shader, renderer) {
      base.call(this, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        `
        #include <aomap_fragment>
        reflectedLight.directDiffuse *= mix(1.,ambientOcclusion,.79);
        reflectedLight.directSpecular *= ambientOcclusion;
      `,
      )
    }
    m.customProgramCacheKey = () => base.toString()
  }
  const m = mats.Glass
  m.customProgramCacheKey = () => (diesel ? 'ikarus-glass' : 'skoda-glass')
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
  m.onBeforeCompile = (shader) => {
    shader.uniforms.skyline = { value: probe }
    shader.uniforms.night = night
    shader.vertexShader =
      'varying vec3 pane; varying float outside;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      pane = position;
      outside = step(.0, dot(position.xz,normal.xz));
    `,
      )
    shader.fragmentShader =
      'uniform sampler2D skyline; uniform float night; varying vec3 pane; varying float outside;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye = normalize(vViewPosition);
      vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
      float rim = pow(1.-clamp(dot(normal,eye),0.,1.),3.);
      vec3 image = texture2D(skyline,equirectUv(ray)).rgb;
      float dirt = clamp(1.-texture2D(map,vMapUv).g,0.,1.);
      float frost = 1.-smoothstep(.0,.185,min(abs(pane.y-1.785),abs(pane.y-2.89)));
      float windscreen = 1.-step(${diesel ? '-5.2' : '-5.4'},pane.z);
      float film = clamp(dirt*.4+frost*(.12+.78*dirt),0.,1.)*(1.-.86*windscreen);
      // Keep the near-normal view down the road clear for the driver.
      float reflection = mix(.29+.48*rim,.34+.34*rim,windscreen)*mix(.26,1.,outside);
      float edge = outside*night*(1.-smoothstep(.0,.043+.065*dirt,abs(pane.y-1.755)));
      film += edge*(.34+.48*dirt);
      float visor = windscreen * smoothstep(2.67,2.69,pane.y);
      image *= 1.-.73*visor;
      vec3 tint = mix(vec3(.94,.94,1.),vec3(.14,.20,.33),night);
      outgoingLight = outgoingLight*.43 + tint * (image*reflection+vec3(.39,.42,.44)*film);
      outgoingLight += vec3(.16,.18,.19)*edge;
      diffuseColor.a = clamp(.31+.19*outside-.16*windscreen+.39*rim+film+.25*visor,.14,.87);
      ${
        diesel
          ? `// Curved front panes have a darker exterior reflection.
      diffuseColor.a = mix(diffuseColor.a, .52+.25*rim+.12*visor, outside*windscreen);
      outgoingLight *= 1.-outside*(.28+.12*windscreen);`
          : ''
      }
      #include <opaque_fragment>
    `,
      )
  }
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
