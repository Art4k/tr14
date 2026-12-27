import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { action, fresh, newPlayer } from '../shared/game.ts'
import { nearestPunch, patterns, punchDuration, tickets } from '../shared/tickets.ts'
import { fleet } from '../shared/fleet.ts'
import { newBus } from '../shared/vehicle.ts'

test('all twenty slips, including the two HJL serials, are independent', () => {
  assert.equal(tickets.length, 20)
  assert.equal(new Set(tickets.map((t) => t.serial)).size, 20)
  assert.equal(tickets.filter((t) => t.wide).length, 5)
  assert.deepEqual(
    tickets.filter((t) => t.series === 'HJL').map((t) => t.serial),
    ['710388', '710387'],
  )
  assert.equal(new Set(patterns.map((p) => p.join())).size, 3)
})

for (const model of ['skoda', 'ikarus'] as const) {
  test(model + ' has a reachable punch at every entry, with persistent single-use holes', () => {
    const g = fresh()
    g.bus = newBus(model)
    g.picked = true
    g.phase = 'play'
    const p = (g.players.a = newPlayer('a', 'Kęstas', 0))
    const inventory = p.inv.slice()
    const cash = g.career.cash
    for (const [index, z] of fleet[model].doors.entries()) {
      Object.assign(p, { inside: false, x: 2.34, z })
      action(g, p, 'interact')
      assert(p.inside)
      assert.equal(nearestPunch(g, p), index)
      for (let i = index; i < tickets.length; i += 3) {
        action(g, p, 'punch', i)
        assert.equal(+p.marks[i], index + 1)
        const stamp = p.stamped
        g.time += punchDuration + 0.1
        action(g, p, 'punch', i)
        assert.equal(p.stamped, stamp)
      }
    }
    assert.equal(p.marks, '12312312312312312312')
    assert.deepEqual(p.inv, inventory)
    assert.equal(g.career.cash, cash)
    assert.equal(g.fares, 0)
    assert.equal(JSON.parse(JSON.stringify(g)).players.a.marks, p.marks)
  })
}

test('the server verifies range, player state, index and exclusive use of each lever', () => {
  const g = fresh()
  const p = (g.players.p = newPlayer('p', 'Vilma', 0))
  const q = (g.players.q = newPlayer('q', 'Saulius', 1))
  const freshMarks = p.marks
  Object.assign(p, { inside: true, x: 0, z: -3.56 })
  action(g, p, 'punch', 1)
  assert.equal(p.marks, freshMarks)
  g.phase = 'play'
  for (const field of [
    { inside: false },
    { seat: 0 },
    { down: 4 },
    { online: false },
    { puzzle: 'grid' },
    { z: -2 },
  ]) {
    const original = { ...p }
    Object.assign(p, field)
    action(g, p, 'punch', 0)
    assert.equal(p.marks, freshMarks)
    Object.assign(p, original)
  }
  g.bus.driver = p.id
  action(g, p, 'punch', 0)
  g.bus.driver = ''
  for (const i of [NaN, -1, 0.1, 20, 99]) action(g, p, 'punch', i)
  assert.equal(p.marks, freshMarks)
  Object.assign(q, { inside: true, x: 0, z: p.z })
  action(g, p, 'punch', 1)
  action(g, q, 'punch', 0)
  action(g, p, 'punch', 0)
  assert.equal(p.marks, '01' + '0'.repeat(18))
  assert.equal(q.marks, freshMarks)
  q.z = 0.4
  action(g, q, 'punch', 1)
  assert.equal(q.marks[1], '2')
  g.time += 2
  q.z = -3.56
  action(g, q, 'punch', 0)
  assert.equal(q.marks[0], '1')
})

test('winter crew have four distinct bodies, articulated limbs and two detailed glove poses', async () => {
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read('public/crew.glb')
  const parts = new Map(
    doc
      .getRoot()
      .listNodes()
      .map((node) => [node.getName(), node.getMesh()!.listPrimitives()[0]]),
  )
  for (const name of [
    'Coat0',
    'Coat1',
    'Coat2',
    'Coat3',
    'Sleeve',
    'Cuff',
    'Thigh',
    'Boot',
    'Grip',
    'Palm',
  ]) {
    const p = parts.get(name)!
    assert(p.getAttribute('COLOR_0'))
    assert(p.getAttribute('NORMAL'))
    assert(p.getIndices()!.getCount() > 750)
  }
  const shapes = [0, 1, 2, 3].map((n) => parts.get('Coat' + n)!.getAttribute('POSITION')!)
  assert.equal(new Set(shapes).size, 4)
  for (const pos of shapes) {
    const height = pos.getMax([])[1]
    assert(height > 1.72 && height < 1.96)
  }
})
