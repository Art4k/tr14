import { streetLabel } from './baltLabels.ts'
import { stopLabel } from '../shared/baltRoute.ts'
import { didlaukioId } from '../shared/didlaukio27.ts'
import { illuminate } from './windowLight.ts'
import { parkedLights } from './districtLights.ts'
import * as T from 'three/webgpu'
import { grain, snowLift, bankLift, type Cover } from './baltSnow.ts'
import { brine } from './baltWinter.ts'
import { world, type Point, type Pose } from '../shared/route.ts'
import {
  bridgeRise,
  roadsAt,
  gap,
  cellSize,
  cellKey,
  cells,
  closest,
  along,
  path,
  ground,
  legPoint,
  wardKey,
  blockedAt,
  type Cell,
  type Mark,
} from '../shared/baltGeo.ts'
import {
  Batch,
  type WorldHost,
  type LightSpot,
  glow,
  carNames,
  carPalettes,
  electric,
  signalDisc,
  signalHood,
  visor,
} from './worldCommon.ts'
import { V, plane, sign, canvas } from './art.ts'
import { pool, shade } from './nature.ts'
import { air, veil, airTime, airWind } from './haze.ts'
import { buildings } from './baltBuildings.ts'
import { streets, stripes, decal, tilt } from './baltRoads.ts'
import { tree } from './baltTrees.ts'
import { handoffs } from '../shared/expedition.ts'
import { pref } from './text.ts'

type Tier = 0 | 1 | 2
type Chunk = { group: T.Group; spots: LightSpot[]; lod: Tier; grid: Cover }
const snow = 0xdbdfe3
const pi = Math.PI
function signal(B: Batch, p: Pose, green: boolean, label: string) {
  const y = ground(p.x, p.z)
  const at = (d: number) => world(p, 0, d)
  const a = at(0.14)
  B.rod(0x7d7e76, new V(p.x, y, p.z), new V(p.x, y + 3.68, p.z), 0.067)
  B.box(0x222326, a.x, y + 2.89, a.z, 0.37, 0.98, 0.18, p.yaw)
  B.box(snow, a.x, y + 3.41, a.z, 0.41, 0.068, 0.23, p.yaw)
  const lens = at(0.245),
    cap = at(0.338)
  for (let n = 0; n < 3; n++) {
    const h = y + 3.2 - 0.31 * n,
      on = green ? n === 2 : n === 0
    const color = [0xfc3317, 0xf7921d, 0x55df95][n]
    B.add(
      signalDisc,
      on ? electric : visor,
      on ? color : 0x343632,
      lens.x,
      h,
      lens.z,
      0.236,
      0.236,
      0.04,
      p.yaw,
    )
    B.add(signalHood, visor, 0x242529, cap.x, h, cap.z, 0.27, 0.27, 0.21, p.yaw)
    if (on) glow(B.group, cap.x, h, cap.z, 1.08, color, 0.52)
  }
  if (label)
    plane(
      B.group,
      sign(streetLabel(label), '#ece8dc', '#222729', 6),
      p.x,
      y + 3.66,
      p.z,
      1.29,
      0.215,
      p.yaw,
      0.13,
    )
}
function openVerge(x: number, z: number, r: number) {
  return !blockedAt(x, z, r) && !roadsAt(x, z).some((l) => gap(l, x, z) < l.way[4] / 2 + r + 0.18)
}

