import { WebGPURenderer, WebGPUCoordinateSystem } from 'three/webgpu'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { SunLightNode } from 'three/addons/lights/SunLightNode.js'

SunLight.registerNode(SunLightNode)

// One node graph for both backends. Let Three negotiate the adapter before
// allocating render targets, baking the environment or starting the clock.
export async function createRenderer(antialias = false) {
  const recover = sessionStorage.getItem('recoverGraphics') === '1'
  sessionStorage.removeItem('recoverGraphics')
  const renderer = new WebGPURenderer({
    antialias,
    powerPreference: 'high-performance',
    forceWebGL: recover || new URLSearchParams(location.search).has('webgl'),
  })
  await renderer.init()
  const webgpu = renderer.coordinateSystem === WebGPUCoordinateSystem
  document.body.dataset.renderer = webgpu ? 'webgpu' : 'webgl2'
  renderer.onDeviceLost = (info) => {
    console.error('Graphics device lost', info)
    if (!recover) {
      // Preserve the room token and try the compatibility backend once.
      sessionStorage.setItem('recoverGraphics', '1')
      location.reload()
    }
  }
  return renderer
}
