// Exterior dimensions for the renderer and the authoritative collision grid.
// Each frontage runs in the survey's clockwise order, with +d pointing out.
export const didlaukioId = 'w58924786'
export const stoop = { nose: 2.04, run: 0.302, step: 0.147, count: 4, half: 1.33, flare: 0.018 }
export const projection = 1.22
export const accessLength = 8.1

export function frontage(x: number, direction: number, width: number) {
  const street = direction > 0
  const pieces = street || width > 14 ? 2 : 1
  const span = width / pieces
  const balconies: { left: number; width: number; flat: number }[] = []
  const bays: {
    left: number
    width: number
    flat: number
    room: number
    door: boolean
    narrow: boolean
  }[] = []
  for (let i = 0; i < pieces; i++) {
    const inner = !street && pieces === 2
    const mirror = street ? i === 1 : inner ? i === 0 : x < -75
    const at = (s: number, w: number) => i * span + (mirror ? span - s - w : s)
    const flat = street ? i * 2 : inner ? 5 + i : x < -75 ? 7 : 4
    function bay(s: number, w: number, id: number, room: number, door = false, narrow = false) {
      bays.push({ left: at(s, w), width: w, flat: id, room, door, narrow })
    }
    function stack(s: number, w: number, id: number) {
      balconies.push({ left: at(s + 0.09, w - 0.18), width: w - 0.18, flat: id })
    }
    if (street) {
      const end = 4.05,
        middle = 4.43,
        unit = (span - middle - end) / 4
      bay(0, end, flat, 0, true)
      for (let j = 0; j < 4; j++)
        bay(end + j * unit, unit, flat + (j >> 1), j < 2 ? 1 : 0, false, j === 1 || j === 2)
      bay(span - middle, middle, flat + 1, 1, true)
      stack(0, end, flat)
      stack(span - middle, middle, flat + 1)
    } else {
      bay(0, span * 0.4, flat, 0)
      bay(span * 0.4, span * 0.3, flat, 1)
      bay(span * 0.7, span * 0.3, flat, 1, true)
      stack(span * 0.53, span * 0.47, flat)
    }
  }
  return { bays, balconies }
}
