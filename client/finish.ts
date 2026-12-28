import { turbulence } from './haze.ts'
import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputShader } from 'three/addons/shaders/OutputShader.js'
import { indirect } from './indirect.ts'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js'
import { pref } from './text.ts'
import { screenPrint } from './edition.ts'
import type { Winter } from './winter.ts'
import { printShader } from './screenPrint.ts'

// Work in the same HDR buffer as the lamp bloom. Reconstruct the visible
// segment of each camera ray in vehicle space, so opaque geometry cuts off
// the dipped beams. Glass, snow and the HUD leave the depth buffer intact.
const winterShader = `
  precision highp float;
  uniform sampler2D tDiffuse, depth, field;
  uniform mat4 invProject, toBus, toWorld;
  uniform vec2 drift;
  uniform float amount, ground, mist, density;
  uniform int layers;
  uniform vec3 eye;
  uniform float beam, spacing, dip;
  uniform bool day;
  varying vec2 vUv;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>

  ${indirect}
  float shaft(vec3 ray, float x) {
    // Stretch a soft lobe from each bulb along the headlight axis.
    vec3 origin = eye - vec3(x, .82, -5.68);
    origin.y -= origin.z * dip;
    ray.y -= ray.z * dip;
    vec3 scale = vec3(1.,1.65,.16);
    vec3 v = ray * scale;
    float t = clamp(-dot((origin + vec3(0.,0.,2.2))*scale,v) / max(.00001,dot(v,v)),0.,1.);
    vec3 p = origin + ray*t;
    float extent = clamp(-p.z,0.,15.);
    float radius = .11 + .16 * extent;
    float r2 = dot(p.xy*scale.xy,p.xy*scale.xy) / (radius*radius);
    return exp2(-1.6*r2 - .35*extent) * smoothstep(.0,.22,-p.z);
  }

  // Sample the wind field along the visible ray. A smooth interval ending
  // at the first opaque surface avoids rings where a sheet meets the road.
  float spindrift(vec3 dir, float distance) {
    float opacity = 0.;
    for(int i=0;i<4;i++) {
      if(i>=layers) break;
      float start = 3.8 + float(i) * 7.;
      vec3 p = toWorld[3].xyz + dir * (start + 3.5);
      float h = p.y-ground;
      vec2 path = p.xz - drift;
      vec2 uv = vec2(dot(path,vec2(.42,.91)), h + .14*path.y);
      float noise = texture2D(field,uv*vec2(.011,.064)).r;
      float veil = smoothstep(.16,.85,noise) * (1.-smoothstep(3.,16.,h));
      float low = (1.-smoothstep(.15,1.8,abs(h))) * smoothstep(.35,.76,noise);
      opacity += (veil*.095 + low*.21)*smoothstep(start,start+7.,distance);
    }
    return min(.53,opacity*amount);
  }

  void main() {
    vec3 hdr = texture2D(tDiffuse,vUv).rgb;
    if (!day) {
      float z = texture2D(depth,vUv).x;
      vec4 hit = invProject * vec4(vec3(vUv,z)*2.-1.,1.);
      vec3 view = hit.xyz / max(hit.w,1.e-6);
      hdr = localLight(hdr, view);
      // Scattered street light is strongest near the horizon. Integrate
      // along the same ray for the sky, roofs and streets. Use world up so
      // the layer stays level when the driver looks up or the bus pitches.
      float distance = length(view);
      vec3 dir = mat3(toWorld)*view / max(distance,.001);
      float low = 1.-smoothstep(.0,.42,dir.y);
      float optical = density * max(0.,-view.z);
      float veil = mist * (.14 + .86*low) * (1.-exp(-optical*optical));
      hdr = mix(hdr,vec3(.245,.241,.246),veil);
      if (layers > 0) {
        float a = spindrift(dir,distance);
        vec3 glow = min(hdr * .6, vec3(.24,.17,.12));
        hdr = mix(hdr,vec3(.21,.226,.255)+glow,a);
      }
      if (beam > .0) {
        vec3 ray = mat3(toBus)*view;
        float cones = shaft(ray,spacing) + shaft(ray,-spacing);
        hdr += vec3(1.,.51,.19) * (beam * cones);
      }
    }
    vec3 c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(hdr),1.)).rgb;
    if (!day) {
      // Preserve shadow detail in the cab and roll the warm pools into cool snow.
      float l = dot(c,vec3(.2126,.7152,.0722));
      c = mix(vec3(l),c,.89);
      c += vec3(.022,.021,.022) * (1.-smoothstep(.0,.36,l));
      vec2 uv = vUv-.5;
      c *= 1.-.145*dot(uv,uv);
      float grain = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      c += (grain-.5)*.014;
    }
    gl_FragColor = vec4(c,1.);
  }`

