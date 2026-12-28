import { test } from 'node:test'
import assert from 'node:assert/strict'
import { squall } from '../client/squall.ts'
import { screenPrint, slot } from '../client/edition.ts'

test('night shift starts snowy and the server gust builds to a whiteout', () => {
  const quiet = squall(0, 1, false)
  const gust = squall(1, 1, false)
  assert(quiet.flakes > 1 && quiet.snow > 0.5)
  assert(gust.density > quiet.density * 2)
  assert(quiet.mist > 0 && gust.mist > quiet.mist && gust.mist < 1)
  assert(gust.wind > quiet.wind && gust.flakes > quiet.flakes)
  assert.equal(gust.snow, 1)
  assert.deepEqual(squall(2, 4, false), squall(1, 1.5, false))
})

test('snowfall slider clears both looks and the print sky leaves room for silhouettes', () => {
  for (const print of [true, false]) {
    const off = squall(1, 0, print)
    assert.equal(off.flakes, 0)
    assert.equal(off.snow, 0)
    assert.equal(off.density, 0)
    assert.equal(off.mist, 0)
    assert(squall(0.4, 1.5, print).flakes > squall(0.4, 1, print).flakes)
  }
  assert.equal(squall(1, 1, true).mist, 0)
  assert(squall(1, 1, true).flakes < squall(0, 1, false).flakes)
})

test('the print playtest keeps its own resume and career without renaming existing slots', () => {
  for (const k of ['rejoin', 'lastRoom', 'career'] as const) {
    assert.equal(slot(k), k)
    screenPrint.value = true
    try {
      assert.equal(slot(k), 'print.' + k)
    } finally {
      screenPrint.value = false
    }
  }
})
