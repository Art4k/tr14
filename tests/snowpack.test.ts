import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advanceChassis } from '../shared/busDynamics.ts'
import { BUS_PHYSICS_CONFIG as C } from '../shared/busPhysicsConfig.ts'
import { idle, newBus, vehicleStep } from '../shared/vehicle.ts'
import { noUpgrades } from '../shared/career.ts'
import { readTelemetry } from '../client/telemetry.ts'
import {
  pressSnow,
  readSnow,
  refillSnow,
  relief,
  sampleSnow,
  snowKey,
  snowNode,
  snowPacket,
  snowpack,
} from '../shared/snowpack.ts'

const up = noUpgrades()
const ready = (tcs = true) =>
  Object.assign(newBus(), {
    driver: 'p',
    power: true,
    poles: [true, true],
    doors: false,
    open: 0,
    branch: 0,
    assist: false,
    tcs,
  })
const h = { ...idle(), forward: 1 }
const flat = (depth: number) => () => ({
  height: 0,
  surface: 'snow' as const,
  deep: depth > 0.12,
  depth,
})

test('snow pressure cuts bounded channels and displaces some volume into both banks', () => {
  const sink = (load: number, slip: number) => {
    const bed = snowpack()
    for (let n = 0; n < 100; n++) pressSnow(bed, 0, 0, false, 0, false, load, 0.24, slip)
    const heights = [...bed.cells.values()].map(relief)
    assert(heights.some((x) => x < 0) && heights.some((x) => x > 0))
    assert(Math.min(...heights) >= -0.24 && Math.max(...heights) <= C.snow.bankLimit)
    assert(heights.reduce((s, n) => s + n, 0) < 0)
    for (const x of [-0.32, 0.32]) assert(sampleSnow(bed, x, 0, false).height > 0)
    return sampleSnow(bed, 0, 0, false)
  }
  const light = sink(12000, 0),
    heavy = sink(37000, 0),
    spin = sink(37000, 5)
  assert(heavy.height < light.height && spin.height < heavy.height)
  assert(heavy.wet === 0 && spin.wet > 0.8)
  const hard = snowpack()
  pressSnow(hard, 0, 0, false, 0, false, 0, 0.24, 8)
  pressSnow(hard, 0, 0, false, 0, false, 33000, 0, 8)
  assert.equal(hard.cells.size, 0)
})

test('deep snow slows launch, following a rut helps, spinning in it produces slurry', () => {
  function passes(depth: number, tcs: boolean) {
    const ground = flat(depth),
      bed = snowpack()
    return [0, 1].map(() => {
      const b = ready(tcs)
      for (let n = 0; n < 480; n++) advanceChassis(b, h, true, 0, up, undefined, ground, bed)
      const w = readTelemetry(b).wheels
      assert(w.every((x) => Number.isFinite(x.snowDrag) && x.sinkage >= 0 && x.sinkage <= x.snowDepth))
      return { distance: -b.z, front: w[0], rear: w[2] }
    })
  }
  const [shallow] = passes(0.025, true),
    [first, again] = passes(0.245, true),
    [spin, slush] = passes(0.245, false)
  assert(first.distance < shallow.distance * 0.65 && again.distance > first.distance * 1.25)
  assert(first.rear.sinkage > first.front.sinkage && first.rear.snowDrag > 0)
  assert(slush.distance < spin.distance && slush.rear.slurry > again.rear.slurry)
  assert(slush.rear.mu < again.rear.mu)
})

test('one soft shoulder makes the sprung body lean while the other side stays supported', () => {
  const b = ready(),
    bed = snowpack()
  const probe = (x: number) => flat(x > 0 ? 0.245 : 0)()
  for (let n = 0; n < 360; n++)
    advanceChassis(b, { ...idle(), brake: true }, true, 0, up, undefined, probe, bed)
  assert(b.dynamics.roll < -0.025)
  assert(b.dynamics.wheels[1].sink > 0.07 && b.dynamics.wheels[0].sink === 0)
  assert(Math.abs(b.dynamics.rollRate) < 0.001 && Math.abs(b.dynamics.heaveRate) < 0.001)
  assert.deepEqual([b.x, b.z, b.v, b.yaw], [0, 0, 0, 0])
})

test('prediction and overpass decks isolate changes, incremental packets rebuild the saved bed', () => {
  const bed = snowpack()
  const key = snowKey(-8142, 1000, true)
  assert.deepEqual(snowNode(key), { i: -8142, j: 1000, upper: true })
  pressSnow(bed, 1, -1, true, 1, true, 32000, 0.15, 3)
  const top = sampleSnow(bed, 1, -1, true)
  assert(top.height < 0 && sampleSnow(bed, 1, -1, false).height === 0)
  const copy = readSnow(snowpack(), snowPacket(bed))
  bed.dirty.clear()
  const predicted = snowpack(bed.cells)
  pressSnow(predicted, 1, -1, true, 1, true, 34000, 0.15, 8)
  assert.deepEqual(sampleSnow(bed, 1, -1, true), top)
  assert(sampleSnow(predicted, 1, -1, true).height < top.height)
  assert.equal(bed.dirty.size, 0)
  pressSnow(bed, 1, -1, true, 1, true, 34000, 0.15, 8)
  readSnow(copy, snowPacket(bed))
  const restored = readSnow(snowpack(), JSON.parse(JSON.stringify(snowPacket(bed, true))), false)
  assert.deepEqual(copy.cells, restored.cells)
  assert.equal(restored.dirty.size, 0)
})

test('heavy squalls gradually refill old wheel ruts while light snow leaves them intact', () => {
  const make = () => {
    const bed = snowpack()
    for (let n = 0; n < 90; n++) pressSnow(bed, 0, 0, false, 0, false, 34000, 0.24, 4)
    return bed
  }
  const light = make()
  const before = sampleSnow(light, 0, 0, false)
  for (let n = 0; n < 300; n++) refillSnow(light, 0.2, C.step)
  assert.deepEqual(sampleSnow(light, 0, 0, false), before)

  const squall = make()
  for (let n = 0; n < 600; n++) refillSnow(squall, 0.9, C.step)
  const after = sampleSnow(squall, 0, 0, false)
  assert(after.height > before.height && after.height <= 0)
  assert(after.wet < before.wet)
})

test('snow and wheel motion are identical at 30, 60 and 144 Hz', () => {
  const replay = (hz: number) => {
    const b = ready(),
      bed = snowpack()
    for (let i = 0; i < hz * 9; i++) vehicleStep(b, h, [true, true], 1 / hz, 0.2, up, bed)
    assert(bed.cells.size > 500)
    return { travel: b.travel, wheels: b.dynamics.wheels, cells: bed.cells }
  }
  const reference = replay(60)
  assert.deepEqual(replay(30), reference)
  assert.deepEqual(replay(144), reference)
})

test('long tracks stay bounded and evictions reach existing clients', () => {
  const bed = snowpack(),
    peer = snowpack()
  for (let section = 0; section < 6; section++) {
    for (let i = 0; i < 1000; i++)
      pressSnow(bed, 1, -section * 250 - i * 0.25, false, 0, true, 32000, 0.18, 1.4)
    readSnow(peer, snowPacket(bed))
    bed.dirty.clear()
    assert(bed.cells.size <= C.snow.maxCells)
  }
  assert.equal(bed.cells.size, C.snow.maxCells)
  assert.equal(sampleSnow(bed, 1, 0, false).height, 0)
  assert(sampleSnow(bed, 1, -1499.75, false).height < 0)
  assert.deepEqual(peer.cells, bed.cells)
})
