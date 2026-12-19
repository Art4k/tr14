import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../client/audio.ts'
import { fresh } from '../shared/game.ts'
test('the departure clip plays once per shift and never for a late joiner', () => {
  const sound = new Sound(),
    g = fresh()
  const at = (time: number, travel: number) => {
    g.time = time
    g.bus.travel = travel
    return sound.departs(g)
  }
  assert.deepEqual(
    [at(1, 0), at(2, 0.1), at(3, 5), at(4, 0), at(5, 9)],
    [false, true, false, false, false],
  )
  // Restart, then back away first.
  assert.deepEqual([at(0.1, 0), at(1, -0.1), at(2, -1)], [false, true, false])
  const late = new Sound()
  g.time = 60
  g.bus.travel = 300
  assert(!late.departs(g))
  g.bus.travel = 301
  assert(!late.departs(g))
})
