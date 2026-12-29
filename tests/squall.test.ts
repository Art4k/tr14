import { test } from 'node:test'
import assert from 'node:assert/strict'
import { squall } from '../client/squall.ts'

test('night shift starts snowy and the server gust builds to a whiteout', () => {
  const quiet = squall(0, 1)
  const gust = squall(1, 1)
  assert(quiet.flakes > 1 && quiet.snow > 0.5)
  assert(gust.density > quiet.density * 2)
  assert(quiet.mist > 0 && gust.mist > quiet.mist && gust.mist < 1)
  assert(gust.wind > quiet.wind && gust.flakes > quiet.flakes)
  assert.equal(gust.snow, 1)
  assert.deepEqual(squall(2, 4), squall(1, 1.5))
})

test('snowfall slider controls precipitation and visibility', () => {
  const off = squall(1, 0)
  assert.equal(off.flakes, 0)
  assert.equal(off.snow, 0)
  assert.equal(off.density, 0)
  assert.equal(off.mist, 0)
  assert(squall(0.4, 1.5).flakes > squall(0.4, 1).flakes)
})
