import * as T from 'three'

// Angular light distribution in the spot camera's projection. The dipped
// pair has a soft cutoff with a step up on the right, away from oncoming
// traffic. The main beam concentrates more of its energy near the horizon.
function lens(high: boolean) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) * 2) / size - 1
      const y = ((j + 0.5) * 2) / size - 1
      const cutoff = 0.088 + 0.102 * T.MathUtils.smoothstep(x, -0.035, 0.42)
      const spread = Math.exp(-2.2 * x * x - 5.2 * (y + 0.12) ** 2)
      const dipped =
        (0.32 * spread + 0.68 * Math.exp(-4.4 * x * x - 34 * (y - 0.039) ** 2)) *
        (1 - 0.988 * T.MathUtils.smoothstep(y, cutoff - 0.026, cutoff + 0.026))
      const main = Math.exp(-17 * x * x - 62 * y * y)
      const energy = high ? 0.11 * spread + 0.89 * main : dipped
      const k = 4 * (j * size + i)
      pixels[k] = pixels[k + 1] = pixels[k + 2] = Math.round(energy * 255)
      pixels[k + 3] = 255
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function headlamps(root: T.Object3D) {
  const dipped = lens(false),
    main = lens(true)
  const pair = [-1, 1].map((side) => {
    const lamp = new T.SpotLight(0xffdfb6, 0, 52, 0.56, 0.34, 2)
    lamp.shadow.mapSize.set(1024, 1024)
    lamp.shadow.camera.near = 0.18
    lamp.shadow.normalBias = 0.018
    lamp.shadow.bias = -0.00015
    root.add(lamp, lamp.target)
    return { lamp, side }
  })
  return (on: boolean, diesel: boolean, high: boolean, shadows: boolean) => {
    root.userData.highBeam = high
    for (const { lamp, side } of pair) {
      const x = side * (diesel ? 0.975 : 0.712)
      lamp.position.set(x, diesel ? 0.851 : 0.81, diesel ? -5.71 : -5.77)
      lamp.target.position.set(x, high ? 0.44 : -0.63, -29)
      lamp.distance = high ? 94 : 52
      lamp.map = high ? main : dipped
      lamp.intensity = on ? (high ? 5100 : 975) : 0
      // Keep the shadow sampler layout stable when toggling the lamps.
      lamp.castShadow = shadows
      lamp.shadow.autoUpdate = false
      lamp.shadow.needsUpdate = on || lamp.shadow.map === null
    }
  }
}
