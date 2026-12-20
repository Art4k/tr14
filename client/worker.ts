import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fade } from './art.ts'

export const cloth = new T.MeshLambertMaterial({ vertexColors: true })
const shadow = new T.MeshBasicMaterial({
  map: fade(),
  transparent: true,
  opacity: 0.83,
  depthWrite: false,
  color: 0x080810,
})
const bootShadow = new T.PlaneGeometry(1.02, 0.64)
// Profiles run from hem to collar. A row is height, half-width, depth,
// then optional fore/aft offset. Batch the clothing by joint.
type Row = [number, number, number, number?]
function joint(parent: T.Object3D, x: number, y: number, z: number) {
  const vertices: number[] = [],
    colors: number[] = [],
    triangles: number[] = []
  const mesh = new T.Mesh(new T.BufferGeometry(), cloth)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  function piece(tint: number, rows: Row[], offset = 0, n = 16) {
    const color = new T.Color(tint)
    for (const [j, [height, width, depth, shift = 0]] of rows.entries()) {
      const first = vertices.length / 3
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n
        vertices.push(offset + Math.cos(a) * width, height, shift + Math.sin(a) * depth)
        const shade = j === 0 ? 0.48 : j === rows.length - 1 ? 0.79 : 1
        colors.push(color.r * shade, color.g * shade, color.b * shade)
        if (j) {
          const p = first + i,
            q = first + ((i + 1) % n)
          triangles.push(p - n, p, q - n, q - n, p, q)
        }
        if (i > 1) {
          if (!j) triangles.push(first, first + i - 1, first + i)
          if (j === rows.length - 1) triangles.push(first, first + i, first + i - 1)
        }
      }
    }
  }
  function finish() {
    mesh.geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    mesh.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    mesh.geometry.setIndex(triangles)
    mesh.geometry.computeVertexNormals()
    return mesh
  }
  return { piece, finish }
}

