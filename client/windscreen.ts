import * as T from 'three'
export function windscreen(root: T.Object3D, diesel = false) {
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
 float u=at.x-at.z*${diesel ? '.672' : '.528'};
 float y=at.y-${diesel ? '1.493' : '1.467'}-sqrt(max(0.,${diesel ? '.494' : '.402'}-u*u));
 float swept=${diesel ? 'smoothstep(-.393,-.365,u*at.z)*(1.-smoothstep(.39,.42,u*at.z))' : 'smoothstep(-.385,-.36,u)*(1.-smoothstep(.39,.415,u))'}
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
  return (snow: number, frost: number, cabin: boolean, visible: boolean) => {
    panes.forEach((m) => (m.visible = visible))
    ice.uniforms.snow.value = snow
    ice.uniforms.frost.value = frost
    ice.uniforms.light.value = +cabin
  }
}
