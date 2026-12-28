import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
const brave = '/opt/brave-origin-bin/brave'
export const launch = () =>
  chromium.launch(
    existsSync(brave) && !process.env.SOFTWARE
      ? {
          executablePath: brave,
          args: [
            '--enable-gpu',
            '--enable-unsafe-webgpu',
            '--enable-features=Vulkan',
            '--use-angle=vulkan',
            '--ignore-gpu-blocklist',
            '--disable-extensions',
            '--disable-background-networking',
          ],
        }
      : { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-unsafe-webgpu'] },
  )

export async function assertRenderer(page) {
  const renderer = await page.locator('body').getAttribute('data-renderer')
  if (renderer !== 'webgpu') throw new Error('Expected WebGPU, got ' + renderer)
  console.log('Renderer', renderer)
}

// Inspect the configured canvas without opening another adapter.
export function adapterName(page) {
  return page.evaluate(() => {
    const device = document.querySelector('canvas').getContext('webgpu').getConfiguration().device
    const info = device.adapterInfo
    return info?.description || [info?.vendor, info?.architecture].filter(Boolean).join(' ') || 'masked'
  })
}

export function graphicsError(message) {
  return (
    message.type() === 'error' ||
    /GPUValidationError|GPUDeviceLost|error while parsing WGSL|while validating|invalid (command buffer|render pipeline|shader module)/i.test(
      message.text(),
    )
  )
}
