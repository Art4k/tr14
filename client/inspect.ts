import { createRenderer } from './renderer.ts'
import { loadCrew, worker } from './worker.ts'
import { fleet, modelOf } from '../shared/fleet.ts'
import * as T from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { vehicle } from './vehicle.ts'
import { vehicleLights } from './scene.ts'
import { tr } from './text.ts'
export async function inspect() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(20, 1, 0.025, 200),
    renderer = await createRenderer(true)
  document.getElementById('ui')!.style.pointerEvents = 'none'
  document.body.append(renderer.domElement)
  const controls = new OrbitControls(camera, renderer.domElement)
  const params = new URLSearchParams(location.search)
  const model = modelOf(params.get('model'))
  const [bus] = await Promise.all([vehicle(model), loadCrew()])
  const crew = new T.Group()
  for (let i = 0; i < 4; i++) {
    const a = worker(i)
    a.group.position.set((i - 1.5) * 0.8, 0, 0)
    a.group.rotation.y = Math.PI
    a.pose(0, false)
    a.group.traverse((o) => (o.castShadow = true))
    crew.add(a.group)
  }
  scene.add(crew)
  document.title = fleet[model].name + ' · ' + fleet[model].number
  document.body.dataset.vehicle = model
  const lights = vehicleLights(bus.root)
  scene.add(bus.root, bus.shadow)
  const sun = new T.DirectionalLight(0xfff1de, 1.88),
    fill = new T.HemisphereLight(0xfafcff, 0xe5dcda, 1.41)
  scene.add(sun, fill)
  sun.position.set(-4, 7, -6)
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture
  scene.environmentIntensity = 0.43
  const floor = new T.Mesh(
    new T.PlaneGeometry(200, 200),
    new T.MeshStandardMaterial({ color: 0xbfc4c6 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  renderer.shadowMap.enabled = true
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { top: 9, bottom: -9, left: -9, right: 9 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 3
  sun.shadow.normalBias = 0.018
  const views: Record<string, number[]> = {
    reference: [-11.47382, 1.33922, -23.91456, 0, 2.30993, -1.5744, 11.56486],
    front: [0, 1.76, -13, 0, 1.74, -5, 31],
    rear: [0, 1.76, 14, 0, 1.8, 5, 31],
    left: [-23, 2, 0, 0, 2, 0, 23],
    right: [23, 2, 0, 0, 2, 0, 23],
    roof: [0, 20, 0.5, 0, 0, 0.49, 48],
    saloon: [0, 2.29, 4.35, 0, 1.967, -4, 77],
    cab: [-0.65, 2.132, -4.413, -0.49, 1.481, -5.383, 77],
    crew: [0, 1.28, 5, 0, 0.98, 0, 25],
    portrait: [-0.88, 1.64, 0.85, -1.2, 1.551, 0, 34],
    night: [-7, 1.7, -13, 0, 2, -1.73, 29],
  }
  if (model === 'ikarus') {
    // Match the supplied front three-quarter depot photograph.
    views.reference = [7.27, 1.575, -21.96, 0, 1.587, -1.7, 12.8]
    views.saloon = [-0.151, 2.227, 4.817, -0.136, 1.973, -3.78, 72]
    views.cab = [-0.606, 2.116, -4.225, -0.461, 1.54, -5.261, 75]
    views.driver = [0.328, 2.682, -3.968, -0.472, 1.393, -4.65, 64]
    views.open = [7.51, 1.6, -10.211, 0, 1.52, -2.16, 31]
    views.aft = [7.46, 1.62, 13.153, 0, 1.611, 1.374, 22]
  }
  const station = bus.validators.slots[0].anchor.position
  views.punch = [
    station.x + 0.43,
    station.y + 0.17,
    station.z + 0.238,
    station.x + 0.086,
    station.y,
    station.z,
    47,
  ]
  const bar = document.createElement('nav')
  bar.className = 'inspection'
  bar.setAttribute('aria-label', tr('Inspection views', 'Apžiūros vaizdai'))
  const names: Record<string, string> = {
    open: tr('Doors', 'Durys'),
    driver: tr('Driver’s seat', 'Vairuotojo vieta'),
    aft: tr('Rear quarter', 'Iš galo'),
    reference: tr('Reference', 'Palyginimas'),
    front: tr('Front', 'Priekis'),
    rear: tr('Rear', 'Galas'),
    left: tr('Left', 'Kairė'),
    right: tr('Right', 'Dešinė'),
    roof: tr('Roof', 'Stogas'),
    saloon: tr('Saloon', 'Salonas'),
    cab: tr('Cab', 'Kabina'),
    punch: tr('Ticket punch', 'Komposteris'),
    crew: tr('Crew', 'Įgula'),
    portrait: tr('Driver', 'Vairuotojas'),
    night: tr('Night', 'Naktis'),
  }
  let view = 'reference'
  document.body.append(bar)
  function show(name: string) {
    view = Object.hasOwn(views, name) ? name : 'reference'
    crew.visible = view === 'crew' || view === 'portrait'
    bus.root.visible = bus.shadow.visible = !crew.visible
    const [x, y, z, a, b, c] = views[view]
    for (const button of bar.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.dataset.view === view))
    camera.position.set(x, y, z)
    controls.target.set(a, b, c)
    controls.update()
    const dark = view === 'night'
    lights(dark, dark, false)
    floor.material.color.setHex(dark ? 0x4d5865 : 0xbfc4c6)
    sun.color.setHex(dark ? 0x95baff : 0xfff1de)
    scene.background = new T.Color(dark ? 0x172334 : 0xd9dddd)
    bus.night.value = +dark
    sun.intensity = dark ? 0.75 : 2.25
    fill.intensity = dark ? 0.28 : 1.08
    scene.environmentIntensity = dark ? 0.086 : 0.38
    bus.pose(view === 'open' ? 1 : 0, 0, 0, 0, 0, { power: dark, lights: dark, cabin: dark }, 100)
    resize()
  }
  function resize() {
    const height = Math.max(1, innerHeight - bar.offsetHeight)
    renderer.domElement.style.top = bar.offsetHeight + 'px'
    renderer.setSize(innerWidth, height)
    camera.aspect = innerWidth / height
    // Fit the whole vehicle on narrow viewports. Preserve the calibrated
    // reference FOV and framing for the 1254 × 836 inspection captures.
    const fit =
      view === 'saloon' || view === 'cab' || view === 'driver' ? 1 : Math.max(1, 1.5 / camera.aspect)
    camera.fov = T.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(T.MathUtils.degToRad(views[view][6]) * 0.5) * fit),
    )
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  for (const k in views) {
    const b = document.createElement('button')
    b.dataset.view = k
    b.textContent = names[k]
    b.onclick = () => show(k)
    bar.append(b)
  }
  if (params.has('clean')) bar.hidden = true
  else {
    const a = document.createElement('a')
    a.textContent = tr('← Menu', '← Meniu')
    a.href = '/'
    bar.prepend(a)
  }
  controls.addEventListener('change', () => renderer.render(scene, camera))
  window.onresize = resize
  show(params.get('inspect') || 'reference')
  document.body.dataset.ready = 'true'
}
