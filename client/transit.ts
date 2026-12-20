import * as T from 'three'
import { canvas, plane, rng } from './art.ts'
import { sites } from '../shared/route.ts'
import type { Batch, LightSpot } from './city.ts'
import type { WorldAssets } from './worldAssets.ts'
import { flat, shade, spill } from './nature.ts'

// Screen-printed local graphics. Street furniture retains its Lithuanian names in either UI language.
const navy = '#193952',
  paper = '#f1ead6',
  red = '#bc3c2a'
type Context = CanvasRenderingContext2D
function ink(
  g: Context,
  text: string,
  x: number,
  y: number,
  size: number,
  width: number,
  colour: string,
) {
  g.fillStyle = colour
  g.font = 'bold ' + size + 'px sans-serif'
  g.fillText(text, x, y, width)
}

function nameBoard(index: number) {
  return canvas(1024, 96, (g) => {
    g.fillStyle = navy
    g.fillRect(0, 0, 1024, 96)
    g.fillStyle = paper
    g.fillRect(4, 4, 91, 88)
    ink(g, '2', 23, 76, 76, 65, red)
    ink(g, sites[index].label, 121, 73, 67, 860, paper)
  })
}

function lineMap(index: number) {
  return canvas(384, 536, (g) => {
    g.fillStyle = paper
    g.fillRect(0, 0, 384, 536)
    g.fillStyle = red
    g.fillRect(0, 0, 384, 78)
    ink(g, '2', 16, 62, 60, 55, paper)
    ink(g, 'SAULĖTEKIS', 85, 53, 35, 275, paper)
    g.fillRect(47, 124, 5, 329)
    for (const [j, st] of sites.entries()) {
      const y = 124 + j * 65
      g.fillStyle = red
      g.beginPath()
      g.arc(49, y, j === index ? 17 : 10, 0, 2 * Math.PI)
      g.fill()
      if (j !== index) {
        g.fillStyle = paper
        g.beginPath()
        g.arc(49, y, 5, 0, 2 * Math.PI)
        g.fill()
      }
      ink(g, st.label, 84, y + 9, 27, 284, j === index ? red : navy)
    }
    ink(g, 'VILNIUS   /   TROLEIBUSAI', 23, 515, 20, 344, navy)
  })
}

const flag = canvas(300, 400, (g) => {
  g.fillStyle = '#17529b'
  g.fillRect(0, 0, 300, 400)
  g.fillStyle = '#f6f5f0'
  g.fillRect(28, 27, 244, 298)
  g.fillStyle = '#191e25'
  g.beginPath()
  g.roundRect(75, 84, 150, 185, 23)
  g.fill()
  g.fillRect(88, 253, 23, 36)
  g.fillRect(189, 253, 23, 36)
  g.fillStyle = '#fff'
  g.fillRect(87, 122, 126, 78)
  g.fillRect(112, 97, 76, 12)
  for (const x of [104, 196]) {
    g.beginPath()
    g.arc(x, 237, 10, 0, Math.PI * 2)
    g.fill()
  }
})

// An original two-colour winter print behind the shelter's end glazing.
const poster = canvas(512, 768, (g) => {
  const r = rng(1415)
  const blue = '#284868'
  g.fillStyle = paper
  g.fillRect(0, 0, 512, 768)
  ink(g, 'VILNIUS', 22, 119, 124, 465, blue)
  ink(g, 'Ž I E M A', 27, 174, 42, 405, red)
  g.fillStyle = red
  g.beginPath()
  g.arc(331, 348, 142, 0, Math.PI * 2)
  g.fill()
  function silhouette(x: number, y: number, w: number, h: number, c: string) {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
    g.beginPath()
    g.moveTo(x - 3, y)
    g.lineTo(x + w * 0.5, y - w * 0.62)
    g.lineTo(x + w + 4, y)
    g.fill()
  }
  g.fillStyle = blue
  g.beginPath()
  g.moveTo(0, 493)
  g.lineTo(156, 390)
  g.lineTo(512, 553)
  g.lineTo(512, 768)
  g.lineTo(0, 768)
  g.fill()
  silhouette(109, 308, 90, 120, blue)
  g.fillRect(153, 195, 3, 102)
  g.fillStyle = red
  g.fillRect(156, 195, 57, 23)
  g.fillStyle = paper
  for (let i = 0; i < 4; i++) g.fillRect(116 + i * 21, 327, 8, 25)
  for (const x of [328, 402]) {
    silhouette(x, 340, 36, 195, blue)
    silhouette(x + 5, 267, 26, 79, blue)
    g.fillRect(x + 17, 200, 2, 70)
    g.fillRect(x + 8, 213, 19, 3)
  }
  silhouette(351, 407, 60, 118, blue)
  for (let i = 0; i < 11; i++) {
    const y = 504 + r() * 75
    silhouette(i * 50, y, 46, 74, paper)
    g.fillStyle = blue
    for (let k = 0; k < 3; k++) g.fillRect(i * 50 + 5 + k * 13, y + 8, 7, 24)
  }
  for (let i = 0; i < 420; i++) {
    g.fillStyle = paper
    g.fillRect(512 * r(), 227 + 444 * r(), r() * 4, 3)
  }
  ink(g, 'NERIS', 19, 735, 64, 430, paper)
  ink(g, '02', 407, 735, 64, 80, paper)
})

