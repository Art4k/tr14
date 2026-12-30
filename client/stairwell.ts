import * as T from 'three/webgpu'
import * as N from 'three/tsl'
import { vestibule } from '../shared/didlaukio27.ts'
import { stairwells } from '../shared/baltGeo.ts'
import { stairs, type StairCore } from '../shared/didlaukioStairs.ts'
import { storey } from './stairStorey.ts'

async function map(name: string) {
  const t = await new T.TextureLoader().loadAsync('/assets/didlaukio27/stairs-' + name + '.webp')
  t.anisotropy = 4
  return t
}

// Keep interior lighting separate from the moon, traffic and every lamp
// outside the walls. Only the two nearest floors need shadow maps. They
// alternate slots by parity so walking across a landing never swaps both.
function fixture() {
  const lamp = new T.SpotLight(0xffd49d, 0, 4.94, 1.17, 0.43, 2)
  lamp.castShadow = true
  lamp.shadow.autoUpdate = false
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.camera.near = 0.075
  lamp.shadow.camera.layers.set(4)
  lamp.shadow.bias = -0.00045
  lamp.shadow.normalBias = 0.008
  lamp.shadow.radius = 1.16
  return { lamp, at: -1 }
}
const set = (o: T.Object3D, x: number, y: number, z: number) => {
  o.position.set(x, y, z)
  o.updateMatrixWorld()
}

// Only motes in the small pool under each caged light catch the eye.
// Keep the points in the room as the camera turns and the timer fades.
function makeDust() {
  const dust = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    color: 0xffe6bc,
    side: T.DoubleSide,
  })
  const drift = N.time.mul(0.33).add(N.float(N.instanceIndex).mul(1.7))
  dust.positionNode = N.positionLocal.add(
    N.vec3(drift.cos().mul(0.087), drift.sin().mul(0.146), drift.mul(0.83).sin().mul(0.041)),
  )
  const cloud = new T.InstancedMesh(new T.TetrahedronGeometry(0.0027), dust, stairs.floors * 32)
  cloud.name = 'Dust under landing lamps'
  const transform = new T.Matrix4()
  for (let i = 0; i < cloud.count; ++i) {
    const floor = Math.floor(i / 32)
    transform.makeTranslation(
      -0.31 + Math.sin(7.7 * i) * 0.82,
      floor * stairs.pitch + 1.414 + Math.sin(2.17 * i) * 0.59,
      stairs.far + 0.57 + Math.cos(1.29 * i) * 0.95,
    )
    cloud.setMatrixAt(i, transform)
  }
  return cloud
}