function feature(B: Batch, city: WorldHost, spots: LightSpot[], mark: Mark, lod: Tier) {
  const [k, x, z, id, name] = mark
  let y = ground(x, z)
  if (k === 'refuge_signal') signal(B, { x, z, yaw: 0.26 }, true, name)
  if (k === 'cycle_sign') {
    B.rod(0x747780, new V(x, y, z), new V(x, y + 3.1, z), 0.055)
    for (const [i, t] of ['City centre →', '← Ateities St.', '← Baltupiai'].entries())
      plane(
        B.group,
        sign(t, '#244172', '#f7f5ed', 5),
        x,
        y + 3.1 - i * 0.227,
        z,
        1.08,
        0.214,
        0.21,
        0.21,
      )
  }
  if (k === 'willow') {
    tree(B, x, y, z, id, lod, 0.89)
    if (lod === 2) B.asset(city.assets, 'SnowBush', x, y, z, id % 6, 1.58, 1.74, 1.24)
    return
  }
  if (k === 'sapling') {
    tree(B, x, y, z, Math.abs(id), lod, 0.46)
    return
  }
  if (['tree', 'grove', 'spruce', 'fir'].includes(k)) {
    if (k === 'tree' || k === 'grove' || !lod)
      tree(B, x, y, z, id, lod && (k === 'grove' || pref.quality === 0) ? 1 : lod)
    else {
      const size = (k === 'spruce' ? 1.28 : 0.89) + (Math.abs(id) % 36) * 0.01
      const type = id % 2 ? 'SpruceA' : 'SpruceB'
      const far = type + 'Distant'
      B.asset(
        city.assets,
        (pref.quality === 0 || lod === 1) && city.assets[far] ? far : type,
        x,
        y - 0.05,
        z,
        id % 6,
        size,
        size,
        size,
      )
    }
    if (lod === 2 && k === 'tree' && grain(id, 319) < 0.33) {
      // Low scrub catches blown snow along the existing rows of trees.
      for (let side = 0; side < 2; side++) {
        const d = grain(id, side + 20)
        const tx = x + 1.6 * Math.cos(d * 6.28),
          tz = z + 1.6 * Math.sin(d * 6.28)
        if (!openVerge(tx, tz, 0.86)) continue
        const size = 0.57 + d * 0.44
        B.asset(
          city.assets,
          'SnowBush',
          tx,
          ground(tx, tz) + 0.12,
          tz,
          d * 5.2,
          size,
          0.84 + d * 0.33,
          size,
        )
      }
    }
    return
  }
  if (!lod) return
  const road = closest(x, z) ?? closest(x, z, (w) => !path(w))
  const s = road ? along(road, x, z) : 0
  const side = road && road.dx * (z - road.az) < road.dz * (x - road.ax) ? -1 : 1
  const yaw = (road?.yaw || 0) + (side < 0 ? pi : 0)
  if (k === 'model_lamp' || k === 'street_lamp') {
    const lift = road ? bridgeRise(road.way, x, z) : 0
    const led = road?.way[1] === 'trunk' || name === 'Kalvarijų g.'
    y += lift
    // A replacement lamp retains the color of its fixture across LODs.
    const age = grain(id, 17)
    const col = led
      ? age > 0.42
        ? 0xffe6c6
        : 0xffd6a6
      : age > 0.72
        ? 0xffb96e
        : age < 0.22
          ? 0xff9f44
          : 0xffad59
    const p = world({ x, z, yaw }, -2.96, 0)
    B.asset(city.assets, 'StreetlampMain', x, y - 0.04, z, yaw)
    B.add(veil, air, col, p.x, y + 4.32, p.z, 10, 8.65, 1)
    glow(B.group, p.x, y + 8.66, p.z, 8.8, col, 0.35)
    glow(B.group, p.x, y + 8.66, p.z, 1.28, 0xffe6c6, 0.76)
    decal(B, pool, col, p.x, p.z, 21, 24, yaw, 0.12 + lift)
    spots.push({
      kind: 'street',
      yaw,
      ...p,
      y: y + 8.21,
      color: col,
      intensity: (led ? 294 : 278) * (1.05 - 0.12 * age),
      distance: 32,
      priority: 1,
    })
    if (road?.way[7]) {
      const mid = legPoint(road, s)
      B.rod(0x3c3934, new V(x, y + 6.6, z), new V(mid.x, ground(mid.x, mid.z) + 5.8, mid.z), 0.027)
    }
    return
  }
  if (k === 'give_way' || k === 'stop') {
    const lane = closest(x, z, (w) => !path(w))
    if (!lane) return
    const bearing = lane.yaw + (mark[5] === 'backward' ? pi : 0)
    const p = world({ x, z, yaw: bearing }, lane.way[4] * 0.5 + 0.54, 0)
    const g = ground(p.x, p.z)
    B.rod(0x909597, new V(p.x, g, p.z), new V(p.x, g + 2.55, p.z), 0.043)
    const plate = canvas(128, 128, (c) => {
      const stop = k === 'stop',
        n = stop ? 8 : 3
      c.beginPath()
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * pi) / n + (stop ? pi / 8 : 0)
        c.lineTo(64 + Math.sin(a) * 58, (stop ? 64 : 49) + Math.cos(a) * 58)
      }
      c.closePath()
      c.fillStyle = stop ? '#b62013' : '#fff8e6'
      c.fill()
      c.lineJoin = 'round'
      c.strokeStyle = stop ? '#fff9e6' : '#bf2519'
      c.lineWidth = stop ? 5 : 12
      c.stroke()
      if (stop) {
        c.fillStyle = '#fff9e6'
        c.textAlign = 'center'
        c.font = 'bold 34px sans-serif'
        c.fillText('STOP', 64, 76)
      }
    })
    plane(B.group, plate, p.x, g + 2.45, p.z, 0.8, 0.8, bearing, 0.14).translateZ(0.06)
  }
  if (k === 'traffic_signals' && id !== 32339618) {
    // A mapped junction node represents a group of heads. Place each
    // approaching arm's signal behind the kerb, clear of intersecting lanes.
    const seen = new Set<string>()
    for (const l of roadsAt(x, z)) {
      if (!l.way[2] || gap(l, x, z) > 0.3) continue
      const dir = along(l, x, z) > l.length / 2 ? 1 : -1
      if (dir < 0 && l.way[6]) continue
      const key = l.way[2] + Math.round((l.yaw + (dir < 0 ? pi : 0)) * 5)
      if (seen.has(key)) continue
      seen.add(key)
      const bearing = l.yaw + (dir < 0 ? pi : 0)
      const a = world({ x, z, yaw: bearing }, l.way[4] / 2 + 0.62, 10.4)
      if (roadsAt(a.x, a.z).some((q) => !path(q.way) && gap(q, a.x, a.z) < q.way[4] / 2 + 0.17))
        continue
      const crossing = closest(x, z, (w) => !!w[2] && w[2] !== l.way[2])
      signal(B, { ...a, yaw: bearing }, Math.abs(l.dx) > 0.65, crossing?.way[2] || '')
    }
  }
  if (k === 'bus_stop') {
    const shelter = mark[5] !== 'open'
    if (road && lod === 2) {
      // The grit bin sits off the boarding pad near its far end. Leave
      // the path, kerb, route marker and passenger waiting area unobstructed.
      for (const end of [6.8, -6.8]) {
        const a = world({ x, z, yaw }, 1.06, end)
        if (!openVerge(a.x, a.z, 0.78)) continue
        B.asset(
          city.assets,
          'SaltBin',
          a.x,
          ground(a.x, a.z),
          a.z,
          yaw,
          1,
          1,
          1,
          0xffffff,
          0,
          tilt(a.x, a.z, yaw),
        )
        decal(B, brine, 0xc0ad9b, a.x, a.z, 2.1, 2.7, yaw, 0.03)
        break
      }
    }
    if (shelter) B.asset(city.assets, 'WinterStop', x, y - 0.018, z, yaw)
    const p = world({ x, z, yaw }, -0.69, -2.16)
    B.rod(0x797c81, new V(p.x, y, p.z), new V(p.x, y + 3.27, p.z), 0.048)
    B.box(0x2257a1, p.x, y + 2.93, p.z, 0.61, 0.72, 0.07, yaw)
    const face = world({ ...p, yaw }, 0, 0.04)
    plane(
      B.group,
      sign('BUS', '#fafafa', '#21304c', 1.72),
      face.x,
      y + 2.95,
      face.z,
      0.53,
      0.32,
      yaw,
      0.19,
    )
    const top = shelter ? world({ x, z, yaw }, -1.11, 0) : p
    plane(
      B.group,
      sign(stopLabel(name), '#f3ede6', '#182330', 5),
      top.x,
      y + 2.61,
      top.z,
      1.33,
      0.266,
      yaw - pi / 2,
      0.27,
    )
    if (shelter)
      spots.push({ x, y: y + 2.32, z, color: 0xffe6bb, intensity: 23, distance: 9, priority: 1 })
  }
  if ((k === 'crossing' || k === 'signal_crossing') && road) {
    stripes(B, road, s)
    for (const d of [1, -1]) {
      const p = legPoint(road, s, d * (road.way[4] * 0.5 + 0.56))
      const face = road.yaw + (d < 0 ? pi : 0)
      if (k === 'signal_crossing') {
        const other = closest(x, z, (w) => !!w[2] && w[2] !== road.way[2])
        signal(B, { ...p, yaw: face }, Math.abs(road.dx) > 0.65, d === 1 ? other?.way[2] || '' : '')
      } else B.asset(city.assets, 'SignCrosswalk', p.x, ground(p.x, p.z), p.z, face)
    }
  }
  if (k === 'parcel_locker' && !handoffs.has(id)) {
    const near = closest(x, z, (w) => !path(w))
    let a = yaw - pi / 2
    if (near) {
      const curb = legPoint(near, along(near, x, z))
      a = near.yaw + (near.dx * (z - near.az) < near.dz * (x - near.ax) ? pi / 2 : -pi / 2)
      if (Math.hypot(curb.x - x, curb.z - z) > 7) a = Math.atan2(curb.x - x, curb.z - z)
    }
    // Wall mounted units face away from the adjacent commercial facade.
    if ([11637672369, 12367603924, 6854592788].includes(id)) a = pi / 2
    if (id === 14399425449) a = -pi / 2
    if (id === 10297892924) a = -2.83
    const p = world({ x, z, yaw: a }, 0, 0.478)
    B.asset(
      city.assets,
      'BaltLocker',
      x,
      y,
      z,
      a,
      1,
      1,
      1,
      name === 'Omniva' ? 0xf07434 : name === 'LP Express' ? 0xf2bc2d : 0xc9cfcb,
    )
    plane(
      B.group,
      sign(name.replace(/ paštomatas$/, ' parcel locker') || 'PARCEL LOCKER', '#252b32', '#fff4da', 11),
      p.x,
      y + 2.068,
      p.z,
      1.76,
      0.161,
      a,
      0.61,
    )
    decal(B, shade, 0xffffff, x, z, 5.5, 2.4, a)
  }
  if (k === 'play_equipment' || k === 'playground')
    B.asset(
      city.assets,
      ['CourtyardSwing', 'CourtyardSandbox', 'CourtyardClimber'][id % 3],
      x,
      y,
      z,
      yaw,
    )
  if (lod === 1) return
  if (k === 'recycling' || k === 'waste_disposal') {
    const type = ['BaltGlass', 'BaltPaper', 'BaltPlastic'][id % 3]
    B.asset(city.assets, type, x, y, z, yaw - pi / 2)
    decal(B, shade, 0xffffff, x, z, 2.4, 2.4, yaw)
  }
  if (k === 'bicycle_parking') {
    for (let i = -1; i <= 1; i++) {
      const p = world({ x, z, yaw }, 0, i * 0.87)
      B.asset(city.assets, 'BaltRack', p.x, ground(p.x, p.z), p.z, yaw)
    }
  }
  const prop: Record<string, string> = {
    bench: 'CourtyardBenchDeluxe',
    waste_basket: 'TrashBin',
    substation: 'UtilityBox',
    bollard: 'ConcreteBollard',
  }
  if (prop[k]) B.asset(city.assets, prop[k], x, y, z, yaw - pi / 2)
  if (k === 'parking_entrance') {
    const p = world({ x, z, yaw }, 2.52, 0)
    const h = ground(p.x, p.z)
    B.rod(0x858781, new V(p.x, h, p.z), new V(p.x, h + 2.35, p.z), 0.049)
    plane(B.group, sign('P', '#235391', '#f9f8ef', 1), p.x, h + 2.25, p.z, 0.61, 0.61, yaw, 0.24)
    B.asset(city.assets, 'UtilityBox', p.x, h, p.z, yaw, 0.55, 0.72, 0.48)
  }
  if (k === 'lift_gate') {
    B.box(0xa63628, x, y + 0.51, z, 0.25, 1.08, 0.32, yaw)
    B.box(0xf1ead9, x, y + 2.24, z, 0.095, 2.65, 0.095, yaw)
    for (let i = 0; i < 5; i++) B.box(0xba2e29, x, y + 1.1 + i * 0.5, z, 0.1, 0.24, 0.1, yaw)
  }
}
function linear(B: Batch, c: Cell, lod: Tier, city: WorldHost) {
  for (const [kind, [x, z, u, v], , h] of c.linear) {
    const len = Math.hypot(u - x, v - z)
    if (len < 0.01) continue
    const yaw = Math.atan2(u - x, v - z)
    const at = (a: number, height: number) => {
      const px = x + (u - x) * a,
        pz = z + (v - z) * a
      return new V(px, ground(px, pz) + height, pz)
    }
    const fence = ['fence', 'guard_rail', 'handrail'].includes(kind)
    if (kind === 'stream' || kind === 'river' || kind === 'ditch') {
      const atMid = at(0.5, 0)
      if (!roadsAt(atMid.x, atMid.z).some((l) => gap(l, atMid.x, atMid.z) < l.way[4] / 2))
        decal(B, shade, 0x75889b, atMid.x, atMid.z, kind === 'ditch' ? 1.5 : 3.5, len + 2, yaw, -0.013)
    } else if (kind === 'line' || kind === 'minor_line') {
      B.rod(0x272423, at(0, 9), at(1, 9), 0.022)
    } else if (fence) {
      const height = h || (kind === 'fence' ? 1.43 : 0.86)
      const n = Math.ceil(len / (lod === 2 && kind === 'fence' ? 0.195 : 2.5))
      for (let j = 0; j < n; j++)
        B.rod(0x505c5b, at(j / n, -0.09), at(j / n, height), j % 12 === 0 ? 0.049 : 0.018)
      B.rod(0x42494b, at(0, height), at(1, height), 0.052)
      B.rod(snow, at(0, height + 0.035), at(1, height + 0.035), 0.034)
      B.rod(0x42494b, at(0, 0.26), at(1, 0.26), 0.035)
    } else if (['wall', 'retaining_wall', 'city_wall', 'hedge'].includes(kind)) {
      const hedge = kind === 'hedge',
        height = h || (hedge ? 0.78 : 1.28)
      if (hedge) {
        const n = Math.ceil(len / 3.2)
        for (let j = 0; j < n; j++) {
          const p = at((j + 0.5) / n, -0.055)
          B.asset(
            city.assets,
            'SnowHedge',
            p.x,
            p.y,
            p.z,
            yaw,
            0.74,
            height / 0.84,
            len / (3.2 * n),
            0xffffff,
            0,
            tilt(p.x, p.z, yaw),
          )
          if (lod === 2 && j % 3 === 0)
            B.asset(city.assets, 'SnowBush', p.x, p.y, p.z, yaw + j, 0.85, height * 1.4, 0.74)
        }
        continue
      }
      const n = Math.ceil(len / 1.6)
      for (let j = 0; j < n; j++) {
        const p = at((j + 0.5) / n, (height - 0.2) / 2)
        B.box(0x918b82, p.x, p.y, p.z, 0.29, height + 0.2, len / n, yaw)
        B.box(snow, p.x, p.y + (height + 0.24) / 2, p.z, 0.32, 0.084, len / n, yaw)
      }
    }
  }
}
function schoolYard(B: Batch, city: WorldHost) {
  B.asset(city.assets, 'SpruceA', 0.86, ground(0.86, 319), 319, 1.76, 1.22, 1.55, 1.25)
  const mast = new V()
  for (let i = 0; i < 3; i++) {
    mast.set(0.8 + i * 2.7, 0, 324.3)
    mast.y = ground(mast.x, mast.z)
    B.rod(0x9b9b97, mast, mast.clone().add(new V(0, 5.63, 0)), 0.037)
    const flag = canvas(180, 108, (c) => {
      if (!i)
        ['#ffb81c', '#006a44', '#be3a34'].forEach((col, row) => {
          c.fillStyle = col
          c.fillRect(0, row * 36, 180, 36)
        })
      else if (i === 1) {
        c.fillStyle = '#153a84'
        c.fillRect(0, 0, 180, 108)
        c.fillStyle = '#ffd451'
        for (let j = 0; j < 12; j++) {
          const a = (j * pi) / 6
          c.fillRect(88 + 33 * Math.cos(a), 52 + 33 * Math.sin(a), 4, 4)
        }
      } else {
        c.fillStyle = '#2367a6'
        c.fillRect(0, 0, 180, 54)
        c.fillStyle = '#f9cd53'
        c.fillRect(0, 54, 180, 54)
      }
    })
    const cloth = plane(B.group, flag, mast.x - 0.53, mast.y + 4.82, mast.z + 0.1, 1.27, 0.79, 0.24)
    cloth.geometry.dispose()
    cloth.geometry = new T.PlaneGeometry(1.27, 0.79, 12, 2)
    const pos = cloth.geometry.getAttribute('position')
    for (let n = 0; n < pos.count; n++) {
      const t = 0.635 - pos.getX(n)
      pos.setXYZ(n, pos.getX(n) + 0.1 * t, pos.getY(n) - 0.37 * t * t, t * 0.108 * Math.sin(8 * t + i))
    }
    cloth.geometry.computeVertexNormals()
    cloth.material.side = T.DoubleSide
  }
  // Two runs of low wire railing leave the front path open.
  for (const [a, b] of [
    [-18, -7],
    [0.5, 15],
  ]) {
    const at = (x: number, y: number) => new V(x, ground(x, 328) + y, 328)
    for (let x = a; x < b; x += 0.19) B.rod(0x36554c, at(x, 0.06), at(x, 1.18), 0.013)
    for (let x = a; x <= b; x += 2) B.rod(0x36554c, at(x, 0), at(x, 1.26), 0.046)
    for (const h of [0.11, 1.14]) B.rod(0x36554c, at(a, h), at(b, h), 0.045)
  }
}

