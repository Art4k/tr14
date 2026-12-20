import * as T from 'three'
import { finish } from './finish.ts'
import { vehicle } from './vehicle.ts'
import { loadWorldAssets } from './worldAssets.ts'
import { Winter } from './winter.ts'
import { City, glow } from './city.ts'
import { V, canvas } from './art.ts'
import { elevation, line } from '../shared/route.ts'
import { pref } from './text.ts'

// Procedural Baltic winter night sky + veiled cold moon + muted Vilnius sodium horizon IBL map.
// Wet puddles (roughness ~0.15) sample this PMREM map for natural night sky & sodium reflections.
function makeWinterEnvironment(renderer: T.WebGLRenderer) {
  const tex = canvas(512, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0.0, '#070b14') // deep desaturated navy-charcoal zenith
    grad.addColorStop(0.34, '#0d1422')
    grad.addColorStop(0.47, '#182132')
    grad.addColorStop(0.5, '#342922') // faint Vilnius sodium horizon bounce
    grad.addColorStop(0.56, '#151b26')
    grad.addColorStop(1.0, '#090d16')
    g.fillStyle = grad
    g.fillRect(0, 0, 512, 256)
    // Soft sodium streetlamp horizon pockets + faint cold moon glow matching sky shader uMoonDir
    for (const [cx, cy, rx, ry, col] of [
      [96, 128, 76, 26, 'rgba(255,152,56,0.34)'],
      [256, 124, 98, 28, 'rgba(255,179,92,0.28)'],
      [412, 130, 72, 26, 'rgba(255,152,56,0.32)'],
      [232, 92, 92, 36, 'rgba(58,80,117,0.32)'],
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
  // ACES Filmic tone mapping + explicit sRGB color space output + soft PCF shadows.
  // Three.js r187 removed the PCFSoftShadowMap alias; PCFShadowMap provides soft PCF filtering with no warning.
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  scene.environment = makeWinterEnvironment(renderer)
  scene.environmentIntensity = 0.42
  document.body.prepend(renderer.domElement)
  const draw = finish(renderer, scene, camera)
  const [bus, worldAssets] = await Promise.all([vehicle(), loadWorldAssets()])
  const city = new City(scene, worldAssets),
    winter = new Winter(scene)

  // Low cool Baltic night fill + low-intensity cold moonlight (#3a5075) casting soft shadows
  scene.add(bus.root, bus.shadow, new T.HemisphereLight(0x283a56, 0x151922, 0.34))
  const moon = new T.DirectionalLight(0x3a5075, 0.35)
  moon.position.set(-14, 28, -32)
  moon.castShadow = true
  moon.shadow.autoUpdate = false
  moon.shadow.mapSize.set(2048, 2048)
  moon.shadow.radius = 2.6
  moon.shadow.camera.near = 2
  moon.shadow.camera.far = 165
  moon.shadow.camera.left = -56
  moon.shadow.camera.right = 56
  moon.shadow.camera.top = 56
  moon.shadow.camera.bottom = -56
  moon.shadow.bias = -0.00045
  moon.shadow.normalBias = 0.045
  scene.add(moon, moon.target)

  // Static lamps and the moon can reuse their depth maps across the main view,
  // both mirrors and the wet pavement. Invalidate once per movement, before
  // any camera renders. A small dead band ignores the suspension vibration.
  const lastBus = new V(Infinity, 0, 0)
  let lastYaw = Infinity,
    lastDoor = Infinity,
    lastQuality = -1
  const door = bus.root.getObjectByName('Door0_1')!
  const updateShadows = (s: number, b: number) => {
    const pos = bus.root.position
    const moving =
      pos.distanceToSquared(lastBus) > 0.0025 ||
      Math.abs(bus.root.rotation.y - lastYaw) > 0.005 ||
      Math.abs(door.rotation.y - lastDoor) > 0.03
    const changed = lastQuality !== pref.quality
    if (moving) {
      lastBus.copy(pos)
      lastYaw = bus.root.rotation.y
      lastDoor = door.rotation.y
    }
    lastQuality = pref.quality
    // Move the shadow box in steps to keep stationary details from swimming.
    const px = 8 * Math.round(line(s, b) / 8),
      pz = -8 * Math.round(s / 8)
    if (moving || changed || moon.target.position.x !== px || moon.target.position.z !== pz) {
      moon.target.position.set(px, elevation(-pz), pz)
      moon.position.set(px - 28, 56 + elevation(-pz), pz - 64)
      moon.target.updateMatrixWorld()
      moon.shadow.needsUpdate = true
    }
    for (let i = 0; i < 2; i++) {
      const l = city.lamps[i]
      // Keep the shader's shadow sampler count stable across presets. Each
      // disabled slot needs a valid texture once, then skips its six views.
      const enabled = i < pref.quality
      l.shadow.intensity = enabled ? 1 : 0
      if (!enabled) l.shadow.needsUpdate = l.shadow.map === null
      else if (changed || (moving && l.position.distanceToSquared(pos) < (l.distance + 8) ** 2))
        l.shadow.needsUpdate = true
    }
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
  // Visiting multiple viewpoints in one inspector session exercises the
  // same scenery unload and reload path as turning back during a trip.
  const viewpoint = () => (location.hash.slice(1) || camParam || '').split(',').map(Number)
  let fixedCam = camParam ? viewpoint() : null
  if (camParam) window.addEventListener('hashchange', () => (fixedCam = viewpoint()))
  function menu(t: number) {
    if (fixedCam && fixedCam.length >= 6 && fixedCam.every(Number.isFinite)) {
      const [cx, cy, cz, tx, ty, tz] = fixedCam
      camera.position.set(cx, cy + elevation(-cz), cz)
      camera.lookAt(new V(tx, ty + elevation(-tz), tz))
      camera.fov = fixedCam[6] || 56
      camera.updateProjectionMatrix()
      const sAt = Math.max(0, -tz)
      city.update(sAt, 0, 3, t, 0.38, cx)
      winter.update(
        t,
        0.38,
        sAt,
        0,
        bus.root,
        true,
        renderer.domElement.height,
        2,
        city.lamps,
        renderer.domElement.width,
      )
      updateShadows(sAt, 0)
      city.reflect(renderer, camera, cy < 6 ? t : -1)
      draw(true)
      const cameraKey = fixedCam.join(',')
      if (document.body.dataset.camera !== cameraKey) {
        document.body.dataset.camera = cameraKey
        document.body.dataset.sections = String(city.chunks.size)
      }
      return
    }
    camera.position.set(-6.64 + 0.41 * Math.sin(t * 0.095), 1.27, -12.4)
    camera.lookAt(new V(2.56, 1.985, -2.73))
    camera.fov = Math.min(87, Math.max(36, 61 / camera.aspect))
    camera.updateProjectionMatrix()
    city.update(0, 0, 2, t, 0.5)
    winter.update(
      t,
      0.5,
      0,
      0,
      bus.root,
      true,
      renderer.domElement.height,
      2,
      city.lamps,
      renderer.domElement.width,
    )
    updateShadows(0, 0)
    city.reflect(renderer, camera, t)
    draw(true)
  }
  return { draw, menu, lights, size, updateShadows, scene, camera, renderer, bus, winter, city }
}

export function vehicleLights(root: T.Object3D) {
  const inside = new T.PointLight(0xfff0ce, 7.5, 6),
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
    inside.intensity = cabin ? 7.5 : standby ? 1.2 : 0
    inside.color.setHex(cabin ? 0xfff1de : 0xff2b10)
    bulbs.forEach((o) => (o.visible = on))
  }
  return lights
}
