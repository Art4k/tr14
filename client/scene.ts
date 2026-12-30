import { froxels } from './froxel.ts'
import { BuildingHeightfield } from './heightfield.ts'
import { updateWindows } from './windowLight.ts'
import { turbulence } from './haze.ts'
import { atmosphere, cloudTransmission } from './atmosphere.ts'
import { WinterProbes } from './probeVolume.ts'
import { deformSnow } from './snowTracks.ts'
import { powder, snowfield } from './baltWinter.ts'
import { loadGround } from './groundMaps.ts'
import { sky as makeSky } from './nature.ts'
import { loadCrew } from './worker.ts'
import * as T from 'three/webgpu'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { headlamps } from './headlamps.ts'
import { finish } from './finish.ts'
import { fleetView } from './vehicle.ts'
import type { Model } from '../shared/fleet.ts'
import { loadWorldAssets } from './worldAssets.ts'
import { Winter } from './winter.ts'
import { asphalt, glow, haloDensity, type WorldHost } from './worldCommon.ts'
import { DistrictLights } from './districtLights.ts'
import { V } from './art.ts'
import { elevation, line } from '../shared/route.ts'
import { ground } from '../shared/baltGeo.ts'
import { attitude, newBus } from '../shared/vehicle.ts'
import { pref } from './text.ts'

