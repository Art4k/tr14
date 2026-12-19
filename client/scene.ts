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
  scene.add(bus.root, new T.HemisphereLight(0xbad6ff, 0x829aba, 0.84))
  const moon = new T.DirectionalLight(0xafcfff, 0.62)
  moon.position.set(17, 26, -18)
  scene.add(moon)
  const inside = new T.PointLight(0xfff0ce, 13, 6),
    head = new T.SpotLight(0xffdfb6, 550, 48, 0.68, 0.97, 1.76)
  inside.position.set(0, 2.597, -2.14)
  head.position.set(0, 0.97, -5.76)
  head.target.position.set(0, -0.7, -23)
  bus.root.add(inside, head, head.target)
  const bulbs = [-1, 1].flatMap((d) => [
    glow(bus.root, d * 0.712, 0.81, -5.747, 2.77, 0xffbd66, 0.39),
    glow(bus.root, d * 0.712, 0.81, -5.733, 0.73, 0xffe6c6, 0.89),
    glow(bus.root, d * 0.983, 3.051, -5.64, 0.52, 0xffaa51, 0.72),
  ])
  function lights(on: boolean, cabin = on) {
    head.intensity = on ? 590 : 0
    inside.intensity = cabin ? 13 : 1.75
    inside.color.setHex(cabin ? 0xfff1de : 0xff2b10)
    bulbs.forEach((o) => (o.visible = on))
  }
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
    camera.position.set(-7.3 + 0.46 * Math.sin(t * 0.095), 1.39, -12.1)
    camera.lookAt(new V(2.77, 2.14, -2.6))
    camera.fov = 38
    camera.updateProjectionMatrix()
    winter.update(t, 0.41, 0, 0, bus.root, true, renderer.domElement.height, 1)
    draw()
  }
  return { draw, menu, lights, size, scene, camera, renderer, bus, winter, city }
}
