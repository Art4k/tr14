import * as T from 'three'
import { canvas, plane, sign } from './art.ts'
import { dieselDrive } from '../shared/fleet.ts'
import type { States } from './instruments.ts'

// Re-drawn markings from the Vilnius depot photos. All lettering is local.
function operator(ink: string) {
  return canvas(768, 380, (g) => {
    g.fillStyle = g.strokeStyle = ink
    g.beginPath()
    g.moveTo(30, 239)
    g.lineTo(137, 239)
    g.bezierCurveTo(219, 386, 355, 23, 520, 22)
    g.lineTo(665, 22)
    g.lineTo(597, 348)
    g.lineTo(458, 348)
    g.lineTo(509, 112)
    g.bezierCurveTo(387, 110, 193, 545, 30, 239)
    g.fill()
    g.clearRect(0, 164, 768, 52)
    g.font = '900 italic 53px sans-serif'
    g.fillText('VILNIUS   BUSES', 40, 208, 689)
  })
}
function signature() {
  return canvas(768, 160, (g) => {
    g.lineCap = 'round'
    const path = new Path2D(
      'M45 117 Q121 89 128 22 Q83 15 74 119 Q139 141 219 20 L159 128 L180 88 Q264 41 240 76 Q228 90 188 92 Q202 153 276 96 M349 69 Q293 44 263 102 Q244 154 323 91 L343 66 L316 121 Q342 141 390 71 Q408 49 424 70 Q474 65 441 88 M515 59 L478 114 Q490 152 571 64 L537 118 Q568 154 652 59 Q609 91 674 96 Q698 139 603 115 L722 115 M52 138 L723 138',
    )
    for (const [color, width] of [
      ['#312e2b', 23],
      ['#858588', 17],
      ['#eee6ce', 8],
    ] as const) {
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke(path)
    }
  })
}
export function ikarusMarkings(root: T.Object3D, lens: T.Texture) {
  const logo = operator('#221e1d')
  plane(root, logo, 0.544, 1.359, -5.446, 0.365, 0.162, Math.PI)
  plane(root, operator('#e7e1d6'), 0.841, 1.686, 5.442, 0.424, 0.129)
  const chrome = plane(root, signature(), -0.444, 1.222, -5.448, 0.421, 0.09, Math.PI)
  chrome.material.metalness = 0.46
  chrome.material.roughness = 0.3
  plane(root, sign('IKARUS 260', '#e0ddce', '#191b20', 5), 0, 0.543, -5.542, 0.518, 0.127, Math.PI)
  plane(
    root,
    canvas(450, 234, (g) => {
      g.fillStyle = '#dedbd2'
      g.fillRect(0, 0, 450, 234)
      g.fillStyle = '#171918'
      g.textAlign = 'center'
      g.font = 'bold 104px sans-serif'
      g.fillText('IKARUS', 225, 107)
      g.fillText('260', 225, 214)
    }),
    0,
    0.865,
    5.47,
    0.451,
    0.224,
  )
  plane(root, sign('617', '#efeddb', '#161714', 2), -0.798, 2.053, -3.775, 0.146, 0.087)
  plane(root, sign('IKARUS  ·  260.37', '#24201f', '#efe8d7', 6), 0.164, 1.449, -3.784, 0.238, 0.049)
  const card = canvas(240, 264, (g) => {
    g.fillStyle = '#e7e5d7'
    g.fillRect(0, 0, 240, 264)
    g.fillStyle = '#2e4779'
    g.fillRect(48, 48, 136, 135)
    g.fillRect(61, 176, 22, 30)
    g.fillRect(151, 176, 22, 30)
    g.fillStyle = '#e7e5d7'
    g.fillRect(59, 71, 114, 64)
    g.fillRect(62, 151, 18, 14)
    g.fillRect(150, 151, 18, 14)
    g.fillStyle = '#322b23'
    g.font = 'bold 26px sans-serif'
    g.fillText('VILNIUS', 52, 244)
  })
  plane(root, card, -0.846, 2.17, 5.372, 0.294, 0.311)
  plane(root, sign('', '#deded1', '#253d33', 8), 0, 1.938, 5.37, 2.209, 0.119)
  plane(root, sign('EMERGENCY EXIT', '#e9e9d8', '#253d33', 8), 0, 1.938, 5.369, 2.209, 0.119, Math.PI)
  for (const s of [-1, 1]) {
    plane(
      root,
      sign('617', 'transparent', '#eee8d8', 2),
      s * 1.253,
      1.691,
      -2.16,
      0.226,
      0.103,
      (s * Math.PI) / 2,
    )
  }
  // Ribbed circular headlight lenses recessed in the black surround.
  return [-1, 1].map((s) => {
    const f = new T.Mesh(
      new T.CircleGeometry(0.092, 36),
      new T.MeshStandardMaterial({ map: lens, emissiveMap: lens, emissive: 0xffe2aa, roughness: 0.2 }),
    )
    f.rotation.y = Math.PI
    f.position.set(0.975 * s, 0.851, -5.522)
    root.add(f)
    return f
  })
}

