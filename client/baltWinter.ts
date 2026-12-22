import * as T from 'three'
import { canvas, rng } from './art.ts'
import { sidewalkSnowMat, snowVergeMat, trinkelesMap, parkingAsphalt } from './nature.ts'
import { noise as textureNoise } from './road.ts'

// Packed wind relief and scuffed crust. Use periodic samples at both ends
// so the direction of the small crests survives cell and texture boundaries.
function windMap() {
  const size = 512,
    r = rng(724),
    a = textureNoise(size, size, r)
  const data = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i,
        x = (i / size) * Math.PI * 2,
        z = (j / size) * Math.PI * 2
      const warp = 2.2 * Math.sin(z + x) + 1.2 * Math.cos(x * 3 - z * 2) + a[k] * 1.4
      const d = Math.sin(x * 5 + z + warp) + 0.4 * Math.cos(x * 13 + z * 4 + 2 * warp)
      data[k * 4] = Math.round(128 + 84 * d)
      data[k * 4 + 1] = Math.round(255 * a[k])
      data[k * 4 + 2] = Math.round(255 * r())
      data[k * 4 + 3] = 255
    }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
const wind = windMap()
export const powder = snowVergeMat.clone()
powder.normalScale.setScalar(0.82)
powder.onBeforeCompile = (shader) => {
  shader.uniforms.windDetail = { value: wind }
  shader.fragmentShader =
    'uniform sampler2D windDetail;\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 drift=texture2D(windDetail,vMapUv*0.52).rgb;
      float fluting=drift.r*0.54+texture2D(windDetail,vMapUv*1.54).r*0.46;
      float crust=smoothstep(.22,.74,fluting);
      diffuseColor.rgb *= mix(vec3(.64,.74,.85),vec3(1.13,1.10,1.04),crust);
      diffuseColor.rgb *= .91 + .2*drift.g;
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float melt=1.-smoothstep(.10,.51,vColor.b);
      roughnessFactor=mix(roughnessFactor, .24+.14*drift.g,melt);
    `,
      )
}

// Use the original boot sole relief. A second UV set in metre coordinates
// exposes the paving through compacted patches independently of path direction.
export const footSnow = sidewalkSnowMat.clone()
footSnow.onBeforeCompile = (shader) => {
  shader.uniforms.grit = { value: wind }
  shader.uniforms.pavers = { value: trinkelesMap }
  shader.vertexShader =
    'varying vec2 yard;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n yard=position.xz;',
    )
  shader.fragmentShader =
    'varying vec2 yard; uniform sampler2D grit, pavers;\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 pebble=texture2D(grit,yard*.13).rgb;
      float dirty=pebble.g*.55+texture2D(grit,yard*.52).g*.28+pebble.b*.17;
      float track=1.-smoothstep(.05,.21,abs(vMapUv.x-.51+.12*(pebble.r-.5)));
      float shoveled=smoothstep(.50,.67,dirty-.14+.18*track);
      vec3 stones=texture2D(pavers,yard*.23).rgb;
      vec3 boots=diffuseColor.rgb;
      diffuseColor.rgb=mix(boots,stones*vec3(.79,.73,.68)+.34*boots,shoveled);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.78,.70),track*dirty);
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.24+.26*pebble.g,shoveled);
    `,
      )
}

