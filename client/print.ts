import { tickets, patterns } from '../shared/tickets.ts'
import { rng } from './art.ts'

// The printed copy stays Lithuanian in both interfaces. Draw only when the
// wallet opens or a slip goes into a machine. Thumbnails reuse the same art.
const plates = new Map<number, HTMLCanvasElement>()
function print(index: number) {
  const { wide, ink, paper, fare, series, serial, print: style } = tickets[index]
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  const w = (c.width = wide ? 608 : 356),
    h = (c.height = wide ? 344 : 608)
  const rand = rng(617 + index),
    dark = '#26363d',
    red = '#a12239'
  const fill = (color: string, x = 0, y = 0, width = w, height = h) => {
    g.fillStyle = color
    g.fillRect(x, y, width, height)
  }
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = ink,
    font = '500 1px "Barlow Condensed"',
    outline = false,
  ) {
    g.save()
    g.font = font.replace('1px', size + 'px')
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.translate(x, y)
    g.scale(width / g.measureText(str).width, 1)
    if (outline) {
      g.strokeStyle = color
      g.lineWidth = Math.max(2, size * 0.065)
      g.strokeText(str, 0, 0)
      g.fillStyle = paper
    } else g.fillStyle = color
    g.fillText(str, 0, 0)
    g.restore()
  }
  function line(color: string, width: number, pts: number[][]) {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  const serif = 'bold 1px Georgia, serif',
    block = '700 1px Oswald',
    mono = '500 1px "IBM Plex Mono",monospace',
    script = 'italic 700 1px Oswald'
  const number = 'Nr. ' + serial.split('').join(' ')
  const operator = 'UAB "BUSTURAS", Šiauliai'
  const once = 'VIENĄ KARTĄ VAŽIUOTI'
  const invalid = 'Nežymėtas arba žymėtas'
  fill(paper)
  // Fine guilloché and ink rosettes.
  g.globalAlpha = style === 'seal' ? 0.42 : 0.18
  for (let i = 0; i < 100; i++) {
    line(
      wide ? ink : '#348d81',
      0.8,
      Array.from({ length: 84 }, (_, j) => {
        const x = (j * w) / 83
        return [
          x,
          (h * i) / 97 +
            (wide ? 7 : 13) * Math.sin(j * 0.33 + i * 0.08) * Math.sin(i * 0.18 + j * 0.044),
        ]
      }),
    )
  }
  const rose = (x: number, y: number, r: number, color: string) => {
    for (let i = 0; i < 22; i++) {
      g.beginPath()
      const a = (i * Math.PI) / 11
      g.ellipse(
        x + r * 0.36 * Math.cos(a),
        y + r * 0.36 * Math.sin(a),
        r * 0.64,
        r * 0.26,
        a,
        0,
        2 * Math.PI,
      )
      g.strokeStyle = color
      g.lineWidth = 1.5
      g.stroke()
    }
  }
  g.globalAlpha = 1
  if (!wide) {
    const small = style === 'wave' || style === 'seal'
    text(
      style === 'coach' ? 'Šiaulių, UAB "BUSTURAS"' : operator,
      178,
      small ? 37 : 63,
      small ? 23 : 32,
      304,
      style === 'seal' ? dark : ink,
      style === 'script' ? block : serif,
    )
    if (style === 'script') {
      text('BILIETAS', 178, 167, 87, 281, ink, script, true)
      text(once, 178, 245, 26, 230)
      text('AUTOBUSU (50% nuolaida)', 178, 274, 26, 250)
      text(series, 178, 319, 35, 131)
      text(number, 178, 386, 36, 255, [0, 7, 11].includes(index) ? '#221e32' : red, serif)
      text(fare.replace(' ct', 'CT'), 178, 488, 82, 164, ink, script, true)
      text('Negalioja be pažymėjimo, nežymėtas', 178, 561, 23, 306)
      text('arba žymėtas kontrolės metu', 178, 584, 23, 246)
    } else if (style === 'seal') {
      text('BILIETAS', 117, 96, 65, 215, dark, block)
      for (let j = 0; j < 3; j++) {
        line(j === 1 ? ink : dark, 4, [
          [246, 64 + j * 18],
          [324, 60 + j * 12],
          [268, 112 + j * 13],
          [327, 96 + j * 10],
        ])
      }
      rose(287, 118, 32, ink)
      text(once, 104, 144, 18, 159, dark)
      text('AUTOBUSU (50% NUOLAIDA)', 125, 166, 19, 204, dark)
      text('SERIJA ' + series, 259, 196, 26, 142, dark)
      text(fare.split(' ')[0], 149, 249, 85, 214, dark, serif)
      text(fare.split(' ')[0], 149, 249, 80, 209, ink, serif)
      text('Lt', 295, 273, 40, 44, dark, serif)
      text('Nr.', 61, 333, 52, 66, dark)
      text(serial, 214, 330, 55, 216, red, mono)
      g.globalAlpha = 0.56
      rose(w / 2, 418, 67, '#307b85')
      rose(w / 2, 418, 43, ink)
      g.globalAlpha = 1
      fill(index === 10 ? ink : dark, 0, 487, w, 46)
      text('NEGALIOJA BE PAŽYMĖJIMO,', 178, 500, 18, 194, paper)
      text('NEŽYMĖTAS ARBA ŽYMĖTAS KONTROLĖS METU', 178, 521, 18, 338, paper)
    } else if (style === 'bank') {
      text('BILIETAS', 178, 101, 47, 286, ink, block)
      text(once, 178, 146, 26, 265, ink, block)
      text('AUTOBUSU', 178, 177, 28, 139, ink, block)
      text('Serija ' + series, 178, 231, 29, 152, dark)
      text('Nr. ' + serial, 178, 273, 50, 251, dark, mono)
      g.globalAlpha = 0.21
      rose(178, 369, 68, ink)
      g.globalAlpha = 1
      text('Kaina   ' + fare, 178, 452, 46, 242, ink, block)
      text(invalid, 178, 517, 23, 254)
      text('kontrolės metu – negalioja', 178, 544, 23, 270)
      text('2012  SIA „BALTIJAS BANKNOTE“ 01198', 178, 581, 15, 277)
    } else if (style === 'coach') {
      text('ABONEMENTINIS', 178, 107, 30, 264, ink, script)
      text('BILIETAS', 178, 164, 71, 298, ink, script)
      const olive = '#74712b'
      fill(olive, 84, 219, 189, 72)
      for (let j = 0; j < 8; j++) fill(paper, 90 + j * 23, 225, 17, j % 3 === 0 ? 59 : 30)
      for (const x of [126, 236]) {
        g.beginPath()
        g.arc(x, 291, 14, 0, Math.PI * 2)
        g.fillStyle = olive
        g.fill()
      }
      text('Vieną kartą važiuoti autobusu', 178, 335, 25, 284)
      text(fare, 178, 399, 67, 179, ink, script)
      text(number, 178, 484, 39, 262, ink, serif)
      text('Serija ' + series, 178, 534, 25, 149, ink, script)
      text(invalid + ' kontrolės metu negalioja', 178, 580, 19, 311)
    } else {
      g.globalAlpha = 0.21
      fill(ink, 25, 68, 306, 144)
      for (let x = 76; x < 336; x += 102) {
        g.beginPath()
        g.arc(x, 212, 51, 0, Math.PI)
        g.fillStyle = ink
        g.fill()
      }
      g.globalAlpha = 1
      text('BILIETAS', 178, 114, 68, 231, ink, block, true)
      text(once, 178, 174, 26, 242, ink, block)
      text('AUTOBUSU', 178, 206, 25, 126, ink, block)
      text('Serija ' + series, 178, 273, 32, 201, ink, block)
      text(number, 178, 373, 40, 250, index === 14 ? '#311f36' : red, serif)
      text(fare, 178, 477, 76, 281, ink, serif)
      text(invalid, 178, 538, 25, 217)
      text('kontrolės metu - negalioja', 178, 566, 24, 234)
    }
  } else if (style === 'vilnius') {
    for (const y of [26, 294])
      for (let x = -7; x < w; x += 72) {
        for (const d of [0, 7, 14])
          line('#2b938d', 4, [
            [x, y + 30 + d * 0.3],
            [x + 20, y + d],
            [x + 78, y + d],
          ])
      }
    text('Vilniaus troleibusų vienkartinis bilietas', w / 2, 94, 34, 545, ink)
    text('30', 94, 182, 89, 127, ink, serif)
    text('CT', 198, 198, 45, 65, ink)
    text('nuolaida   50 %', 426, 161, 34, 220, ink, script)
    text('Nežymėtas negalioja', 435, 203, 31, 255)
    text(series, 65, 256, 32, 58, dark, serif)
    text(number, 408, 256, 44, 274, dark, mono)
  } else if (style === 'gradient') {
    const band = g.createRadialGradient(450, 154, 2, 450, 154, 426)
    band.addColorStop(0, '#deb936')
    band.addColorStop(1, '#344e5c')
    g.fillStyle = band
    g.fillRect(0, 59, w, 213)
    text(operator.toUpperCase(), 373, 34, 28, 421)
    text('VIENKARTINIS', 139, 131, 36, 237)
    text('AUTOBUSO BILIETAS', 203, 182, 56, 361)
    text(fare, 488, 179, 57, 116, dark, block)
    text('SERIJA ' + series + '   NR.', 117, 247, 20, 183)
    text(serial.split('').join(' '), 328, 241, 35, 185, '#1d211a', mono)
    text('NEPAŽYMĖTAS IR ŽYMĖTAS KONTROLĖS METU NEGALIOJA', 304, 300, 22, 555)
  } else {
    const col = style === 'Gubernija' ? dark : ink
    rose(86, 88, 68, col)
    text('50 ct', 86, 90, 39, 79, col, block)
    for (const [j, l] of ['Šiaulių miesto', 'transporto', 'abonementinis'].entries())
      text(l, 230, 36 + j * 19, 18, 134, col, serif)
    text('BILIETAS', 218, 110, 52, 158, col, block)
    text('vieną kartą važiuoti autobusu', 160, 158, 20, 272, col, serif)
    text('Serija ' + series, 149, 186, 32, 231, col, serif)
    text(serial, 129, 244, 56, 193, '#673154', serif)
    rose(266, 244, 21, '#673154')
    g.strokeStyle = ink
    g.lineWidth = 3
    g.strokeRect(316, 24, 269, 253)
    if (style === 'Gubernija') {
      g.beginPath()
      g.ellipse(451, 149, 117, 86, 0, 0, 2 * Math.PI)
      g.stroke()
      text(style, 451, 144, 49, 188, col, block)
      text('AKCINĖ  BENDROVĖ', 451, 189, 15, 155, col, serif)
    } else if (style === 'BUS TOUR') {
      g.save()
      g.translate(449, 146)
      g.rotate(-0.16)
      g.strokeRect(-119, -72, 238, 144)
      text(style, 0, -32, 46, 205, dark, block)
      text('TURIZMO AGENTŪRA', 0, 8, 22, 203, dark, serif)
      text('Tel. (8 21) 43 77 11', 0, 43, 24, 191, dark)
      g.restore()
    } else {
      text(style, 450, 74, 47, 194, ink, block)
      for (let i = 0; i < 6; i++)
        line(ink, 7, [
          [349, 122 + i * 10],
          [551, 97 + i * 10],
        ])
      text('• JŪSŲ', 503, 202, 33, 102, ink, block)
      text('GYVENIMO STILIUS', 452, 246, 31, 207, ink, block)
    }
    text(invalid + ' kontrolės metu negalioja', 304, 309, 20, 538, dark, serif)
  }
  for (let i = 0; i < 15500; i++) {
    g.fillStyle = i % 2 ? '#7243231c' : '#fff9da3d'
    g.fillRect(rand() * w, rand() * h, rand() * 1.8 + 0.4, 1.3)
  }
  return c
}