const switches = [
  ['power', 'ENG.', -0.311, 1.607, 0x972d26],
  ['lights', 'LTS.', -0.266, 1.607, 0x236741],
  ['heat', 'HT.', -0.221, 1.607, 0xba7124],
  ['doors', 'DR.', -0.176, 1.607, 0xb32b1e],
  ['wipers', 'WIP.', -1.061, 1.607, 0x286050],
  ['glass', 'DEF.', -1.016, 1.607, 0x216558],
  ['cabin', 'CAB.', -0.971, 1.607, 0xa46e22],
  ['horn', 'HORN', -0.926, 1.607, 0xad281a],
] as const
const gauges = [
  [-0.828, 1.663, 0.044, 120, '°C'],
  [-0.731, 1.663, 0.044, 10, 'bar'],
  [-0.579, 1.624, 0.078, 100, 'km/h'],
  [-0.828, 1.567, 0.041, 30, 'V'],
  [-0.731, 1.567, 0.041, 10, 'bar'],
  [-0.442, 1.63, 0.045, 30, '×100'],
] as const
export function ikarusInstruments(root: T.Object3D) {
  const lever = root.getObjectByName('GearLever')!
  let lastTime = performance.now()
  const needleMat = new T.MeshBasicMaterial({ color: 0xf9dfbf })
  const needles = gauges.map(([x, y, r, max, unit]) => {
    const speed = unit === 'km/h'
    const dial = canvas(256, 256, (g) => {
      const fill = g.createLinearGradient(0, 0, 10, 250)
      fill.addColorStop(0, '#44433a')
      fill.addColorStop(1, '#141412')
      g.fillStyle = fill
      g.fillRect(0, 0, 256, 256)
      g.translate(128, 128)
      for (const [radius, col, width] of [
        [121, '#92866f', 14],
        [115, '#d7cdb5', 4],
        [110, '#090a0a', 6],
      ] as const) {
        g.strokeStyle = col
        g.lineWidth = width
        g.beginPath()
        g.arc(0, 0, radius, 0, Math.PI * 2)
        g.stroke()
      }
      g.textAlign = 'center'
      const n = speed ? 50 : 30
      for (let j = 0; j <= n; j++) {
        const a = 4.72 * (j / n - 0.5)
        g.save()
        g.rotate(a)
        g.fillStyle = j > n * 0.88 ? '#ce5331' : '#e6dec4'
        g.fillRect(-1.7, -105, 3.4, j % 5 ? 7 : 15)
        g.restore()
        if (j % 5 === 0) {
          g.font = 'bold 18px monospace'
          g.fillStyle = '#eee3c5'
          g.fillText('' + Math.round((max * j) / n), 72 * Math.sin(a), 6 - 72 * Math.cos(a))
        }
      }
      g.font = 'bold 19px sans-serif'
      g.fillStyle = '#dfd5ba'
      g.fillText(unit, 0, 56)
      if (speed) {
        g.fillStyle = '#121311'
        g.fillRect(-43, -45, 86, 22)
        g.fillStyle = '#d2c8a9'
        g.font = '19px monospace'
        g.fillText('386172', 0, -27)
      }
    })
    const face = new T.Mesh(
      new T.CircleGeometry(r, 36),
      new T.MeshStandardMaterial({ map: dial, emissiveMap: dial, emissive: 0xffe1aa, roughness: 0.37 }),
    )
    face.rotation.x = -0.559
    face.position.set(x, y, -5.063 - (y - 1.626) * 0.625)
    const needle = new T.Mesh(
      new T.BoxGeometry(0.0025, r * 0.9, 0.001).translate(0, r * 0.31, 0.002),
      needleMat,
    )
    const pin = new T.Mesh(
      new T.CircleGeometry(0.006, 10),
      new T.MeshBasicMaterial({ color: 0x171612 }),
    )
    pin.position.z = 0.004
    face.add(needle, pin)
    root.add(face)
    return { needle, face }
  })
  const controls = switches.map(([action, text, x, y, color]) => {
    const cap = new T.Mesh(
      new T.BoxGeometry(0.034, 0.043, 0.028),
      new T.MeshStandardMaterial({ color, roughness: 0.34 }),
    )
    cap.position.set(x, y, -5.012 - (y - 1.576) * 0.625)
    cap.userData.action = action
    root.add(cap)
    const sticker = plane(
      root,
      sign(text, '#151616', '#dad3bd', 3),
      x,
      y - 0.034,
      cap.position.z + 0.038,
      0.043,
      0.015,
      0,
      0.32,
    )
    sticker.rotation.x = -0.559
    return cap
  })
  const indicators = [-1, 1].map((side) => {
    const led = new T.Mesh(
      new T.CircleGeometry(0.0075, 12),
      new T.MeshBasicMaterial({ color: 0x3ad46a }),
    )
    led.rotation.x = -0.559
    led.position.set(-0.579 + side * 0.042, 1.714, -5.118)
    led.visible = false
    root.add(led)
    return { led, side }
  })
  return {
    controls,
    update(speed: number, states: States, battery: number) {
      const running = states.power
      const { gear, rpm } = dieselDrive(speed)
      // Ease through the centre of the gate when moving across to a new pair.
      // Like the needle motion, this is local presentation of the server speed.
      const now = performance.now()
      const dt = Math.min(0.1, (now - lastTime) / 1000)
      lastTime = now
      const gate = !running ? 0 : gear < 0 ? 0.18 : (1 - Math.floor((gear - 1) / 2)) * 0.09
      const across = Math.abs(lever.rotation.z - gate) > 0.018
      const throwAngle = !running || across ? 0 : gear % 2 ? -0.112 : 0.148
      lever.rotation.x = T.MathUtils.damp(lever.rotation.x, throwAngle, 23, dt)
      if (!across || Math.abs(lever.rotation.x) < 0.035)
        lever.rotation.z = T.MathUtils.damp(lever.rotation.z, gate, 22, dt)
      const tempFrac =
        states.coolant !== undefined
          ? T.MathUtils.clamp((states.coolant + 10) / 120, 0.04, 0.96)
          : states.heat
            ? 0.68
            : 0.16
      const values = [
        tempFrac,
        (states.airBar ?? 0) / 10,
        Math.abs(speed) * 0.036,
        battery * 0.009,
        (states.lineBar ?? 0) / 10,
        running ? rpm / 3000 : 0,
      ]
      needles.forEach(({ needle, face }, i) => {
        needle.rotation.z = 2.36 - 4.72 * values[i]
        face.material.emissiveIntensity = running ? 0.65 : 0.08
      })
      const blink = Math.floor((states.time ?? 0) * 3.2) % 2 === 0
      const sig = states.signal ?? 0
      for (const { led, side } of indicators) led.visible = blink && (sig === side || sig === 2)
      controls.forEach((c, i) => {
        const on = states[switches[i][0]]
        c.rotation.x = on ? -0.82 : -0.33
        c.material.emissive.copy(c.material.color).multiplyScalar(on ? 1.34 : 0.05)
      })
    },
  }
}
