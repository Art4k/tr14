import { nearestPunch } from '../shared/tickets.ts'
import { fleet } from '../shared/fleet.ts'
import * as T from 'three/webgpu'
import { chasePosition, handReach } from './chase.ts'
import { ground, stepView, shelteredAt } from '../shared/baltGeo.ts'
import { haltsAt, track } from '../shared/baltRoute.ts'
import { kitAt, phoneAt } from '../shared/game.ts'
import { coord } from '../shared/expedition.ts'
import { tilt } from './baltRoads.ts'
import type { makeScene } from './scene.ts'
import { V, fade } from './art.ts'
import { cloth, figure, hands, worker } from './worker.ts'
import { depotKit } from './kit.ts'
import { payphone } from './payphone.ts'
import { Slush } from './slush.ts'
import { VehicleEffects } from './vehicleEffects.ts'
import { updateTracks } from './snowTracks.ts'
import { sampleSnow } from '../shared/snowpack.ts'
import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import { rescueSeat } from '../shared/payload.ts'
import { attitude, bladeSweep, contact, newBus } from '../shared/vehicle.ts'
import { atControls, branch, driving, position, seatsFor, target, type Game } from '../shared/game.ts'
import { elevation, grade, clamp, dist, line, world, type Point } from '../shared/route.ts'
import { curb } from '../shared/obstacles.ts'
import { by } from './ui.ts'
import { caseIndices, mail, outpost, loaded } from '../shared/expedition.ts'
import { halts } from '../shared/career.ts'
import { esc, pref } from './text.ts'
type Scene = Awaited<ReturnType<typeof makeScene>>
export class Playing {
  yaw = 0
  pitch = 0
  external = false
  look = ''
  lastMode = ''
  lastDistance = 0
  lastT = 0
  seatMotion = new V()
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  actors = new Map<string, ReturnType<typeof worker>>()
  hands: ReturnType<typeof hands>
  torch = new T.SpotLight(0xffefd7, 0, 30, 0.373, 0.61, 1.65)
  kit = depotKit()
  // Courier handoffs have a visible case at the collection point.
  cases = caseIndices.map((i) => ({ i, prop: depotKit() }))
  phone = payphone()
  arc = new T.PointLight(0x9acfff, 0, 4)
  flashes = 0
  ray = new T.Raycaster()
  trails: T.Mesh[] = []
  cursor = 0
  mirror = new T.RenderTarget(240, 128, { type: T.HalfFloatType })
  rear = new T.PerspectiveCamera(66, 240 / 128, 0.12, 115)
  side = new T.RenderTarget(128, 256, { type: T.HalfFloatType })
  sideCam = new T.PerspectiveCamera(54, 0.5, 0.08, 140)
  right = new T.RenderTarget(128, 256, { type: T.HalfFloatType })
  rightCam = new T.PerspectiveCamera(54, 0.5, 0.08, 140)
  mirrorPlane: T.Mesh
  sidePlane: T.Mesh
  rightPlane: T.Mesh
  spray: Slush
  effects: VehicleEffects
  frames = 0
  constructor(public view: Scene) {
    const { scene, bus, camera } = view
    this.hands = hands(view.stairLighting)
    this.spray = new Slush(scene)
    this.effects = new VehicleEffects(scene)
    scene.add(
      this.hands.group,
      ...this.cases.map((item) => item.prop),
      this.torch,
      this.torch.target,
      this.kit,
      this.phone.group,
      this.arc,
    )
    this.mirrorPlane = new T.Mesh(
      new T.PlaneGeometry(0.324, 0.132),
      new T.MeshBasicMaterial({ map: this.mirror.texture }),
    )
    this.mirrorPlane.position.set(0.31, 2.646, -5.147)
    bus.root.add(this.mirrorPlane)
    // A convex field of view down the left flank. Flip the live image
    // horizontally and crop it to the rounded lip of the mirror housing.
    const inset = new T.Shape()
    inset.absarc(0.038, 0.166, 0.049, 0, Math.PI / 2)
    inset.absarc(-0.038, 0.166, 0.049, Math.PI / 2, Math.PI)
    inset.absarc(-0.038, -0.166, 0.049, Math.PI, Math.PI * 1.5)
    inset.absarc(0.038, -0.166, 0.049, Math.PI * 1.5, Math.PI * 2)
    const face = new T.ShapeGeometry(inset, 5)
    const uv = face.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 - uv.getX(i) / 0.174, 0.5 + uv.getY(i) / 0.43)
    const side = new T.Mesh(face, new T.MeshBasicMaterial({ map: this.side.texture, color: 0xbbc5d0 }))
    side.position.set(-1.52, 2.244, -5.249)
    const right = new T.Mesh(
      face,
      new T.MeshBasicMaterial({ map: this.right.texture, color: 0xbbc5d0 }),
    )
    right.position.set(1.43, 2.464, -5.579)
    // Neither mirror camera may sample its own render target. Frustum
    // culling alone does not exclude surfaces close to the camera.
    camera.layers.enable(1)
    side.layers.set(1)
    right.layers.set(1)
    this.mirrorPlane.layers.set(1)
    this.sidePlane = side
    this.rightPlane = right
    bus.root.add(side, right)
    const geo = new T.PlaneGeometry(0.16, 0.3),
      mat = new T.MeshBasicMaterial({ color: 0x151a25, map: fade(), transparent: true, opacity: 0.81 })
    for (let i = 0; i < 80; i++) {
      const m = new T.Mesh(geo, mat)
      m.visible = false
      scene.add(m)
      this.trails.push(m)
    }
  }
  // One instanced draw per visible pose and silhouette.
  crowd = new Map<string, T.InstancedMesh>()
  people(g: Game, route: number, at: Point) {
    const height = (p: Point) => (g.bus.district ? ground(p.x, p.z) : elevation(-p.z))
    const used = new Map<string, number>(),
      m = new T.Matrix4(),
      q = new T.Quaternion(),
      up = new V(0, 1, 0)
    const place = (kind: number, sit: boolean, x: number, y: number, z: number, yaw: number) => {
      const look = 1 + (kind % 3)
      const key = look + (sit ? 's' : '')
      let mesh = this.crowd.get(key)
      if (!mesh) {
        mesh = new T.InstancedMesh(figure(look, sit), cloth, 24)
        mesh.frustumCulled = false
        this.crowd.set(key, mesh)
        this.view.scene.add(mesh)
      }
      const n = used.get(key) ?? 0
      if (n >= 24) return
      m.compose(new V(x, y, z), q.setFromAxisAngle(up, yaw), new V(1, 1, 1))
      // Riders and crew share the floor's sprung pose, even on a cross-slope.
      if (sit) m.premultiply(this.view.bus.root.matrixWorld)
      mesh.setMatrixAt(n, m)
      used.set(key, n + 1)
    }
    const b = g.bus
    for (const r of g.riders) {
      const s = seatsFor(b.model)[r.seat]
      place(r.from * 7 + r.seat, true, s.x, 0.404, s.z, 0)
    }
    if (g.bus.district)
      haltsAt(route)
        .slice(1, -1)
        .forEach(({ s, platform }, i) => {
          if (dist(platform, at) > 100) return
          const yaw = track(s, route).yaw
          for (let j = 0; j < Math.min(5, g.waiting[i] ?? 0); j++) {
            const a = world({ ...platform, yaw }, -0.62 + (j % 2) * 0.72, (j - 2) * 0.82)
            place(i * 3 + j, false, a.x, height(a), a.z, yaw + Math.PI / 2 + 0.24 * Math.sin(i + j))
          }
        })
    else
      halts.forEach((h, i) => {
        if (Math.abs(h + at.z) > 120) return
        for (let j = 0; j < Math.min(5, g.waiting[i] ?? 0); j++) {
          const x = line(h, route) + curb + 1.1 + (j % 2) * 0.6,
            z = -h + 9 + j * 0.9
          place(i * 3 + j, false, x, elevation(h), z, Math.PI / 2 + 0.3 * Math.sin(i + j * 2))
        }
      })
    for (const [key, mesh] of this.crowd) {
      mesh.count = used.get(key) ?? 0
      mesh.visible = !!mesh.count
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  }
  actor(id: string, look: number) {
    let a = this.actors.get(id)
    if (!a || a.look !== look) {
      a?.group.removeFromParent()
      a = worker(look)
      this.actors.set(id, a)
      this.view.scene.add(a.group)
    }
    a.group.visible = true
    return a
  }
  mirrors() {
    const factor = [1, 1, 2, 3][pref.quality]
    if (this.side.width !== 128 * factor) {
      this.side.setSize(128 * factor, 256 * factor)
      this.right.setSize(128 * factor, 256 * factor)
      this.mirror.setSize(240 * factor, 128 * factor)
      this.frames = 0
    }
    const diesel = this.view.bus.active.model === 'ikarus'
    if (diesel) {
      this.sidePlane.position.set(-1.532, 2.316, -5.374)
      this.rightPlane.position.set(1.532, 2.316, -5.374)
    } else {
      this.sidePlane.position.set(-1.52, 2.244, -5.249)
      this.rightPlane.position.set(1.43, 2.464, -5.579)
    }
    this.sidePlane.scale.y = this.rightPlane.scale.y = diesel ? 0.91 : 1
    this.mirrorPlane.position.z = diesel ? -5.138 : -5.147
  }
  reset() {
    this.spray.reset()
    this.effects.reset()
    updateTracks()
    this.mirrors()
    for (const a of this.actors.values()) a.group.removeFromParent()
    this.actors.clear()
    this.hands.group.visible = false
    this.trails.forEach((o) => (o.visible = false))
    const { bus, lights } = this.view
    for (const slot of bus.active.validators.slots) {
      slot.handle.rotation.x = 0
      if (slot.paper) slot.paper.group.visible = false
    }
    bus.lod(0)
    bus.root.position.set(0, 0, 0)
    bus.root.rotation.set(0, 0, 0)
    bus.shadow.position.set(0, 0.019, 0)
    bus.shadow.rotation.y = 0
    bus.pose(0, 0, 0, 0, 0, { power: true, lights: true, cabin: true }, 86)
    const parked = newBus()
    bus.poles.forEach((f, i) => {
      const { x, y, z } = contact(parked, i)
      f(new V(x, y, z))
    })
    this.kit.visible = this.phone.group.visible = false
    for (const c of this.cases) c.prop.visible = false
    this.crowd.forEach((m) => (m.count = 0))
    this.torch.intensity = 0
    lights(true)
    bus.screen(0, 0, true, false)
    this.lastMode = ''
    this.external = false
  }
  async warmup(preview: Game, playerId: string) {
    // Compile the street view asynchronously, then warm up the cab and both mirrors.
    this.render(preview, playerId)
    await this.view.renderer.compileAsync(this.view.scene, this.view.camera)
    const p = preview.players[playerId]
    if (p) {
      p.inside = true
      preview.bus.driver = playerId
      preview.bus.power = true
      preview.bus.lights = true
      preview.bus.cabin = true
      preview.bus.wipers = true
      preview.bus.doors = false
      preview.bus.open = 0
      const interval = [12, 12, 6, 6][pref.quality]
      for (const offset of [0, Math.floor(interval / 3), Math.floor((2 * interval) / 3)]) {
        this.frames = offset
        this.render(preview, playerId)
      }
    }
    this.reset()
    by('markers').replaceChildren()
  }
  render(g: Game, id: string) {
    const { scene, bus, city, winter, camera, renderer, lights } = this.view
    const p = g.players[id],
      b = g.bus,
      loc = position(g, p),
      s = -loc.z,
      route = branch(g),
      t = g.time
    const height = (p: Point) => (b.district ? ground(p.x, p.z) : elevation(-p.z))
    const { balt, districtLight } = this.view
    updateTracks(g.bed, loc)
    this.spray.update(b, t, camera)
    const rut = (a: Point) =>
      sampleSnow(g.bed, a.x, a.z, p.rise > BUS_PHYSICS_CONFIG.road.bridgeTolerance).height
    const stairs = b.district && !p.inside && shelteredAt(loc, p.rise)
    const cover = (a: Point) => (b.district ? balt.snow(a.x, a.z) : 0)
    const lift = (a: Point) => cover(a) + rut(a)
    const mode = p.inside ? (driving(g, p) ? 'cab' : p.seat >= 0 ? 'sit' : 'walk') : 'street'
    if (mode !== this.lastMode || t < this.lastT) {
      this.yaw = mode === 'street' ? (t < 3 ? 2.41 + (b.district ? track(0, 0).yaw : 0) : p.yaw) : 0
      this.pitch = mode === 'cab' ? -0.26 : mode === 'street' ? -0.253 : -0.063
      // A person stepping in at the front looks along the partition towards the red punch.
      if (mode === 'walk' && p.z < -3.4 && this.lastMode !== 'cab') {
        this.yaw = 1.24
        this.pitch = -0.625
      }
      this.external = false
      this.lastMode = mode
      this.lastDistance = p.walk
    }
    if (mode === 'cab' && !this.external && !this.reducedMotion.matches) {
      // Damped spring-seat driver camera: chassis acceleration, cornering sway,
      // suspension heave/pitch/roll, rut buzz and subtle Ikarus diesel idle hum.
      const dt = clamp(t - this.lastT, 0, 0.2)
      const d = b.dynamics
      const rutBuzz =
        Math.min(1, Math.abs(b.v) / 8) * Math.min(1, d.wheels.reduce((s, w) => s + w.drag, 0) / 14000)
      const idleBuzz =
        b.model === 'ikarus' && b.power && Math.abs(b.v) < 1.2 ? Math.sin(t * 62) * 0.0016 : 0
      const vib = rutBuzz * Math.sin(t * 37) * 0.0045 + idleBuzz
      this.seatMotion.lerp(
        new V(
          clamp(b.v * d.yawRate * 0.009 + d.rollRate * 0.022, -0.042, 0.042),
          clamp(-d.heaveRate * 0.028 + d.pitchRate * 0.015 + vib, -0.028, 0.028),
          clamp(b.acc * 0.01 + d.pitchRate * 0.018, -0.048, 0.036),
        ),
        1 - Math.exp(-dt * 9.5),
      )
    } else this.seatMotion.set(0, 0, 0)
    this.lastT = t
    this.mirrors()
    bus.lod(dist(loc, b))
    districtLight(b.district, t, g.storm)
    balt.switch(b.district)
    if (b.district) balt.update(loc, t, g.storm)
    else city.update(s, route, pref.quality === 0 ? 1 : pref.quality > 1 ? 3 : 2, t, g.storm, loc.x)
    if (g.event === 'dark' && city.lamps[1]) city.lamps[1].intensity = 0
    const yaw = p.inside ? b.yaw + this.yaw : this.yaw
    const { base, pitch, roll } = attitude(b)
    bus.root.position.set(b.x, base, b.z)
    bus.root.rotation.set(pitch, b.yaw, roll, 'YXZ')
    bus.shadow.position.set(b.x, base + 0.019, b.z)
    bus.shadow.quaternion.copy(bus.root.quaternion)
    bus.shadow.rotateX(-Math.PI / 2)
    this.effects.update(b, base, t, g.storm, camera)
    bus.pose(
      b.open,
      bladeSweep(b.wipePhase),
      b.travel,
      b.steer,
      b.v,
      { ...b, horn: b.horn > 0, time: t },
      b.battery,
      b.dynamics,
    )
    lights(b.lights, b.cabin, true, b.highBeam, b.brakeLights, b.signal, t, b.acc)
    bus.screen(b.snow, b.frost, b.cabin, true, b, t)
    for (let i = 0; i < bus.poles.length; i++) {
      const tip = new V(i ? 0.388 : -0.388, 3.54, 6.631)
      if (!b.district && b.poles[i]) {
        const c = contact(b, i)
        bus.root.worldToLocal(tip.set(c.x, c.y, c.z))
      }
      bus.poles[i](tip)
    }
    // The cab camera and control raycasts need this frame's pose before rendering.
    // On a diesel there is no collector worldToLocal call to refresh the root.
    bus.root.updateMatrixWorld()
    if (bus.poles.length && this.flashes === 3 && !b.poles.every(Boolean)) {
      this.arc.position.set(b.x, base + 5.52, b.z + 6.1)
      this.arc.intensity = 153
    }
    this.flashes = +b.poles[0] + 2 * +b.poles[1]
    this.arc.intensity *= 0.73
    const kit = kitAt(g),
      phone = phoneAt(g),
      angle = b.district ? track(0, 0).yaw : 0
    this.kit.identify(b.model)
    this.kit.visible = !g.picked
    this.kit.position.set(kit.x, height(kit) + 0.04, kit.z)
    this.kit.rotation.y = b.yaw - 0.21
    for (const { i, prop } of this.cases) {
      const o = outpost(i, route, b.district)
      prop.identify(b.model)
      prop.visible = b.district && !g.post[i] && !loaded(g, i) && dist(o, loc) < 95
      if (prop.visible) prop.position.set(o.x, height(o) + lift(o), o.z)
    }
    this.phone.group.visible = dist(phone, loc) < 110
    this.phone.group.position.set(phone.x, height(phone), phone.z)
    this.phone.group.rotation.y = angle + Math.PI / 2
    this.phone.lift(Object.values(g.players).some((q) => q.online && q.call))
    // Give distant trim and decals more depth precision outside. Keep
    // the short near plane for close switches, gloves and the ticket punch.
    camera.near = this.external ? 0.16 : p.inside ? 0.038 : 0.062
    camera.fov = this.external ? 62 : pref.fov
    camera.updateProjectionMatrix()
    if (this.external && p.inside) {
      const eye = chasePosition(b, yaw, this.pitch, base, height)
      camera.position.set(eye.x, eye.y, eye.z)
      camera.lookAt(b.x, base + 1.85, b.z)
    } else {
      const y = p.down
        ? 0.41
        : mode === 'cab'
          ? 1.964
          : mode === 'sit'
            ? 2.009
            : p.inside
              ? 2.379
              : 1.59
      const bob = y + 0.021 * Math.sin(p.walk * 7)
      camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
      if (p.inside) {
        camera.position.set(p.x, bob, p.z).add(this.seatMotion).applyMatrix4(bus.root.matrixWorld)
        camera.quaternion.premultiply(bus.root.quaternion)
      } else {
        const dx = Math.abs(loc.x - line(s, route))
        camera.position.set(
          loc.x,
          bob +
            height(loc) +
            p.rise +
            (stairs ? stepView(loc, p.rise) : Math.max(0, cover(loc) - 0.085) + rut(loc) * 0.65) +
            (!b.district && s > 15 && dx > curb && dx < 6.6 ? 0.14 : 0),
          loc.z,
        )
      }
    }
    const usingPunch = bus.active.validators.update(g, p, camera, this.external)
    this.hands.group.visible = !this.external && !p.down && !usingPunch
    if (this.hands.group.visible) {
      this.hands.group.scale.setScalar(
        mode === 'cab' ? 1 : handReach(b, { x: loc.x, z: loc.z, yaw }, p.inside),
      )
      this.hands.update(camera, bus.root, p.look, b.model, mode, b.steer, p.walk, t, !!stairs)
    }
    camera.updateMatrixWorld()
    this.ray.setFromCamera(new T.Vector2(), camera)
    this.ray.far = 1.9
    this.look =
      atControls(g, p) && !this.external
        ? this.ray.intersectObjects(bus.controls, false)[0]?.object.userData.action || ''
        : ''
    if (
      !usingPunch &&
      !this.external &&
      nearestPunch(g, p) >= 0 &&
      this.ray.intersectObject(bus.active.validators.fixed, false).length
    )
      this.look = 'punch'
    this.torch.position.copy(camera.position)
    this.torch.position.y -= 0.151
    this.torch.target.position
      .copy(camera.position)
      .addScaledVector(camera.getWorldDirection(new V()), 10)
    this.torch.intensity = p.lamp ? 244 : 0
    if (!p.lamp) {
      const friend = Object.values(g.players).find(
        (q) =>
          q.online &&
          q.lamp &&
          q.id !== p.id &&
          (!stairs || Math.abs(q.rise - p.rise) < 1.9) &&
          dist(position(g, q), loc) < 23,
      )
      if (friend) {
        const pt = position(g, friend),
          fy = friend.yaw + (friend.inside ? b.yaw : 0)
        this.torch.position.set(pt.x, height(pt) + (friend.inside ? 2.16 : friend.rise + 1.41), pt.z)
        this.torch.target.position.set(
          pt.x - Math.sin(fy) * 9,
          height(pt) + (friend.inside ? 0 : friend.rise) + 0.25,
          pt.z - Math.cos(fy) * 9,
        )
        this.torch.intensity = 184
      }
    }
    for (const a of this.actors.values()) a.group.visible = false
    const labels: string[] = []
    const label = (pt: Point, y: number, txt: string, edge = false) => {
      const v = new V(pt.x, height(pt) + y, pt.z).project(camera)
      if (v.z > 1 || v.z < -1) {
        if (!edge) return
        v.x = v.x > 0 ? -0.92 : 0.92
        v.y = -0.09
      }
      if (!edge && (Math.abs(v.x) > 1 || Math.abs(v.y) > 1)) return
      const x = clamp(v.x, -0.84, 0.84),
        h = clamp(v.y, -0.67, 0.68)
      labels.push(
        '<span style="left:' + (50 + x * 50) + '%;top:' + (50 - h * 50) + '%">' + esc(txt) + '</span>',
      )
    }
    for (const q of Object.values(g.players)) {
      if (!q.online || (q.id === id && !this.external)) continue
      const a = this.actor(q.id, q.look),
        pt = position(g, q),
        sit = q.seat >= 0 || driving(g, q)
      const y = (q.inside ? 0.754 : 0) - (sit ? 0.35 : 0)
      a.group.rotation.set(q.down ? Math.PI / 2 : 0, sit ? 0 : q.yaw, 0, 'YXZ')
      if (q.inside) {
        a.group.position.set(q.x, q.down ? 1.024 : y, q.z).applyMatrix4(bus.root.matrixWorld)
        a.group.quaternion.premultiply(bus.root.quaternion)
      } else {
        const floor =
          height(pt) +
          q.rise +
          (b.district && shelteredAt(pt, q.rise) ? 0 : Math.max(0, lift(pt) - 0.064))
        a.group.position.set(pt.x, floor + (q.down ? 0.27 : y), pt.z)
      }
      a.pose(q.walk, sit, driving(g, q), t)
      if ((!this.external || q.id !== id) && (!stairs || Math.abs(q.rise - p.rise) < 1.9))
        label(pt, y + 2 + (q.inside ? 0 : q.rise), q.name + (q.down ? ' ✚' : ''), q.down > 0)
    }
    this.people(g, route, loc)
    for (let i = 0; i < 2; i++) {
      const a = this.actor('rescued' + i, i ? 2 : 3)
      if (g.rescued[i]) {
        const seat = rescueSeat(i)
        a.group.position.set(seat.x, 0.404, seat.z).applyMatrix4(bus.root.matrixWorld)
        a.group.quaternion.copy(bus.root.quaternion)
      } else {
        const o = coord(i + 2, route, b.district)
        const pt = b.district ? o : { x: o.x + 1.754, z: o.z - 1.42 }
        a.group.position.set(pt.x, height(pt), pt.z)
        a.group.rotation.set(0, 1.51, 0)
      }
      a.pose(0, g.rescued[i])
    }
    if (g.ping && g.ping.until > t) label(g.ping, 2.54, '⚑ ' + g.ping.name, true)
    if (pref.nav) {
      const dest = target(g, p),
        d = dist(loc, dest)
      if (d > 2.32) label(dest, d > 60 ? 6 : 1.94, '◇ ' + Math.round(d) + ' m', true)
      for (let i = 0; i < mail.length; i++) {
        const point = outpost(i, route, b.district)
        if (
          !g.post[i] &&
          !loaded(g, i) &&
          dist(point, dest) > 3 &&
          dist(point, loc) < (p.signal > g.time ? 120 : 24)
        )
          label(point, 2.4, 'Mail' + ' ' + Math.round(dist(point, loc)) + ' m')
      }
      if (!p.inside && p.satchel < 0 && dist(loc, b) > 10) label(b, 3.68, fleet[b.model].number, true)
    }
    by('markers').innerHTML = stairs ? '' : labels.join('')
    if (!stairs && !p.inside && p.walk - this.lastDistance > 0.625) {
      this.lastDistance = p.walk
      const m = this.trails[this.cursor++ % this.trails.length],
        pt = world({ ...loc, yaw }, this.cursor % 2 ? 0.103 : -0.103, 0)
      const onSidewalk =
        !b.district &&
        -pt.z > 14 &&
        Math.abs(pt.x - line(-pt.z, route)) > curb + 0.15 &&
        Math.abs(pt.x - line(-pt.z, route)) < 6.6
      m.visible = true
      m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ')
      m.position.set(pt.x, height(pt) + p.rise + lift(pt) + (onSidewalk ? 0.215 : 0.032), pt.z)
      if (b.district) {
        m.quaternion.copy(tilt(pt.x, pt.z, yaw, (x, z) => ground(x, z) + balt.snow(x, z), 0.16))
        m.rotateX(-Math.PI / 2)
      } else m.rotateX(Math.atan(grade(-pt.z)))
    }
    winter.update(
      t,
      g.storm,
      s,
      route,
      bus.root,
      b.lights,
      renderer.domElement.height,
      pref.quality,
      city.lamps,
      renderer.domElement.width,
      b.district ? loc : undefined,
    )
    this.view.updateShadows(s, route, b.district ? loc : undefined, this.torch)
    if (driving(g, p) && !this.external) {
      // Stagger all three mirrors so a driving frame adds at most one view.
      const interval = [12, 12, 6, Math.abs(b.v) > 0.1 ? 3 : 6][pref.quality]
      const tick = this.frames++ % interval
      const rightTick = Math.floor(interval / 3)
      const rearTick = Math.floor((2 * interval) / 3)
      if (tick === 0) {
        this.sideCam.position.copy(
          bus.root.localToWorld(
            b.model === 'ikarus' ? new V(-1.56, 2.31, -5.33) : new V(-1.56, 2.24, -5.21),
          ),
        )
        this.sideCam.up.set(0, 1, 0).applyQuaternion(bus.root.quaternion)
        this.sideCam.lookAt(bus.root.localToWorld(new V(-2.39, 1.51, 2.91)))
        renderer.setRenderTarget(this.side)
        renderer.render(scene, this.sideCam)
        renderer.setRenderTarget(null)
      } else if (tick === rightTick) {
        this.rightCam.position.copy(
          bus.root.localToWorld(
            b.model === 'ikarus' ? new V(1.56, 2.31, -5.33) : new V(1.47, 2.46, -5.54),
          ),
        )
        this.rightCam.up.set(0, 1, 0).applyQuaternion(bus.root.quaternion)
        this.rightCam.lookAt(bus.root.localToWorld(new V(2.35, 1.45, 3.1)))
        renderer.setRenderTarget(this.right)
        renderer.render(scene, this.rightCam)
        renderer.setRenderTarget(null)
      } else if (tick === rearTick) {
        this.rear.position.copy(bus.root.localToWorld(new V(0, 2.615, -3.79)))
        this.rear.quaternion.copy(bus.root.quaternion)
        this.rear.rotateY(Math.PI)
        renderer.setRenderTarget(this.mirror)
        renderer.render(scene, this.rear)
        renderer.setRenderTarget(null)
      }
    }
    this.view.draw()
  }
}
