import './style.css'
import { GPUFeatureName as threeFeatures } from 'three/src/renderers/webgpu/utils/WebGPUConstants.js'
import { showGuide } from './guide.ts'

async function start() {
  if (history.state?.gpuLost) {
    const { gpuLost, ...state } = history.state
    history.replaceState(state, '')
    return showGuide('lost')
  }
  if (!window.isSecureContext) return showGuide('insecure')

  // Match Three's adapter preference and request only the features it knows.
  // Keep the 3D engine, game and survey off the network until we have a device.
  let adapter
  try {
    const gpu = navigator.gpu
    if (!gpu?.requestAdapter) return showGuide('unavailable')
    const options = { powerPreference: 'high-performance', featureLevel: 'compatibility' } as const
    adapter = await gpu.requestAdapter(options)
  } catch (error) {
    console.warn('WebGPU adapter request failed', error)
  }
  if (!adapter) return showGuide('adapter')

  let device
  try {
    const known = new Set<string>(Object.values(threeFeatures))
    const requiredFeatures = Array.from(adapter.features).filter((name): name is GPUFeatureName =>
      known.has(name),
    )
    device = await adapter.requestDevice({
      requiredFeatures,
      requiredLimits: {
        maxSampledTexturesPerShaderStage: Math.min(32, adapter.limits.maxSampledTexturesPerShaderStage),
        maxSamplersPerShaderStage: Math.min(32, adapter.limits.maxSamplersPerShaderStage),
      },
    })
  } catch (error) {
    console.warn('WebGPU device request failed', error)
    return showGuide('device')
  }

  const { createRenderer } = await import('./renderer.ts')
  const inspect = new URLSearchParams(location.search).has('inspect')
  let renderer
  try {
    renderer = await createRenderer(device, inspect)
  } catch (error) {
    device.destroy()
    console.warn('WebGPU initialization failed', error)
    return showGuide('device')
  }
  const { boot } = await import('./main.ts')
  await boot(renderer, inspect)
}

start().catch((error) => {
  // A missing module, survey or model is a loading error, not a GPU diagnosis.
  console.error(error)
  const panel = document.getElementById('departure')!
  panel.querySelector('footer span')!.textContent = 'Load failed · Įkelti nepavyko'
  panel.querySelector('output')!.textContent = ''
  const retry = panel.querySelector('section button') as HTMLButtonElement
  retry.hidden = false
  retry.textContent = 'Retry · Bandyti dar kartą'
  retry.onclick = () => location.reload()
  panel.hidden = false
})