function build(city: WorldHost, i: number, j: number, lod: Tier): Chunk {
  const c = cells.get(cellKey(i, j)),
    B = new Batch(),
    spots: LightSpot[] = []
  B.foundation = 0
  const grid = streets(city, B, c, i, j, lod)
  if (c) {
    if (c.houses.length) {
      const blocks = buildings(c.houses, ground, pref.quality === 0 && lod === 2 ? 1 : lod, openVerge)
      B.group.add(blocks)
      spots.push(...blocks.userData.emitters)
      for (const { x, y, z, yaw } of blocks.userData.entrances) {
        decal(B, pool, 0xffcf91, x, z, 5.6, 5.6, 0, 0.071)
        decal(B, brine, 0xc0ad98, x, z, 3.8, 3.25, 0.04, 0.036)
        spots.push({
          kind: 'sconce',
          yaw,
          x,
          y,
          z,
          color: 0xffd29e,
          intensity: 14,
          distance: 7,
          priority: 0,
        })
      }
    }
    for (const h of c.houses) {
      if (lod && h.id === didlaukioId) {
        // Winter stems and pockets of snow on the narrow bed between
        // the flagstones and the cellar windows. Leave both walks open.
        for (const [x, z, width, height] of [
          [-95.3, 355.6, 0.61, 0.54],
          [-93.6, 355.14, 0.41, 0.38],
          [-82.5, 355.12, 0.38, 0.42],
          [-79.7, 355.15, 0.51, 0.58],
          [-78.4, 355.45, 0.79, 1.14],
          [-77.2, 355.74, 0.67, 0.75],
          [-74.3, 355.58, 0.73, 0.61],
          [-71.5, 355.53, 0.78, 1.16],
          [-70.1, 355.1, 0.45, 0.79],
          [-58.8, 355.06, 0.42, 0.42],
          [-56.7, 355.22, 0.51, 0.69],
          [-55.5, 355.6, 0.67, 0.8],
        ])
          B.asset(
            city.assets,
            'SnowBush',
            x,
            ground(x, z) - 0.02,
            z,
            x * 3.1,
            width,
            height,
            width * 0.84,
          )
      }
      if (lod && h.address === 'Didlaukio g. 23') {
        if (lod === 2) schoolYard(B, city)
        spots.push({
          x: -3.6,
          z: 328.35,
          y: ground(-3.6, 328.35) + 2.58,
          color: 0xffeac9,
          intensity: 13.5,
          distance: 17,
          priority: 1,
        })
      }
    }
    for (const m of c.features) feature(B, city, spots, m, lod)
    if (lod) {
      linear(B, c, lod, city)
      if (lod === 2)
        for (const l of c.legs) {
          if (bridgeRise(l.way, l.ax, l.az) || !l.way[2] || l.length < 5 || l.way[4] < 5) continue
          const s = (37 - ((l.offset + l.way[0]) % 37)) % 37
          if (s < l.length) {
            const a = legPoint(l, s, 0.38)
            B.asset(
              city.assets,
              'ManholeCover',
              a.x,
              ground(a.x, a.z) + 0.032,
              a.z,
              l.yaw,
              1,
              1,
              1,
              0xffffff,
              0,
              tilt(a.x, a.z, l.yaw),
            )
            const b = legPoint(l, s, l.way[4] / 2 - 0.31)
            B.asset(
              city.assets,
              'DrainGrate',
              b.x,
              ground(b.x, b.z) + 0.032,
              b.z,
              l.yaw,
              1,
              1,
              1,
              0xffffff,
              0,
              tilt(b.x, b.z, l.yaw),
            )
            for (let j = 0; j < 6 && s + 0.66 + j * 0.59 < l.length; j++) {
              const t = legPoint(
                l,
                s + 0.66 + j * 0.59,
                l.way[4] / 2 - 0.18 - 0.27 * Math.sin(l.offset + j * 7.7),
              )
              B.asset(
                city.assets,
                'SlushChunk',
                t.x,
                ground(t.x, t.z) + 0.029,
                t.z,
                j * 1.07,
                0.62,
                0.44,
                0.73,
              )
            }
          }
        }
      for (const [x, z, yaw, seed] of c.cars) {
        const type = carNames[(Math.abs(i * 13 + j) + (seed % (lod === 2 ? 3 : 1))) % carNames.length],
          palette = carPalettes[type]
        const far = type + 'Distant'
        const model = (pref.quality === 0 || lod === 1) && city.assets[far] ? far : type
        B.asset(
          city.assets,
          model,
          x,
          ground(x, z) - 0.014,
          z,
          yaw,
          1,
          1,
          1,
          palette[seed % palette.length],
          0,
          tilt(x, z, yaw),
        )
        if (seed % 19 === 0) parkedLights(spots, { x, z, yaw }, ground(x, z))
        decal(B, shade, 0xffffff, x, z, 3.8, 6.6, yaw, 0.038)
      }
    }
  }
  return { group: B.finish(), lod, spots, grid }
}
function free({ group }: Chunk) {
  group.removeFromParent()
  group.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    else if (o instanceof T.Sprite) o.material.dispose()
    else if (o.userData.dispose) o.userData.dispose()
    else if (o instanceof T.Mesh && o.geometry instanceof T.PlaneGeometry) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
}

