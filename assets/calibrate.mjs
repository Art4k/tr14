import { Vector3, PerspectiveCamera } from 'three'
// Model-space marks and manual pixel picks from Skoda_14Tr_Side.jpg2.jpg.
// Minimise squared reprojection residuals by damped Gauss-Newton iterations.
const landmarks = [
  [1.084, 2.946, -5.492, 94, 294],
  [-1.084, 2.946, -5.492, 490, 286],
  [1.084, 1.53, -5.578, 70, 539],
  [-1.084, 1.53, -5.578, 477, 546],
  [-1.23, 0.52, -3, 699, 720],
  [-1.23, 0.52, 2.42, 1055, 678],
  [-1.25, 3.126, 5.282, 1204, 366],
  [-1.25, 0.29, 5.282, 1205, 705],
  [1.097, 0.298, -5.67, 54, 746],
  [-1.097, 0.298, -5.67, 465, 761],
  [0, 3.08, -5.595, 280, 262],
  [0, 0.818, -5.629, 250, 655],
  [-1.25, 3.119, -5.3, 525, 251],
  [-1.25, 0.29, -5.3, 520, 779],
  [-1.25, 1.759, -3.78, 656, 505],
  [-1.25, 1.779, 4.52, 1167, 520],
  [-1.25, 0.865, -2.36, 775, 664],
  [-1.25, 0.865, 3.04, 1088, 642],
]
function residual([x, y, z, ty, tz, f]) {
  const camera = new PerspectiveCamera(f, 1254 / 836, 0.02, 250)
  camera.position.set(x, y, z)
  camera.lookAt(0, ty, tz)
  camera.updateMatrixWorld()
  return landmarks.flatMap(([a, b, c, u, v]) => {
    const p = new Vector3(a, b, c).project(camera)
    return [627 * (1 + p.x) - u, 418 * (1 - p.y) - v]
  })
}
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
let param = [-8.77, 1.176, -22.65, 2.16, -1.23, 12.19]
for (let step = 0; step < 24; step++) {
  const err = residual(param)
  if (step === 0 || step === 23) console.log(param, Math.sqrt(dot(err, err) / landmarks.length))
  const cols = param.map((v, i) => {
    const copy = param.slice()
    copy[i] += 0.00001
    return residual(copy).map((w, j) => (w - err[j]) / 0.00001)
  })
  const M = cols.map((c, i) => [...cols.map((q, j) => dot(c, q) + (i === j ? 0.01 : 0)), -dot(c, err)])
  for (const [i, row] of M.entries()) {
    const scale = row[i]
    for (let j = 0; j < row.length; j++) row[j] /= scale
    for (const [k, r] of M.entries())
      if (k !== i) {
        const ratio = r[i]
        for (let j = 0; j < r.length; j++) r[j] -= row[j] * ratio
      }
  }
  param = param.map((v, i) => v + 0.72 * M[i].at(-1))
}