export async function makeStairs(scene: T.Scene) {
  const [colour, normal] = await Promise.all([map('colour'), map('normal-roughness')])
  colour.colorSpace = T.SRGBColorSpace
  const group = new T.Group()
  group.name = 'Didlaukio 27 • stairwells'
  scene.add(group)
  const dust = makeDust()
  const controls = [fixture(), fixture()]
  const torch = new T.SpotLight(0xffefd7, 0, 5.8, 0.373, 0.61, 1.65)
  // A zero direction creates NaNs even with zero intensity in the inspector.
  torch.updateMatrixWorld()
  const bulb = N.uniform(0)
  const mat = new T.MeshStandardNodeMaterial({
    map: colour,
    normalMap: normal,
    vertexColors: true,
    side: T.DoubleSide,
  })
  mat.shadowSide = T.DoubleSide
  // Explicit black environment prevents the scene PMREM from illuminating
  // enclosed rooms, including the night sky reflected by painted surfaces.
  mat.envNode = N.vec3(0)
  mat.lightsNode = N.lights([torch, ...controls.map((l) => l.lamp)])
  mat.roughnessNode = N.texture(normal, N.uv()).a.clamp(0.23, 1)
  mat.normalScale.set(0.76, 0.76)
  const info = N.varying(N.attribute('finish', 'vec2'))
  mat.metalnessNode = info.x
  // Approximate the diffuse return from the patch below each lamp.
  // Local coordinates keep the spill registered to the concrete as we climb.
  const floorDistance = N.positionLocal.y.sub(0.55).div(stairs.pitch)
  const dy = floorDistance.sub(floorDistance.round()).mul(stairs.pitch)
  const offset = N.vec3(N.positionLocal.x.add(0.31), dy, N.positionLocal.z.sub(stairs.far + 0.5))
  // Upward surfaces catch the reflected light of the soffit on the turn.
  // Leave the vertical risers in shade so the leading edges stay readable.
  const facing = N.normalLocal.y.max(0)
  const bounce = facing.mul(0.067).add(0.084).div(N.dot(offset, offset).mul(0.265).add(1))
  const reflected = N.texture(colour).rgb.mul(N.vertexColor().rgb).mul(bounce)
  const opal = N.texture(colour).r.mul(2.4).add(0.63)
  mat.emissiveNode = N.vec3(1, 0.795, 0.57)
    .mul(bulb)
    .mul(info.y.greaterThan(0.9).select(N.vec3(opal), reflected))
  const levels = new Map<number, T.Mesh>()
  let tower: StairCore | undefined
  const last = new T.Vector3(Infinity, 0, 0)
  let trigger = 0
  function update(eye: T.Vector3, active: boolean, flashlight?: T.SpotLight) {
    const c = active
      ? stairwells.find((a) => Math.abs(a.x - eye.x) < 10.5 && Math.abs(eye.z - a.z) < 14)
      : undefined
    if (tower !== c) {
      for (const level of levels.values()) level.geometry.dispose()
      group.clear()
      levels.clear()
      tower = c
      trigger = 0
      if (c) group.add(dust)
      last.x = Infinity
      for (const l of controls) l.at = -1
    }
    group.visible = !!c
    if (!c) return
    const { far, pitch, floors } = stairs
    const d = eye.z - c.z,
      feet = eye.y - 1.59
    const inside =
      feet < c.base + floors * pitch &&
      eye.x > c.x + stairs.west &&
      eye.x < c.x + stairs.east &&
      d > stairs.front &&
      d < stairs.rear &&
      (d > vestibule.inset || feet > c.sill + 0.5)
    const floor = T.MathUtils.clamp((feet - c.base) / pitch, 0, floors - 1)
    group.position.set(c.x, c.base, c.z)
    // An approaching player sees the real entrance flight through the door.
    // The local storeys are cached until the entrance leaves walking range.
    for (let i = 0; i < floors; i++) {
      // Each batch includes the flights up to the next floor. Its ceiling
      // is the underside of the next batch, also visible on the approach.
      const visible = inside ? i >= floor - 1.57 && i <= floor + 1.95 : i <= 1
      let mesh = levels.get(i)
      if (!mesh && visible) {
        mesh = new T.Mesh(storey(c, i), mat)
        mesh.name = (c.west ? 'West' : 'East') + ' stair ' + (i + 1)
        mesh.layers.enable(4)
        mesh.castShadow = mesh.receiveShadow = true
        levels.set(i, mesh)
        group.add(mesh)
      }
      if (mesh) mesh.visible = visible
    }
    const now = performance.now() / 1000
    if (last.distanceToSquared(eye) > 0.073) {
      last.copy(eye)
      if (inside || Math.hypot(eye.x - c.x + 1.25, feet - c.sill, d) < 3.6) trigger = now + 48
    }
    const power = T.MathUtils.smoothstep(trigger - now, 0, 1.25)
    dust.visible = inside && power > 0
    dust.material.opacity = 0.27 * power
    bulb.value = power
    torch.intensity = flashlight ? flashlight.intensity * 0.142 : 0
    if (flashlight && torch.intensity > 0) {
      torch.position.copy(flashlight.position)
      torch.target.position.copy(flashlight.target.position)
      torch.updateMatrixWorld()
      torch.target.updateMatrixWorld()
    }
    const low = Math.min(Math.floor(floor), floors - 2)
    for (const i of [low, low + 1]) {
      const l = controls[i % 2],
        y = c.base + pitch * i
      const { lamp } = l
      const weight = 1 - T.MathUtils.smoothstep(Math.abs(i - floor), 0.32, 1)
      if (l.at !== i) {
        l.at = i
        set(lamp, c.x - 0.311, y + 2.202, c.z + far + 0.494)
        set(lamp.target, c.x - 0.29, y + 0.03, c.z + far + 0.45)
        lamp.shadow.needsUpdate = true
      }
      lamp.intensity = power * weight * (i % 3 === 0 ? 4.68 : 4.12)
    }
    if (inside) return floor >= 1 ? 'enclosed' : 'entry'
  }
  // The head-mounted beam starts beyond the walking gloves. Only the
  // ceiling lamps and their diffuse return should illuminate the player.
  return { update, lighting: { lights: N.lights(controls.map((l) => l.lamp)), bulb } }
}
