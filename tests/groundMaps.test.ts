import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'

test('packed winter scans tile in both directions and retain matte PBR channels', async () => {
  for (const name of ['asphalt', 'snow', 'footsteps', 'paving']) {
    const {
      info: { width, height, channels },
      data,
    } = await sharp('public/assets/ground/' + name + '.webp')
      .raw()
      .toBuffer({ resolveWithObject: true })
    assert.deepEqual([width, height, channels], [2048, 2048, 4], name)
    const min = [255, 255, 255, 255],
      max = [0, 0, 0, 0]
    let edgeX = 0,
      edgeY = 0,
      innerX = 0,
      innerY = 0
    // Across a repeat boundary the mean diffuse jump should be comparable
    // to the difference between adjacent texels inside the same scan.
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const k = (y * width + x) * 4
        for (let c = 0; c < 4; c++) {
          min[c] = Math.min(min[c], data[k + c])
          max[c] = Math.max(max[c], data[k + c])
        }
        const luma = data[k + 1]
        if (x) innerX += Math.abs(luma - data[k - 4 + 1])
        else edgeX += Math.abs(luma - data[k + (width - 1) * 4 + 1])
        if (y) innerY += Math.abs(luma - data[k - width * 4 + 1])
        else edgeY += Math.abs(luma - data[k + (height - 1) * width * 4 + 1])
      }
    assert.ok(edgeX / height < 1 + (2 * innerX) / ((width - 1) * height), name)
    assert.ok(edgeY / width < 1 + (2 * innerY) / ((height - 1) * width), name)
    assert.ok(min[3] >= 195 && max[3] > min[3], name)
    assert.ok(
      [0, 1, 2].every((c) => max[c] - min[c] > 32),
      name,
    )
  }
})

test('winter traffic has distinct swept wheel paths, brine edges and worn tread blocks', async () => {
  const {
    info: { width, height, channels },
    data,
  } = await sharp('public/assets/ground/traffic.webp').raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([width, height, channels], [768, 4096, 3])
  for (let y = 0; y < height; y += 256) {
    for (const side of [0, 1]) {
      let swept = 0,
        salt = 0,
        blocks = 0,
        grooves = 0
      for (let x = 0; x < width / 2; x++) {
        const k = 3 * (y * width + x + (side * width) / 2)
        if (data[k] > 160) {
          swept++
          if (data[k + 2] > 130) blocks++
          if (data[k + 2] < 65) grooves++
        }
        if (data[k + 1] > 105) salt++
      }
      assert.ok(swept > 50 && salt > 10 && blocks > 10 && grooves > 10)
    }
    assert.ok(data[3 * (y * width + width / 2)] < 30)
  }
})
