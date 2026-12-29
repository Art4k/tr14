import * as T from 'three/webgpu'
import * as N from 'three/tsl'

// Double-buffered box-projected reflection probe. Cold starts and large
// teleports capture all six faces immediately; travel and idle updates
// render one face per frame into the back cubemap, then swap once complete.
export function reflectionProbe(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  vehicle: T.Object3D,
) {
  const options = {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  }
  let front = new T.CubeRenderTarget(128, options)
  let back = new T.CubeRenderTarget(128, options)
  const probe = new T.CubeCamera(0.28, 115, front)
  const cubeNode = N.cubeTexture(front.texture)
  const center = N.uniform(new T.Vector3())
  const pendingCenter = new T.Vector3()
  const world = N.uniform(camera.matrixWorld)
  let valid = false,
    capturing = false,
    last = 0,
    face = 0
  return {
    update(active: boolean, seconds: number) {
      if (!active) {
        valid = false
        capturing = false
        face = 0
        return
      }
      const dist2 = center.value.distanceToSquared(camera.position)
      const immediate = !valid || dist2 >= 90 ** 2 || seconds < last
      const needRefresh = capturing || dist2 >= 22 ** 2 || seconds - last >= 1.2
      if (!immediate && !needRefresh) return

      const previous = renderer.getRenderTarget()
      const index = renderer.getActiveCubeFace()
      const mip = renderer.getActiveMipmapLevel()
      const visible = vehicle.visible,
        transparent = renderer.transparent
      try {
        vehicle.visible = false
        renderer.transparent = false
        if (immediate) {
          center.value.copy(camera.position)
          center.value.y += 1.2
          probe.position.copy(center.value)
          probe.renderTarget = front
          probe.update(renderer, scene)
          cubeNode.value = front.texture
          face = 0
          capturing = false
          last = seconds
          valid = true
        } else {
          if (!capturing) {
            pendingCenter.copy(camera.position)
            pendingCenter.y += 1.2
            probe.position.copy(pendingCenter)
            probe.updateMatrixWorld()
            capturing = true
            face = 0
          }
          renderer.setRenderTarget(back, face)
          renderer.render(scene, probe.children[face] as T.Camera)
          face++
          if (face === 6) {
            const done = back
            back = front
            front = done
            cubeNode.value = front.texture
            center.value.copy(pendingCenter)
            capturing = false
            face = 0
            last = seconds
          }
        }
      } finally {
        renderer.setRenderTarget(previous, index, mip)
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
      return {
        radiance: N.cubeTexture(cubeNode as unknown as T.CubeTexture, direction)
          .level(roughness.mul(6))
          .rgb,
        inside,
      }
    },
  }
}
