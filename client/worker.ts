import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { V, fade, rng, canvas } from './art.ts'

// Shared weave in local coordinates stays attached to articulated arms.
const weave = canvas(256, 256, (g) => {
  const random = rng(1948)
  const data = g.createImageData(256, 256)
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256,
      y = i >> 8
    const thread = Math.cos(((x + (y % 6 < 3 ? 1 : -1) * y) * Math.PI) / 2)
    const v = Math.floor(220 + thread * 15 + 56 * (random() - 0.5) + Math.sin((y * Math.PI) / 16) * 6)
    data.data.set([v, v, v, 255], i * 4)
  }
  g.putImageData(data, 0, 0)
})
weave.colorSpace = T.NoColorSpace
weave.wrapS = weave.wrapT = T.RepeatWrapping
export const cloth = new T.MeshLambertMaterial({ vertexColors: true, map: weave, emissive: 0x1d1612 })
const coats = [0x41494b, 0x752f36, 0x666046, 0x2d515e]
const meshes = new Map<string, T.BufferGeometry>()
let pending: Promise<void> | undefined
export function loadCrew() {
  return (pending ??= (async () => {
    const [file] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/crew.glb'),
      MeshoptSimplifier.ready,
    ])
    file.scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        const geo = o.geometry as T.BufferGeometry,
          pts = geo.getAttribute('position')
        const uv = new T.BufferAttribute(new Float32Array(2 * pts.count), 2)
        for (let i = 0; i < pts.count; i++)
          uv.setXY(i, 6 * (pts.getX(i) + 0.69 * pts.getZ(i)), 6 * (pts.getY(i) - 0.42 * pts.getZ(i)))
        geo.setAttribute('uv', uv)
        meshes.set(o.name, geo)
        o.material.dispose()
      }
    })
  })())
}

// Reuse the same vertex buffers for the driver, other players and rescued neighbours.
const sleeves = coats.map(
  (color) => new T.MeshLambertMaterial({ vertexColors: true, color, map: weave, emissive: 0x121418 }),
)
const shadow = new T.MeshBasicMaterial({
  map: fade(),
  transparent: true,
  opacity: 0.83,
  depthWrite: false,
  color: 0x080810,
})
const bootShadow = new T.PlaneGeometry(1.02, 0.64).rotateX(-Math.PI / 2)
function limb(parent: T.Object3D, name: string, x: number, y: number, material: T.Material = cloth) {
  const geo = meshes.get(name)
  if (!geo) throw Error('Missing crew joint ' + name)
  const m = new T.Mesh(geo, material)
  m.position.set(x, y, 0)
  parent.add(m)
  return m
}
const shoulders = [0.217, 0.186, 0.235, 0.198]
export function worker(look: number) {
  const group = new T.Group()
  limb(group, 'Coat' + look, 0, 0)
  const contact = new T.Mesh(bootShadow, shadow)
  contact.position.y = 0.019
  group.add(contact)
  const limbs = [-1, 1].map((s) => {
    const arm = limb(group, 'Sleeve', s * shoulders[look], 1.393, sleeves[look])
    arm.scale.x = s
    const cuff = limb(arm, 'Cuff', 0, -0.309, sleeves[look])
    const glove = limb(cuff, 'Palm', 0, -0.259)
    const thigh = limb(group, 'Thigh', s * 0.101, 0.916)
    const shin = limb(thigh, 'Boot', 0, -0.417)
    return (phase: number, sit: boolean, driver: boolean, gait: number) => {
      const stride = Math.sin(phase) * s * gait
      thigh.rotation.x = sit ? 1.54 : stride * 0.43
      shin.rotation.x = sit ? -1.5 : -Math.max(0, Math.cos(phase) * s) * 0.46 * gait
      arm.rotation.x = driver ? 0.4 : sit ? 0.17 : -stride * 0.32
      cuff.rotation.x = driver ? 1.14 : sit ? 1.03 : 0.23
      arm.rotation.z = driver ? 0 : s * 0.077
      glove.rotation.y = 1.05
    }
  })
  let distance = 0,
    moved = -1
  return {
    group,
    look,
    pose(walk: number, sit: boolean, driver = false, time = 0) {
      if (walk !== distance) moved = time
      distance = walk
      const gait = 1 - T.MathUtils.smoothstep(time - moved, 0.07, 0.29)
      contact.visible = !sit
      for (const f of limbs) f(walk * 4.55, sit, driver, gait)
    },
  }
}

