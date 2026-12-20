import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js'
import { pref } from './text.ts'

// Lightweight post-processing pipeline for grounded post-Soviet Vilnius night lighting:
//   1. RenderPass into a non-MSAA HalfFloatType target (preserves HDR emissives > 1.0 for
//      selective bloom without ANGLE/Mesa MSAA HalfFloat resolve flicker).
//   2. UnrealBloomPass (threshold 0.85, strength 0.35, radius 0.6) giving sodium streetlamp bulbs
//      and lit apartment windows a soft natural halation without blowing out dark concrete.
//   3. OutputPass applying ACESFilmicToneMapping (exposure 1.05) + linear-to-SRGBColorSpace transfer.
//   4. FXAAPass running last on tone-mapped sRGB output for crisp edge anti-aliasing.
export function finish(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  const renderTarget = new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType,
    samples: 0,
  })
  const composer = new EffectComposer(renderer, renderTarget)
  composer.setPixelRatio(1)

  const renderPass = new RenderPass(scene, camera)
  const bloomPass = new UnrealBloomPass(new T.Vector2(2, 2), 0.35, 0.6, 0.85)
  const outputPass = new OutputPass()
  const fxaaPass = new FXAAPass()

  composer.addPass(renderPass)
  composer.addPass(bloomPass)
  composer.addPass(outputPass)
  composer.addPass(fxaaPass)

  const size = new T.Vector2()
  let curW = 0
  let curH = 0

  return (_menu = false) => {
    // Keep OutputPass + FXAAPass active on Low quality to avoid recompiling shaders for every material.
    bloomPass.enabled = pref.quality > 0

    renderer.getDrawingBufferSize(size)
    const w = Math.max(2, Math.floor(size.x))
    const h = Math.max(2, Math.floor(size.y))
    if (w !== curW || h !== curH) {
      curW = w
      curH = h
      composer.setSize(w, h)
      bloomPass.setSize(w, h)
      fxaaPass.setSize(w, h)
    }

    renderer.info.autoReset = false
    renderer.info.reset()
    composer.render()
    renderer.info.autoReset = true
  }
}
