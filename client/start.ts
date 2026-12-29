import './style.css'
import { openMenu, type Departure } from './menu.ts'
import { loading, paint } from './loading.ts'
import { showGuide } from './guide.ts'

async function start(intent?: Departure) {
  loading(3, 'Starting WebGPU')
  await paint()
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
    const { GPUFeatureName: threeFeatures } =
      await import('three/src/renderers/webgpu/utils/WebGPUConstants.js')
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
  await boot(renderer, inspect, intent)
}

function launch(intent?: Departure) {
  start(intent).catch((error) => {
    // A missing module, survey or model is a loading error, not a GPU diagnosis.
    console.error(error)
    const panel = document.getElementById('departure')!
    panel.querySelector('footer span')!.textContent = 'Load failed'
    panel.querySelector('output')!.textContent = ''
    const retry = panel.querySelector('section button') as HTMLButtonElement
    retry.hidden = false
    retry.textContent = 'Return to title'
    retry.onclick = () => location.reload()
    panel.hidden = false
  })
}
const params = new URLSearchParams(location.search)
if (history.state?.gpuLost) {
  const { gpuLost, ...state } = history.state
  history.replaceState(state, '')
  showGuide('lost')
} else if (params.has('inspect') || params.has('balt') || params.has('world')) launch()
else openMenu(launch)
