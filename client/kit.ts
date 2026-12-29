import { fleet, type Model } from '../shared/fleet.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvas, plane, sign } from './art.ts'
import { glow } from './worldCommon.ts'

export function depotKit() {
  const group = new T.Group()
  const shell = 0xe6a43b,
    rubber = 0x202126,
    latch = 0x97928a
  const parts: T.BufferGeometry[] = []
  function part(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.008,
  ) {
    const g = new RoundedBoxGeometry(w, h, d, 1, r)
    g.translate(x, y, z)
    const count = g.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const color = new T.Color(c)
    for (let i = 0; i < count; i++) colors.setXYZ(i, color.r, color.g, color.b)
    g.setAttribute('color', colors)
    parts.push(g)
  }
  part(rubber, 0, 0.068, 0, 0.735, 0.077, 0.455, 0.024)
  part(shell, 0, 0.211, 0, 0.725, 0.272, 0.449, 0.027)
  part(rubber, 0, 0.35, 0, 0.759, 0.044, 0.475, 0.014)
  part(shell, 0, 0.401, 0, 0.753, 0.079, 0.466, 0.024)
  part(rubber, 0, 0.436, 0, 0.414, 0.021, 0.156)
  part(rubber, 0, 0.537, 0, 0.305, 0.045, 0.059, 0.02)
  for (const s of [-1, 1]) {
    part(rubber, s * 0.135, 0.487, 0, 0.04, 0.114, 0.055)
    part(latch, s * 0.135, 0.457, 0, 0.062, 0.032, 0.066)
    for (const d of [-1, 1]) {
      part(shell, s * 0.311, 0.207, d * 0.221, 0.042, 0.25, 0.031)
      part(rubber, s * 0.228, 0.322, d * 0.236, 0.092, 0.165, 0.029)
      part(latch, s * 0.228, 0.331, d * 0.255, 0.067, 0.117, 0.017)
      part(rubber, s * 0.228, 0.314, d * 0.266, 0.051, 0.041, 0.018)
      part(shell, s * 0.28, 0.439, d * 0.113, 0.105, 0.017, 0.024)
    }
  }
  group.add(
    new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.49 }),
    ),
  )
  const tags = (['skoda', 'ikarus'] as const).map((model) => {
    const label = sign(fleet[model].number, '#232425', '#ffe5ad', 3.3)
    const tags = new T.Group()
    plane(tags, label, 0, 0.215, -0.225, 0.279, 0.09, Math.PI, 0.5)
    plane(tags, label, 0.363, 0.21, 0, 0.262, 0.08, Math.PI / 2, 0.36)
    group.add(tags)
    return tags
  })
  const footprint = canvas(128, 96, (g) => {
    g.filter = 'blur(8px)'
    g.fillRect(19, 18, 90, 60)
  })
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.19, 0.87),
    new T.MeshBasicMaterial({ map: footprint, transparent: true, opacity: 0.87, depthWrite: false }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.018
  group.add(contact)
  glow(group, 0, 0.57, 0, 1.26, 0xffbc53, 0.16)
  group.rotation.y = -0.21
  group.position.set(2.86, 0, -4.41)
  return Object.assign(group, {
    identify(model: Model) {
      tags[0].visible = model === 'skoda'
      tags[1].visible = model === 'ikarus'
    },
  })
}
