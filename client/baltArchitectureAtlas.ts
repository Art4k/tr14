import {
  abs,
  attribute,
  varying,
  floor,
  fract,
  fwidth,
  materialColor,
  max,
  min,
  mix,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
} from 'three/tsl'
import { interior, roomLight } from './windowLight.ts'
import { screenPrint } from './edition.ts'
import * as T from 'three/webgpu'
import { rng } from './art.ts'

// 8×8 sheets. The last row holds signs. RGB is sRGB reflectance, A is a
// lamp/interior mask. A second sheet holds tangent-space normals + roughness.
// Both textures are shared by all neighbourhood tiles and all LODs.
export const surface = {
  panel: 0,
  brick: 1,
  render: 2,
  plinth: 3,
  parapet: 4,
  snow: 5,
  metal: 6,
  stone: 7,
  window: 8,
  loggia: 16,
  ribbon: 24,
  shop: 32,
  door: 40,
  glazedDoor: 41,
  shutter: 42,
  plant: 43,
  lamp: 44,
  roof: 45,
  tile: 46,
  blank: 47,
  slats: 48,
  siding: 49,
  railing: 50,
  iki: 51,
  class: 52,
  schoolName: 53,
}
export const letters = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZĄČĘĖĮŠŲŪŽ-. /'
const sz = 128
const side = sz * 8
let shared: T.MeshStandardNodeMaterial | undefined

