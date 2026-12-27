import { screenPrint } from './edition.ts'
import * as T from 'three'
import { rng } from './art.ts'
import { noise } from './road.ts'

// Vertical light shafts and steam share a small seamless noise texture. The
// horizontal axis follows each camera, including both rearward views.
const n = 128
const field = noise(n, n, rng(282))
export const turbulence = new T.DataTexture(
  Uint8Array.from(field, (v) => Math.round(v * 255)),
  n,
  n,
  T.RedFormat,
)
turbulence.wrapS = turbulence.wrapT = T.RepeatWrapping
turbulence.magFilter = turbulence.minFilter = T.LinearFilter
turbulence.needsUpdate = true
export const veil = new T.PlaneGeometry()
export const air = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  side: T.DoubleSide,
  forceSinglePass: true,
  uniforms: {
    ink: screenPrint,
    turbulence: { value: turbulence },
    time: { value: 0 },
    wind: { value: 0 },
  },
  vertexShader: `
    varying vec2 local;
    varying vec3 tint;
    varying float distanceXZ,phase,shaft;
    void main(){
      vec3 center = instanceMatrix[3].xyz;
      vec2 view = cameraPosition.xz - center.xz;
      distanceXZ = length(view);
      vec2 axis = vec2(view.y,-view.x)/max(.01,distanceXZ);
      vec3 point = center;
      point.xz += axis * position.x * instanceMatrix[0].x;
      point.y += position.y * instanceMatrix[1].y;
      local = uv;
      tint = instanceColor;
      shaft = step(5.,instanceMatrix[1].y);
      phase = center.x*.32+center.z*.07;
      gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }`,
  fragmentShader: `
    uniform sampler2D turbulence;
    uniform float time, wind;
    uniform bool ink;
    varying vec2 local;
    varying vec3 tint;
    varying float distanceXZ,phase,shaft;
    void main(){
      float y=local.y;
      float x=local.x-.5;
      float alpha;
      if(shaft>.5){
        float depth=1.-y;
        float width=.055+.32*depth;
        float lobe=exp(-2.8*x*x/(width*width));
        float dust=texture2D(turbulence,vec2(x*.27+time*.08+phase,y*.43+time*.1)).r;
        alpha=lobe*smoothstep(.0,.032,depth)*pow(y,.99)*(.20+.14*wind)*(.56+.88*dust);
        if(ink) {
          // A tapered screen of dots keeps the wall and windows visible
          // through the cone, even when the lamp is close to the camera.
          vec2 px=gl_FragCoord.xy;
          vec2 cell=fract(vec2(px.x+px.y,px.x-px.y)/6.)-.5;
          float dots=1.-smoothstep(.48*y,.48*y+.13,length(cell));
          float cone=1.-smoothstep(.63,.76,abs(x)/width);
          alpha=cone*dots*smoothstep(.04,.11,depth)*smoothstep(.28,.92,y)*.52;
        }
        alpha*=smoothstep(1.,6.,distanceXZ)*(1.-smoothstep(19.,76.,distanceXZ));
      }else{
        float a=texture2D(turbulence, vec2(x*.39+phase, y*.38-time*.11)).r;
        float curl=sin(time*1.14+phase+4.*y)*.055;
        x-=(curl+.22*wind)*y+(a-.5)*(.07+.35*y);
        float b=texture2D(turbulence,vec2(x*.42, y*.48-time*.14+phase)).r;
        float width=.057+.21*y;
        alpha=exp(-2.7*x*x/(width*width))*smoothstep(.0,.08,y)*(1.-smoothstep(.11,.98,y));
        alpha*=smoothstep(.21,.82,a*.4+b*.6)*.24*(1.-smoothstep(12.,38.,distanceXZ));
      }
      alpha*=1.-smoothstep(.36,.495,abs(local.x-.5));
      gl_FragColor=vec4(ink && shaft>.5 ? vec3(1.,.51,.03) : tint,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
