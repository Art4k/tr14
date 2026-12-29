import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { plane, sign } from './art.ts'
import { glow } from './worldCommon.ts'
import { phone } from '../shared/game.ts'
import { elevation } from '../shared/route.ts'

// A street payphone under a small steel hood on the depot yard. Its face looks at the bus (−X).
// The body is one merged mesh. The receiver is separate so it can be lifted.
function solid(parts: T.BufferGeometry[]) {
  return (c: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.01) => {
    const g = new RoundedBoxGeometry(w, h, d, 1, r)
    g.translate(x, y, z)
    const count = g.attributes.position.count,
      colors = new T.BufferAttribute(new Float32Array(count * 3), 3),
      color = new T.Color(c)
    for (let i = 0; i < count; i++) colors.setXYZ(i, color.r, color.g, color.b)
    g.setAttribute('color', colors)
    parts.push(g)
  }
}
export function payphone() {
  const group = new T.Group(),
    material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 })
  const steel = 0x6f7c80,
    paint = 0x2f5d73,
    dark = 0x1d2024,
    keys = 0xcfcbbf,
    snow = 0xe8eef2
  const body: T.BufferGeometry[] = [],
    box = solid(body)
  box(dark, 0, 0.03, 0, 0.36, 0.06, 0.3)
  box(steel, 0, 0.62, 0.12, 0.08, 1.22, 0.08)
  // Hood: back plate, two cheeks and a roof with snow on it.
  box(paint, 0, 1.6, 0.19, 0.66, 0.92, 0.035, 0.012)
  for (const s of [-1, 1]) box(paint, s * 0.315, 1.6, 0.01, 0.03, 0.92, 0.4, 0.01)
  box(paint, 0, 2.08, 0.01, 0.72, 0.05, 0.46, 0.015)
  box(snow, 0, 2.12, 0.02, 0.68, 0.035, 0.42, 0.016)
  // The telephone: housing, faceplate, keypad, coin slot, display and hook.
  box(steel, 0, 1.4, 0.1, 0.32, 0.5, 0.15, 0.02)
  box(0x3d4448, 0, 1.4, 0.022, 0.27, 0.43, 0.012)
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++)
      box(keys, (c - 1) * 0.05, 1.33 - r * 0.045, 0.012, 0.034, 0.03, 0.014, 0.004)
  box(0x8fbf9a, 0, 1.53, 0.014, 0.15, 0.045, 0.01, 0.003)
  box(dark, 0.09, 1.46, 0.012, 0.04, 0.012, 0.012, 0.003)
  box(dark, -0.12, 1.47, 0.0, 0.03, 0.1, 0.05, 0.006)
  group.add(new T.Mesh(mergeGeometries(body), material))
  const handset: T.BufferGeometry[] = [],
    piece = solid(handset)
  piece(dark, 0, 0, 0, 0.05, 0.22, 0.05, 0.018)
  piece(dark, 0, 0.1, -0.02, 0.055, 0.05, 0.07, 0.02)
  piece(dark, 0, -0.1, -0.02, 0.055, 0.05, 0.07, 0.02)
  const receiver = new T.Mesh(mergeGeometries(handset), material)
  group.add(receiver)
  const label = sign('PAYPHONE', '#1f3b49', '#f0e6c8', 5.5)
  plane(group, label, 0, 1.96, -0.205, 0.6, 0.11, Math.PI, 0.7)
  glow(group, 0, 1.95, -0.05, 1.1, 0xbfe3ff, 0.22)
  group.position.set(phone.x, elevation(-phone.z), phone.z)
  group.rotation.y = Math.PI / 2
  // Lifted, the receiver swings out of the hook towards the caller.
  const lift = (on: boolean) => {
    if (on) {
      receiver.position.set(-0.16, 1.52, -0.3)
      receiver.rotation.set(-0.5, 0, 0.6)
    } else {
      receiver.position.set(-0.12, 1.45, -0.035)
      receiver.rotation.set(0, 0, 0)
    }
  }
  lift(false)
  return { group, lift }
}
