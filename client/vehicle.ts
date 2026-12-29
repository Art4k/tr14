import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import type { Bus } from '../shared/vehicle.ts'
import type { ChassisState } from '../shared/suspension.ts'
import { punches } from './punch.ts'
import { wheelRig } from './worker.ts'
import { ikarusInstruments, ikarusMarkings } from './ikarus.ts'
import type { Model } from '../shared/fleet.ts'
import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { canvas, plane, sign, beam, V } from './art.ts'
import { instruments, type States } from './instruments.ts'
import { windscreen } from './windscreen.ts'
import { surfaces, footprint } from './surfaces.ts'
export const pi = Math.PI
const plate = canvas(512, 128, (g) => {
  g.fillStyle = '#e7e4dc'
  g.fillRect(0, 0, 512, 128)
  g.fillStyle = '#15378a'
  g.fillRect(0, 0, 52, 128)
  g.fillStyle = 'white'
  g.font = 'bold 30px sans-serif'
  g.fillText('LT', 6, 108)
  g.fillStyle = 'gold'
  for (let i = 0; i < 12; i++)
    g.fillRect(25 + 16 * Math.sin((i * pi) / 6), 34 + 16 * Math.cos((i * pi) / 6), 3, 3)
  g.fillStyle = '#171315'
  g.font = '100px monospace'
  g.fillText('BNA 615', 64, 101, 436)
})
const vvt = canvas(420, 122, (g) => {
  g.transform(1, 0, -0.38, 1, 102, 0)
  g.font = 'italic 900 106px sans-serif'
  ;['#3c5066', '#964848', '#454139'].forEach((c, i) => {
    g.fillStyle = c
    g.fillText('VVT'[i], i * 70, 103)
  })
})
function makeShadow() {
  const shadow = new T.Mesh(
    new T.PlaneGeometry(5.5, 15),
    new T.MeshBasicMaterial({
      map: footprint(),
      transparent: true,
      depthWrite: false,
      opacity: 1,
    }),
  )
  shadow.rotation.x = -pi / 2
  shadow.position.y = 0.019
  shadow.renderOrder = -2
  return shadow
}
export async function vehicle(model: Model = 'skoda', shadow = makeShadow()) {
  const diesel = model === 'ikarus'
  const root = (
    await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(diesel ? '/ikarus.glb' : '/1615.glb')
  ).scene
  root.userData.model = model
  const get = (name: string) => root.getObjectByName(name)!
  // Convert once per GLB material so rigid batches and moving parts share
  // both the original PBR maps and their mutable node uniforms.
  const mats: Record<string, T.MeshStandardNodeMaterial> = {}
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const source = o.material as T.MeshStandardMaterial
    const name = source.name
    const paint = ['Ivory', 'Skirt', 'Scarlet'].includes(name)
    o.material = mats[name] ??= (
      paint ? new T.MeshPhysicalNodeMaterial() : new T.MeshStandardNodeMaterial()
    ).copy(source)
    o.castShadow = name !== 'Glass'
    o.receiveShadow = true
  })
  const { night, frost: sideFrost, cabin: sideCabin, env, lens } = surfaces(mats, diesel)
  // The editable parts stay separate in Blender. Batch rigid GLB primitives once per identical material.
  for (const names of [
    ['Fascia', 'Roof', 'Windows', 'Chassis', 'Shell', 'Mirrors'],
    ['Saloon', 'Cab', 'Seats'],
  ]) {
    const groups = new Map<T.Material, T.Mesh[]>()
    for (const name of names)
      get(name).traverse((o) => {
        if (o instanceof T.Mesh) {
          if (!groups.has(o.material)) groups.set(o.material, [])
          groups.get(o.material)!.push(o)
        }
      })
    for (const [mat, meshes] of groups) {
      if (meshes.length < 2) continue
      const geo = mergeGeometries(meshes.map((m) => m.geometry))
      if (!geo) continue
      const batch = new T.Mesh(geo, mat)
      batch.castShadow = batch.receiveShadow = mat !== mats.Glass
      get(names[0]).add(batch)
      for (const m of meshes) {
        m.removeFromParent()
        m.geometry.dispose()
      }
    }
  }
  const validators = punches(model)
  get('Saloon').add(validators.group)
  const distant = ['Saloon', 'Seats', 'Wear', 'Cab', 'Steering'].map(get)
  if (diesel) distant.push(get('GearLever'))
  get('Fascia').traverse((o) => {
    if (o instanceof T.Mesh && !o.material.transparent) o.renderOrder = -1
  })
  function lod(meters: number) {
    for (const obj of distant) obj.visible = meters < 43
  }
  if (!diesel) {
    for (const s of [-1, 1]) {
      plane(root, plate, 0, 0.818, s * 5.623, 0.502, 0.135, s === 1 ? 0 : pi)
      plane(root, vvt, 0, 3.08, s * 5.597, 0.514, 0.146, s === 1 ? 0 : pi)
      plane(
        root,
        sign('1615', 'transparent', '#191616', 2.24),
        s * 1.255,
        1.633,
        -2.51,
        0.251,
        0.105,
        (s * pi) / 2,
      )
    }
    plane(root, sign('1615', 'transparent', '#191616', 2.2), -0.797, 1.196, -5.585, 0.269, 0.126, pi)
    plane(root, sign('1615', '#dfc8a9', '#191616', 2.2), -0.802, 1.438, 5.563, 0.303, 0.14)
    plane(root, sign('2', '#f1e7d4', '#a52219', 0.87), 0.873, 1.692, -5.491, 0.205, 0.251, pi, 0.17)
    plane(root, sign('EXTINGUISHER', '#952620', '#fff'), -0.928, 1.646, -3.882, 0.354, 0.082)
    plane(root, sign('EMERGENCY EXIT', '#295041', '#fff', 8), 0, 1.548, 5.432, 0.85, 0.083, pi)
    plane(root, sign('1615    VILNIUS', '#2a2826', '#fff'), -0.503, 2.85, -3.88, 0.611, 0.098)
  }
  const dash = diesel ? ikarusInstruments(root) : instruments(root)
  const lenses = diesel
    ? ikarusMarkings(root, lens)
    : [-1, 1].map((s) => plane(root, lens, s * 0.712, 0.803, -5.66, 0.214, 0.137, pi))
  const poles = (diesel ? [] : [-1, 1]).map((s) => {
    const shaft = new T.Group()
    root.add(shaft)
    const coils = new T.CatmullRomCurve3(
      Array.from(
        { length: 109 },
        (_, j) =>
          new V(
            0.067 * Math.sin((j * Math.PI) / 3),
            -0.471 + j * 0.00133,
            0.067 * Math.cos((j * Math.PI) / 3),
          ),
      ),
    )
    shaft.add(
      new T.Mesh(
        new T.TubeGeometry(coils, 108, 0.008, 5),
        new T.MeshStandardMaterial({ color: 0x5b4636, metalness: 0.55 }),
      ),
    )
    for (const [a, b, r, c] of [
      [0, 0.212, 0.048, 0x684433],
      [0.212, 1, 0.024, 0xd1a757],
      [0.235, 0.253, 0.03, 0x644738],
      [0.304, 0.32, 0.029, 0x472e24],
      [0.971, 1, 0.029, 0x393631],
    ]) {
      const tube = new T.Mesh(
        new T.CylinderGeometry(r * 0.9, r, b - a, 10),
        new T.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.61 }),
      )
      // A restrained bow toward the roof-normal axis, zero at pivot and shoe.
      const bow = (t: number) => (t < 0.212 ? 0 : -0.19 * Math.sin((Math.PI * (t - 0.212)) / 0.788))
      const curved = new T.CylinderGeometry(r * 0.9, r, b - a, 10, b - a > 0.3 ? 20 : 1)
      const vertices = curved.getAttribute('position')
      for (let j = 0; j < vertices.count; j++) {
        vertices.setZ(j, vertices.getZ(j) + bow(vertices.getY(j) + (a + b) * 0.5))
      }
      curved.computeVertexNormals()
      tube.geometry.dispose()
      tube.geometry = curved
      tube.position.y = (a + b) / 2 - 0.5
      shaft.add(tube)
    }
    const shoe = new T.Mesh(
      new T.BoxGeometry(0.08, 0.079, 0.364),
      new T.MeshStandardMaterial({ color: 0x443832 }),
    )
    const rope = new T.Mesh(
      new T.CylinderGeometry(0.006, 0.006, 1, 5),
      new T.MeshStandardMaterial({ color: 0x463729 }),
    )
    root.add(rope, shoe)
    return (tip: T.Vector3) => {
      beam(shaft, new V(s * 0.344, 3.42, 0.12), tip)
      shoe.position.copy(tip)
      beam(rope, new V(s * 0.304, 1.49, 5.72), tip)
    }
  })
  const steering = get('Steering'),
    axis = new V(0, Math.sin(wheelRig[model].tilt), Math.cos(wheelRig[model].tilt))
  function pose(
    doors: number,
    sweep: number,
    roll: number,
    steer: number,
    speed: number,
    states: States,
    battery: number,
    dynamics?: ChassisState,
  ) {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const hinge = get('Door' + j + '_' + s)
        hinge.rotation.y = s * doors * (diesel ? 1.43 : 1.49)
        if (diesel) {
          // A folding pair has equal and opposite angles. The second
          // hinge follows the first leaf, leaving the free end in its guide.
          const inner = get('Fold' + j + '_' + s)
          inner.rotation.y = -hinge.rotation.y
          inner.position.copy(hinge.position)
          inner.position.x -= 0.322 * s * Math.sin(hinge.rotation.y)
          inner.position.z -= 0.322 * s * Math.cos(hinge.rotation.y)
        }
      }
      const w = get('Wiper' + s)
      w.rotation.order = 'ZXY'
      w.rotation.z = sweep * (diesel ? -s * 1.214 : 1.323)
      // Keep the second arm of each pantograph wiper parallel to its glass.
      const blade = get('Blade' + s)
      if (diesel) {
        const c = Math.cos(w.rotation.z),
          sn = Math.sin(w.rotation.z)
        const x = s * (0.672 - 0.388 * c) - 0.586 * sn,
          y = 1.493 + 0.586 * c - 0.388 * s * sn
        blade.position.set(x, y, -5.474 + (y - 2.079) * 0.067 + 0.026 * x * x)
        w.position.z = -5.497 + (y - 2.079) * 0.04
      } else {
        const y = 0.405 * Math.sin(w.rotation.z) + 0.488 * Math.cos(w.rotation.z)
        blade.position.set(
          s * 0.528 + 0.405 * Math.cos(w.rotation.z) - 0.488 * Math.sin(w.rotation.z),
          1.467 + y,
          -5.603 + (y - 0.488) * 0.061,
        )
        w.position.z = -5.627 + (y - 0.488) * 0.061
      }
      for (let j = 0; j < 2; j++) {
        const wheel = get('Wheel' + j + '_' + s)
        wheel.rotation.order = 'YXZ'
        const corner = dynamics?.ready ? dynamics.wheels[2 * j + Number(s > 0)] : undefined
        const radius = BUS_PHYSICS_CONFIG.wheel.radius
        wheel.position.y = radius + (corner?.compression ?? 0)
        wheel.rotation.x = -(corner?.rotation ?? roll / radius)
        wheel.rotation.y = -(corner?.steer ?? (j ? 0 : steer))
      }
    }
    steering.quaternion.setFromAxisAngle(axis, -steer * 9)
    dash.update(speed, states, battery)
    for (const lamp of lenses)
      lamp.material.emissiveIntensity = states.lights ? (states.highBeam ? 7 : 4) : 0
    mats.Lens.emissive.setHex(states.lights ? 0xffe4ad : 0x000000)
    mats.Lens.emissiveIntensity = 3
    const sag = !diesel && states.power ? Math.max(0, Math.min(1, (states.acc ?? 0) / 1.4)) * 0.16 : 0
    mats.Tube.emissive.setHex(states.cabin ? 0xfff3d9 : 0x000000)
    mats.Tube.emissiveIntensity = 1 - sag
    mats.Stop.emissive.setHex(states.brakeLights ? 0xff1602 : states.lights ? 0x9b1104 : 0)
    mats.Stop.emissiveIntensity = states.brakeLights ? 3.6 : 1
  }
  poles.forEach((p, i) => p(new V(i ? 0.31 : -0.31, 5.53, 6.42)))
  pose(0, 0, 0, 0, 0, {}, 100)
  const updateScreen = windscreen(root, env, diesel)
  const screen = (snow: number, frost: number, cabin: boolean, visible: boolean, bus?: Bus, time = 0) => {
    sideFrost.value = Math.max(0, frost - (bus?.glassHeat ?? 0) * 0.45)
    sideCabin.value = +cabin
    updateScreen(snow, frost, cabin, visible, bus, time)
  }
  return {
    root,
    validators,
    pose,
    screen,
    model,
    poles,
    controls: dash.controls,
    mats,
    lod,
    night,
    shadow,
  }
}

