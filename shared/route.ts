export const end = 2240
export const doors = [-4.57, -0.26, 4.27]
export const sites = [
  { s: 0, label: 'ANTAKALNIS', kind: 'depot' },
  { s: 416, label: 'ŽIRMŪNAI', kind: 'grid' },
  { s: 960, label: 'KALVARIJŲ G.', kind: 'rescue' },
  { s: 1536, label: 'ŠNIPIŠKĖS', kind: 'aid' },
  { s: 1920, label: 'ŽALIASIS TILTAS', kind: 'grid' },
  { s: end, label: 'SAULĖTEKIS', kind: 'exit' },
]
export const clamp = (a: number, l: number, h: number) => Math.max(l, Math.min(h, a))
export function line(s: number, branch = 0) {
  const d = clamp(s - 80, 0, 2220)
  return (
    26 * (1 - Math.cos(d / 121)) +
    19 * (1 - Math.cos(d / 73)) -
    (s > 640 && s < 1280 && branch ? 115 * Math.sin(((s - 640) * Math.PI) / 640) ** 2 : 0)
  )
}
export const heading = (s: number, b = 0) => -Math.atan((line(s + 1, b) - line(s - 1, b)) / 2)
export const wireY = (s: number) => 5.66 - 0.16 * Math.sin((Math.PI * s) / 32) ** 2
export type Point = { x: number; z: number }
export type Pose = Point & { yaw: number }
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export function world(o: Pose, x: number, z: number) {
  return {
    x: o.x + x * Math.cos(o.yaw) + z * Math.sin(o.yaw),
    z: o.z + z * Math.cos(o.yaw) - x * Math.sin(o.yaw),
  }
}
export function local(o: Pose, p: Point) {
  return world({ x: 0, z: 0, yaw: -o.yaw }, p.x - o.x, p.z - o.z)
}
export function site(i: number, b = 0) {
  const s = sites[i].s
  return { x: line(s, b) + 12, z: -s, yaw: 0 }
}
export const hut = (p: Point, b = 0) =>
  sites.findIndex((_, i) => {
    const a = site(i, b)
    return Math.abs(a.x - p.x) < 3 && Math.abs(a.z - p.z) < 4
  })
export const track = (p: Point, b: number) => Math.abs(p.x - line(-p.z, b))
