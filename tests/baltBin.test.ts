import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { encodeSurvey, decodeSurvey } from '../shared/baltBin.ts'
import type { Survey, Terrain } from '../shared/baltGeo.ts'

test('binary Baltupiai survey round-trips losslessly', () => {
  const map = JSON.parse(readFileSync('public/baltupiai/map.json', 'utf8')) as Survey
  const dem = JSON.parse(readFileSync('public/baltupiai/height.json', 'utf8')) as Terrain
  const packed = encodeSurvey(map, dem)
  const buf = new Uint8Array(packed).buffer
  const decoded = decodeSurvey(buf)

  assert.deepStrictEqual(decoded.map, map)
  assert.equal(decoded.dem.x, dem.x)
  assert.equal(decoded.dem.z, dem.z)
  assert.equal(decoded.dem.w, dem.w)
  assert.equal(decoded.dem.h, dem.h)
  assert.equal(decoded.dem.step, dem.step)
  assert.equal(decoded.dem.cm.length, dem.cm.length)
  assert.ok(decoded.dem.cm instanceof Uint16Array)
  for (let i = 0; i < dem.cm.length; i++) {
    assert.equal(decoded.dem.cm[i], dem.cm[i])
  }
})
