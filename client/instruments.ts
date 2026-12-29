import * as T from 'three'
import { canvas, sign, plane } from './art.ts'

const pi = Math.PI
const switches = [
  ['power', 'POWER', -0.429, 0xb32014],
  ['lights', 'LIGHTS', -0.311, 0x317752],
  ['heat', 'HEAT', -0.193, 0xae5a13],
  ['wipers', 'WIPER', -0.075, 0x2b7061],
  ['doors', 'DOORS', 0.043, 0x9a2316],
  ['horn', 'HORN', -1.071, 0xb32014],
  ['cabin', 'CABIN', -1.024, 0xae7a13],
  ['glass', 'GLASS', -0.977, 0x317752],
] as const
export type States = Partial<Record<(typeof switches)[number][0], boolean>> & {
  airBar?: number
  lineBar?: number
  brakeLights?: boolean
  highBeam?: boolean
  acc?: number
  coolant?: number
  signal?: number
  time?: number
}
// The fourth gauge reads reservoir pressure. The centre speedometer
// spans the full 80 km/h sweep.
const faces: [string, number, boolean][] = [
  ['%', 100, false],
  ['V', 30, true],
  ['km/h', 80, false],
  ['bar', 10, true],
  ['°C', 100, true],
  ['A', 400, false],
]

function gauge(i: number) {
  const [unit, max, pale] = faces[i]
  return canvas(256, 256, (g) => {
    g.translate(128, 128)
    const dial = g.createRadialGradient(0, 20, 10, 0, 0, 128)
    dial.addColorStop(0, pale ? '#eee5c6' : '#2c2d2a')
    dial.addColorStop(0.83, pale ? '#c1bca6' : '#151616')
    dial.addColorStop(1, '#080808')
    g.fillStyle = dial
    g.fillRect(-128, -128, 256, 256)
    g.textAlign = 'center'
    const ink = pale ? '#251e19' : '#f1ead3'
    const ticks = i === 2 ? 40 : max === 30 ? 30 : 20
    for (let j = 0; j <= ticks; j++) {
      const a = (j / ticks - 0.5) * 4.62
      g.fillStyle = j > ticks * 0.84 && i !== 0 ? '#b53521' : ink
      g.save()
      g.rotate(a)
      g.fillRect(j % 5 ? -1 : -2.5, -114, j % 5 ? 2 : 5, j % 5 ? 8 : 18)
      g.restore()
      if (j % 5 === 0) {
        g.font = 'bold 22px sans-serif'
        g.fillText(String(Math.round((j * max) / ticks)), 78 * Math.sin(a), -78 * Math.cos(a) + 7)
      }
    }
    g.fillStyle = ink
    g.font = 'bold 19px sans-serif'
    g.fillText(unit, 0, 58)
    if (i === 2) {
      g.fillStyle = '#090b09'
      g.fillRect(-52, -53, 104, 24)
      g.font = 'bold 18px monospace'
      for (let j = 0; j < 6; j++) {
        g.fillStyle = j === 5 ? '#e08b6e' : '#e5dbc6'
        g.fillText('381615'[j], -42 + 17 * j, -35)
      }
    }
    const reflection = g.createLinearGradient(-46, -118, 6, 78)
    reflection.addColorStop(0, '#e5f3ff70')
    reflection.addColorStop(0.42, '#e2edfb16')
    reflection.addColorStop(0.44, '#ffffff00')
    g.fillStyle = reflection
    g.fillRect(-128, -128, 256, 256)
  })
}

const terminal = canvas(384, 288, (g) => {
  g.fillStyle = '#24282a'
  g.fillRect(0, 0, 384, 288)
  g.fillStyle = '#809574'
  g.fillRect(32, 18, 320, 58)
  g.font = 'bold 34px monospace'
  g.fillStyle = '#1f2d1f'
  g.fillText('02    1615', 67, 60)
  g.font = 'bold 20px monospace'
  g.textAlign = 'center'
  for (let i = 0; i < 24; i++) {
    const x = 35 + (i % 6) * 54,
      y = 96 + Math.floor(i / 6) * 44
    g.fillStyle = i === 23 ? '#b99058' : i === 18 ? '#a04433' : '#ccc7b8'
    g.fillRect(x, y, 44, 35)
    g.fillStyle = '#242526'
    g.fillText('123ABC456DEF789GHI×0·←→↵'[i], x + 22, y + 25)
  }
})

