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
  const lamp = new T.SpotLight(0xffdbac, 0, 6.45, 1.24, 0.38, 2)
  lamp.castShadow = true
  lamp.shadow.autoUpdate = false
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.camera.near = 0.075
  lamp.shadow.camera.layers.set(4)
  lamp.shadow.bias = -0.00045
  lamp.shadow.normalBias = 0.008
  lamp.shadow.radius = 1.16
  const bounce = new T.PointLight(0xffdfb1, 0, 3.38)
  const window = new T.PointLight(0xc8dcff, 0, 4.4)
  return { lamp, bounce, window, at: -1 }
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
  const ambient = new T.HemisphereLight(0xfff0d7, 0xb6b9b4, 0.46)
  ambient.updateMatrixWorld()
  const entry = new T.PointLight(0xffe6ca, 0, 4.72)
  const torch = new T.SpotLight(0xffefd7, 0, 5.8, 0.373, 0.61, 1.65)
  // A zero direction creates NaNs even with zero intensity in the inspector.
  torch.updateMatrixWorld()
  const bulb = N.uniform(0),
    glazing = N.uniform(0)
  const mat = new T.MeshStandardNodeMaterial({
    // Keep a weak sky reflection on metal without applying the full
    // outdoor environment intensity to the walls of an enclosed stair.
    envMap: scene.environment,
    map: colour,
    normalMap: normal,
    vertexColors: true,
    side: T.DoubleSide,
  })
  mat.shadowSide = T.DoubleSide
  mat.lightsNode = N.lights([
    ambient,
    entry,
    torch,
    ...controls.flatMap((l) => [l.lamp, l.bounce, l.window]),
  ])
  mat.roughnessNode = N.texture(normal, N.uv()).a.clamp(0.23, 1)
  mat.normalScale.set(0.76, 0.76)
  const info = N.varying(N.attribute('finish', 'vec2'))
  mat.metalnessNode = info.x
  const light = info.y
  const sky = N.vec3(0.58, 0.73, 1).mul(glazing).mul(N.texture(colour).r)
  const watts = light.greaterThan(0.9).select(bulb, light.mul(N.texture(colour).r))
  mat.emissiveNode = light.lessThan(0).select(sky, N.vec3(1, 0.72, 0.42).mul(watts))
  const levels = new Map<number, T.Mesh>()
  let tower: StairCore | undefined
  const last = new T.Vector3(Infinity, 0, 0)
  let trigger = 0
  return (eye: T.Vector3, active: boolean, day: boolean, flashlight?: T.SpotLight) => {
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
    dust.material.opacity = 0.19 * power
    bulb.value = power * 2.45
    glazing.value = day ? 0.88 : 0.082
    mat.envMapIntensity = day ? 0.2 : 0.145
    ambient.intensity = (day ? 0.32 : 0.205) + power * 0.23
    entry.intensity = day ? 0.44 : 0.26
    set(entry, c.x - 1.218, c.sill + 1.91, c.z + 1.395)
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
      const { lamp, bounce, window } = l
      const weight = 1 - T.MathUtils.smoothstep(Math.abs(i - floor), 0.32, 1)
      if (l.at !== i) {
        l.at = i
        set(lamp, c.x - 0.311, y + 2.202, c.z + far + 0.494)
        set(lamp.target, c.x - 0.29, y + 0.03, c.z + far + 0.17)
        set(bounce, c.x + 0.43, y + 1.48, c.z + 5.416)
        lamp.shadow.needsUpdate = true
      }
      lamp.intensity = power * weight * (i % 3 === 0 ? 8.3 : 7.7)
      bounce.intensity = power * weight * 0.75
      // The window is half a floor offset. Fade the old one completely
      // before reusing its slot to avoid a visible cut on the last riser.
      const pane = i - low + Math.floor(floor - 0.5)
      const half = pane + 0.5
      set(window, c.x - 0.5, c.base + pitch * half + 1.61, c.z + 1.245)
      window.intensity =
        pane < 0 || pane >= floors - 1
          ? 0
          : (day ? 2.3 : 0.72) * (1 - T.MathUtils.smoothstep(Math.abs(floor - half), 0.43, 0.96))
    }
    if (inside) return floor >= 1 ? 'enclosed' : 'entry'
  }
}
