// The server's storm controls survival and traction. Visual snow starts heavy
// even in the lull between events. Zero on the slider still clears the air.
export function squall(storm: number, weather: number, print: boolean) {
  const gust = Math.max(0, Math.min(1, storm))
  const rate = Math.max(0, Math.min(1.5, weather))
  const snow = Math.min(1, rate * (0.62 + 0.38 * gust))
  return {
    snow,
    wind: print ? 0.07 + 0.3 * gust : 0.48 + 0.52 * gust,
    // Extinction and the light scattered by low blowing snow are separate.
    // A window can still be visible above a road covered in spindrift.
    density: print ? 0.005 * snow : snow * (0.003 + 0.0065 * gust),
    mist: print ? 0 : snow * (0.16 + 0.63 * gust * gust),
    flakes: rate * (print ? 0.25 : 1.25) * (1 + 0.25 * gust),
  }
}
