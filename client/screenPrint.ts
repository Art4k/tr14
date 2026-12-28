import * as N from 'three/tsl'
import type { Node, TextureNode } from 'three/webgpu'

// Display-referred inks. Sample before filmic tone mapping to keep yellow
// windows, signal reds and the enamel on the vehicles on separate plates.
export function printShader(texture: TextureNode) {
  const navy = N.vec3(0.022, 0.126, 0.168),
    teal = N.vec3(0.21, 0.435, 0.44),
    paper = N.vec3(1, 0.891, 0.684)
  const gold = N.vec3(1, 0.7, 0.035),
    red = N.vec3(0.827, 0.239, 0.102)
  const tone = (c: Node<'vec3'>) =>
    c
      .dot(N.vec3(0.23, 0.66, 0.11))
      .saturate()
      .sqrt()
  function grain(p: Node<'vec2'>) {
    const h = p.xyx.mul(N.vec3(0.1031, 0.11369, 0.13787)).fract()
    const f = h.add(h.dot(h.yzx.add(19.19)))
    return f.x.add(f.y).mul(f.z).fract()
  }
  const px = N.screenCoordinate.xy
  const sample = (x: number, y: number) =>
    texture.sample(N.screenUV.add(N.vec2(x, y).div(N.screenSize))).rgb
  const c = texture.rgb,
    n = sample(0, 1),
    s = sample(0, -1),
    e = sample(1, 0),
    w = sample(-1, 0)
  const l = tone(c),
    hi = tone(n).max(tone(s)).max(tone(e)).max(tone(w))
  const edge = N.smoothstep(0.087, 0.22, hi.sub(l))
  const avg = c.mul(0.5).add(n.add(s).add(e).add(w).mul(0.125))
  const v = N.mix(tone(avg), l, edge),
    fibre = grain(px)
  const cell = N.vec2(px.x.add(px.y), px.x.sub(px.y)).div(6).fract().sub(0.5)
  const screen = v.add(cell.length().negate().add(0.4).mul(0.102)).add(fibre.sub(0.5).mul(0.014))
  const base = N.mix(navy, teal, N.smoothstep(0.142, 0.164, screen))
  const plate = N.mix(base, paper, N.smoothstep(0.285, 0.309, screen))
  const vermilion = N.smoothstep(0.014, 0.047, c.r.sub(c.g.mul(1.94)))
  const amber = N.smoothstep(0.017, 0.068, c.r.sub(c.b.mul(1.62))).mul(N.smoothstep(0.086, 0.157, c.g))
  const warm = N.mix(N.mix(plate, red, vermilion), gold, amber.mul(N.smoothstep(0.82, 1, v).oneMinus()))
  const green = c.g.greaterThan(c.r.mul(1.55).max(c.b.mul(1.35)).max(0.17))
  const ink = N.mix(green.select(N.vec3(0.35, 0.76, 0.58), warm), navy, edge.mul(0.94))
  const color = N.mix(ink, paper, N.step(0.996, fibre).mul(0.34))
  return N.vec4(
    color.add(fibre.sub(0.5).mul(0.071)).add(grain(px.mul(0.53).floor()).sub(0.5).mul(0.038)),
    1,
  )
}
