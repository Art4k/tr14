import * as T from 'three'
import { canvas, rng } from './art.ts'

// Seamless noise across 16 m road tiles. The same compacted snow mask
// controls the albedo, roughness and the visibility of the reflected scene.
export function noise(w: number, h: number, random: () => number) {
  const field = new Float32Array(w * h)
  for (const [nx, ny, weight] of [
    [16, 12, 0.43],
    [47, 30, 0.28],
    [114, 144, 0.18],
    [300, 312, 0.11],
  ]) {
    const sample = Float32Array.from({ length: nx * ny }, random)
    for (let y = 0; y < h; y++) {
      const v = (y / h) * ny,
        a = Math.floor(v),
        b = (a + 1) % ny
      for (let x = 0; x < w; x++) {
        const u = (x / w) * nx,
          i = Math.floor(u),
          j = (i + 1) % nx
        const top = sample[a * nx + i] * (1 - u + i) + sample[a * nx + j] * (u - i)
        const bottom = sample[b * nx + i] * (1 - u + i) + sample[b * nx + j] * (u - i)
        field[y * w + x] += weight * (top * (1 - v + a) + bottom * (v - a))
      }
    }
  }
  return field
}
export function road() {
  const w = 768,
    h = 1024,
    r = rng(423)
  const field = noise(w, h, r)
  const surface = new Uint8ClampedArray(w * h * 4)
  const map = canvas(w, h, (g) => {
    const img = g.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const drift = 4 * Math.sin((y * Math.PI) / 512) + 2 * Math.sin((y * Math.PI) / 128)
      for (let x = 0; x < w; x++) {
        const i = w * y + x,
          patch = field[i] - 0.5,
          grain = r() - 0.5
        const lane = Math.abs(x - 384 + drift)
        const tire = Math.abs(lane - 116)
        const track = Math.exp(-((tire - 62) ** 2) / 326)
        const edge = Math.pow(lane / 384, 5)
        const crust = T.MathUtils.smoothstep(
          patch * 1.52 + edge + 0.15 - track * 0.28 + grain * 0.29,
          0.16,
          0.68,
        )
        const stripe = y % 512 < 231 && Math.abs(x - 383) < 4 && grain + patch > -0.19
        const v =
          63 + crust * 108 + patch * 58 + edge * 27 + grain * 43 - 18 * track + (stripe ? 84 : 0)
        img.data[i * 4] = v - 4
        img.data[i * 4 + 1] = v
        img.data[i * 4 + 2] = v + 6
        img.data[i * 4 + 3] = 255
        const grainScale = 31 + crust * 50
        surface.set(
          [
            128 + grainScale * grain,
            128 + (r() - 0.5) * grainScale * 1.46,
            249,
            255 * (0.24 + 0.52 * crust + 0.17 * edge + 0.09 * grain + 0.18 * patch),
          ],
          i * 4,
        )
      }
    }
    g.putImageData(img, 0, 0)
    for (let j = 0; j < 3900; j++) {
      const x = r() * w,
        y = r() * h
      g.fillStyle = r() < 0.5 ? '#15192032' : '#cbd2d91c'
      g.fillRect(x, y, r() * 2, 3 + r() * 83)
    }
  })
  const normalMap = new T.DataTexture(new Uint8Array(surface.buffer), w, h)
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.anisotropy = 4
    texture.generateMipmaps = true
    texture.magFilter = T.LinearFilter
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.needsUpdate = true
  }
  normalMap.flipY = true
  const mat = new T.MeshStandardMaterial({ map, normalMap, roughness: 0.4 })
  const target = new T.WebGLRenderTarget(640, 360)
  const mirror = new T.PerspectiveCamera()
  const projection = { value: new T.Matrix4() },
    enabled = { value: false }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.streetReflection = { value: target.texture }
    shader.uniforms.reflectStreet = enabled
    shader.uniforms.streetProject = projection
    shader.vertexShader =
      'uniform mat4 streetProject; varying vec4 streetUv;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
     #include <project_vertex>
     streetUv = streetProject * vec4(position,1.);
   `,
      )
    shader.fragmentShader =
      'uniform sampler2D streetReflection; uniform bool reflectStreet; varying vec4 streetUv;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      vec4 asphalt = texture2D(normalMap,vNormalMapUv);
      float roughnessFactor = asphalt.a;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if (reflectStreet) {
        vec2 screen = .5+.5*streetUv.xy/streetUv.w;
        vec2 shake = (asphalt.xy-.5)*vec2(.14,.66);
        float glancing = 1.-max(0.,dot(normal,normalize(vViewPosition)));
        float wet = (1.-smoothstep(.26,.65,asphalt.a)) * (.11+.57*glancing*glancing);
        vec3 reflection = texture2D(streetReflection,screen+shake).rgb;
        outgoingLight = mix(outgoingLight, reflection, wet);
      }
      #include <opaque_fragment>
    `,
        )
  }
  // Reproject the last view between updates. The slow menu orbit needs only
  // a few refreshes per second. No second scene draw on the driving presets.
  let last = -1
  function reflect(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    ground: T.Mesh,
    time: number,
  ) {
    enabled.value = time >= 0
    if (!enabled.value || (time >= last && time - last < 0.33 && mirror.aspect === camera.aspect))
      return
    last = time
    mirror.copy(camera)
    mirror.position.y = 0.018 - camera.position.y
    const dir = camera.getWorldDirection(new T.Vector3())
    dir.y *= -1
    mirror.lookAt(dir.add(mirror.position))
    mirror.updateMatrixWorld()
    projection.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    mat.visible = ground.visible = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    mat.visible = ground.visible = true
  }
  return { material: mat, reflect }
}
