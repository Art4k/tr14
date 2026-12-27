import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// All depths are measured from the mounting rail towards the aisle.
// The paper passes behind the lever, just in front of the die tips.
export const pivotY = -0.041
export const pivotZ = 0.128
const feed = 0.116
export function hardware() {
  const parts: T.BufferGeometry[] = []
  function add(raw: T.BufferGeometry, tile: number, x: number, y: number, z: number, rx = 0, rz = 0) {
    const geo = raw.index ? raw.toNonIndexed() : raw
    const uv = geo.getAttribute('uv')
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(
        j,
        (tile % 2) * 0.5 + 0.003 + 0.494 * uv.getX(j),
        0.503 - Math.floor(tile / 2) * 0.5 + 0.494 * uv.getY(j),
      )
    }
    geo.rotateX(rx).rotateZ(rz).translate(x, y, z)
    parts.push(geo)
  }
  const box = (
    tile: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.003,
    rx = 0,
  ) => add(new RoundedBoxGeometry(w, h, d, 1, r), tile, x, y, z, rx)
  const pin = (tile: number, x: number, y: number, z: number, r: number, d: number, side = false) =>
    add(
      new T.CylinderGeometry(r, r, d, 12),
      tile,
      x,
      y,
      z,
      side ? 0 : Math.PI / 2,
      side ? Math.PI / 2 : 0,
    )
  // Local +Z points into the aisle. Body is folded around the open slot.
  box(1, 0, -0.021, 0.028, 0.088, 0.294, 0.012)
  for (const y of [-0.141, 0.089]) {
    box(1, 0, y, 0, 0.053, 0.026, 0.057, 0.01)
    pin(3, 0, y, 0.034, 0.009, 0.009)
    box(2, 0, y, 0.039, 0.013, 0.002, 0.001, 0.0004)
  }
  box(1, 0, -0.105, 0.091, 0.111, 0.011, 0.133)
  box(0, 0, 0, 0.071, 0.105, 0.203, 0.074, 0.006)
  box(0, 0, -0.058, 0.123, 0.105, 0.088, 0.045, 0.005)
  box(0, 0, 0.043, 0.144, 0.105, 0.118, 0.007)
  box(2, 0, 0.04, 0.109, 0.089, 0.109, 0.006)
  box(1, 0, 0.046, 0.138, 0.093, 0.092, 0.005)
  box(3, 0, 0.097, 0.142, 0.094, 0.009, 0.008)
  for (const s of [-1, 1]) {
    box(2, s * 0.045, 0.027, 0.111, 0.005, 0.108, 0.008)
    pin(1, s * 0.051, pivotY, pivotZ, 0.011, 0.006, true)
    pin(3, s * 0.055, pivotY, pivotZ, 0.006, 0.003, true)
    pin(1, s * 0.034, -0.077, 0.146, 0.006, 0.004)
  }
  pin(1, 0, pivotY, pivotZ, 0.007, 0.111, true)
  const body = mergeGeometries(parts)!
  parts.length = 0
  // Bent lip of the thumb plate and its axle rotate together.
  box(1, 0, 0.069, 0, 0.087, 0.132, 0.007)
  box(1, 0, 0.147, 0.0075, 0.049, 0.043, 0.008, 0.003, 0.43)
  box(1, 0, 0.176, 0.021, 0.049, 0.033, 0.008, 0.004, 0.43)
  box(3, 0, 0.19, 0.027, 0.039, 0.008, 0.005, 0.002, 0.43)
  const lever = mergeGeometries(parts)!
  return { body, lever }
}

export function die(bit: number) {
  return new T.CylinderGeometry(0.0025, 0.0025, 0.013, 8)
    .toNonIndexed()
    .rotateX(Math.PI / 2)
    .translate((1 - (bit % 3)) * 0.006, 0.078 + Math.floor(bit / 3) * 0.006, feed - 0.007)
}

// Both print orientations feed the same short edge first. Align the ticket
// above the lever before descending. Lift completely clear before turning.
export const slipWidth = 0.069
export const slipLength = 0.119
export function punchMotion(elapsed: number) {
  const smooth = (a: number, b: number) => T.MathUtils.smoothstep(elapsed, a, b)
  const approach = 1 - smooth(0.04, 0.33)
  const seated = smooth(0.33, 0.68) - smooth(1.15, 1.46)
  const press = smooth(0.74, 0.9) - smooth(0.98, 1.14)
  const leave = smooth(1.46, 1.84)
  return {
    x: 0.135 * (approach + leave),
    y: 0.23 - 0.103 * seated + 0.05 * leave,
    z: feed + 0.102 * (approach + leave),
    turn: -0.36 * approach + 0.22 * leave,
    angle: -0.052 * press,
  }
}
