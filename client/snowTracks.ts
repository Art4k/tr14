import * as T from 'three'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { relief, slurry, snowNode, type Snowpack } from '../shared/snowpack.ts'
import type { Point } from '../shared/route.ts'

// A moving 48 m window onto the room's sparse, world-anchored snow bed.
// R and G are the cut and berm heights in mm. B is churned water content.
// The two decks use independent halves, so a bus on the bridge cannot
// carve tracks through the street below. Sampling is linear at cell centres.
const n = 384,
  scale = C.snow.cell
const pixels = new Uint8Array(n * n * 2 * 4)
const texture = new T.DataTexture(pixels, n, 2 * n)
texture.magFilter = texture.minFilter = T.LinearFilter
texture.needsUpdate = true
const origin = { value: new T.Vector2() }
const active = { value: false }
let current: Snowpack | undefined
let left = 0,
  top = 0

export function updateTracks(bed?: Snowpack, focus?: Point) {
  active.value = !!(bed && bed.cells.size)
  if (!bed || !focus) {
    current = undefined
    return
  }
  const i = Math.round(focus.x / scale),
    j = Math.round(focus.z / scale)
  const rebuild =
    current !== bed || Math.abs(i - left - n / 2) > n / 6 || Math.abs(j - top - n / 2) > n / 6
  if (rebuild) {
    current = bed
    left = i - n / 2
    top = j - n / 2
    origin.value.set(left - 0.5, top - 0.5)
    texture.clearUpdateRanges()
    pixels.fill(0)
  }
  let changed = rebuild
  for (const key of rebuild ? bed.cells.keys() : bed.dirty) {
    const { i, j, upper } = snowNode(key)
    const x = i - left,
      z = j - top
    if (x < 0 || z < 0 || x >= n || z >= n) continue
    const k = 4 * (x + (z + Number(upper) * n) * n)
    const value = bed.cells.get(key) ?? 0
    const mm = Math.round(1000 * relief(value))
    pixels[k] = Math.max(0, -mm)
    pixels[k + 1] = Math.max(0, mm)
    pixels[k + 2] = Math.round(slurry(value) * 255)
    if (!rebuild) texture.addUpdateRange(k, 4)
    changed = true
  }
  bed.dirty.clear()
  if (changed) texture.needsUpdate = true
}

const sampling = `
uniform sampler2D rutMap;
uniform vec2 rutOrigin;
uniform bool rutsActive;
varying vec3 rutCoord;
vec3 snowRead(vec3 p) {
  vec2 edge = min(p.xy,1.-p.xy);
  if (!rutsActive || min(edge.x,edge.y)<.006) return vec3(0.);
  return texture2D(rutMap, vec2(p.x,(p.y+step(.5,p.z))*.5)).rgb *
    smoothstep(.006,.09,min(edge.x,edge.y));
}
float rutY(vec3 p){
  vec3 snow = snowRead(p);
  return (snow.g - snow.r) * .255;
}
`

// Share the displacement between the real street, the exposed snow below it
// and the shoulder. Reconstruct slopes at grid resolution even on a coarse LOD.
export function deformSnow(material: T.MeshStandardMaterial) {
  const prior = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => 'deform-' + key
  material.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer)
    Object.assign(shader.uniforms, {
      rutMap: { value: texture },
      rutOrigin: origin,
      rutsActive: active,
    })
    shader.vertexShader =
      sampling +
      'attribute float snowDeck;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      rutCoord = vec3((position.xz / ${scale} - rutOrigin) / ${n}., snowDeck);
      transformed.y += rutY(rutCoord);
      #include <project_vertex>
      `,
      )
    shader.fragmentShader =
      sampling +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec3 rut = snowRead(rutCoord);
      if (dot(rut,vec3(1.)) > 0.) {
        vec3 dxRut=vec3(1./${n}.,0.,0.);
        vec3 dzRut=vec3(0.,1./${n}.,0.);
        vec3 slope=vec3(rutY(rutCoord-dxRut)-rutY(rutCoord+dxRut),0.,
                        rutY(rutCoord-dzRut)-rutY(rutCoord+dzRut));
        normal=normalize(normal+mat3(viewMatrix)*slope / ${2 * scale});
        float grain=fract(sin(dot(floor(rutCoord.xy*1900.),vec2(12.9898,78.233)))*43758.55);
        float cut=smoothstep(.003,.136,rut.r);
        float berm=smoothstep(.003,.115,rut.g);
        // Dark, glossy packed channels, granular edges of displaced snow.
        diffuseColor.rgb=mix(diffuseColor.rgb, diffuseColor.rgb*.24+vec3(.014,.017,.021),
                             cut*(.76+.18*grain));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.033,.031),rut.b*.72);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.53,.58)*(.68+.48*grain),berm*.82);
        roughnessFactor=mix(roughnessFactor,.41-.24*rut.b,max(cut,rut.b));
        roughnessFactor=mix(roughnessFactor,.89,berm);
      }
      `,
      )
  }
}
