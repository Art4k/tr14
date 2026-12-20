import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { pref } from './text.ts'

// Flicker-free multisampled scene render + fast separable quarter-res bloom pass for warm emissives,
// finished with ACES Filmic tone mapping. Uses UnsignedByteType targets with explicit sample reallocation
// so ANGLE / Mesa / WebGL2 drivers never emit black or incomplete MSAA resolve frames.
export function finish(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  let activeSamples = 2
  let target = new T.WebGLRenderTarget(1, 1, {
    samples: activeSamples,
    type: T.UnsignedByteType,
  })
  // Store dark scene colours in sRGB8. Eight linear bits quantize night
  // shadows into black patches before exposure and tone mapping.
  target.texture.colorSpace = T.SRGBColorSpace
  const bloomA = new T.WebGLRenderTarget(1, 1, {
    type: T.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  })
  const bloomB = new T.WebGLRenderTarget(1, 1, {
    type: T.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  })
  const size = new T.Vector2()

  const vert = 'varying vec2 coord;void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}'

  // Pass 1: warm-biased bright threshold + horizontal 9-tap Gaussian blur
  const blurH = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { frame: { value: target.texture }, texel: { value: new T.Vector2() } },
    vertexShader: vert,
    fragmentShader: `
      uniform sampler2D frame;
      uniform vec2 texel;
      varying vec2 coord;
      vec3 bright(vec2 uv) {
        vec3 c = max(texture2D(frame, clamp(uv, 0.001, 0.999)).rgb, vec3(0.0));
        float lum = dot(c, vec3(0.28, 0.60, 0.12));
        float warm = clamp((c.r - c.b) * 0.35, 0.0, 0.24);
        float k = smoothstep(0.54 - warm, 0.96, lum);
        return c * k;
      }
      void main() {
        vec3 acc = bright(coord) * 0.227027;
        acc += (bright(coord + vec2(texel.x * 1.3846, 0.0)) + bright(coord - vec2(texel.x * 1.3846, 0.0))) * 0.316216;
        acc += (bright(coord + vec2(texel.x * 3.2308, 0.0)) + bright(coord - vec2(texel.x * 3.2308, 0.0))) * 0.070270;
        gl_FragColor = vec4(max(acc, vec3(0.0)), 1.0);
      }
    `,
  })

  // Pass 2: vertical 9-tap Gaussian blur
  const blurV = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { frame: { value: bloomA.texture }, texel: { value: new T.Vector2() } },
    vertexShader: vert,
    fragmentShader: `
      uniform sampler2D frame;
      uniform vec2 texel;
      varying vec2 coord;
      vec3 sampleB(vec2 uv) {
        return max(texture2D(frame, clamp(uv, 0.001, 0.999)).rgb, vec3(0.0));
      }
      void main() {
        vec3 acc = sampleB(coord) * 0.227027;
        acc += (sampleB(coord + vec2(0.0, texel.y * 1.3846)) + sampleB(coord - vec2(0.0, texel.y * 1.3846))) * 0.316216;
        acc += (sampleB(coord + vec2(0.0, texel.y * 3.2308)) + sampleB(coord - vec2(0.0, texel.y * 3.2308))) * 0.070270;
        gl_FragColor = vec4(max(acc, vec3(0.0)), 1.0);
      }
    `,
  })

  // Pass 3: composite bloom + crisp winter contrast + gentle vignette + ACES Filmic tone mapping
  const composite = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      frame: { value: target.texture },
      bloom: { value: bloomB.texture },
      useBloom: { value: true },
    },
    vertexShader: vert,
    fragmentShader: `
      uniform sampler2D frame;
      uniform sampler2D bloom;
      uniform bool useBloom;
      varying vec2 coord;
      void main() {
        vec3 c = max(texture2D(frame, coord).rgb, vec3(0.0));
        if (useBloom) c += max(texture2D(bloom, coord).rgb, vec3(0.0)) * 0.37;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(luma), c, 0.98), vec3(0.0));
        vec2 q = coord - 0.5;
        c *= 1.0 - 0.31 * dot(q, q);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })

  const quadH = new FullScreenQuad(blurH)
  const quadV = new FullScreenQuad(blurV)
  const quadOut = new FullScreenQuad(composite)

  return (menu = false) => {
    // Rendering straight to the canvas on Low would compile a second
    // tone-mapped shader for every material. Share the output pass instead.
    const useBloom = pref.quality > 0
    composite.uniforms.useBloom.value = useBloom
    renderer.getDrawingBufferSize(size)
    const w = Math.max(2, Math.floor(size.x))
    const h = Math.max(2, Math.floor(size.y))
    const bw = Math.max(2, Math.floor(w / 4))
    const bh = Math.max(2, Math.floor(h / 4))
    const wantSamples = !useBloom || (pref.quality === 1 && !menu) ? 0 : pref.quality === 3 ? 4 : 2

    // Recreate MSAA target cleanly if sample count changes (never mutate samples on an allocated FBO)
    if (wantSamples !== activeSamples) {
      target.dispose()
      activeSamples = wantSamples
      target = new T.WebGLRenderTarget(w, h, {
        samples: activeSamples,
        type: T.UnsignedByteType,
      })
      target.texture.colorSpace = T.SRGBColorSpace
      blurH.uniforms.frame.value = target.texture
      composite.uniforms.frame.value = target.texture
      bloomA.setSize(bw, bh)
      bloomB.setSize(bw, bh)
    } else if (target.width !== w || target.height !== h) {
      target.setSize(w, h)
      bloomA.setSize(bw, bh)
      bloomB.setSize(bw, bh)
    }

    blurH.uniforms.texel.value.set(1 / bw, 1 / bh)
    blurV.uniforms.texel.value.set(1 / bw, 1 / bh)

    renderer.info.autoReset = false
    renderer.info.reset()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    if (useBloom) {
      renderer.setRenderTarget(bloomA)
      quadH.render(renderer)
      renderer.setRenderTarget(bloomB)
      quadV.render(renderer)
    }
    renderer.setRenderTarget(null)
    quadOut.render(renderer)
    renderer.info.autoReset = true
  }
}
