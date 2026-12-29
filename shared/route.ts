export const end = 2240
export const doors = [-4.57, -0.26, 4.27]
export const sites = [
  { s: 0, label: 'ANTAKALNIS', kind: 'depot' },
  { s: 416, label: 'ŽIRMŪNAI', kind: 'grid' },
  { s: 960, label: 'KALVARIJŲ ST.', kind: 'rescue' },
  { s: 1536, label: 'ŠNIPIŠKĖS', kind: 'aid' },
  { s: 1920, label: 'ŽALIASIS TILTAS', kind: 'grid' },
  { s: end, label: 'SAULĖTEKIS', kind: 'exit' },
]
// Side-street clearance reservations shared by obstacle generation and collections.
export const sideStreetKeepouts = [
  { s: 96, dx: 36 },
  { s: 576, dx: -42 },
  { s: 896, dx: 41 },
  { s: 1376, dx: 38 },
  { s: 1696, dx: -43 },
  { s: 2016, dx: 39 },
] as const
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

// Longitudinal section of the fictional route in metres. Flat landings at
// platforms, junctions and the Neris keep the two wire alignments connected.
export const profile = [
  [28, 0],
  [88, 2.7],
  [104, 2.7],
  [248, -4.5],
  [264, -4.5],
  [400, 2.6],
  [432, 2.6],
  [568, 9.5],
  [584, 9.5],
  [728, 3.8],
  [744, 3.8],
  [888, -2.8],
  [904, -2.8],
  [944, -1.2],
  [976, -1.2],
  [1048, 2.4],
  [1064, 2.4],
  [1208, 9.6],
  [1224, 9.6],
  [1368, 2.6],
  [1384, 2.6],
  [1520, 8.5],
  [1552, 8.5],
  [1688, 3.6],
  [1704, 3.6],
  [1780, 0],
  [1936, 0],
  [2008, 3.5],
  [2024, 3.5],
  [2168, 11],
  [2184, 11],
  [2224, 12.6],
] as const
export function elevation(s: number) {
  if (s <= profile[0][0]) return 0
  for (let i = 1; i < profile.length; i++) {
    const [end, high] = profile[i]
    if (s > end) continue
    const [start, low] = profile[i - 1]
    const t = (s - start) / (end - start)
    return low + (high - low) * t * t * (3 - 2 * t)
  }
  return profile[profile.length - 1][1]
}
export const grade = (s: number) => (elevation(s + 2) - elevation(s - 2)) / 4