export async function makeScene(
  renderer: T.WebGPURenderer,
  model: Model,
  district: boolean,
  loaded: () => void,
) {
  for (const m of [asphalt, powder, snowfield]) deformSnow(m)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.038, 380)
  camera.coordinateSystem = renderer.coordinateSystem
  // ACES Filmic tone mapping + explicit sRGB color space output + soft PCF shadows.
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const sky = atmosphere()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(sky.map).texture
  pmrem.dispose()
  document.body.prepend(renderer.domElement)
  const report = <T>(asset: T) => {
    loaded()
    return asset
  }
  const [bus, worldAssets, , mapMod, stairView] = await Promise.all([
    fleetView(model).then(report),
    loadWorldAssets(district ? 'balt' : 'classic').then(report),
    loadCrew().then(report),
    district ? import('./baltCity.ts') : import('./city.ts'),
    district ? import('./stairwell.ts').then((m) => m.makeStairs(scene)) : undefined,
    loadGround(),
    district && import('./didlaukioMaterials.ts').then((m) => m.loadDidlaukio()),
  ])
  const skyDome = makeSky()
  const illumination = new DistrictLights(scene)
  scene.add(skyDome)
  const host: WorldHost = {
    scene,
    assets: worldAssets,
    sky: skyDome,
    illumination,
    get lamps() {
      return illumination.weather
    },
  }
  const balt =
    'BaltCity' in mapMod
      ? new mapMod.BaltCity(host)
      : {
          active: false,
          chunks: new Map<number, unknown>(),
          snow: (_x: number, _z: number) => 0,
          switch: (_on: boolean) => {},
          update: (_p: { x: number; z: number }, _t: number, _s: number, _plan?: number) => {},
        }
  const city =
    'City' in mapMod
      ? new mapMod.City(host)
      : {
          sky: skyDome,
          illumination,
          get lamps() {
            return illumination.weather
          },
          chunks: new Map<string, T.Group>(),
          update: (_s: number, _b: number, _r: number, _t?: number, _st?: number, _fx?: number) => {},
        }
  if (district) balt.active = true
  const winter = new Winter(scene, renderer)
  city.sky.userData.skyUniforms.uFogColor.value = winter.fog.color

  // The survey controls the sun angle. At night the moon takes its place.
  const ambient = new T.HemisphereLight(0x283a56, 0x151922, 0.34)
  scene.add(bus.root, bus.shadow, ambient)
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
  // Parallel moonlight. At High/Ultra fit two cascades to each camera
  // instead of moving a single square of shadows along the route.
  const cascades = new SunLight()
  const direction = sky.source.clone()
  direction.y = Math.max(0.055, direction.y)
  direction.normalize().multiplyScalar(90)
  cascades.position.copy(direction)
  cascades.castShadow = true
  cascades.shadow.mapSize.set(2048, 2048)
  cascades.shadow.camera.far = 156
  cascades.shadow.bias = -0.00018
  cascades.shadow.normalBias = 0.036
  cascades.shadow.radius = 1.65
  scene.add(moon, moon.target, cascades)
  const buildings = new BuildingHeightfield()
  const probes = new WinterProbes(scene, renderer, buildings)
  const lights = vehicleLights(bus.root)
  const fog = froxels(
    renderer,
    scene,
    camera,
    winter,
    cascades,
    city.illumination,
    lights.heads,
    bus.root,
    buildings,
  )
  const draw = finish(renderer, scene, camera, winter, bus.root, moon, fog)

  // Static lamps and the moon can reuse their depth maps across the main view,
  // both mirrors and the block probe. Invalidate once per movement, before
  // any camera renders. A small dead band ignores the suspension vibration.
  const lastBus = new V(Infinity, 0, 0)
  let lastModel = bus.active
  let simple = false
  let lastYaw = Infinity,
    lastDoor = Infinity,
    lastQuality = -1
  let door = bus.active.root.getObjectByName('Door0_1')!
  const updateShadows = (
    s: number,
    b: number,
    focus?: { x: number; z: number },
    torch?: T.SpotLight,
  ) => {
    const stairs = stairView?.update(camera.position, balt.active, torch)
    if (stairs) winter.snow.visible = false
    // Above the first return, slabs occlude the yard and the glass is opaque.
    // Keep the district loaded for the descent, including other players.
    if ('root' in balt) balt.root.visible = balt.active && stairs !== 'enclosed'
    buildings.update(camera.position, balt.active)
    probes.update(
      camera.position,
      city.illumination.sources,
      balt.active ? ground : (_x, z) => elevation(-z),
      daylight,
      winter.uniforms.t.value,
    )
    haloDensity.value = winter.fog.density
    const replacement = lastModel !== bus.active
    if (replacement) {
      lastModel = bus.active
      door = bus.active.root.getObjectByName('Door0_1')!
    }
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
    const px = 8 * Math.round((focus?.x ?? line(s, b)) / 8),
      pz = -8 * Math.round(s / 8)
    const y = focus ? ground(px, pz) : elevation(-pz)
    // A static depth pass on Low keeps the skyline and tree shadows.
    // The existing tyre and underbody contact map follows the moving bus.
    const low = pref.quality === 0
    const swapped = simple !== low || replacement
    if (swapped) {
      simple = low
      for (const m of bus.casters) m.castShadow = !low
    }
    if (
      (moving && !low) ||
      changed ||
      swapped ||
      moon.target.position.x !== px ||
      moon.target.position.z !== pz
    ) {
      moon.target.position.set(px, y, pz)
      moon.position.copy(moon.target.position).add(direction)
      moon.target.updateMatrixWorld()
      moon.shadow.needsUpdate = true
    }
    // One shadowed street IES plus the two vehicle lamps fit alongside
    // the cascaded moon atlas and material samplers on a 16-texture device.
    const nearest = city.illumination.street[0]
    nearest.castShadow = !low
    if (changed || (moving && nearest.position.distanceToSquared(pos) < (nearest.distance + 8) ** 2))
      nearest.shadow.needsUpdate = true
  }

  function size(scale: number) {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(scale)
    renderer.setSize(innerWidth, innerHeight)
  }
  size(0.84)
  bus.pose(0, 0, 0, 0, 0, { power: true, lights: true, cabin: true }, 100)
  const params = new URLSearchParams(location.search)
  const survey = params.get('balt')
  const camParam = survey || params.get('world')
  const daylight = params.has('day') && !!survey
  const fixedTime = params.has('sun') || params.has('lightTime')
  const overcast = new T.Color(0xc5c4cc)
  const sunlight = new T.Color(0xffefd7)
  const preDawn = new T.Color(0x6e8cb8)
  function districtLight(on: boolean, t: number, storm: number) {
    const rise = T.MathUtils.smoothstep(sky.elevation, -5, 9)
    const lateShift =
      !daylight && sky.night && !fixedTime ? T.MathUtils.clamp((t - 600) / 1800, 0, 1) : 0
    updateWindows(t, on, daylight ? 1 : rise)
    ambient.color.setHex(daylight ? 0xd4e1f3 : 0xacbad1)
    ambient.groundColor.setHex(daylight ? 0xa9a5a1 : 0x777586)
    ambient.intensity = daylight ? 1.82 : on ? 0.91 : 0.79
    moon.color.setHex(daylight ? 0xffefdd : 0xb6c4df)
    moon.intensity = daylight ? 1.5 : 0.47
    scene.environmentIntensity = 0.42
    if (lateShift > 0) {
      ambient.color.lerp(preDawn, lateShift * 0.42)
      ambient.intensity += lateShift * 0.34
      moon.intensity += lateShift * 0.16
      scene.environmentIntensity += lateShift * 0.18
    }
    if (!sky.night) {
      ambient.color.setHex(0xb6cff3)
      ambient.intensity = 0.96 + 2.55 * rise
      scene.environmentIntensity = 0.42 + 0.56 * rise
      moon.color.setHex(0xff9a5a).lerp(sunlight, rise)
      moon.intensity = 0.12 + 3.45 * rise
    }
    if (!daylight) {
      // Less hard moonlight through the cloud banks. Retain the cool snow
      // bounce, with a warmer diffuse component from low city cloud.
      const direct = cloudTransmission(turbulence, sky.source, t, storm)
      const clear = T.MathUtils.smoothstep(direct, 0.035, 0.45)
      moon.intensity *= 0.39 + 1.24 * clear
      ambient.intensity *= 1.09 - 0.18 * clear
      ambient.color.lerp(overcast, (1 - clear) * (0.12 + 0.26 * storm))
      scene.environmentIntensity *= 0.86 + 0.32 * clear
    }
    cascades.visible = pref.quality >= 2
    moon.visible = !cascades.visible
    cascades.color.copy(moon.color)
    cascades.intensity = moon.intensity
  }
  // Visiting multiple viewpoints in one inspector session exercises the
  // same scenery unload and reload path as turning back during a trip.
  const viewpoint = () => (location.hash.slice(1) || camParam || '').split(',').map(Number)
  let fixedCam = camParam ? viewpoint() : null
  if (camParam) window.addEventListener('hashchange', () => (fixedCam = viewpoint()))
  function park(p: { x: number; z: number; yaw: number }) {
    const { base: y, pitch, roll } = attitude({ ...newBus(bus.active.model), ...p, district: true })
    bus.root.position.set(p.x, y, p.z)
    bus.root.rotation.set(pitch, p.yaw, roll, 'YXZ')
    bus.shadow.position.set(p.x, y + 0.019, p.z)
    bus.shadow.quaternion.copy(bus.root.quaternion)
    bus.shadow.rotateX(-Math.PI / 2)
    bus.poles.forEach((f, i) => f(new V(i ? 0.388 : -0.388, 3.54, 6.631)))
    return y
  }
  function inspectionView(t: number) {
    lights(true)
    if (fixedCam && fixedCam.length >= 6 && fixedCam.every(Number.isFinite)) {
      // Freeze only inspector views for repeatable lighting comparisons.
      const study = new URLSearchParams(location.search).get('lightTime')
      if (study !== null && Number.isFinite(+study)) t = T.MathUtils.clamp(+study, 0, 86400)
      if (survey) {
        // Optional vehicle pose and storm strength for repeatable art reviews.
        const [x, z, bearing, eye, pitch, hfov, busX, busZ, heading, gust = 0.32] = fixedCam
        const storm = T.MathUtils.clamp(gust, 0, 1)
        const showBus = fixedCam.length >= 9 && !daylight
        bus.root.visible = bus.shadow.visible = showBus
        if (showBus) park({ x: busX, z: busZ, yaw: (-heading * Math.PI) / 180 })
        const f = { x, z },
          rad = Math.PI / 180
        camera.position.set(x, ground(x, z) + eye, z)
        camera.rotation.set(pitch * rad, -bearing * rad, 0, 'YXZ')
        camera.fov = (2 * Math.atan(Math.tan((hfov * rad) / 2) / camera.aspect)) / rad
        camera.updateProjectionMatrix()
        // Match the source orthophoto's ground extent in plan view. A perspective
        // camera would magnify rooftops and shift their edges away from the footprints.
        const top = daylight && pitch === -90
        if (top) {
          camera.projectionMatrix.makeOrthographic(
            -eye,
            eye,
            eye,
            -eye,
            0.1,
            520,
            renderer.coordinateSystem,
          )
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
        }
        districtLight(true, t, storm)
        balt.update(f, t, storm, top ? eye : 0)
        winter.update(
          t,
          storm,
          -z,
          0,
          bus.root,
          showBus,
          renderer.domElement.height,
          pref.quality,
          city.lamps,
          renderer.domElement.width,
          f,
        )
        if (daylight) {
          city.sky.visible = !top
          winter.fog.color.setHex(0xb8c5d0)
          winter.fog.density = pitch === -90 ? 0.00045 : 0.005
          city.illumination.lamps.forEach((l) => (l.intensity = 0))
          winter.snow.visible = false
        }
        updateShadows(-z, 0, f)
        draw(daylight)
        const dataset = document.body.dataset
        dataset.camera = fixedCam.join(',')
        dataset.sections = String(balt.chunks.size)
        dataset.draws = String(renderer.info.render.drawCalls)
        dataset.tris = String(renderer.info.render.triangles)
        return
      }
      districtLight(false, t, 0.38)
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
      draw()
      const cameraKey = fixedCam.join(',')
      if (document.body.dataset.camera !== cameraKey) {
        document.body.dataset.camera = cameraKey
        document.body.dataset.sections = String(city.chunks.size)
      }
      return
    }
  }
  return {
    draw,
    inspectionView,
    lights,
    size,
    updateShadows,
    stairLighting: stairView?.lighting,
    scene,
    camera,
    renderer,
    bus,
    winter,
    city,
    balt,
    districtLight,
  }
}

