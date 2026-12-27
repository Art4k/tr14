import { doors } from './route.ts'

export const fleet = {
  skoda: { name: 'Škoda 14Tr', number: '1615', doors, wheelbase: 5.42, length: 11.3 },
  ikarus: {
    name: 'Ikarus 260',
    number: '617',
    doors: [-4.34, -0.25, 4.35],
    wheelbase: 5.4,
    length: 11,
  },
} as const
export type Model = keyof typeof fleet
export const modelOf = (value: unknown): Model => (value === 'ikarus' ? 'ikarus' : 'skoda')

// The driver uses the same pedals in either vehicle. This automatic shift aid
// approximates the six forward ratios and the governor of the 260 city diesel.
const redline = [2.4, 4.05, 6.32, 9.16, 12.94, 18.33]
export function dieselDrive(velocity: number) {
  const speed = Math.abs(velocity)
  let gear = velocity < -0.02 ? -1 : 1
  while (gear > 0 && gear < redline.length && speed >= redline[gear - 1]) gear++
  const rpm = Math.max(640, Math.min(2100, (speed * 2100) / (gear < 0 ? 3.2 : redline[gear - 1])))
  return { gear, rpm }
}
