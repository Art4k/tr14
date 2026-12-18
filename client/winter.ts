import * as T from 'three'
import { V, rng, fade } from './art.ts'
import { site, sites } from '../shared/route.ts'
export class Winter {
  fog = new T.FogExp2(0x25364b, 0.015)
  snow: T.Points<T.BufferGeometry, T.ShaderMaterial>
  mist: T.Sprite[] = []
  constructor(scene: T.Scene) {
    scene.fog = this.fog
    scene.background = this.fog.color
    const r = rng(269),
      g = new T.BufferGeometry(),
      a = []
    for (let i = 0; i < 14500; i++) a.push(r(), r(), r())
    g.setAttribute('position', new T.Float32BufferAttribute(a, 3))
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        t: { value: 0 },
        bus: { value: new T.Matrix4() },
        hut: { value: new T.Vector3() },
        light: { value: 0 },
        wind: { value: 0 },
        res: { value: 1 },
      },
      vertexShader: `
 uniform float t,light,wind,res;
 uniform mat4 bus;
 uniform vec3 hut;
 varying float alpha;
 varying vec3 tint;
 void main(){
 float h=fract(position.x*1301.12);
 float size=mix(10.,46.,h*h);
 float a=position.z*123.0+t*.7;
 vec3 p=position*size+vec3(t*(.65+wind*1.36)+sin(a)+1.2*sin(.57*t+position.y*4.),-t*(.82+position.z*1.58),sin(a*1.27)+t*.19);
 p=mod(p-cameraPosition+size*.5,size)-size*.5;
 vec3 v=p+cameraPosition;
 vec3 b=(bus*vec4(v,1.)).xyz;
 float l=clamp(1.-length(vec3(abs(b.x)-.712,b.y-.8,b.z+7.)*vec3(.2,.3,.103)),0.,1.)*light;
 tint=mix(vec3(.64,.76,.88),vec3(1.,.86,.66),min(1.,l*1.92+smoothstep(4.,8.,v.y)*.45));
 alpha=(1.-smoothstep(.24,.56,length(p)/size))*(.4+position.y*.59)*smoothstep(.17,1.,length(p));
 if(v.y<0. || (abs(b.x)<1.26&&abs(b.z)<5.56&&b.y<3.22) || (abs(v.x-hut.x)<3.15&&abs(v.z-hut.z)<4.1&&v.y<3.59)) alpha=0.;
 gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
 gl_PointSize=clamp(res*(2.5+position.x*5.7)/max(.54,gl_Position.w*.26),1.3,5.7);
 }`,
      fragmentShader: `varying vec3 tint; varying float alpha; void main(){gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.07,.5,length(gl_PointCoord-.5))));}`,
    })
    this.snow = new T.Points(g, m)
    this.snow.frustumCulled = false
    scene.add(this.snow)
    const tex = fade()
    for (let i = 0; i < 19; i++) {
      const f = new T.Sprite(
        new T.SpriteMaterial({
          map: tex,
          color: 0x9baaba,
          transparent: true,
          opacity: 0.119,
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
  ) {
    this.fog.density = 0.0135 + storm * 0.019
    const u = this.snow.material.uniforms
    root.updateMatrixWorld()
    u.bus.value.copy(root.matrixWorld).invert()
    u.wind.value = storm
    u.t.value = t
    u.light.value = +lights
    u.res.value = height / 705
    const i = sites.findIndex((o) => Math.abs(o.s - s) < 32),
      p = site(Math.max(i, 0), b)
    u.hut.value.set(p.x, 0, p.z)
    this.snow.geometry.setDrawRange(0, Math.floor((4200 + quality * 1400) * (1 + storm * 0.67)))
    this.mist.forEach((f, i) => {
      const z = ((((i * 97 + s + 150) % 300) + 300) % 300) - 150 - s
      f.position.set(
        root.position.x + 28 * Math.sin(t * 0.087 + i * 8),
        0.6 + Math.sin(t * 0.069 + i) * 0.56,
        z,
      )
      f.material.opacity = (0.172 + storm * 0.239) * Math.min(1, Math.abs(z + s) * 0.07)
    })
  }
}
