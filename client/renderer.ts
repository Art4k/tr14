import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js'
import { Renderer, StandardNodeLibrary, WebGPUBackend } from 'three/webgpu'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { SunLightNode } from 'three/addons/lights/SunLightNode.js'

SunLight.registerNode(SunLightNode)

// The convenience renderer installs a second backend on init failure.
// Bind the device checked at startup directly to Three's common renderer.
class GameRenderer extends Renderer {
  readonly isWebGPURenderer = true
  override library = new StandardNodeLibrary()
}

export async function createRenderer(device: GPUDevice, antialias: boolean) {
  const renderer = new GameRenderer(new WebGPUBackend({ device }), { antialias })
  renderer.lighting = new ClusteredLighting(512, 64, 24, 48)
  renderer.onDeviceLost = (info) => {
    console.error('Graphics device lost', info)
    // Tear down the whole session, including input, audio and the room socket.
    // The next page consumes this flag once and waits for an explicit retry.
    history.replaceState({ ...history.state, gpuLost: true }, '')
    location.reload()
  }
  await renderer.init()
  // The backend defers canvas configuration until first use.
  renderer.getContext()
  document.body.dataset.renderer = 'webgpu'
  return renderer
}
