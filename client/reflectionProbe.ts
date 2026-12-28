import * as T from 'three/webgpu'
import * as N from 'three/tsl'

// Capture the opaque block only after leaving the previous probe's inner
// volume. The cube is never bound to the scene that writes it.
export function reflectionProbe(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  vehicle: T.Object3D,
) {
  const target = new T.CubeRenderTarget(128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.28, 115, target)
  const center = N.uniform(new T.Vector3())
  const world = N.uniform(camera.matrixWorld)
  let valid = false
  return {
    update(active: boolean) {
      if (!active) {
        valid = false
        return
      }
      if (valid && center.value.distanceToSquared(camera.position) < 22 ** 2) return
      center.value.copy(camera.position)
      center.value.y += 1.2
      probe.position.copy(center.value)
      const visible = vehicle.visible,
        transparent = renderer.transparent
      try {
        vehicle.visible = false
        renderer.transparent = false
        probe.update(renderer, scene)
        valid = true
      } finally {
        vehicle.visible = visible
        renderer.transparent = transparent
      }
    },
    sample(view: T.Node<'vec3'>, normal: T.Node<'vec3'>, roughness: T.Node<'float'>) {
      const point = world.mul(N.vec4(view, 1)).xyz.sub(center)
      const reflected = N.reflect(view.normalize(), normal)
      const ray = world.mul(N.vec4(reflected, 0)).xyz
      const extent = N.vec3(43, 27, 43)
      // Intersect the ray with its forward box planes. Sampling the vector
      // from the capture centre to that hit corrects parallax on façades.
      const planes = extent.sub(point.mul(ray.sign())).div(ray.abs().max(0.0001))
      const t = N.min(planes.x, N.min(planes.y, planes.z))
      const direction = point.add(ray.mul(t.max(0)))
      const ratio = point.div(extent).abs()
      const inside = N.smoothstep(0.78, 1, N.max(ratio.x, N.max(ratio.y, ratio.z))).oneMinus()
      return { radiance: N.cubeTexture(target.texture, direction).level(roughness.mul(6)).rgb, inside }
    },
  }
}