export class BaltCity {
  chunks = new Map<number, Chunk>()
  root = new T.Group()
  active = false
  simplified = false
  constructor(
    public city: WorldHost,
    private onToggle?: (active: boolean) => void,
  ) {
    city.scene.add(this.root)
  }
  snow(x: number, z: number) {
    const chunk = this.chunks.get(wardKey(x, z))
    return chunk ? Math.max(snowLift(chunk.grid, x, z), bankLift(x, z)) : 0
  }
  switch(on: boolean) {
    if (on === this.active) return
    this.active = on
    this.onToggle?.(on)
    this.root.visible = on
    if (!on) {
      this.chunks.forEach(free)
      this.chunks.clear()
    }
  }
  update(p: Point, time: number, storm: number, plan = 0) {
    this.switch(true)
    const c = this.city,
      q = pref.quality as number
    if (this.simplified !== (q === 0)) {
      this.chunks.forEach(free)
      this.chunks.clear()
      this.simplified = q === 0
    }
    const radius = plan ? plan + 24 : [110, 148, 193, 248][q] * pref.range
    const sky = c.sky.userData.skyUniforms
    sky.uTime.value = time
    sky.uStorm.value = storm
    airTime.value = time
    airWind.value = storm
    const eye = ground(p.x, p.z) + 2
    const keep = new Set<number>(),
      candidates: (LightSpot & { dist: number })[] = []
    for (
      let i = Math.floor((p.x - radius) / cellSize);
      i <= Math.floor((p.x + radius) / cellSize);
      i++
    ) {
      for (
        let j = Math.floor((p.z - radius) / cellSize);
        j <= Math.floor((p.z + radius) / cellSize);
        j++
      ) {
        const dx = Math.abs((i + 0.5) * cellSize - p.x),
          dz = Math.abs((j + 0.5) * cellSize - p.z)
        const d = Math.hypot(Math.max(0, dx - cellSize / 2), Math.max(0, dz - cellSize / 2))
        if (plan ? Math.max(dx, dz) > radius + cellSize / 2 : d > radius) continue
        const k = cellKey(i, j)
        keep.add(k)
        let chunk = this.chunks.get(k)
        const near = [13, 28, 47, 70][q],
          mid = [51, 76, 108, 155][q]
        const lod = plan
          ? 0
          : d <= near + (chunk?.lod === 2 ? 7 : 0)
            ? 2
            : d <= mid + (chunk?.lod ? 9 : 0)
              ? 1
              : 0
        if (!chunk || chunk.lod !== lod) {
          if (chunk) free(chunk)
          chunk = build(c, i, j, lod)
          this.chunks.set(k, chunk)
          this.root.add(chunk.group)
        }
        for (const a of chunk.spots) {
          // A whole tower shares an XZ footprint. Prioritize the windows
          // nearest the street when fewer direct lights are available.
          const d = Math.hypot(a.x - p.x, a.z - p.z, a.room ? a.y - eye : 0)
          if (d >= (a.room ? 96 : 198)) continue
          const source = illuminate(a)
          if (source) candidates.push({ ...source, dist: d })
        }
      }
    }
    for (const [key, a] of this.chunks)
      if (!keep.has(key)) {
        free(a)
        this.chunks.delete(key)
      }
    candidates.sort((a, b) => a.dist - b.dist + (b.priority - a.priority) * 6)
    c.illumination.update(candidates)
  }
}