// A feathered brine fringe, milky ice crystals and branching hairline fractures
// surround a smoother centre. Instanced quads follow the local road grade.
export function thawMaterial(frozen: boolean) {
  const size = 384,
    r = rng(frozen ? 861 : 413),
    values = textureNoise(size, size, r)
  const rough = new Uint8Array(size * size * 4)
  const surface = canvas(size, size, (g) => {
    const pix = g.createImageData(size, size)
    for (let i = 0; i < values.length; i++) {
      const x = ((i % size) * 2) / size - 1,
        y = (Math.floor(i / size) * 2) / size - 1
      const angle = Math.atan2(y, x)
      const irregular =
        0.07 * Math.sin(5 * angle + 0.3) +
        0.08 * Math.sin(3 * angle + 1.4) +
        0.04 * Math.sin(9 * angle + 2)
      const edge = Math.hypot(x, y) + irregular + 0.65 * (values[i] - 0.5)
      const rim = T.MathUtils.smoothstep(edge, 0.4, 0.81)
      const frost = frozen ? Math.min(1, rim * 0.68 + Math.max(0, values[i] - 0.56) * 1.8) : 0
      const grit = (r() - 0.5) * (7 + rim * 59)
      const shade = (values[i] - 0.5) * 51 + grit
      const c = frozen
        ? [72 + 112 * frost, 87 + 106 * frost, 99 + 105 * frost]
        : [52 + 61 * rim, 49 + 55 * rim, 46 + 49 * rim]
      for (let j = 0; j < 3; j++) pix.data[i * 4 + j] = c[j] + shade
      pix.data[i * 4 + 3] =
        255 * (1 - T.MathUtils.smoothstep(edge, 0.52, 0.82)) * (frozen ? 0.88 : 0.72)
      rough[i * 4 + 1] = Math.round(255 * (0.14 + rim * 0.45 + values[i] * 0.1))
      rough[i * 4 + 3] = 255
    }
    g.putImageData(pix, 0, 0)
    if (!frozen) return
    g.globalCompositeOperation = 'source-atop'
    function crack(x: number, y: number, angle: number, n: number, width: number) {
      g.strokeStyle = 'rgba(218,237,245,0.54)'
      g.lineWidth = width
      g.beginPath()
      g.moveTo(x, y)
      for (let i = 0; i < n; i++) {
        const d = angle + (r() - 0.5) * 0.95
        x += Math.cos(d) * 9
        y += Math.sin(d) * 9
        g.lineTo(x, y)
      }
      g.stroke()
      if (width > 0.6) crack(x, y, angle + 0.89, 6, width * 0.57)
    }
    for (let j = 0; j < 6; j++)
      crack(143, 174, (j * Math.PI) / 3 + r() * 0.4, 7 + Math.floor(r() * 11), 0.78)
  })
  const sheen = new T.DataTexture(rough, size, size)
  sheen.flipY = true
  sheen.magFilter = T.LinearFilter
  sheen.minFilter = T.LinearMipmapLinearFilter
  sheen.generateMipmaps = true
  sheen.needsUpdate = true
  return new T.MeshStandardMaterial({
    map: surface,
    roughnessMap: sheen,
    roughness: 1,
    metalness: frozen ? 0.23 : 0.04,
    envMapIntensity: frozen ? 2.45 : 1.55,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
}
export const glaze = thawMaterial(true)
export const brine = thawMaterial(false)

export const grittedSnow = snowVergeMat.clone()
grittedSnow.onBeforeCompile = (shader) => {
  shader.uniforms.sand = { value: wind }
  shader.fragmentShader =
    'uniform sampler2D sand;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec3 grains=texture2D(sand,vMapUv*1.57).rgb;
      float exposed=1.-smoothstep(.27,.90,vColor.b+.65*(grains.g-.5));
      float gravel=smoothstep(.45,.83,grains.g*.7+grains.b*.3);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.053,.041)+vec3(.16,.104,.082)*gravel,
                            exposed*(.38+.58*gravel));
    `,
    )
}

// Break up the old high-contrast repeating car park texture on service lanes.
export const wornYard = parkingAsphalt.clone()
wornYard.onBeforeCompile = (shader) => {
  shader.uniforms.roadSalt = { value: wind }
  shader.fragmentShader =
    'uniform sampler2D roadSalt;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec3 salt=texture2D(roadSalt,vMapUv*.41).rgb;
      float crust=smoothstep(.34,.72,salt.g*.8+salt.r*.2);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.125,.127,.13),.44)
        + vec3(.08,.091,.099)*crust;
    `,
    )
}
