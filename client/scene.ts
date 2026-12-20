import * as T from 'three'
import { finish } from './finish.ts'
import { vehicle } from './vehicle.ts'
import { loadWorldAssets } from './worldAssets.ts'
import { Winter } from './winter.ts'
import { City, glow } from './city.ts'
import { V, canvas } from './art.ts'
import { line } from '../shared/route.ts'

// Procedural winter overcast night sky + veiled moon + Vilnius sodium horizon IBL environment map
function makeWinterEnvironment(renderer: T.WebGLRenderer) {
  const tex = canvas(512, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0.0, '#101c2e')
    grad.addColorStop(0.32, '#22354f')
    grad.addColorStop(0.46, '#394658')
    grad.addColorStop(0.50, '#5a4e49') // soft muted Vilnius urban sodium skyglow on low winter cloud deck
    grad.addColorStop(0.55, '#333d4b')
    grad.addColorStop(1.0, '#18212d')
    g.fillStyle = grad
    g.fillRect(0, 0, 512, 256)
    // Soft sodium streetlamp horizon pockets + cool veiled winter moon glow matching sky shader uMoonDir
    for (const [cx, cy, rx, ry, col] of [
      [96, 128, 76, 26, 'rgba(255,166,82,0.38)'],
      [256, 124, 98, 28, 'rgba(255,158,74,0.30)'],
      [412, 130, 72, 26, 'rgba(255,172,92,0.34)'],
      [232, 92, 92, 36, 'rgba(154,196,246,0.30)'],
    ] as const) {
      const rg = g.createRadialGradient(cx, cy, 4, cx, cy, rx)
      rg.addColorStop(0, col)
      rg.addColorStop(1, 'rgba(0,0,0,0)')
      g.save()
      g.translate(cx, cy)
      g.scale(1, ry / rx)
      g.fillStyle = rg
      g.beginPath()
      g.arc(0, 0, rx, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  })
  tex.mapping = T.EquirectangularReflectionMapping
  tex.colorSpace = T.SRGBColorSpace
  const pmrem = new T.PMREMGenerator(renderer)
  const envRT = pmrem.fromEquirectangular(tex)
  tex.dispose()
  pmrem.dispose()
  return envRT.texture
}

export async function makeScene() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.038, 380)
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  // ACES Filmic tone mapping + real soft shadows + procedural winter twilight IBL environment
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  scene.environment = makeWinterEnvironment(renderer)
  scene.environmentIntensity = 0.68
  document.body.prepend(renderer.domElement)
  const draw = finish(renderer, scene, camera)
  const [bus, worldAssets] = await Promise.all([vehicle(), loadWorldAssets()])
  bus.root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  const city = new City(scene, worldAssets),
    winter = new Winter(scene)

  // Cold blue-grey overcast winter night fill + veiled moonlight matching the sky shader's moon direction
  scene.add(bus.root, bus.shadow, new T.HemisphereLight(0x84b0e4, 0x3b4d66, 0.62))
  const moon = new T.DirectionalLight(0x90bcf2, 0.82)
  moon.position.set(-14, 28, -32)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  moon.shadow.camera.near = 2
  moon.shadow.camera.far = 145
  moon.shadow.camera.left = -56
  moon.shadow.camera.right = 56
  moon.shadow.camera.top = 56
  moon.shadow.camera.bottom = -56
  moon.shadow.bias = -0.00045
  moon.shadow.normalBias = 0.045
  scene.add(moon, moon.target)

  // Keep directional twilight shadow frustum centered around the active player/camera segment
  const origUpdate = city.update.bind(city)
  city.update = (s: number, b: number, range: number, t = 0, storm = 0.38) => {
    origUpdate(s, b, range, t, storm)
    const px = line(s, b)
    const pz = -s
    moon.target.position.set(px, 0, pz)
    moon.position.set(px - 14, 28, pz - 32)
    moon.target.updateMatrixWorld()
  }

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
  const camParam = new URLSearchParams(location.search).get('world')
  const fixedCam = camParam ? camParam.split(',').map(Number) : null
  function menu(t: number) {
    if (fixedCam && fixedCam.length >= 6 && fixedCam.every(Number.isFinite)) {
      const [cx, cy, cz, tx, ty, tz] = fixedCam
      camera.position.set(cx, cy, cz)
      camera.lookAt(new V(tx, ty, tz))
      camera.fov = fixedCam[6] || 56
      camera.updateProjectionMatrix()
      const sAt = Math.max(0, -tz)
      city.update(sAt, 0, 3, t, 0.38)
      winter.update(t, 0.38, sAt, 0, bus.root, true, renderer.domElement.height, 2, city.lamps)
      city.reflect(renderer, camera, cy < 3 ? t : -1)
      draw(true)
      return
    }
    camera.position.set(-6.64 + 0.41 * Math.sin(t * 0.095), 1.27, -12.4)
    camera.lookAt(new V(2.56, 1.985, -2.73))
    camera.fov = Math.min(87, Math.max(36, 61 / camera.aspect))
    camera.updateProjectionMatrix()
    city.update(0, 0, 2, t, 0.5)
    winter.update(t, 0.5, 0, 0, bus.root, true, renderer.domElement.height, 2, city.lamps)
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
