import { uniform } from 'three/tsl'
// Home-screen selection is local to this tab. The URL also works as a direct
// launch link. Never pass an art direction or a storage key to the simulation.
export const screenPrint = uniform(false)

export function selectEdition(print: boolean) {
  screenPrint.value = print
  document.body.classList.toggle('screen-print', print)
  const url = new URL(location.href)
  if (print) url.searchParams.set('style', 'print')
  else url.searchParams.delete('style')
  history.replaceState(history.state, '', url)
}

// Keep the original three names for existing players. The playtest gets its
// own resume token and depot career, while sharing accessibility preferences.
export const slot = (name: 'rejoin' | 'lastRoom' | 'career' | 'crewActive') =>
  screenPrint.value ? 'print.' + name : name

export const savedRoom = () => sessionStorage[slot('rejoin')] || localStorage[slot('lastRoom')]