function output(name: string, uniforms: T.ShaderMaterialParameters['uniforms'], shader: string) {
  return new ShaderPass(
    new T.RawShaderMaterial({
      name,
      uniforms: { tDiffuse: { value: null }, ...uniforms },
      vertexShader: OutputShader.vertexShader,
      fragmentShader: shader,
      depthTest: false,
      depthWrite: false,
    }),
  )
}

export function finish(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.Camera,
  winter: Winter,
  root: T.Object3D,
) {
  const target = new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(2, 2),
  })
  const composer = new EffectComposer(renderer, target)
  composer.setPixelRatio(1)
  const bloom = new UnrealBloomPass(new T.Vector2(2, 2), 0.39, 0.54, 0.79)
  // Wet asphalt at grazing angles can reflect a headlight into a single
  // extremely bright pixel. Limit its contribution to the blur, keeping
  // the source HDR value and the colour of the reflection intact.
  const highPass = bloom.materialHighPassFilter
  highPass.fragmentShader = highPass.fragmentShader.replace(
    'gl_FragColor = mix( outputColor, texel, alpha );',
    `float excess = max(v - 1.5, 0.);
     texel.rgb *= (1.5 + excess / (1. + excess * .5)) / max(1.5, v);
     gl_FragColor = mix(outputColor, texel, alpha);`,
  )
  const film = output(
    'Snow squall',
    {
      day: { value: false },
      toneMappingExposure: { value: renderer.toneMappingExposure },
      depth: { value: null },
      pixel: { value: new T.Vector2() },
      samples: { value: 0 },
      dip: { value: 0.062 },
      invProject: { value: camera.projectionMatrixInverse },
      toBus: { value: new T.Matrix4() },
      toWorld: { value: camera.matrixWorld },
      field: { value: turbulence },
      drift: { value: winter.drift },
      amount: { value: 0 },
      mist: { value: 0 },
      density: { value: 0 },
      ground: winter.snow.material.uniforms.ground,
      layers: { value: 0 },
      eye: { value: new T.Vector3() },
      beam: { value: 0 },
      spacing: { value: 0.712 },
    },
    winterShader,
  )
  const poster = output('Baltic screen print', { texel: { value: new T.Vector2() } }, printShader)
  const fxaa = new FXAAPass()
  const smaa = new SMAAPass()
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  // SMAA reads linear colour. The film pass will then sample the original
  // RenderPass depth while writing directly to the screen.
  composer.addPass(smaa)
  composer.addPass(film)
  composer.addPass(poster)
  composer.addPass(fxaa)

  const size = new T.Vector2()
  return (daylight = false) => {
    const ink = screenPrint.value && !daylight
    bloom.enabled = pref.quality > 0 && !ink
    // The print pass makes its own outlines. Preserve the halftone screen.
    smaa.enabled = !ink && pref.quality >= 2
    film.enabled = !ink
    fxaa.enabled = !ink && !smaa.enabled
    poster.enabled = ink
    const w = Math.max(2, renderer.domElement.width)
    const h = Math.max(2, renderer.domElement.height)
    if (w !== size.x || h !== size.y) {
      size.set(w, h)
      composer.setSize(w, h)
      poster.uniforms.texel.value.set(1 / w, 1 / h)
      film.uniforms.pixel.value.set(1 / w, 1 / h)
    }
    const u = film.uniforms
    u.day.value = daylight
    u.samples.value = [0, 0, 12, 24][pref.quality]
    u.depth.value = composer.readBuffer.depthTexture
    u.toneMappingExposure.value = renderer.toneMappingExposure
    u.layers.value = [0, 2, 3, 4][pref.quality]
    u.amount.value = winter.amount
    u.mist.value = winter.mist
    u.density.value = winter.fog.density
    u.beam.value =
      !ink && root.visible && winter.snow.material.uniforms.light.value ? winter.amount * 0.66 : 0
    if (u.beam.value) {
      u.dip.value = root.userData.highBeam ? 0.016 : 0.062
      if (root.userData.highBeam) u.beam.value *= 1.65
      camera.updateMatrixWorld()
      u.spacing.value = root.userData.model === 'ikarus' ? 0.975 : 0.712
      const inverse = winter.snow.material.uniforms.bus.value
      u.eye.value.copy(camera.position).applyMatrix4(inverse)
      u.toBus.value.multiplyMatrices(inverse, camera.matrixWorld)
      if (u.eye.value.z > -5.7) u.beam.value *= 0.18
    }
    renderer.info.autoReset = false
    renderer.info.reset()
    composer.render()
    renderer.info.autoReset = true
  }
}
