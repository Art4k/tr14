import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Link } from '../client/net.ts'
import { fresh, newPlayer } from '../shared/game.ts'
import { idle } from '../shared/vehicle.ts'

test('a slow first cab frame gives queued snapshots a turn before disconnecting', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const link = new Link()
  let closes = 0
  const ws = { readyState: 1, close: () => closes++ }
  // Start at the end of a render stall with the input pump running ahead
  // of the browser's pending WebSocket message handlers.
  Object.assign(link, { current: fresh(), to: newPlayer('driver', 'Rūta', 0), lastState: 0, ws })
  link.pump(10057, idle)
  link.pump(10115, idle)
  assert.equal(closes, 0)
  Object.assign(link, { lastState: 10142 })
  t.mock.timers.tick(1000)
  assert.equal(closes, 0)

  // A genuinely silent socket still closes, exactly once.
  link.pump(20500, idle)
  link.pump(20520, idle)
  t.mock.timers.tick(1000)
  assert.equal(closes, 1)
})