// Bake seated and standing crowd poses once per silhouette. Reduce tiny trim
// before instancing them, retaining the full meshes for crew and first person.
export function figure(look: number, sit: boolean) {
  const a = worker(look)
  a.pose(0, sit)
  a.group.updateMatrixWorld(true)
  const parts: T.BufferGeometry[] = []
  a.group.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material === shadow) return
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld)
    const c = geo.getAttribute('color'),
      tint = o.material.color
    for (let i = 0; i < c.count; i++)
      c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b)
    const ix = geo.index!
    if (o.matrixWorld.determinant() < 0)
      for (let i = 0; i < ix.count; i += 3) {
        const temp = ix.getX(i)
        ix.setX(i, ix.getX(i + 1))
        ix.setX(i + 1, temp)
      }
    parts.push(geo)
  })
  const g = mergeGeometries(parts)!
  if (MeshoptSimplifier.supported) {
    const [index] = MeshoptSimplifier.simplify(
      new Uint32Array(g.index!.array),
      g.getAttribute('position').array as Float32Array,
      3,
      3 * 3400,
      0.012,
      ['Permissive', 'Prune'],
    )
    g.setIndex(new T.BufferAttribute(index, 1))
  }
  return g
}

// Local Z is the wheel normal. The glove origins straddle the leather rim.
export const wheelRig = {
  skoda: { y: 1.536, z: -4.892, r: 0.258, tilt: Math.atan2(0.7725, 0.635) },
  ikarus: { y: 1.517, z: -4.833, r: 0.259, tilt: Math.atan2(0.826, 0.564) },
}
export function hands() {
  const group = new T.Group(),
    down = new V(0, -1, 0),
    point = new V(),
    from = new V(),
    delta = new V()
  const sides = [-1, 1].map((s) => {
    const palm = limb(group, 'Palm', 0, 0)
    const grip = limb(group, 'Grip', 0, 0)
    const cuff = limb(group, 'Cuff', 0, 0, sleeves[0])
    palm.scale.x = grip.scale.x = s
    return (
      wheel: typeof wheelRig.skoda | null,
      steer: number,
      bob: number,
      look: number,
      fov: number,
      aspect: number,
      sit: boolean,
    ) => {
      cuff.material = sleeves[look]
      palm.visible = !wheel
      grip.visible = !!wheel
      if (wheel) {
        // Slide and regrip beyond the normal range of wrist travel.
        const theta = s * 0.44 - 0.73 * Math.tanh((steer * 9) / 0.73)
        grip.rotation.set(-wheel.tilt, 0, theta, 'XYZ')
        grip.position
          .set(s * wheel.r, 0, 0)
          .applyQuaternion(grip.quaternion)
          .add(point.set(-0.651, wheel.y, wheel.z))
        point.set(0, -0.092, 0.034).applyQuaternion(grip.quaternion).add(grip.position)
        from.set(-0.651 + s * 0.285, 1.31, -4.413)
      } else {
        const extent = Math.tan((fov * Math.PI) / 360)
        const z = 0.4 + s * bob * 0.025
        palm.position.set(
          s * Math.min(0.298, z * extent * aspect * 0.69),
          -z * extent * 0.961 + 0.024 * s * bob + 0.018 * s,
          -z,
        )
        palm.rotation.set(sit ? 1.69 : 1.93 + s * 0.101, s * 0.47, -s * 0.47 + 0.06 * bob, 'YXZ')
        point.copy(palm.position)
        from.set(s * 0.34, point.y - 0.159, -0.13)
      }
      delta.subVectors(point, from)
      cuff.quaternion.setFromUnitVectors(down, point.copy(delta).normalize())
      cuff.scale.y = delta.length() / 0.267
      cuff.position.copy(from)
    }
  })
  group.traverse((o) => o.layers.set(1))
  group.visible = false
  return {
    group,
    update(
      camera: T.PerspectiveCamera,
      bus: T.Group,
      look: number,
      model: keyof typeof wheelRig,
      mode: string,
      steer: number,
      walk: number,
      time: number,
    ) {
      const wheel = mode === 'cab' ? wheelRig[model] : null
      if (wheel) {
        group.position.copy(bus.position)
        group.quaternion.copy(bus.quaternion)
      } else {
        group.position.copy(camera.position)
        group.quaternion.copy(camera.quaternion)
      }
      for (const pose of sides)
        pose(
          wheel,
          steer,
          Math.sin(walk * 4.55) + 0.13 * Math.sin(time * 2.7),
          look,
          camera.fov,
          camera.aspect,
          mode === 'sit',
        )
    },
  }
}

// Right glove holding the exposed corner while the paper moves through the die.
export function paperHand() {
  const group = new T.Group()
  const glove = limb(group, 'Palm', 0.154, 0.046)
  glove.position.z = 0.044
  glove.rotation.set(Math.PI, -0.68, -1.49, 'YXZ')
  const cuff = limb(group, 'Cuff', 0.178, 0.013, sleeves[0])
  cuff.position.z = 0.31
  cuff.quaternion.setFromUnitVectors(
    new V(0, -1, 0),
    glove.position.clone().sub(cuff.position).normalize(),
  )
  return {
    group,
    dress(look: number) {
      cuff.material = sleeves[look]
    },
  }
}