export function vehicleLights(root: T.Object3D) {
  const inside = new T.PointLight(0xfff0ce, 7.5, 6)
  const head = headlamps(root)
  const tail = new T.PointLight(0xff1906, 0, 3.8, 2)
  tail.position.set(0, 0.71, 6.05)
  inside.position.set(0, 2.597, -2.14)
  root.add(inside, tail)
  const bulbs = [-1, 1].flatMap((d) => [
    glow(root, d * 0.712, 0.81, -5.747, 2.77, 0xffbd66, 0.39),
    glow(root, d * 0.712, 0.81, -5.733, 0.73, 0xffe6c6, 0.89),
    glow(root, d * 0.983, 3.051, -5.64, 0.52, 0xffaa51, 0.72),
    glow(root, d * 0.833, 0.754, 5.697, 1.52, 0xff3814, 0.46),
  ])
  const lampPositions = bulbs.map((o) => o.position.clone())
  const blinkers = [-1, 1].flatMap((d) => [
    { side: d, sprite: glow(root, d * 1.06, 0.78, -5.68, 0.92, 0xff9b1f, 0.85) },
    { side: d, sprite: glow(root, d * 1.04, 0.8, 5.66, 0.92, 0xff9b1f, 0.85) },
  ])
  blinkers.forEach(({ sprite }) => (sprite.visible = false))
  let diesel = false
  function lights(
    on: boolean,
    cabin = on,
    standby = true,
    high = false,
    braking = false,
    signal = 0,
    time = 0,
    acc = 0,
  ) {
    if (diesel !== (root.userData.model === 'ikarus')) {
      diesel = !diesel
      bulbs.forEach((lamp, i) => {
        const side = i < 4 ? -1 : 1
        lamp.material.opacity = diesel && i % 4 === 0 ? 0.265 : lamp.userData.halo
        if (!diesel) lamp.position.copy(lampPositions[i])
        else if (i % 4 === 3) lamp.position.set(0.96 * side, 0.828, 5.57)
        else if (i % 4 === 2) lamp.position.set(0.984 * side, 1.197, -5.535)
        else lamp.position.set(0.975 * side, 0.851, i % 4 === 0 ? -5.712 : -5.586)
      })
    }
    const sag = !diesel && acc > 0.1 ? Math.min(1, acc / 1.4) * 0.16 : 0
    head(on, diesel, high, pref.quality >= 2)
    tail.intensity = braking ? 3.4 : on ? 0.34 : 0
    inside.intensity = cabin ? 10.5 * (1 - sag) : standby ? 1.2 : 0
    inside.color.setHex(cabin ? 0xffd69f : 0xff2b10)
    bulbs.forEach((o, i) => {
      const stop = i % 4 === 3
      o.visible = on || (stop && braking)
      if (stop) o.material.opacity = braking ? 0.96 : 0.24
    })
    const blink = Math.floor(time * 3.2) % 2 === 0
    for (const { side, sprite } of blinkers) {
      sprite.visible = blink && (signal === side || signal === 2)
    }
  }
  return Object.assign(lights, { heads: head.lamps })
}
