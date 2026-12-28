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
            ...(process.env.WEBGPU
              ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan']
              : ['--use-angle=gl']),
            '--ignore-gpu-blocklist',
            '--disable-extensions',
            '--disable-background-networking',
          ],
        }
      : { args: ['--enable-unsafe-swiftshader'] },
  )

// Do not let Three's automatic fallback turn a WebGPU test into a WebGL2 pass.
export async function assertRenderer(page) {
  const renderer = await page.locator('body').getAttribute('data-renderer')
  if (process.env.WEBGPU && renderer !== 'webgpu') throw new Error('Expected WebGPU, got ' + renderer)
  if (new URL(page.url()).searchParams.has('webgl') && renderer !== 'webgl2')
    throw new Error('Expected WebGL2, got ' + renderer)
  if (renderer !== 'webgpu' && renderer !== 'webgl2') throw new Error('Missing graphics backend')
  console.log('Renderer', renderer)
}

export function graphicsError(message) {
  return (
    message.type() === 'error' ||
    /INVALID_OPERATION|context lost|GPUValidationError|GPUDeviceLost|error while parsing WGSL|while validating|invalid (command buffer|render pipeline|shader module)/i.test(
      message.text(),
    )
  )
}