export function printTicket(canvas: HTMLCanvasElement, index: number, mark: number, small = false) {
  if (!plates.has(index)) plates.set(index, print(index))
  const src = plates.get(index)!,
    g = canvas.getContext('2d')!
  const scale = small ? 0.4 : 1
  canvas.width = src.width * scale
  canvas.height = src.height * scale
  g.scale(scale, scale)
  g.drawImage(src, 0, 0)
  if (!mark) return
  // Punch through the paper, leaving a torn pale edge and a transparent centre.
  for (const bit of patterns[mark - 1]) {
    const x =
      (tickets[index].wide ? src.width - 56 : src.width * 0.5) +
      (tickets[index].wide ? 0 : (bit % 3) - 1) * 32 -
      (tickets[index].wide ? Math.floor(bit / 3) * 32 : 0)
    const y = tickets[index].wide
      ? src.height * 0.5 + ((bit % 3) - 1) * 32
      : 52 + Math.floor(bit / 3) * 32
    g.beginPath()
    g.arc(x, y, 12, 0, 2 * Math.PI)
    g.lineWidth = 5
    g.strokeStyle = '#fff7d9'
    g.stroke()
    g.globalCompositeOperation = 'destination-out'
    g.fill()
    g.globalCompositeOperation = 'source-over'
  }
}
