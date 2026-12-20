import * as T from 'three'
import { canvas, rng } from './art.ts'
import { noise } from './road.ts'
import { river } from '../shared/obstacles.ts'

// The bank lanterns and their reflected streaks share a phase in world metres.
export const spacing = 14
export const centre = (river[0] + river[1]) / 2
export const current = { value: 0 }
export function riverSurface() {
  const random = rng(618)
  const w = 1024,
    h = 512
  const flow = noise(w, h, random)
  const map = canvas(w, h, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    // Keep an open channel, with fragmented shelves of ice along the quieter edges.
    for (let i = 0; i < 870; i++) {
      const side = random() < 0.5 ? -1 : 1,
        u = random() * w
      const v = h * 0.5 + side * h * (0.5 - random() ** 3 * 0.47)
      const reach = Math.abs(v / h - 0.5)
      const size = 2 + random() ** 3 * (5 + reach * 83)
      const bright = 130 + random() * 84
      g.fillStyle = 'rgb(' + bright + ',0,0)'
      g.beginPath()
      for (let j = 0; j < 9; j++) {
        const a = (j * 2 * Math.PI) / 9
        const d = size * (0.43 + 0.75 * random())
        g.lineTo(u + 1.6 * d * Math.cos(a), v + d * Math.sin(a))
      }
      g.closePath()
      g.fill()
      g.strokeStyle = '#fc0000'
      g.lineWidth = 0.9
      g.stroke()
    }
    const pixels = g.getImageData(0, 0, w, h)
    for (let i = 0; i < flow.length; i++) {
      const j = i * 4
      pixels.data[j + 1] = flow[i] * 255
      pixels.data[j + 2] = random() * 255
    }
    g.putImageData(pixels, 0, 0)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.NoColorSpace
  const mat = new T.ShaderMaterial({
    uniforms: { sheet: { value: map }, clock: current, spacing: { value: spacing } },
    vertexShader: `
      varying vec3 at;
      void main(){
        at=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D sheet;
      uniform float clock,spacing;
      varying vec3 at;
      void main(){
        vec2 p=at.xz;
        vec2 uv=vec2(p.x/137.,(p.y+${centre.toFixed(1)})/84.+.5);
        vec2 ripples=vec2(p.x*.033,p.y*.19);
        float choppy=texture2D(sheet,ripples-vec2(clock*.013,clock*.019)).g-.5;
        float small=texture2D(sheet,ripples*1.77-vec2(clock*.024,0.)).g-.5;
        vec3 ice=texture2D(sheet,uv+vec2(.007,.009)*texture2D(sheet,uv*6.).gb).rgb;
        float frozen=smoothstep(.19,.62,ice.r);
        vec3 eye=normalize(cameraPosition-at);
        float grazing=pow(max(0.,1.-eye.y),3.);
        vec3 water=vec3(.011,.026,.041)*(.51+grazing*1.6+choppy+small*.43);
        // Intersect the reflected view direction with the row of embankment lights.
        float bank=eye.z>0.?-${(river[1] - 2).toFixed(1)}:-${(river[0] + 2).toFixed(1)};
        float dz=abs(bank-p.y);
        float hit=p.x-dz*eye.x/max(.1,abs(eye.z))+choppy*4.2+small*2.9;
        float gap=abs(fract(hit/spacing+.5)-.5)*spacing;
        float altitude=dz*eye.y/max(.1,abs(eye.z));
        float shimmer=exp(-gap*1.35-abs(altitude-7.5+small*13.)*.36);
        water+=vec3(.94,.44,.109)*shimmer*(.26+ice.b);
        vec3 snow=vec3(.125,.179,.235)*ice.r*(.28+ice.g+.46*ice.b);
        vec3 color=mix(water,snow,frozen);
        float haze=length(cameraPosition-at)*.022;
        gl_FragColor=vec4(mix(color,vec3(.045,.067,.103),1.-exp(-haze*haze)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(660, 84), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, -4.3, -centre)
  return mesh
}
