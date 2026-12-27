import * as T from 'three'
import { die, hardware, pivotY, pivotZ, punchMotion, slipLength, slipWidth } from './punchGeometry.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { machines, patterns, punchDuration, tickets } from '../shared/tickets.ts'
import type { Game, Player } from '../shared/game.ts'
import type { Model } from '../shared/fleet.ts'
import { canvas, rng, V } from './art.ts'
import { printTicket } from './print.ts'
import { paperHand } from './worker.ts'

// A single atlas for chipped red enamel, blued steel, the dark die and burnished edges.
function metal() {
  const random = rng(1977)
  const map = canvas(768, 768, (g) => {
    const noise = Float32Array.from({ length: 128 * 128 }, () => random() - 0.5)
    function field(x: number, y: number) {
      const ix = x | 0,
        iy = y | 0,
        a = x - ix,
        b = y - iy
      const v = (i: number, j: number) => noise[(i & 127) + 128 * (j & 127)]
      return (
        (v(ix, iy) * (1 - a) + v(ix + 1, iy) * a) * (1 - b) +
        (v(ix, iy + 1) * (1 - a) + v(ix + 1, iy + 1) * a) * b
      )
    }
    const pixels = g.createImageData(768, 768)
    const palette = [
      [203, 42, 23],
      [98, 83, 70],
      [36, 31, 26],
      [173, 158, 138],
      [73, 45, 32],
      [130, 68, 38],
    ]
    for (let i = 0; i < 768 * 768; i++) {
      const x = i % 768,
        y = (i / 768) | 0,
        u = x % 384,
        v = y % 384
      const tile = (x >= 384 ? 1 : 0) + (y >= 384 ? 2 : 0)
      const edge = Math.min(u, v, 383 - u, 383 - v)
      const blot =
        field(x / 34, y / 34) +
        0.65 * field(x / 13, y / 13) +
        0.52 * field(x / 5, y / 5) +
        0.28 * field(x / 2, y / 2)
      const grain = random() - 0.5
      const wear = blot + 0.15 * grain + 1.12 * Math.exp(-edge / 15)
      let k = tile
      if (!tile && wear > 0.565) k = wear < 0.614 ? 5 : edge < 6 || wear > 1.18 ? 3 : 4
      if (tile && wear > 0.4) k = 4
      for (let j = 0; j < 3; j++)
        pixels.data[4 * i + j] = palette[k][j] * (0.97 + 0.21 * blot + 0.18 * grain) + grain * 20
      pixels.data[4 * i + 3] = 255
    }
    g.putImageData(pixels, 0, 0)
    for (let i = 0; i < 450; i++) {
      const x = random() * 768,
        y = random() * 768
      g.strokeStyle = i % 3 ? '#230b0863' : '#e0c59677'
      g.lineWidth = random() * 1.8
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + random() * 17 - 8, y + random() * 35)
      g.stroke()
    }
  })
  return new T.MeshStandardMaterial({
    map,
    metalness: 0.27,
    roughness: 0.65,
    emissiveMap: map,
    emissive: 0x858585,
    emissiveIntensity: 0.75,
  })
}
let shared: (ReturnType<typeof hardware> & { material: T.Material }) | undefined
const y = 1.928
const quarter = Math.PI / 2
export function punches(model: Model) {
  const { body, lever, material } = (shared ??= { ...hardware(), material: metal() })
  const group = new T.Group()
  const stations = machines[model]
  // Batch housings and pins into one static draw per vehicle.
  const fixedParts = stations.flatMap(({ x, z }, i) => {
    const parts = [body, ...patterns[i].map(die)]
    return parts.map((part) => part.clone().rotateY(quarter).translate(x, y, z))
  })
  const fixed = new T.Mesh(mergeGeometries(fixedParts)!, material)
  group.add(fixed)
  const slots = stations.map(({ x, z }) => {
    const anchor = new T.Group()
    anchor.position.set(x, y, z)
    anchor.rotation.y = quarter
    group.add(anchor)
    const handle = new T.Mesh(lever, material)
    handle.position.set(0, pivotY, pivotZ)
    anchor.add(handle)
    return { anchor, handle, paper: null as ReturnType<typeof paper> | null }
  })
  function update(g: Game, local: Player, camera: T.PerspectiveCamera, external: boolean) {
    let focus = false
    const players = Object.values(g.players)
    for (const [i, slot] of slots.entries()) {
      const q = players.find(
        (p) => p.stub >= 0 && +p.marks[p.stub] === i + 1 && g.time - p.stamped < punchDuration,
      )
      if (!q) {
        if (slot.paper) slot.paper.group.visible = false
        slot.handle.rotation.x = 0
        continue
      }
      const elapsed = g.time - q.stamped
      const smooth = (a: number, b: number) => T.MathUtils.smoothstep(elapsed, a, b)
      const motion = punchMotion(elapsed)
      slot.handle.rotation.x = motion.angle
      if (elapsed < 0) continue
      const slip = (slot.paper ??= paper(slot.anchor))
      slip.pose(q.look, q.stub, elapsed >= 0.89 ? i + 1 : 0, motion)
      if (q.id !== local.id || external || !q.inside || q.seat >= 0 || q.down || g.bus.driver === q.id)
        continue
      focus = true
      const f = smooth(0, 0.27) - smooth(1.48, punchDuration)
      // View from the aisle side, clear of the front cab partition.
      const eye = slot.anchor.localToWorld(new V(-0.238, 0.297, 0.463))
      const target = slot.anchor.localToWorld(new V(0, 0.115, 0.114))
      const orientation = camera.quaternion.clone()
      const origin = camera.position.clone()
      camera.position.copy(eye)
      camera.lookAt(target)
      camera.quaternion.slerp(orientation, 1 - f)
      camera.position.lerp(origin, 1 - f)
      camera.fov += (49 - camera.fov) * f
      camera.updateProjectionMatrix()
    }
    return focus
  }
  return { group, fixed, update, slots }
}
function paper(anchor: T.Group) {
  const group = new T.Group()
  anchor.add(group)
  const source = document.createElement('canvas')
  const map = new T.CanvasTexture(source)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map, color: 0xddd4c6, side: T.DoubleSide, alphaTest: 0.5 }),
  )
  const hand = paperHand()
  group.add(mesh, hand.group)
  let last = -1,
    holes = -1
  function pose(look: number, i: number, mark: number, motion: ReturnType<typeof punchMotion>) {
    hand.dress(look)
    group.visible = true
    if (i !== last || mark !== holes) {
      printTicket(source, i, mark)
      map.needsUpdate = true
      mesh.scale.set(
        tickets[i].wide ? slipLength : slipWidth,
        tickets[i].wide ? slipWidth : slipLength,
        1,
      )
      mesh.rotation.z = tickets[i].wide ? -quarter : Math.PI
      last = i
      holes = mark
    }
    group.position.set(motion.x, motion.y, motion.z)
    group.rotation.z = motion.turn
  }
  return { group, pose }
}
