import { flight, stairs, type StairCore } from '../shared/didlaukioStairs.ts'
import { Parts, finish as m, type Point3 } from './stairMesh.ts'

// Cut discarded bills from the fictional noticeboard. The creases and raised
// corners cast small, real shadows in the same pass as the rest of the landing.
function flyer(p: Parts, y: number, size: number, fold: number) {
  const corner = (i: number, j: number): Point3 => [
    (i - 1) * size,
    y + 0.003 + (i === 1 ? 0.009 : 0) + (i === 2 && j === 0 ? fold : 0),
    (j - 1) * size * 1.24,
  ]
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const u = 40 + i * 95,
        v = 40 + j * 118
      p.quad(
        m.notices,
        0xd7d3c3,
        corner(i, j + 1),
        corner(i + 1, j + 1),
        corner(i + 1, j),
        corner(i, j),
        [u, v, u + 95, v + 118],
        [0.69, 0.85, 1, 0.82],
      )
    }
}

function bottle(p: Parts, y: number, glass: number) {
  // A returnable bottle on its side, complete with shoulder and rolled lip.
  const at = (x: number): Point3 => [x, y + 0.035, 0]
  p.rod(m.glass, glass, at(-0.109), at(0.041), 0.035, 12)
  p.rod(m.glass, glass, at(-0.109), at(-0.106), 0.035, 12, 0.001)
  p.rod(m.glass, glass, at(0.041), at(0.082), 0.035, 12, 0.015)
  p.rod(m.glass, glass, at(0.082), at(0.153), 0.015, 10, 0.012)
  p.rod(m.glass, glass, at(0.145), at(0.154), 0.016, 10)
  p.rod(m.paper, 0xfffee1, at(-0.081), at(0.009), 0.0356, 12)
  p.rod(m.paper, 0x8e3024, at(-0.064), at(-0.047), 0.036, 12)
}

export function debris(p: Parts, c: StairCore, f: number) {
  // Stable per entrance and floor, including after unloading the district.
  let seed = 1931 + (c.west ? 0 : 863) + f * 127
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const scatter = (x: number, y: number, z: number, count: number, step = false) => {
    for (let i = 0; i < count; i++) {
      const width = 0.005 + 0.029 * rand() ** 2
      p.frame(
        x + (rand() - 0.5) * (step ? 0.082 : 0.45),
        z + (rand() - 0.5) * (step ? 0.108 : 0.29),
        rand() * 6.28,
      )
      // Triangular, partly lifted paint chips, crumbs of concrete and ash.
      const h = y + 0.0014 + i * 0.00006
      p.quad(
        m.concrete,
        [0xf8f2d8, 0x423e38, 0x9b5938, 0xcfb775][i % 4],
        [-width, h, width / 3],
        [width / 2, h, width * 0.81],
        [width, h + width * 0.27, -width / 4],
        [width * 0.18, h, -width * 0.54],
      )
      if (i % 8 === 0) {
        const a = y + 0.005
        p.rod(m.paper, 0xffbf79, [0, a, 0], [0.017, a, 0], 0.0045, 5)
        p.rod(m.chalk, 0xe7dabe, [0.017, a, 0], [0.029, a, 0], 0.0043, 5)
        p.rod(m.rubber, 0x68605b, [0.029, a, 0], [0.033, a, 0], 0.0044, 5)
      }
    }
  }

  const y = f * stairs.pitch
  scatter(-0.66, y, 4.65, 26)
  scatter(-1.68, y, 4.7, 18)
  scatter(0, y, 6.36, 16)
  const busy = f === 0 || rand() < 0.55
  if (busy) {
    p.frame(-0.47 + rand() * 0.09, 4.76 + rand() * 0.22, rand() * 4)
    flyer(p, y, 0.104, 0.037)
    p.frame(-0.86, 4.68 + rand() * 0.33, rand() * 5)
    flyer(p, y, 0.057, 0.009)
    p.frame(-0.59, 4.58, rand() * 3)
    p.box(m.chalk, 0xdccaaa, 0, y, 0, 0.054, 0.021, 0.086)
    p.box(m.paper, 0x9b3530, 0, y + 0.019, 0.013, 0.054, 0.003, 0.032)
  }
  p.frame(-1.7 + rand() * 0.08, 4.73 + rand() * 0.17, rand() * 5)
  if (f === 0 || rand() > 0.52) bottle(p, y, c.west ? 0x324329 : 0x552915)
  else flyer(p, y, 0.084, 0.021)
  if (f < stairs.floors - 1) {
    const half = y + stairs.pitch / 2
    scatter(0.59, half, 1.38, 15)
    scatter(-1.64, half, 1.23, 12)
    p.frame(0.67, 1.56, rand() * 4)
    if (busy) bottle(p, half, 0x4c3019)
    else flyer(p, half, 0.093, 0.024)
  }
  // Loose plaster collects beside the outside wall, clear of the dished
  // centre of each step and the heel of the next riser.
  for (let i = f ? 2 * f + 1 : 0; i <= Math.min(2 * f + 2, 2 * (stairs.floors - 1)); i++) {
    const stair = flight(c, i)
    const x = stair.run > 0 ? stair.x + 0.09 : stair.end - 0.09
    for (let j = 0; j < stair.n; j++) {
      if (rand() > 0.42) continue
      const top = stair.bottom - c.base + (j + 1) * stair.rise
      scatter(x, top, stair.d + (j + 0.6) * stair.run, 6, true)
    }
  }
  p.frame()
}
