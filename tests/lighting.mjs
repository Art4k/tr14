import { launch, assertRenderer, graphicsError } from './launch.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

// Production shaders and the real WebGPU driver. Read the contact sheet back
// through a screenshot, so a valid but black texture fails this test as well.
const browser = await launch()
const out = process.env.SHOTS || '.tools/lighting'
mkdirSync(out, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (graphicsError(m)) errors.push(m.text())
  })
  await page.addInitScript(() => {
    localStorage.settings = JSON.stringify({ quality: 3, model: 'ikarus', scale: 1, dynamic: false })
    const views = new WeakMap()
    const view = GPUTexture.prototype.createView
    const render = GPUCommandEncoder.prototype.beginRenderPass
    const create = GPUDevice.prototype.createTexture
    const trace = (window.gpuTrace = {
      mrt: 0,
      csm: false,
      probe: false,
      grid: false,
      volumes: 0,
      lights: 0,
    })
    // r188's cluster data texture holds position, intensity, cone and bounds
    // on four rows. Count nonzero RGB records actually submitted to WebGPU.
    const write = GPUQueue.prototype.writeTexture
    GPUQueue.prototype.writeTexture = function (target, data, ...rest) {
      const { width, height, format } = target.texture
      if (width === 512 && height === 4 && format === 'rgba32float') {
        const values = ArrayBuffer.isView(data)
          ? new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4)
          : new Float32Array(data)
        let lit = 0
        for (let i = width * 4; i < width * 8; i += 4)
          if (values[i] + values[i + 1] + values[i + 2] > 0) lit++
        trace.lights = Math.max(trace.lights, lit)
      }
      return write.call(this, target, data, ...rest)
    }
    GPUTexture.prototype.createView = function (...args) {
      const v = view.apply(this, args)
      views.set(v, this)
      return v
    }
    GPUDevice.prototype.createTexture = function (spec) {
      const t = create.call(this, spec)
      const { width: w, height: h, depthOrArrayLayers: d } = t
      if (t.format.startsWith('depth') && w === 4096 && h === 2048) trace.csm = true
      if (t.format === 'rgba16float') {
        if (w === 128 && h === 128 && d === 6) trace.probe = true
        if (w === 17 && h === 7 && d === 133) trace.grid = true
        if (w === 128 && h === 72 && d === 64 && t.dimension === '3d') trace.volumes++
      }
      return t
    }
    GPUCommandEncoder.prototype.beginRenderPass = function (spec) {
      const list = spec.colorAttachments
      if (
        spec.depthStencilAttachment &&
        list.length === 3 &&
        list.every((a) => views.get(a?.view)?.format === 'rgba16float')
      )
        trace.mrt++
      return render.call(this, spec)
    }
  })
  const camera = '128.3,434.7,-59,4,0,90,119.9,425.8,-59.5,0.16'
  const url = new URL(process.env.BASE || 'http://127.0.0.1:1615')
  url.searchParams.set('balt', camera)
  url.searchParams.set('buffers', '')
  await page.goto(url.href)
  async function ready(pose) {
    await page.waitForFunction(
      (p) => document.body.dataset.ready && document.body.dataset.camera === p,
      pose,
      { timeout: 120000 },
    )
    await page.evaluate(async () => {
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    })
    assert.deepEqual(errors, [])
    const data = await page.evaluate(() => ({ ...document.body.dataset }))
    console.log(data)
    assert(Number(data.clustered) > 100)
    assert.equal(data.froxels, '128,72,64,48')
    assert.equal(data.shadowMaps, '1,1,1,1')
    return data.photometric.split(',').map(Number)
  }
  const slots = await ready(camera)
  await assertRenderer(page)
  assert(slots.slice(0, 3).every((n) => n > 0))
  const trace = await page.evaluate(() => window.gpuTrace)
  console.log(trace)
  assert(trace.csm && trace.probe && trace.grid && trace.volumes >= 3 && trace.mrt >= 2)
  const png = await page.screenshot({ path: out + '/buffers.png' })
  const result = await page.evaluate(async (encoded) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + encoded
    await img.decode()
    const canvas = new OffscreenCanvas(img.width, img.height)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const w = img.width / 3,
      h = img.height / 3
    return Array.from({ length: 9 }, (_, i) => {
      const pixels = ctx.getImageData((i % 3) * w, Math.floor(i / 3) * h, w, h).data
      const range = [0, 1, 2].map((channel) => {
        let min = 255,
          max = 0
        for (let j = channel; j < pixels.length; j += 4) {
          min = Math.min(min, pixels[j])
          max = Math.max(max, pixels[j])
        }
        return max - min
      })
      return range
    })
  }, png.toString('base64'))
  console.log('RGB ranges', result)
  for (const [i, tile] of result.entries()) assert(Math.max(...tile) > 24, 'empty tile ' + i)
  assert(result[1][0] > 95 && result[1][1] > 35, 'missing roughness or metalness')
  assert(result[7][0] > 95 && result[7][1] > 95, 'missing current or previous depth')
  const shop = '-270,404,159,2.2,9,83,-277,392,0,0.26'
  await page.evaluate((pose) => (location.hash = pose), shop)
  const alternate = await ready(shop)
  assert.equal(alternate[3], 2, 'missing storefront area lights')
  const dense = '-13.36,-987.79,-173,3,4,91,-12,-976,-173,0.22'
  await page.evaluate((pose) => (location.hash = pose), dense)
  await ready(dense)
  const peak = await page.evaluate(() => window.gpuTrace.lights)
  console.log('Peak nonzero clustered lights uploaded', peak)
  assert(peak >= 200, 'expected hundreds of clustered lights in the apartment district')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
