import * as T from 'three'
import { makeScene } from './scene.ts'
import { V, plane, sign, fade } from './art.ts'
import { glow } from './city.ts'
import { contact, live } from '../shared/vehicle.ts'
import { context, branch, driving, position, target, type Game, type Player } from '../shared/game.ts'
import { clamp, dist, local, site, sites, world, type Point } from '../shared/route.ts'
import { by } from './ui.ts'
import { esc, pref, tr, term } from './text.ts'
type Scene = Awaited<ReturnType<typeof makeScene>>
const bodyGeo = new T.CapsuleGeometry(0.5, 0.4, 4, 8)
function worker(color: number) {
  const group = new T.Group()
  function body(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const m = new T.Mesh(bodyGeo, new T.MeshLambertMaterial({ color: c }))
    m.scale.set(w, h / 1.4, d)
    m.position.set(x, y, z)
    group.add(m)
    return m
  }
  body(color, 0, 1.129, 0, 0.532, 0.878, 0.351)
  body(0x28272a, 0, 1.475, 0, 0.426, 0.227, 0.403)
  body(0x9d7359, 0, 1.61, -0.028, 0.255, 0.299, 0.259)
  body(0x28262a, 0, 1.729, 0, 0.301, 0.214, 0.283)
  body(0x2d2726, 0, 1.563, -0.114, 0.236, 0.146, 0.137)
  const limbs = [-1, 1].map((s) => {
    const arm = body(color, s * 0.279, 1.162, 0, 0.157, 0.678, 0.183)
    const leg = body(0x222a35, s * 0.119, 0.503, 0, 0.201, 0.91, 0.233)
    const boot = body(0x171719, s * 0.119, 0.11, -0.053, 0.218, 0.221, 0.374)
    const band = body(0xd0b27a, s * 0.281, 1.23, 0, 0.164, 0.073, 0.189)
    return (a: number, sit: boolean) => {
      arm.rotation.x = s * a * 0.63
      band.rotation.x = arm.rotation.x
      leg.rotation.x = sit ? 0.749 : -s * a
      leg.position.z = sit ? -0.14 : s * a * 0.27
      boot.position.z = sit ? -0.345 : s * a * 0.51 - 0.046
    }
  })
  return { group, pose: (a: number, sit: boolean) => limbs.forEach((f) => f(a, sit)) }
}
export class Playing {
  yaw = 0
  pitch = 0
  external = false
  look = ''
  lastMode = ''
  lastDistance = 0
  lastT = 0
  actors = new Map<string, ReturnType<typeof worker>>()
  torch = new T.SpotLight(0xffefd7, 0, 30, 0.373, 0.61, 1.65)
  kit = new T.Group()
  arc = new T.PointLight(0x9acfff, 0, 4)
  flashes = 0
  ray = new T.Raycaster()
  trails: T.Mesh[] = []
  cursor = 0
  mirror = new T.WebGLRenderTarget(240, 128)
  rear = new T.PerspectiveCamera(66, 240 / 128, 0.12, 115)
  mirrorPlane: T.Mesh
  frames = 0
  constructor(public view: Scene) {
    const { scene, bus } = view
    scene.add(this.torch, this.torch.target, this.kit, this.arc)
    for (const [w, h, d, y, c] of [
      [0.762, 0.36, 0.484, 0.194, 0xe29d3f],
      [0.784, 0.066, 0.491, 0.397, 0x231e21],
      [0.32, 0.154, 0.118, 0.472, 0x392c1c],
    ]) {
      const o = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c }))
      o.position.y = y
      this.kit.add(o)
    }
    plane(this.kit, sign('1615', '#21252c', '#ffda95'), 0.387, 0.21, 0, 0.346, 0.14, Math.PI / 2, 0.83)
    glow(this.kit, 0, 0.59, 0, 1.46, 0xffbc53, 0.25)
    this.kit.position.set(2.86, 0, -4.41)
    this.mirrorPlane = new T.Mesh(
      new T.PlaneGeometry(0.324, 0.132),
      new T.MeshBasicMaterial({ map: this.mirror.texture }),
    )
    this.mirrorPlane.position.set(0.31, 2.646, -5.147)
    bus.root.add(this.mirrorPlane)
    const geo = new T.PlaneGeometry(0.16, 0.3),
      mat = new T.MeshBasicMaterial({ color: 0x151a25, map: fade(), transparent: true, opacity: 0.81 })
    for (let i = 0; i < 80; i++) {
      const m = new T.Mesh(geo, mat)
      m.visible = false
      scene.add(m)
      this.trails.push(m)
    }
  }
  actor(id: string, c: number) {
    if (!this.actors.has(id)) {
      const a = worker(c)
      this.actors.set(id, a)
      this.view.scene.add(a.group)
    }
    const a = this.actors.get(id)!
    a.group.visible = true
    return a
  }
  reset() {
    for (const a of this.actors.values()) a.group.visible = false
    this.trails.forEach((o) => (o.visible = false))
    const { bus, lights, city } = this.view
    bus.lod(0)
    bus.root.position.set(0, 0, 0)
    bus.root.rotation.set(0, 0, 0)
    bus.pose(0, 0, 0, 0, 0, { power: true, lights: true, cabin: true }, 86)
    bus.poles.forEach((f, i) => f(new V(i ? 0.31 : -0.31, 5.51, 6.27)))
    this.kit.visible = false
    this.torch.intensity = 0
    lights(true)
    bus.screen(0, 0, true, false)
    city.update(0, 0, 2)
    this.lastMode = ''
    this.external = false
  }
  render(g: Game, id: string) {
    const { scene, bus, city, winter, camera, renderer, lights } = this.view
    const p = g.players[id],
      b = g.bus,
      loc = position(g, p),
      s = -loc.z,
      route = branch(g),
      t = g.time
    const mode = p.inside ? (driving(g, p) ? 'cab' : p.seat >= 0 ? 'sit' : 'walk') : 'street'
    if (mode !== this.lastMode || t < this.lastT) {
      this.yaw = mode === 'street' ? (t < 3 ? 2.41 : p.yaw) : 0
      this.pitch = mode === 'cab' ? -0.255 : mode === 'street' ? -0.253 : -0.063
      this.external = false
      this.lastMode = mode
      this.lastDistance = p.walk
    }
    this.lastT = t
    bus.lod(dist(loc, b))
    city.update(s, route, pref.quality === 0 ? 1 : pref.quality > 1 ? 3 : 2)
    if (g.event === 'dark') city.lamps[1].intensity = 0
    const yaw = p.inside ? b.yaw + this.yaw : this.yaw
    const running = Math.abs(b.v) > 0.08
    bus.root.position.set(b.x, running ? 0.009 * Math.sin(b.travel * 1.6) : 0, b.z)
    bus.root.rotation.set(-b.acc * 0.003, b.yaw, b.steer * Math.abs(b.v) * 0.009, 'YXZ')
    bus.pose(
      b.open,
      b.wipers ? 0.5 - 0.5 * Math.cos(t * 5) : 0,
      b.travel,
      b.steer,
      b.v,
      { ...b, horn: b.horn > 0 },
      b.battery,
    )
    lights(b.lights, b.cabin)
    bus.screen(b.snow, b.frost, b.cabin, true)
    for (let i = 0; i < 2; i++) {
      const c = contact(b, i),
        tip = bus.root.worldToLocal(new V(c.x, c.y, c.z))
      if (!b.poles[i]) tip.set(i ? 0.388 : -0.388, 3.54, 6.631)
      bus.poles[i](tip)
    }
    if (this.flashes === 3 && !b.poles.every(Boolean)) {
      this.arc.position.set(b.x, 5.52, b.z + 6.1)
      this.arc.intensity = 153
    }
    this.flashes = +b.poles[0] + 2 * +b.poles[1]
    this.arc.intensity *= 0.73
    this.kit.visible = !g.picked
    camera.fov = this.external ? 62 : pref.fov
    camera.updateProjectionMatrix()
    if (this.external && p.inside) {
      const offset = world({ x: b.x, z: b.z, yaw }, -3.24, 14.4)
      camera.position.set(offset.x, clamp(3.25 - this.pitch * 5, 1.3, 10), offset.z)
      camera.lookAt(b.x, 1.85, b.z)
    } else {
      const y = p.down
        ? 0.41
        : mode === 'cab'
          ? 1.981
          : mode === 'sit'
            ? 2.009
            : p.inside
              ? 2.379
              : 1.646
      camera.position.set(loc.x, y + 0.021 * Math.sin(p.walk * 7), loc.z)
      camera.rotation.set(this.pitch, yaw, 0, 'YXZ')
    }
    camera.updateMatrixWorld()
    this.ray.setFromCamera(new T.Vector2(), camera)
    this.look =
      driving(g, p) && !this.external
        ? this.ray.intersectObjects(bus.controls, false)[0]?.object.userData.action || ''
        : ''
    this.torch.position.copy(camera.position)
    this.torch.position.y -= 0.151
    this.torch.target.position
      .copy(camera.position)
      .addScaledVector(camera.getWorldDirection(new V()), 10)
    this.torch.intensity = p.lamp ? 244 : 0
    if (!p.lamp) {
      const friend = Object.values(g.players).find(
        (q) => q.online && q.lamp && q.id !== p.id && dist(position(g, q), loc) < 23,
      )
      if (friend) {
        const pt = position(g, friend),
          fy = friend.yaw + (friend.inside ? b.yaw : 0)
        this.torch.position.set(pt.x, friend.inside ? 2.16 : 1.41, pt.z)
        this.torch.target.position.set(pt.x - Math.sin(fy) * 9, 0.25, pt.z - Math.cos(fy) * 9)
        this.torch.intensity = 184
      }
    }
    for (const a of this.actors.values()) a.group.visible = false
    const labels: string[] = []
    const label = (pt: Point, y: number, txt: string, edge = false) => {
      const v = new V(pt.x, y, pt.z).project(camera)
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
      const a = this.actor(q.id, 0x685041),
        pt = position(g, q),
        sit = q.seat >= 0 || driving(g, q)
      const y = (q.inside ? 0.754 : 0) - (sit ? 0.295 : 0)
      a.group.position.set(pt.x, q.down ? 0.27 : y, pt.z)
      a.group.rotation.set(q.down ? Math.PI / 2 : 0, q.yaw + (q.inside ? b.yaw : 0), 0, 'YXZ')
      a.pose(Math.sin(q.walk * 4.55) * 0.519, sit)
      if (!this.external || q.id !== id) label(pt, y + 2, q.name + (q.down ? ' ✚' : ''), q.down > 0)
    }
    if (g.ghost) {
      const a = this.actor('echo', 0x101419)
      a.group.position.set(g.ghost.x, 0, g.ghost.z)
      a.group.lookAt(loc.x, 0, loc.z)
    }
    for (let i = 0; i < 2; i++) {
      const a = this.actor('rescued' + i, i ? 0x383d44 : 0x844237),
        o = site(i + 2, route),
        pt = g.rescued[i] ? world(b, i ? 0.46 : -0.46, 5.024) : { x: o.x + 1.754, z: o.z - 1.42 }
      a.group.position.set(pt.x, g.rescued[i] ? 1.027 : 0, pt.z)
      a.group.rotation.y = g.rescued[i] ? b.yaw : 1.51
      a.pose(0, g.rescued[i])
    }
    if (g.ping && g.ping.until > t) label(g.ping, 2.54, '⚑ ' + g.ping.name, true)
    if (pref.nav) {
      const dest = target(g),
        d = dist(loc, dest)
      if (d > 2.32) label(dest, d > 60 ? 6 : 1.94, '◇ ' + Math.round(d) + ' m', true)
      if (!p.inside && dist(loc, b) > 10) label(b, 3.68, '1615', true)
    }
    by('markers').innerHTML = labels.join('')
    if (!p.inside && p.walk - this.lastDistance > 0.625) {
      this.lastDistance = p.walk
      const m = this.trails[this.cursor++ % this.trails.length],
        pt = world({ ...loc, yaw }, this.cursor % 2 ? 0.103 : -0.103, 0)
      m.visible = true
      m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ')
      m.position.set(pt.x, 0.023, pt.z)
    }
    winter.update(t, g.storm, s, route, bus.root, b.lights, renderer.domElement.height, pref.quality)
    if (driving(g, p) && !this.external && this.frames++ % (pref.quality > 1 ? 5 : 12) === 0) {
      this.rear.position.copy(bus.root.localToWorld(new V(0, 2.615, -3.79)))
      this.rear.rotation.y = b.yaw + Math.PI
      renderer.setRenderTarget(this.mirror)
      renderer.render(scene, this.rear)
      renderer.setRenderTarget(null)
    }
    this.view.draw()
  }
}
