import { decodeSurvey } from '../shared/baltBin.ts'

// Decode the Baltupiai survey off the main thread and transfer the typed DEM buffer back.
self.onmessage = async (event: MessageEvent<{ baseUrl?: string }>) => {
  try {
    const base = event.data?.baseUrl || self.location.origin
    const bin = await fetch(new URL('/baltupiai/survey.bin', base))
    if (bin.ok) {
      const result = decodeSurvey(await bin.arrayBuffer())
      const transfer: Transferable[] = ArrayBuffer.isView(result.dem.cm)
        ? [result.dem.cm.buffer]
        : []
      self.postMessage({ ok: true, ...result }, { transfer })
      return
    }
    const [map, dem] = await Promise.all(
      ['map', 'height'].map(async (name) => {
        const r = await fetch(new URL('/baltupiai/' + name + '.json', base))
        if (!r.ok) throw Error('Baltupiai ' + name + ' ' + r.status)
        return r.json()
      }),
    )
    self.postMessage({ ok: true, map, dem })
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
