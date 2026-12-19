import * as T from 'three'
import { finish } from './finish.ts'
import { vehicle } from './vehicle.ts'
import { Winter } from './winter.ts'
import { City, glow } from './city.ts'
import { V } from './art.ts'
export async function makeScene() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.038, 240)
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  document.body.prepend(renderer.domElement)
  const draw = finish(renderer, scene, camera)
  const city = new City(scene),
    winter = new Winter(scene),
    bus = await vehicle()
  // The footprint stays on the road while the body rolls and pitches.
  scene.add(bus.root, bus.shadow, new T.HemisphereLight(0xa2c8ff, 0x5d7396, 0.71))
  const moon = new T.DirectionalLight(0x94beff, 0.73)
  moon.position.set(17, 26, -18)
  scene.add(moon)
  const lights = vehicleLights(bus.root)
  function size(scale: number) {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(scale)
    renderer.setSize(innerWidth, innerHeight)
  }
  size(0.84)
  city.update(0, 0, 2)
  bus.pose(0, 0, 0, 0, 0, { power: true, lights: true, cabin: true }, 100)
  function menu(t: number) {
    camera.position.set(-6.64 + 0.41 * Math.sin(t * 0.095), 1.27, -12.4)
    camera.lookAt(new V(2.56, 1.985, -2.73))
    camera.fov = Math.min(87, Math.max(36, 61 / camera.aspect))
    camera.updateProjectionMatrix()
    winter.update(t, 0.5, 0, 0, bus.root, true, renderer.domElement.height, 2)
    city.reflect(renderer, camera, t)
    draw(true)
  }
  return { draw, menu, lights, size, scene, camera, renderer, bus, winter, city }
}

export function vehicleLights(root: T.Object3D) {
  const inside = new T.PointLight(0xfff0ce, 13, 6),
    head = new T.SpotLight(0xffdfb6, 550, 48, 0.59, 0.97, 1.76)
  inside.position.set(0, 2.597, -2.14)
  head.position.set(0, 0.97, -5.76)
  head.target.position.set(0, -0.7, -23)
  root.add(inside, head, head.target)
  const bulbs = [-1, 1].flatMap((d) => [
    glow(root, d * 0.712, 0.81, -5.747, 2.77, 0xffbd66, 0.39),
    glow(root, d * 0.712, 0.81, -5.733, 0.73, 0xffe6c6, 0.89),
    glow(root, d * 0.983, 3.051, -5.64, 0.52, 0xffaa51, 0.72),
    glow(root, d * 0.833, 0.754, 5.697, 1.52, 0xff3814, 0.46),
  ])
  function lights(on: boolean, cabin = on, standby = true) {
    head.intensity = on ? 590 : 0
    inside.intensity = cabin ? 13 : standby ? 1.75 : 0
    inside.color.setHex(cabin ? 0xfff1de : 0xff2b10)
    bulbs.forEach((o) => (o.visible = on))
  }
  return lights
}
