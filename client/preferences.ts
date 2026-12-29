import { modelOf } from '../shared/fleet.ts'
const renderScale = [0.56, 0.75, 1, 1.22]
export const pref = {
  volume: 0.64,
  quality: 3,
  range: 1,
  weather: 1,
  baltupiai: true,
  model: modelOf('skoda'),
  scale: renderScale[3],
  dynamic: false,
  fov: 78,
  sensitivity: 0.00235,
  nav: true,
  name: '',
  assist: true,
  abs: true,
  tcs: true,
}
export function setQuality(quality: number) {
  pref.quality = quality
  pref.scale = renderScale[quality]
  if (quality === 3) pref.dynamic = false
}
export const districtMode = () => pref.baltupiai && !new URLSearchParams(location.search).has('classic')
export function save() {
  localStorage.settings = JSON.stringify(pref)
}
// Migrate existing preferences without carrying over removed controls.
try {
  const old = JSON.parse(localStorage.settings || '{}')
  for (const key of Object.keys(pref) as (keyof typeof pref)[]) {
    const value = old[key]
    if (typeof value === typeof pref[key]) Object.assign(pref, { [key]: value })
  }
  pref.model = modelOf(pref.model)
  pref.name = pref.name.slice(0, 18)
  if (!(pref.quality in renderScale)) setQuality(3)
  if (localStorage.settings) save()
} catch {
  /* Leave defaults intact if storage was damaged. */
}
export const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