export function worker(coat: number, look = 0) {
  const group = new T.Group()
  const dark = 0x202129,
    boots = 0x1d1b19,
    jeans = 0x303443
  const uniform = coat === 0x685041
  const trim = uniform ? 0xe1cd94 : dark
  const wool = uniform ? [0x7a2f2b, 0x2f5a6b, 0x8a6b2c, 0x3f5c41, 0x5a3f68][look % 5] : 0x30323a,
    scarf = uniform ? [0x3c4a58, 0x5b3430, 0x3a3d45, 0x5f5646][look % 4] : 0x28272b
  const body = joint(group, 0, 0, 0)
  body.piece(
    coat,
    [
      [0.838, 0.199, 0.129],
      [0.851, 0.228, 0.151],
      [0.91, 0.222, 0.153],
      [0.971, 0.207, 0.132],
      [1.01, 0.211, 0.14],
      [1.078, 0.188, 0.13],
      [1.14, 0.209, 0.138],
      [1.265, 0.221, 0.143],
      [1.34, 0.234, 0.149],
      [1.414, 0.237, 0.129],
      [1.467, 0.173, 0.105],
      [1.479, 0.101, 0.084],
    ],
    0,
    20,
  )
  body.piece(dark, [
    [0.855, 0.223, 0.149],
    [0.869, 0.228, 0.152],
  ])
  body.piece(trim, [
    [1.242, 0.223, 0.146],
    [1.28, 0.228, 0.15],
  ])
  body.piece(dark, [
    [0.875, 0.012, 0.007, -0.151],
    [1.065, 0.012, 0.007, -0.135],
    [1.36, 0.012, 0.007, -0.15],
    [1.45, 0.012, 0.007, -0.095],
  ])
  // Wool scarf, hood folded behind the neck and ribbed cap.
  body.piece(coat, [
    [1.297, 0.055, 0.036, 0.142],
    [1.333, 0.128, 0.059, 0.127],
    [1.427, 0.173, 0.094, 0.1],
    [1.477, 0.165, 0.082, 0.08],
    [1.512, 0.125, 0.065, 0.076],
  ])
  body.piece(dark, [
    [1.425, 0.128, 0.106],
    [1.458, 0.169, 0.153],
    [1.483, 0.149, 0.143],
    [1.509, 0.159, 0.138],
    [1.555, 0.124, 0.119],
  ])
  body.piece(0xb68970, [
    [1.548, 0.079, 0.093, -0.035],
    [1.628, 0.097, 0.105, -0.027],
    [1.724, 0.093, 0.092, -0.018],
  ])
  body.piece(scarf, [
    [1.511, 0.112, 0.127, -0.021],
    [1.568, 0.12, 0.143, -0.022],
    [1.61, 0.111, 0.134, -0.026],
    [1.621, 0.099, 0.113, -0.026],
  ])
  body.piece(
    wool,
    [
      [1.624, 0.112, 0.117, -0.015],
      [1.699, 0.116, 0.129, -0.013],
      [1.77, 0.093, 0.1],
      [1.805, 0.055, 0.06],
      [1.812, 0.017, 0.021],
    ],
    0,
    18,
  )
  body.piece(
    dark,
    [
      [1.646, 0.117, 0.13, -0.014],
      [1.658, 0.124, 0.137, -0.014],
      [1.702, 0.122, 0.136, -0.014],
      [1.707, 0.119, 0.132, -0.014],
    ],
    0,
    18,
  )
  for (const s of [-1, 1]) {
    body.piece(
      0x241d19,
      [
        [1.627, 0.016, 0.005, -0.128],
        [1.635, 0.016, 0.005, -0.128],
      ],
      s * 0.038,
      6,
    )
    body.piece(
      0x38332f,
      [
        [0.945, 0.061, 0.024, -0.104],
        [0.969, 0.068, 0.024, -0.112],
        [1.043, 0.061, 0.024, -0.095],
      ],
      s * 0.143,
    )
  }
  // Hem cord, collar and a second reflective band.
  if (uniform)
    body.piece(trim, [
      [0.985, 0.211, 0.139],
      [1.02, 0.213, 0.142],
    ])
  if (uniform) {
    // Rucksack with a lid, a rolled mat and straps.
    body.piece(0x2f3a36, [
      [0.96, 0.12, 0.05, 0.18],
      [0.99, 0.15, 0.085, 0.2],
      [1.2, 0.155, 0.095, 0.205],
      [1.34, 0.14, 0.08, 0.195],
      [1.37, 0.1, 0.05, 0.18],
    ])
    body.piece(0x232b29, [
      [1.3, 0.158, 0.1, 0.2],
      [1.35, 0.15, 0.095, 0.197],
      [1.385, 0.11, 0.06, 0.185],
    ])
    body.piece(wool, [
      [0.9, 0.17, 0.05, 0.2],
      [0.93, 0.19, 0.065, 0.2],
      [0.97, 0.19, 0.065, 0.2],
      [1, 0.17, 0.05, 0.2],
    ])
    for (const s of [-1, 1])
      body.piece(
        0x1c2422,
        [
          [1.02, 0.02, 0.012, -0.142],
          [1.25, 0.022, 0.012, -0.152],
          [1.42, 0.022, 0.02, -0.12],
        ],
        s * 0.118,
        6,
      )
  }
  // Pompom, or ear flaps for the others.
  if (look % 2)
    body.piece(0xb9b3a6, [
      [1.8, 0.015, 0.015],
      [1.82, 0.04, 0.04],
      [1.85, 0.045, 0.045],
      [1.875, 0.02, 0.02],
    ])
  else
    for (const s of [-1, 1])
      body.piece(
        wool,
        [
          [1.585, 0.012, 0.03],
          [1.62, 0.02, 0.05],
          [1.68, 0.018, 0.055],
        ],
        s * 0.112,
        8,
      )
  body.finish()
  const contact = new T.Mesh(bootShadow, shadow)
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.019
  group.add(contact)
  const limbs = [-1, 1].map((s) => {
    const sleeve = joint(group, s * 0.236, 1.399, 0)
    sleeve.piece(coat, [
      [-0.359, 0.061, 0.066],
      [-0.282, 0.079, 0.084],
      [-0.245, 0.071, 0.075],
      [-0.18, 0.082, 0.089],
      [-0.065, 0.088, 0.104],
      [-0.01, 0.088, 0.1],
      [0.03, 0.068, 0.085, 0],
      [0.055, 0.03, 0.05],
    ])
    sleeve.piece(trim, [
      [-0.158, 0.085, 0.094],
      [-0.12, 0.088, 0.098],
    ])
    const arm = sleeve.finish()
    const cuff = joint(arm, 0, -0.309, 0)
    cuff.piece(coat, [
      [-0.265, 0.053, 0.054],
      [-0.233, 0.073, 0.073],
      [-0.205, 0.068, 0.07],
      [-0.137, 0.079, 0.087],
      [-0.033, 0.071, 0.081],
      [0.031, 0.06, 0.059],
    ])
    cuff.piece(dark, [
      [-0.387, 0.029, 0.045],
      [-0.361, 0.042, 0.058],
      [-0.305, 0.047, 0.06],
      [-0.256, 0.039, 0.043],
      [-0.237, 0.054, 0.054],
    ])
    cuff.piece(
      dark,
      [
        [-0.346, 0.022, 0.021, -0.039],
        [-0.288, 0.02, 0.023, -0.025],
      ],
      -s * 0.032,
    )
    const forearm = cuff.finish()
    const upper = joint(group, s * 0.099, 0.919, 0)
    upper.piece(jeans, [
      [-0.469, 0.067, 0.067],
      [-0.412, 0.089, 0.092],
      [-0.277, 0.081, 0.093],
      [-0.175, 0.099, 0.113],
      [0, 0.106, 0.12],
    ])
    const thigh = upper.finish()
    const lower = joint(thigh, 0, -0.417, 0)
    lower.piece(jeans, [
      [-0.363, 0.074, 0.083],
      [-0.325, 0.086, 0.093],
      [-0.28, 0.071, 0.08],
      [-0.155, 0.083, 0.086],
      [-0.067, 0.071, 0.074],
      [0.025, 0.081, 0.084],
    ])
    lower.piece(boots, [
      [-0.481, 0.078, 0.139, -0.04],
      [-0.448, 0.08, 0.15, -0.045],
      [-0.401, 0.076, 0.133, -0.039],
      [-0.354, 0.072, 0.089],
      [-0.309, 0.069, 0.074],
    ])
    const shin = lower.finish()
    return (phase: number, sit: boolean, driver: boolean, gait: number) => {
      const stride = Math.sin(phase) * s * gait
      thigh.rotation.x = sit ? 1.54 : stride * 0.43
      shin.rotation.x = sit ? -1.5 : -Math.max(0, Math.cos(phase) * s) * 0.46 * gait
      arm.rotation.x = driver ? 0.4 : sit ? 0.17 : -stride * 0.32
      forearm.rotation.x = driver ? 1.14 : sit ? 1.03 : 0.23
      arm.rotation.z = driver ? 0 : s * 0.081
    }
  })
  let distance = 0,
    moved = -1
  return {
    group,
    pose(walk: number, sit: boolean, driver = false, time = 0) {
      if (walk !== distance) moved = time
      distance = walk
      const gait = 1 - T.MathUtils.smoothstep(time - moved, 0.07, 0.29)
      contact.visible = !sit
      limbs.forEach((f) => f(walk * 4.55, sit, driver, gait))
    },
  }
}
// One merged mesh of a posed figure, for passengers drawn many at a time.
export function figure(coat: number, look: number, sit: boolean) {
  const a = worker(coat, look)
  a.pose(0, sit)
  a.group.updateMatrixWorld(true)
  const parts: T.BufferGeometry[] = []
  a.group.traverse((o) => {
    if (o instanceof T.Mesh && o.material === cloth)
      parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
  })
  return mergeGeometries(parts)!
}
