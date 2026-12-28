import { uniform } from 'three/tsl'
import type { Object3D } from 'three/webgpu'
import { optics, PhotometricLamp } from './photometry.ts'

export function headlamps(root: Object3D) {
  const mode = uniform(0)
  const pair = [-1, 1].map((side) => {
    const lamp = new PhotometricLamp(0xffdfb6, 0, 52, 0.56, 0.34, 2)
    lamp.iesMap = optics.projector
    lamp.mainBeam = mode
    lamp.shadow.mapSize.set(1024, 1024)
    lamp.shadow.camera.near = 0.18
    lamp.shadow.normalBias = 0.018
    lamp.shadow.bias = -0.00015
    root.add(lamp, lamp.target)
    return { lamp, side }
  })
  const set = (on: boolean, diesel: boolean, high: boolean, shadows: boolean) => {
    root.userData.highBeam = high
    mode.value = Number(high)
    for (const { lamp, side } of pair) {
      const x = side * (diesel ? 0.975 : 0.712)
      lamp.position.set(x, diesel ? 0.851 : 0.81, diesel ? -5.71 : -5.77)
      lamp.target.position.set(x, high ? 0.44 : -0.63, -29)
      lamp.distance = high ? 94 : 52
      lamp.intensity = on ? (high ? 5100 : 975) : 0
      // Keep the shadow sampler layout stable when toggling the lamps.
      lamp.castShadow = shadows
      lamp.shadow.autoUpdate = false
      lamp.shadow.needsUpdate = on || lamp.shadow.map === null
    }
  }
  return Object.assign(set, { lamps: pair.map((s) => s.lamp) })
}