function paint() {
  const rand = rng(527852)
  const c = document.createElement('canvas')
  c.width = c.height = side
  const p = c.getContext('2d')!
  const relief = new Uint8Array(side * side).fill(128)
  const rough = new Uint8Array(side * side).fill(218)
  const emit = new Uint8Array(side * side)
  for (let tile = 0; tile < 56; tile++) {
    const x0 = (tile % 8) * sz
    const y0 = (tile >> 3) * sz
    p.save()
    p.translate(x0, y0)
    p.beginPath()
    p.rect(0, 0, sz, sz)
    p.clip()
    function patch(
      x: number,
      y: number,
      w: number,
      h: number,
      color: string | CanvasGradient,
      height = 128,
      roughness = 216,
      light = 0,
    ) {
      p.fillStyle = color
      p.fillRect(x, y, w, h)
      const l = Math.max(0, Math.round(x)),
        r = Math.min(sz, Math.round(x + w))
      for (let j = Math.max(0, Math.round(y)); j < Math.min(sz, Math.round(y + h)); j++) {
        const off = (j + y0) * side + x0
        relief.fill(height, off + l, off + r)
        rough.fill(roughness, off + l, off + r)
        emit.fill(light, off + l, off + r)
      }
    }
    const shade = (a: string, b: string, y = 0, end = sz) => {
      const g = p.createLinearGradient(0, y, 0, end)
      g.addColorStop(0, a)
      g.addColorStop(1, b)
      return g
    }
    const dirt = (n: number, maxHeight: number, alpha: number) => {
      for (let i = 0; i < n; i++) {
        p.fillStyle = 'rgba(36,26,17,' + rand() * alpha + ')'
        p.fillRect(rand() * sz, rand() * sz, rand() * 4, rand() * maxHeight)
      }
    }
    patch(0, 0, 128, 128, '#eeeeec')
    switch (tile) {
      case surface.panel:
        patch(0, 0, 128, 128, '#918c83', 50)
        patch(3, 3, 122, 122, shade('#cecbc5', '#eae9e6'), 130)
        patch(3, 3, 122, 1, '#eee8df', 150)
        for (let i = 0; i < 18; i++)
          patch(3 + rand() * 117, 3, 1 + rand() * 3, rand() * 19, '#7c756622', 120)
        dirt(130, 20, 0.14)
        break
      case surface.brick:
        patch(0, 0, 128, 128, '#b1b1b1', 53)
        // Nominal 250 × 65 mm masonry with mortar courses.
        for (let row = 0; row < 32; row++)
          for (let col = -1; col < 10; col++) {
            const v = Math.floor(199 + rand() * 49)
            patch(
              13 * col + (row % 2) * 6.5,
              row * 4,
              12.5,
              3.54,
              'rgb(' + v + ',' + v + ',' + v + ')',
              100 + rand() * 37,
            )
          }
        dirt(64, 22, 0.135)
        break
      case surface.render:
        dirt(150, 10, 0.055)
        break
      case surface.plinth:
        patch(0, 0, 128, 128, shade('#98958d', '#d5d4ce'))
        patch(0, 0, 128, 8, '#67625e', 70)
        // Freeze-thaw spalling, mineral streaks below the sill and dark
        // splashback along the lower edge of the foundation.
        patch(0, 0, 2, 128, '#47464180', 73)
        patch(0, 50, 128, 78, shade('#443d3200', '#272723bf', 50, 128), 112, 151)
        for (let i = 0; i < 27; i++) {
          const x = (i * 17.31) % 127
          patch(x, 8, 1 + (i % 3), 6 + ((i * 37) % 57), '#51453638', 105, 177)
          patch(x, 49 + ((i * 29) % 52), 2 + (i % 8), 1 + (i % 6), '#57524866', 77, 166)
        }
        dirt(540, 33, 0.25)
        break
      case surface.parapet:
        patch(0, 0, 128, 128, shade('#acaba7', '#eae8e2'))
        for (let i = 0; i < 32; i++) patch(i * 4, 6, 1, 110, '#bfbfba', 98)
        patch(0, 116, 128, 9, '#92928f', 106)
        patch(0, 0, 128, 4, '#dae5ed', 167)
        dirt(78, 33, 0.16)
        break
      case surface.snow:
        patch(0, 0, 128, 128, shade('#c7d0d5', '#e7eaec'), 161, 222)
        for (let i = 0; i < 50; i++) {
          const x = rand() * 128,
            y = rand() * 128,
            r = 6 + rand() * 26
          const d = p.createRadialGradient(x, y, 0, x, y, r)
          d.addColorStop(0, '#677f9412')
          d.addColorStop(1, '#677f9400')
          p.fillStyle = d
          p.fillRect(x - r, y - r, 2 * r, 2 * r)
        }
        break
      case surface.metal:
        patch(0, 0, 128, 128, shade('#f7f7f5', '#c1c3c4'), 120, 100)
        dirt(62, 23, 0.09)
        break
      case surface.stone:
        patch(0, 0, 128, 128, shade('#c0c0bf', '#dededd'))
        dirt(190, 32, 0.21)
        break
      case surface.iki:
        // Render the observed name as type on an enamel plate.
        patch(0, 0, 128, 128, '#e3e3da', 125, 121, 62)
        p.fillStyle = '#ffcb34'
        p.save()
        p.translate(64, 62)
        p.rotate(Math.PI / 4)
        p.fillRect(-34, -34, 68, 68)
        p.restore()
        p.textAlign = 'center'
        p.font = 'italic 1000 91px sans-serif'
        p.fillStyle = '#00673e'
        p.fillText('iki', 62, 93, 115)
        break
      case surface.class:
        patch(0, 0, 128, 128, shade('#627076', '#152132'), 61, 62, 7)
        for (const x of [3, 65, 123]) patch(x, 0, 4, 128, '#dad9cc', 134, 128)
        for (const y of [2, 121]) patch(0, y, 128, 5, '#dad9cc', 133, 132)
        patch(64, 34, 64, 5, '#dad9cc', 122, 131)
        for (let j = 9; j < 115; j += 5) patch(7, j, 53, 2, '#626767', 60, 68, 9)
        break
      case surface.door:
        patch(0, 0, 128, 128, '#1c1c1d', 40)
        patch(4, 4, 120, 121, '#444a49', 98, 127)
        patch(9, 8, 79, 111, shade('#524944', '#272827'), 120, 158)
        patch(20, 14, 55, 43, '#1f2227', 44, 62)
        patch(24, 16, 47, 38, shade('#b9ae89', '#83715d'), 44, 71, 122)
        for (let x = 28; x < 70; x += 11) patch(x, 15, 2, 40, '#363332', 144)
        patch(96, 8, 23, 111, '#353733', 101)
        patch(106, 45, 9, 16, '#192024', 144)
        patch(108, 47, 5, 3, '#98af43', 152, 111, 112)
        patch(77, 59, 4, 16, '#a4a8aa', 169, 89)
        patch(9, 110, 110, 10, '#78787a', 92, 112)
        dirt(90, 17, 0.19)
        break
      case surface.glazedDoor:
        patch(0, 0, 128, 128, '#383c40', 120, 145)
        for (let x = 0; x < 2; x++) {
          patch(x * 62 + 6, 5, 54, 112, shade('#b1b7a4', '#394752'), 54, 51, 110)
          patch(x * 62 + 6, 69, 55, 4, '#45464a', 139)
          patch(x ? 70 : 54, 46, 3, 44, '#c7c9c6', 149, 66)
          patch(x * 62 + 6, 15, 54, 6, '#a4afaa', 54, 79, 56)
        }
        break
      case surface.shutter:
        patch(0, 0, 128, 128, '#676c6e', 98, 118)
        for (let i = 0; i < 26; i++) patch(i * 5, 0, 3, 128, '#8e9495', 128, 131)
        for (let x = 2; x < 128; x += 60) patch(x, 1, 4, 126, '#3e4246', 170, 138)
        patch(58, 66, 14, 5, '#2c3334', 174, 112)
        dirt(220, 24, 0.25)
        break
      case surface.plant:
        patch(0, 0, 128, 128, '#c7c5be')
        for (let j = 14; j < 115; j += 6) patch(9, j, 78, 3, '#454441', 75)
        p.strokeStyle = '#4b4d52'
        p.lineWidth = 2
        for (let r = 9; r < 38; r += 4) {
          p.beginPath()
          p.arc(49, 62, r, 0, Math.PI * 2)
          p.stroke()
        }
        patch(98, 15, 17, 7, '#40627b')
        dirt(85, 10, 0.18)
        break
      case surface.lamp:
        patch(0, 0, 128, 128, '#ffdea2', 123, 76, 255)
        break
      case surface.roof:
        for (let x = 0; x < 128; x += 16) patch(x, 0, 2, 128, '#bfbcb6', 165)
        break
      case surface.tile:
        for (let i = 0; i < 128; i += 32) {
          patch(i, 0, 2, 128, '#727374', 75)
          patch(0, i, 128, 2, '#787776', 75)
        }
        dirt(47, 17, 0.15)
        break
      case surface.slats:
        for (let j = 0; j < 128; j += 6) patch(0, j, 128, 3, '#303639', 72)
        break
      case surface.siding:
        for (let j = 0; j < 128; j += 12) patch(0, j, 128, 2, '#999b9b', 72)
        dirt(89, 11, 0.16)
        break
      case surface.railing:
        patch(0, 0, 128, 128, '#3d3f41', 94, 111)
        for (let i = 0; i < 128; i += 10) patch(i, 0, 2, 128, '#8a8b8e', 167)
        break
      default:
        if (tile < surface.window || tile >= surface.door) break
        {
          const variant = tile % 8
          const balcony = tile >= 16 && tile < 24
          const publicSpace = tile >= 24
          const store = tile >= 32
          const lit = variant > 3
          const tint = variant === 5 || variant === 7
          const frame = publicSpace ? '#858682' : variant % 3 === 0 ? '#79736b' : '#c3c3ba'
          const top = [
            '#2d3742',
            '#222933',
            '#36424a',
            '#303b43',
            '#ffe1b3',
            '#9eb5cb',
            '#e3c28e',
            '#c3cebe',
          ][variant]
          const bottom = !lit ? '#0c1016' : tint ? '#394453' : '#80522e'
          const lum = lit ? [0, 0, 0, 0, 185, 69, 125, 94][variant] : 16
          patch(0, 0, 128, 128, shade(top, bottom), 52, 44, lum)
          if (store) {
            for (let i = 0; i < 4; i++) {
              patch(0, 23 + i * 22, 128, 4, '#4c4438', 40, 93, 26)
              for (let k = 0; k < 12; k++) {
                const v = ['#ba824c', '#9da8aa', '#c3b38f', '#757763', '#6e615c'][
                  Math.floor(rand() * 5)
                ]
                const h = 7 + rand() * 9
                patch(k * 11, 23 + i * 22 - h, 9, h, v, 60, 55, lit ? 73 : 10)
              }
            }
            patch(0, 9, 128, 4, '#e1e4d3', 48, 55, lit ? 234 : 10)
          } else if (!publicSpace && !balcony) {
            for (const sign of [-1, 1]) {
              const w = Math.round(5 + rand() * 37)
              for (let j = 0; j < w; j += 3) {
                const x = sign === 1 ? j : 125 - j
                const dim = 0.36 + 0.38 * (j % 6 === 0 ? 1 : 0)
                patch(x, 0, 3, 128, lit ? (tint ? '#aab7bf' : '#d7b681') : '#333233', 50, 50, lum * dim)
              }
            }
          }
          if (variant % 4 === 2 || (publicSpace && !store && variant % 2 === 0)) {
            for (let y = 5; y < (lit ? 60 : 92); y += 5)
              patch(0, y, 128, 2, lit ? '#aa9170' : '#464d50', 59, 52, lum * 0.26)
          }
          if (balcony || variant % 2 === 1) {
            for (let i = 0; i < 4; i++) {
              const x = rand() * 119
              const y = 99 + rand() * 20
              patch(x, y, 8, 127 - y, '#383a35', 54, 67, lit ? 25 : 8)
            }
          }
          const fw = balcony || publicSpace ? 3 : 5
          for (const [x, y, w, h] of [
            [0, 0, 128, fw],
            [0, 128 - fw, 128, fw],
            [0, 0, fw, 128],
            [128 - fw, 0, fw, 128],
          ])
            patch(x, y, w, h, frame, 138, 150)
          const bars = balcony ? 4 : publicSpace ? 3 : variant % 3 === 0 ? 3 : 2
          for (let i = 1; i < bars; i++) {
            const mid = bars === 2 ? 76 : (128 * i) / bars
            patch(mid - fw * 0.5, 0, fw, 128, frame, 138, 148)
          }
          if (publicSpace || variant % 4 === 3) patch(0, 32, 128, fw * 0.8, frame, 135, 150)
          if (balcony && variant % 4 === 1) patch(0, 92, 128, 3, frame, 140, 145)
          dirt(27, 8, 0.13)
        }
    }
    p.restore()
  }

  p.fillStyle = '#e0decd'
  p.fillRect(5 * sz, 6 * sz, 3 * sz, sz)
  p.fillStyle = '#125943'
  p.textBaseline = 'middle'
  p.textAlign = 'center'
  p.font = 'bold 27px sans-serif'
  p.fillText('VILNIAUS BALTUPIŲ PROGIMNAZIJA', 6.5 * sz, 6.5 * sz, 356)
  for (let j = 6 * sz; j < 7 * sz; j++) emit.fill(22, j * side + 5 * sz, (j + 1) * side)
  p.fillStyle = '#192e43'
  p.fillRect(0, 7 * sz, side, sz)
  p.font = 'bold 33px sans-serif'
  p.textBaseline = 'middle'
  p.textAlign = 'center'
  p.fillStyle = '#f6f7ed'
  for (let i = 0; i < letters.length; i++)
    p.fillText(letters[i], (i % 32) * 32 + 16, sz * 7 + (i >> 5) * 64 + 34, 29)

  const pixel = p.getImageData(0, 0, side, side).data
  const normal = new Uint8Array(pixel.length)
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const n = j * side + i,
        k = 4 * n
      const roughWall = n < sz * side
      const noise = roughWall ? 13 : 4
      const grain = (rand() - 0.5) * noise
      pixel[k] += grain
      pixel[k + 1] += grain
      pixel[k + 2] += grain
      pixel[k + 3] = j >= 7 * sz ? 51 : emit[n]
      const dx =
        (relief[n - (i ? 1 : 0)] - relief[n + (i < side - 1 ? 1 : 0)]) * 0.55 + (rand() - 0.5) * noise
      const dy =
        (relief[n + (j < side - 1 ? side : 0)] - relief[n - (j ? side : 0)]) * 0.55 +
        (rand() - 0.5) * noise
      normal[k] = Math.max(1, Math.min(255, 128 + dx))
      normal[k + 1] = Math.max(1, Math.min(255, 128 + dy))
      normal[k + 2] = 252
      normal[k + 3] = rough[n]
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixel.buffer), side, side)
  map.colorSpace = T.SRGBColorSpace
  const normalMap = new T.DataTexture(normal, side, side)
  for (const tex of [map, normalMap]) {
    tex.needsUpdate = true
    tex.flipY = true
    tex.generateMipmaps = true
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.magFilter = T.LinearFilter
    tex.anisotropy = 4
  }
  const material = new T.MeshStandardNodeMaterial({ map, normalMap, vertexColors: true, roughness: 1 })
  material.name = 'Baltupiai • precast, brick and glazing'
  // The atlas alpha carries room lighting, independent of surface opacity.
  // Read it before the opaque material forces fragment alpha to one.
  const atlas = texture(map, uv())
  // One flat value per aperture. Fetch in the vertex stage so the district
  // stays within the 16 sampled texture limit even with all shadows active.
  const room = attribute('room', 'float')
  const state = varying(roomLight(room))
  const home = varying(room).greaterThan(0.5)
  const mask = atlas.a.mul(255 / 16).saturate()
  const lit = home.select(
    state.rgb.length().mul(1.5).saturate().mul(mask),
    smoothstep(0.14, 0.41, atlas.a),
  )
  const bulb = mix(vec3(1), vec3(1.42, 0.97, 0.56), lit)
  const bounce = atlas.rgb.mul(vec3(0.032, 0.039, 0.051).add(bulb.mul(atlas.a).mul(2.3)))
  material.roughnessNode = texture(normalMap, uv()).a
  const cell = vec2(uv().x, uv().y.oneMinus()).mul(8)
  const tile = floor(cell.x).add(floor(cell.y).mul(8))
  const printWindows = screenPrint.and(tile.greaterThanEqual(8)).and(tile.lessThan(40))
  const pane = fract(cell)
  const panes = tile.lessThan(16).select(2, 4)
  const dist = abs(fract(pane.x.mul(panes).add(0.5)).sub(0.5)).div(panes)
  const frame = max(
    smoothstep(0.009, min(0.085, fwidth(cell.x)).add(0.02), dist).oneMinus(),
    smoothstep(0.018, 0.056, min(pane.y, pane.y.oneMinus())).oneMinus(),
  )
  const glass = mix(vec3(0.002, 0.006, 0.009), vec3(0.93, 0.43, 0.015), lit)
  const rooms = interior(pane, state).mul(mask).add(atlas.rgb.mul(0.032))
  material.emissiveNode = printWindows.select(
    mix(glass, vec3(0.24, 0.205, 0.15), frame),
    home.select(rooms, bounce),
  )
  const red = tile.lessThanEqual(2).and(atlas.r.greaterThan(atlas.g.mul(1.38)))
  const ink = red.select(
    vec3(0.68, 0.054, 0.014),
    tile.equal(4).select(vec3(0.52, 0.044, 0.014), atlas.rgb),
  )
  material.colorNode = printWindows.select(
    atlas.rgb.mul(0.06),
    screenPrint.select(ink, materialColor.rgb),
  )
  return material
}
export function masonry() {
  return (shared ??= paint())
}
