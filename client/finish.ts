import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { pref } from './text.ts'

// An optional multisampled pass. Sample a small neighbourhood of only bright
// pixels for lens scatter. All calculations up to the output transform are linear.
export function finish(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  const target = new T.WebGLRenderTarget(1, 1, { samples: 2 })
  const size = new T.Vector2()
  const material = new T.ShaderMaterial({
    uniforms: { frame: { value: target.texture }, texel: { value: new T.Vector2() } },
    vertexShader: 'varying vec2 coord;void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
 uniform sampler2D frame;
 uniform vec2 texel;
 varying vec2 coord;
 void main(){
 vec3 c=texture2D(frame,coord).rgb;
 vec3 scatter=vec3(0.);
 for(int i=0;i<12;i++){
 float a=float(i)*2.39996;
 vec2 p=coord+vec2(cos(a),sin(a))*texel*(2.+float(i)*.83);
 vec3 light=texture2D(frame,p).rgb;
 scatter+=max(light-.39,vec3(0.));
 }
 c+=.052*scatter;
 // A little more colour, and quieter corners.
 c=max(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.1),0.);
 vec2 q=coord-.5;
 c*=1.-.5*dot(q,q);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const quad = new FullScreenQuad(material)
  return (menu = false) => {
    if (pref.quality < (menu ? 1 : 2)) {
      if (target.width > 1) target.setSize(1, 1)
      renderer.render(scene, camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    target.samples = pref.quality === 3 ? 4 : 2
    target.setSize(size.x, size.y)
    material.uniforms.texel.value.set(1 / size.x, 1 / size.y)
    renderer.info.autoReset = false
    renderer.info.reset()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
    renderer.info.autoReset = true
  }
}
