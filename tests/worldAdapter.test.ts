import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  attitude,
  baltupiaiWorld,
  classicWorld,
  defaultVehicleUpgrades,
  guidance,
  idle,
  live,
  newBus,
  useDistrict,
  vehicleStep,
  wired,
  type WorldAdapter,
} from '../shared/sim/index.ts'
import { baltupiaiRoadHit, classicRoadHit, roadHit } from '../shared/winterRoad.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const loadSurvey = (name: string) =>
  JSON.parse(readFileSync(path.join(root, 'public/baltupiai', name + '.json'), 'utf8'))

test('classicWorld and baltupiaiWorld match legacy roadHit and vehicleStep', () => {
  const map = loadSurvey('map')
  const dem = loadSurvey('height')
  useDistrict(map, dem)

  // Classic roadHit parity
  for (const pt of [
    { x: 0, z: 0 },
    { x: 1.5, z: -45 },
    { x: 3.4, z: -120 },
    { x: -1.8, z: -300 },
  ]) {
    assert.deepEqual(classicWorld.roadHit(pt, 0, 0), classicRoadHit(pt, 0))
    assert.deepEqual(classicWorld.roadHit(pt, 0, 0), roadHit(pt, false, 0, 0))
  }

  // Baltupiai roadHit parity
  for (const pt of [
    { x: 0, z: 0 },
    { x: -345, z: 277 },
    { x: -120, z: 180 },
  ]) {
    assert.deepEqual(baltupiaiWorld.roadHit(pt, 0, 0), baltupiaiRoadHit(pt, 0))
    assert.deepEqual(baltupiaiWorld.roadHit(pt, 0, 0), roadHit(pt, true, 0, 0))
  }

  // Multi-step classic vehicleStep parity (implicit vs explicit classicWorld)
  const makeBus = () => {
    const b = newBus('skoda')
    b.driver = 'drv'
    b.power = true
    b.poles = [true, true]
    b.doors = false
    b.open = 0
    b.branch = 0
    return b
  }
  const a = makeBus()
  const b = makeBus()
  const input = { ...idle(), forward: 0.7 }
  for (let i = 0; i < 60; i++) {
    vehicleStep(a, input, [true, true], 1 / 30, 0.25, defaultVehicleUpgrades())
    vehicleStep(b, input, [true, true], 1 / 30, 0.25, defaultVehicleUpgrades(), undefined, classicWorld)
  }
  assert.deepEqual(a, b)
  assert.equal(wired(a, classicWorld), true)
  assert.equal(wired(a, baltupiaiWorld), false)
  assert.equal(live(a, [true, true], classicWorld), true)
  assert.equal(live(a, [false, false], baltupiaiWorld), true)
})

test('custom injected WorldAdapter drives vehicleStep, attitude and guidance without map globals', () => {
  const slope = 0.05
  const wallZ = -12
  const runwayWorld: WorldAdapter = {
    id: 'test-runway',
    district: false,
    manualOverridesAssist: true,
    groundHeight: (_x, z) => -z * slope,
    roadHit: (p) => ({ height: -p.z * slope, surface: 'cleared', deep: false, depth: 0 }),
    restAttitude: (bus) => ({
      pitch: Math.atan(slope * Math.cos(bus.yaw)),
      roll: Math.atan(slope * Math.sin(bus.yaw)),
      base: -bus.z * slope,
    }),
    isWired: () => false,
    gridLive: () => true,
    courseAt: (s) => ({ x: 0, z: -s, yaw: 0 }),
    routeS: (bus) => -bus.z,
    progressS: (bus) => -bus.z,
    resolveMove: (bus) => (bus.z < wallZ ? { ok: false } : { ok: true, s: -bus.z }),
  }

  const bus = newBus('ikarus')
  bus.driver = 'drv'
  bus.power = true
  bus.doors = false
  bus.open = 0
  bus.branch = 0
  bus.assist = true
  bus.x = 1.2

  // Rest attitude uses injected adapter slope
  const att = attitude(bus, runwayWorld)
  assert.ok(Math.abs(att.pitch - Math.atan(slope)) < 1e-6)
  assert.ok(Math.abs(att.base) < 1e-9)

  // Guidance pulls back toward x = 0 and respects manualOverridesAssist
  const gAuto = guidance(bus, 0, runwayWorld)
  assert.ok(gAuto && gAuto.steer < 0, 'expected steering correction toward runway centreline')
  assert.equal(guidance(bus, 0.5, runwayWorld), undefined)

  // Drive toward wallZ; verify vehicle advances and stops at the custom boundary
  const input = { ...idle(), forward: 1 }
  for (let i = 0; i < 300; i++) {
    vehicleStep(bus, input, [false, false], 1 / 30, 0, defaultVehicleUpgrades(), undefined, runwayWorld)
  }
  assert.ok(bus.z <= -10 && bus.z >= wallZ, `expected bus stopped near wallZ=${wallZ}, got z=${bus.z}`)
  assert.equal(bus.v, 0)
})

test('shared/sim/index.ts has zero transitive imports from gameplay modules', () => {
  const forbidden = new Set(['game.ts', 'career.ts', 'expedition.ts', 'tickets.ts', 'payload.ts'])
  const importRe = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g
  const visited = new Set<string>()
  const queue = [path.join(root, 'shared/sim/index.ts')]

  while (queue.length) {
    const file = queue.pop()!
    if (visited.has(file)) continue
    visited.add(file)
    const src = readFileSync(file, 'utf8')
    let match: RegExpExecArray | null
    importRe.lastIndex = 0
    while ((match = importRe.exec(src))) {
      const target = path.resolve(path.dirname(file), match[1])
      const base = path.basename(target)
      assert.ok(
        !forbidden.has(base),
        `shared/sim dependency violation: ${path.relative(root, file)} imports ${base}`,
      )
      if (!visited.has(target)) queue.push(target)
    }
  }
  assert.ok(visited.size >= 14, `expected at least 14 sim files scanned, got ${visited.size}`)
})