// Keep one transform, light rig and mirror pair for the room. Only download a
// second vehicle if selected locally or assigned by a joined or resumed room.
export async function fleetView(initial: Model) {
  type Vehicle = Awaited<ReturnType<typeof vehicle>>
  let current = await vehicle(initial)
  const root = new T.Group()
  const shadow = current.shadow
  const loaded = new Map<Model, Vehicle>([[initial, current]])
  let loading = false
  const casters: T.Object3D[] = []
  function install(v: Vehicle) {
    current.root.removeFromParent()
    current = v
    root.add(v.root)
    root.userData.model = v.model
    document.body.dataset.vehicle = v.model
    v.root.traverse((m) => {
      if (m.castShadow && !casters.includes(m)) casters.push(m)
    })
    v.pose(0, 0, 0, 0, 0, { power: true, lights: true, cabin: true }, 100)
    v.lod(0)
    v.screen(0, 0, true, false)
  }
  install(current)
  function select(model: Model) {
    if (current.model === model) return
    const existing = loaded.get(model)
    if (existing) {
      install(existing)
      return
    }
    if (loading) return
    loading = true
    vehicle(model, shadow)
      .then((v) => {
        loaded.set(model, v)
        loading = false
      })
      .catch((err) => {
        console.error(err)
        setTimeout(() => {
          loading = false
        }, 4000)
      })
  }
  return {
    root,
    shadow,
    select,
    casters,
    get active() {
      return current
    },
    get poles() {
      return current.poles
    },
    get controls() {
      return current.controls
    },
    get lod() {
      return current.lod
    },
    get pose() {
      return current.pose
    },
    get screen() {
      return current.screen
    },
  }
}
