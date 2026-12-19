import * as T from 'three'
export function windscreen(root: T.Object3D) {
  // Snow and ice on the two raked front panes. The wipers only reach the area their blades sweep.
  const ice = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { snow: { value: 0 }, frost: { value: 0 }, light: { value: 0 } },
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
 uniform float snow, frost, light;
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
 float u=at.x-at.z*.528;
 float y=at.y-1.467-sqrt(max(0.,.402-u*u));
 float swept=smoothstep(-.385,-.36,u)*(1.-smoothstep(.39,.415,u))
 *smoothstep(-.335,-.31,y)*(1.-smoothstep(.335,.36,y));
 float fine=noise(at.xy*95.),grain=noise(at.xy*21.)*.6+noise(at.xy*47.)*.4;
 float level=mix(max(snow,.3),snow,swept);
 float flakes=smoothstep(1.-level,1.25-level,grain*.75+fine*.25)*min(1.,level*3.);
 vec2 e=min(coord,1.-coord)*vec2(1.02,1.35);
 float edge=min(min(e.x,e.y)/.5,1.);
 float ferns=noise(at.xy*vec2(13.,9.)+noise(at.xy*34.)*2.6);
 float rime=smoothstep(0.,.45,frost*1.75-edge*.8-ferns*.5)*(.8+.2*fine);
 float a=max(flakes*.86,rime*.93);
 vec3 c=mix(vec3(.5,.59,.68),vec3(.72,.77,.8),fine)*(.085+.13*light);
 gl_FragColor=vec4(c,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const panes = [-1, 1].map((s) => {
    const geo = new T.PlaneGeometry(1.03, 1.35),
      at = geo.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      at.setXYZ(i, at.getX(i) + s * 0.542, y + 2.239, -5.52 + y * 0.061)
    }
    geo.setAttribute('pane', new T.Float32BufferAttribute([s, s, s, s], 1))
    const m = new T.Mesh(geo, ice)
    m.renderOrder = 1
    m.visible = false
    root.add(m)
    return m
  })
  return (snow: number, frost: number, cabin: boolean, visible: boolean) => {
    panes.forEach((m) => (m.visible = visible))
    ice.uniforms.snow.value = snow
    ice.uniforms.frost.value = frost
    ice.uniforms.light.value = +cabin
  }
}
