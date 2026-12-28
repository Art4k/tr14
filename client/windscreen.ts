import * as T from 'three'
import { bladeSweep, type Bus } from '../shared/vehicle.ts'
export function windscreen(root: T.Object3D, diesel = false) {
  // Snow and ice on the two raked front panes. The wipers only reach the area their blades sweep.
  const ice = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      snow: { value: 0 },
      frost: { value: 0 },
      light: { value: 0 },
      sweep: { value: 0 },
      water: { value: 0 },
      heat: { value: 0 },
      clock: { value: 0 },
    },
    vertexShader: `
 attribute float pane;
 varying vec3 at;
 varying vec2 coord;
 void main(){
 coord=uv;
 at=vec3(position.xy,pane);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 uniform float snow, frost, light, sweep, water, heat, clock;
 varying vec3 at;
 varying vec2 coord;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 void main(){
 // Blade path: a vertical blade carried by a .634 m parallel arm.
 float u=at.x-at.z*${diesel ? '.672' : '.528'};
 float y=at.y-${diesel ? '1.493' : '1.467'}-sqrt(max(0.,${diesel ? '.494' : '.402'}-u*u));
 float swept=${diesel ? 'smoothstep(-.393,-.365,u*at.z)*(1.-smoothstep(.39,.42,u*at.z))' : 'smoothstep(-.385,-.36,u)*(1.-smoothstep(.39,.415,u))'}
 *smoothstep(-.335,-.31,y)*(1.-smoothstep(.335,.36,y));
 float fine=noise(at.xy*95.),grain=noise(at.xy*21.)*.6+noise(at.xy*47.)*.4;
 // Invert the crank used for the animated pantograph. On the first
 // outbound stroke, keep accumulated snow ahead of the actual blade.
 float path=${diesel ? '(asin(clamp(u*at.z/.703,-1.,1.))+.585)/1.214' : '(.693-asin(clamp(u/.634,-1.,1.)))/1.323'};
 float wiped=swept*(1.-smoothstep(sweep-.008,sweep+.008,path));
 float warm=heat*(1.-smoothstep(.0,.82,coord.y+abs(coord.x-.5)*.49));
 float level=mix(max(snow,.32*(1.-warm)),snow,swept)*(1.-wiped);
 float flakes=smoothstep(1.-level,1.25-level,grain*.75+fine*.25)*min(1.,level*3.);
 vec2 e=min(coord,1.-coord)*vec2(1.02,1.35);
 float edge=min(min(e.x,e.y)/.5,1.);
 float ferns=noise(at.xy*vec2(13.,9.)+noise(at.xy*34.)*2.6);
 float rime=smoothstep(0.,.45,frost*1.75-edge*.8-ferns*.5-warm*.47)*(.8+.2*fine);
 float a=max(flakes*.86,rime*.93);
 vec3 c=mix(vec3(.5,.59,.68),vec3(.72,.77,.8),fine)*(.085+.13*light);
 // Meltwater beads collect on the glass. Vary their size, lane and
 // speed independently of frame rate. The rubber leaves fine arcing lines.
 vec2 cell=at.xy*vec2(65.,43.);
 cell.y+=clock*(.12+1.6*pow(hash(vec2(floor(cell.x),2.)),4.));
 float seed=hash(floor(cell));
 vec2 drop=fract(cell)-.5+.47*(vec2(seed,fract(seed*37.))-.5);
 float size=mix(.055,.185,fract(seed*17.));
 float bead=(1.-smoothstep(size-.04,size+.04,length(drop)))*step(.6,seed);
 float streak=swept*noise(vec2(path*2.,y*260.))*(1.-smoothstep(.0,.20,abs(path-sweep)));
 float film=min(1.,water*3.)*(bead*(1.-.78*wiped)+.29*streak);
 c=mix(c,vec3(.29,.32,.34)*(.25+.75*smoothstep(-size,size,drop.y)),film);
 gl_FragColor=vec4(c,max(a,film*.49));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const panes = [-1, 1].map((s) => {
    const geo = new T.PlaneGeometry(diesel ? 1.13 : 1.03, diesel ? 1.278 : 1.35, diesel ? 16 : 1),
      at = geo.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      const x = at.getX(i) + s * 0.59
      if (diesel)
        at.setXYZ(
          i,
          x,
          y + 2.268,
          -5.393 + y * 0.067 + 0.026 * x * x + 0.134 * Math.max(0, (Math.abs(x) - 1.015) / 0.202) ** 2,
        )
      else at.setXYZ(i, at.getX(i) + s * 0.542, y + 2.239, -5.52 + y * 0.061)
    }
    geo.setAttribute('pane', new T.Float32BufferAttribute(new Float32Array(at.count).fill(s), 1))
    const m = new T.Mesh(geo, ice)
    m.renderOrder = 1
    m.visible = false
    root.add(m)
    return m
  })
  return (snow: number, frost: number, cabin: boolean, visible: boolean, bus?: Bus, time = 0) => {
    panes.forEach((m) => (m.visible = visible))
    ice.uniforms.snow.value = snow
    ice.uniforms.frost.value = frost
    ice.uniforms.light.value = +cabin
    ice.uniforms.sweep.value = bladeSweep(bus?.wipePhase ?? 0)
    ice.uniforms.heat.value = bus?.glassHeat ?? 0
    ice.uniforms.water.value = bus?.water ?? 0
    ice.uniforms.clock.value = time
  }
}