export function instruments(root: T.Object3D) {
  plane(root, terminal, 0.226, 1.568, -5.101, 0.208, 0.151, 0, 0.25)
  const pointer = new T.MeshBasicMaterial({ color: 0xe36432 })
  const hub = new T.MeshStandardMaterial({ color: 0x282421, metalness: 0.54 })
  const needles = [-0.973, -0.812, -0.648, -0.44, -0.269, -0.11].map((x, i) => {
    const r = i === 2 ? 0.099 : 0.057
    const dial = gauge(i)
    const f = new T.Mesh(
      new T.CircleGeometry(r, 36),
      new T.MeshStandardMaterial({
        map: dial,
        emissiveMap: dial,
        emissive: 0xffd69a,
        emissiveIntensity: 0.23,
        roughness: 0.32,
      }),
    )
    f.position.set(x, 1.567, -5.188)
    f.rotation.x = -0.982
    root.add(f)
    const needle = new T.Mesh(
      new T.BoxGeometry(0.003, r * 1.07, 0.002).translate(0, r * 0.34, 0.002),
      pointer,
    )
    const pin = new T.Mesh(new T.CircleGeometry(0.009, 14), hub)
    pin.position.z = 0.004
    f.add(needle, pin)
    return needle
  })
  const controls = switches.map(([action, text, x, color]) => {
    // The main row uses round buttons. The rest cover the modelled rockers left of the wheel.
    const rocker = x < -1
    const cap = new T.Mesh(
      rocker ? new T.BoxGeometry(0.041, 0.018, 0.063) : new T.CylinderGeometry(0.021, 0.026, 0.023, 24),
      new T.MeshStandardMaterial({ color, roughness: 0.27 }),
    )
    const y = rocker ? 1.537 : 1.536
    cap.position.set(x, y, rocker ? -5.078 : -5.065)
    cap.userData.action = action
    cap.userData.y = y
    root.add(cap)
    plane(
      root,
      sign(text, '#d2cbb7', '#17161a', rocker ? 2.6 : 3.6),
      x,
      1.506,
      -5.024,
      rocker ? 0.044 : 0.084,
      rocker ? 0.017 : 0.021,
      0,
      0.19,
    ).rotation.x = -pi / 2
    return cap
  })
  const indicatorMats = [-1, 1].map((side) => {
    const mat = new T.MeshBasicMaterial({ color: 0x35c962 })
    const led = new T.Mesh(new T.CircleGeometry(0.0085, 12), mat)
    led.position.set(-0.648 + side * 0.048, 1.662, -5.242)
    led.rotation.x = -0.982
    led.visible = false
    root.add(led)
    return { led, side }
  })
  function update(speed: number, states: States, battery: number) {
    const powered = states.power
    const load = powered ? Math.max(0, Math.min(1, (states.acc ?? 0) / 1.4)) : 0
    const values = [
      battery / 100,
      powered ? 0.84 - load * 0.11 : 0.05,
      (Math.abs(speed) * 3.6) / 80,
      (states.airBar ?? 0) / 10,
      states.heat ? 0.62 : 0.17,
      powered ? 0.12 + Math.abs(speed) * 0.02 + load * 0.62 : 0,
    ]
    needles.forEach((n, i) => (n.rotation.z = 2.31 - 4.62 * Math.min(1, values[i])))
    const blink = Math.floor((states.time ?? 0) * 3.2) % 2 === 0
    const sig = states.signal ?? 0
    for (const { led, side } of indicatorMats) led.visible = blink && (sig === side || sig === 2)
    controls.forEach((o, i) => {
      const on = states[switches[i][0]]
      o.material.emissive.copy(o.material.color).multiplyScalar(on ? 1.45 : 0.035)
      o.position.y = o.userData.y - (on ? 0.005 : 0)
    })
  }
  return { controls, update }
}