export function frostGlass() {
  const map = canvas(256, 512, (g) => {
    const r = rng(435)
    const gradient = g.createLinearGradient(0, 0, 0, 512)
    gradient.addColorStop(0, '#c7dee5bb')
    gradient.addColorStop(0.15, '#9bafb82a')
    gradient.addColorStop(0.6, '#89a4ae38')
    gradient.addColorStop(1, '#d7e5e8b3')
    g.fillStyle = gradient
    g.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 14000; i++) {
      const x = r() * 256,
        y = r() * 512
      if (Math.min(x, 256 - x, y, 512 - y) < r() ** 3 * 44) {
        g.fillStyle = '#eef6f77a'
        g.fillRect(x, y, 1 + r() * 3, 1 + r() * 5)
      }
    }
    for (let i = 0; i < 190; i++) {
      g.fillStyle = '#b9ccdb20'
      g.fillRect(r() * 256, r() * 512, 1 + r(), r() * 146)
    }
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#e3dbb99b'
      g.fillRect(0, 229 + i * 13, 256, 6)
    }
  })
  return new T.MeshStandardMaterial({
    name: 'StopGlass',
    map,
    roughness: 0.29,
    metalness: 0.18,
    opacity: 0.64,
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    envMapIntensity: 1.55,
  })
}

export function shelter(
  B: Batch,
  assets: WorldAssets,
  spots: LightSpot[],
  index: number,
  x: number,
  z: number,
) {
  const y = 0.142
  B.asset(assets, 'WinterStop', x, y, z)
  // The terminus has no roadside bench on the tight curve.
  if (index === sites.length - 1) B.asset(assets, 'CourtyardBenchDeluxe', x + 0.44, y, z, 0, 1, 1, 1.8)
  B.box(0x90959b, x, 0.024, z, 2.38, 0.224, 4.87)
  B.add(flat, shade, 0xffffff, x + 0.47, 0.146, z, 0.93, 1, 4.4)
  B.add(flat, spill, 0xffd790, x - 0.2, 0.149, z + 2, 3.8, 1, 4.6)
  plane(B.group, nameBoard(index), x - 1.216, y + 2.19, z, 3.77, 0.35, -Math.PI / 2, 0.84)
  plane(B.group, lineMap(index), x - 0.964, y + 1.51, z - 2.62, 0.37, 0.53, -Math.PI / 2, 0.32)
  plane(B.group, flag, x - 0.86, y + 2.77, z - 2.715, 0.58, 0.779, Math.PI, 0.39)
  plane(B.group, flag, x - 0.86, y + 2.77, z - 2.58, 0.58, 0.779, 0, 0.39)
  for (const d of [-1, 1]) {
    plane(
      B.group,
      poster,
      x + 0.14,
      y + 1.22,
      z + 2.17 + 0.076 * d,
      1.3,
      1.975,
      d === 1 ? 0 : Math.PI,
      0.89,
    )
  }
  spots.push({
    x: x - 0.5,
    y: 1.96,
    z: z + 1.43,
    color: 0xffe6bc,
    intensity: 12,
    distance: 5.7,
    priority: 2,
  })
}

// Ribbed workshop glazing. Warm light behind the wired panes breaks up around distant roof trusses.
export function workshopGlass() {
  const map = canvas(1024, 160, (g) => {
    const r = rng(617)
    const light = g.createLinearGradient(0, 0, 0, 160)
    light.addColorStop(0, '#614a36')
    light.addColorStop(0.24, '#fde8ba')
    light.addColorStop(1, '#93654d')
    g.fillStyle = light
    g.fillRect(0, 0, 1024, 160)
    for (let i = 0; i < 5; i++) {
      const x = 205 * i
      g.fillStyle = '#fffae5'
      g.fillRect(x + 48, 24, 142, 8)
      g.fillStyle = '#261e17ae'
      g.fillRect(x + 27, 0, 16, 160)
      g.fillStyle = '#27190f' + (r() > 0.5 ? '35' : '70')
      g.fillRect(x, 0, 204, 160)
    }
    for (let x = 0; x < 1024; x += 5) {
      g.fillStyle = '#24182333'
      g.fillRect(x, 0, 2, 160)
      g.fillStyle = '#fffcec41'
      g.fillRect(x + 3, 0, 2, 160)
    }
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = '#18110d33'
      g.fillRect(r() * 1024, r() * 160, r() * 2, 2 + r() * 13)
    }
    g.fillStyle = '#232525'
    for (let i = 0; i <= 10; i++) g.fillRect(i * 102.4 - 3, 0, 6, 160)
    for (const y of [0, 70, 153]) g.fillRect(0, y, 1024, 7)
  })
  return new T.MeshBasicMaterial({ map })
}

export const depotSign = canvas(2048, 138, (g) => {
  g.fillStyle = '#283631'
  g.fillRect(0, 0, 2048, 138)
  g.strokeStyle = '#99a49a'
  g.lineWidth = 3
  g.strokeRect(6, 6, 2036, 126)
  g.textAlign = 'center'
  ink(g, 'VILNIAUS   TROLEIBUSŲ   PARKAS', 1024, 105, 104, 1974, '#e1dac6')
})
