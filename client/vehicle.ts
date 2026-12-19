import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { canvas, plane, sign, grit, beam, V, fade } from './art.ts'
export const pi = Math.PI
// Cab switches. The wheel separates the pair on the left from the main row.
const switches = [
  ['power', 'TINKLAS', -0.39],
  ['lights', 'ŽIBINTAI', -0.298],
  ['cabin', 'SALONAS', -0.206],
  ['heat', 'ŠILUMA', -0.114],
  ['wipers', 'VALYT.', -0.022],
  ['doors', 'DURYS', 0.07],
  ['horn', 'SIGNALAS', -1.1],
  ['glass', 'STIKLAS', -0.995],
] as const
type States = Partial<Record<(typeof switches)[number][0], boolean>>
const plate = canvas(512, 128, (g) => {
  g.fillStyle = '#e7e4dc'
  g.fillRect(0, 0, 512, 128)
  g.fillStyle = '#15378a'
  g.fillRect(0, 0, 52, 128)
  g.fillStyle = 'white'
  g.font = 'bold 30px sans-serif'
  g.fillText('LT', 6, 108)
  g.fillStyle = 'gold'
  for (let i = 0; i < 12; i++)
    g.fillRect(25 + 16 * Math.sin((i * pi) / 6), 34 + 16 * Math.cos((i * pi) / 6), 3, 3)
  g.fillStyle = '#171315'
  g.font = '100px monospace'
  g.fillText('BNA 615', 64, 101, 436)
})
const vvt = canvas(420, 122, (g) => {
  g.transform(1, 0, -0.38, 1, 102, 0)
  g.font = 'italic 900 106px sans-serif'
  ;['#3c5066', '#964848', '#454139'].forEach((c, i) => {
    g.fillStyle = c
    g.fillText('VVT'[i], i * 70, 103)
  })
})
const dial = canvas(256, 256, (g) => {
  g.fillStyle = '#16171a'
  g.fillRect(0, 0, 256, 256)
  g.translate(128, 128)
  for (let j = 0; j <= 40; j++) {
    const a = ((j / 40) * 1.48 - 0.74) * pi
    g.fillStyle = j > 33 ? '#df7055' : '#e0d7b6'
    g.save()
    g.rotate(a)
    g.fillRect(-2, -118, 4, j % 5 === 0 ? 21 : 10)
    g.restore()
    if (j % 5 === 0) {
      g.textAlign = 'center'
      g.font = 'bold 23px sans-serif'
      g.fillText(String(j * 2), 81 * Math.sin(a), -81 * Math.cos(a) + 6)
    }
  }
  g.fillText('km/h', 0, 62)
})
export async function vehicle() {
  const root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/1615.glb')).scene
  const get = (name: string) => root.getObjectByName(name)!
  const paint = grit('cream'),
    metal = grit('metal'),
    glass = grit('glass')
  const mats: Record<string, T.MeshStandardMaterial> = {}
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const m = o.material as T.MeshStandardMaterial
    mats[m.name] = m
    o.castShadow = m.name != 'Glass'
    o.receiveShadow = true
    if (['Skirt', 'Ivory', 'Scarlet'].includes(m.name)) Object.assign(m, paint)
    if (['Steel', 'Rim', 'Rust', 'Floor', 'Vinyl'].includes(m.name)) Object.assign(m, metal)
    if (m.name === 'Glass') {
      Object.assign(m, glass)
      m.depthWrite = false
      m.transparent = true
      m.side = T.DoubleSide
      m.opacity = 0.35
      // Angle-dependent reflectance, with the dirt map contributing to obscuration.
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
 float rim = pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.0,1.0),3.0);
 float streak = 1.0-texture2D(map,vMapUv).g;
 outgoingLight+=vec3(.043,.061,.084)*rim+vec3(.079,.067,.053)*streak;
 diffuseColor.a = clamp(diffuseColor.a+rim*.36+streak*.32,.0,.79);
 #include <opaque_fragment>`,
        )
      }
      m.color.set(0x43515a)
      m.forceSinglePass = true
    }
  })
  // The editable parts stay separate in Blender. Batch rigid GLB primitives once per identical material.
  for (const names of [
    ['Fascia', 'Roof', 'Windows', 'Chassis', 'Shell', 'Mirrors'],
    ['Saloon', 'Cab', 'Seats'],
  ]) {
    const groups = new Map<T.Material, T.Mesh[]>()
    for (const name of names)
      get(name).traverse((o) => {
        if (o instanceof T.Mesh) {
          if (!groups.has(o.material)) groups.set(o.material, [])
          groups.get(o.material)!.push(o)
        }
      })
    for (const [mat, meshes] of groups) {
      if (meshes.length < 2) continue
      const geo = mergeGeometries(meshes.map((m) => m.geometry))
      if (!geo) continue
      const batch = new T.Mesh(geo, mat)
      batch.castShadow = batch.receiveShadow = mat !== mats.Glass
      get(names[0]).add(batch)
      for (const m of meshes) {
        m.removeFromParent()
        m.geometry.dispose()
      }
    }
  }
  const distant = ['Saloon', 'Seats', 'Wear', 'Cab', 'Steering'].map(get)
  function lod(meters: number) {
    for (const obj of distant) obj.visible = meters < 43
  }
  for (const s of [-1, 1]) {
    plane(root, plate, 0, 0.818, s * 5.623, 0.502, 0.135, s === 1 ? 0 : pi)
    plane(root, vvt, 0, 3.08, s * 5.597, 0.514, 0.146, s === 1 ? 0 : pi)
    plane(
      root,
      sign('1615', 'transparent', '#191616', 2.24),
      s * 1.255,
      1.633,
      -2.51,
      0.251,
      0.105,
      (s * pi) / 2,
    )
  }
  plane(root, sign('1615', 'transparent', '#191616', 2.2), -0.797, 1.196, -5.585, 0.269, 0.126, pi)
  plane(root, sign('1615', '#dfc8a9', '#191616', 2.2), -0.802, 1.438, 5.563, 0.303, 0.14)
  plane(root, sign('2', '#f1e7d4', '#a52219', 0.87), 0.873, 1.692, -5.491, 0.205, 0.251, pi, 0.17)
  plane(root, sign('GESINTUVAS', '#952620', '#fff'), -0.928, 1.646, -3.882, 0.354, 0.082)
  plane(root, sign('ATSARGINIS IŠĖJIMAS', '#295041', '#fff', 8), 0, 1.548, 5.432, 0.85, 0.083, pi)
  plane(root, sign('1615    VILNIUS', '#2a2826', '#fff'), -0.503, 2.85, -3.88, 0.611, 0.098)
  const needles: T.Group[] = []
  ;[-0.973, -0.812, -0.648, -0.44, -0.269, -0.11].forEach((x, i) => {
    const r = i === 2 ? 0.099 : 0.057
    const f = new T.Group()
    f.position.set(x, 1.567, -5.188)
    f.rotation.x = -0.982
    root.add(f)
    const disc = new T.Mesh(
      new T.CircleGeometry(r, 36),
      new T.MeshStandardMaterial({
        map: dial,
        emissiveMap: dial,
        emissive: 0xffe6bf,
        emissiveIntensity: 0.74,
      }),
    )
    f.add(disc)
    const p = new T.Group(),
      n = new T.Mesh(
        new T.BoxGeometry(0.004, r * 0.91, 0.003),
        new T.MeshBasicMaterial({ color: 0xff673a }),
      )
    n.position.set(0, r * 0.39, 0.002)
    f.add(p)
    p.add(n)
    needles.push(p)
  })
  const controls = switches.map(([action, text, x]) => {
    const cap = new T.Mesh(
      new T.CylinderGeometry(0.028, 0.029, 0.03, 16),
      new T.MeshStandardMaterial({ color: action === 'doors' ? 0x9a2316 : 0x326e57 }),
    )
    cap.position.set(x, 1.52, -5.051)
    cap.userData.action = action
    root.add(cap)
    plane(
      root,
      sign(text, '#2b2d2e', '#fff', 3.2),
      cap.position.x,
      1.51,
      -5.003,
      0.084,
      0.027,
      0,
      0.64,
    ).rotation.x = -pi / 2
    return cap
  })
  // Snow and ice on the two raked front panes. The wipers only reach the area their blades sweep.
  const ice = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { snow: { value: 0 }, frost: { value: 0 }, light: { value: 0 } },
    vertexShader: `
 attribute float pane;
 varying vec3 at;
 varying vec2 coord;
 void main(){
 coord=uv;
 at=vec3(position.xy,pane);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 uniform float snow, frost, light;
 varying vec3 at;
 varying vec2 coord;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 void main(){
 // Blade path: a vertical blade carried by a .634 m parallel arm.
 float u=at.x-at.z*.528;
 float y=at.y-1.467-sqrt(max(0.,.402-u*u));
 float swept=smoothstep(-.385,-.36,u)*(1.-smoothstep(.39,.415,u))
 *smoothstep(-.335,-.31,y)*(1.-smoothstep(.335,.36,y));
 float fine=noise(at.xy*95.),grain=noise(at.xy*21.)*.6+noise(at.xy*47.)*.4;
 float level=mix(max(snow,.3),snow,swept);
 float flakes=smoothstep(1.-level,1.25-level,grain*.75+fine*.25)*min(1.,level*3.);
 vec2 e=min(coord,1.-coord)*vec2(1.02,1.35);
 float edge=min(min(e.x,e.y)/.5,1.);
 float ferns=noise(at.xy*vec2(13.,9.)+noise(at.xy*34.)*2.6);
 float rime=smoothstep(0.,.45,frost*1.75-edge*.8-ferns*.5)*(.8+.2*fine);
 float a=max(flakes*.86,rime*.93);
 vec3 c=mix(vec3(.5,.59,.68),vec3(.72,.77,.8),fine)*(.085+.13*light);
 gl_FragColor=vec4(c,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const panes = [-1, 1].map((s) => {
    const geo = new T.PlaneGeometry(1.03, 1.35),
      at = geo.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      at.setXYZ(i, at.getX(i) + s * 0.542, y + 2.239, -5.52 + y * 0.061)
    }
    geo.setAttribute('pane', new T.Float32BufferAttribute([s, s, s, s], 1))
    const m = new T.Mesh(geo, ice)
    m.renderOrder = 1
    m.visible = false
    root.add(m)
    return m
  })
  function screen(snow: number, frost: number, cabin: boolean, visible: boolean) {
    panes.forEach((m) => (m.visible = visible))
    ice.uniforms.snow.value = snow
    ice.uniforms.frost.value = frost
    ice.uniforms.light.value = +cabin
  }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(6.7, 20.56),
    new T.MeshBasicMaterial({
      color: 0x080604,
      map: fade(),
      transparent: true,
      depthWrite: false,
      opacity: 1,
    }),
  )
  shadow.rotation.x = -pi / 2
  shadow.position.y = 0.019
  root.add(shadow)
  const poles = [-1, 1].map((s) => {
    const shaft = new T.Group()
    root.add(shaft)
    const coils = new T.CatmullRomCurve3(
      Array.from(
        { length: 109 },
        (_, j) =>
          new V(
            0.067 * Math.sin((j * Math.PI) / 3),
            -0.471 + j * 0.00133,
            0.067 * Math.cos((j * Math.PI) / 3),
          ),
      ),
    )
    shaft.add(
      new T.Mesh(
        new T.TubeGeometry(coils, 108, 0.008, 5),
        new T.MeshStandardMaterial({ color: 0x5b4636, metalness: 0.55 }),
      ),
    )
    for (const [a, b, r, c] of [
      [0, 0.212, 0.048, 0x684433],
      [0.212, 1, 0.024, 0xd1a757],
      [0.235, 0.253, 0.03, 0x644738],
      [0.304, 0.32, 0.029, 0x472e24],
      [0.971, 1, 0.029, 0x393631],
    ]) {
      const tube = new T.Mesh(
        new T.CylinderGeometry(r * 0.9, r, b - a, 10),
        new T.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.61 }),
      )
      // A restrained bow toward the roof-normal axis, zero at pivot and shoe.
      const bow = (t: number) => (t < 0.212 ? 0 : -0.19 * Math.sin((Math.PI * (t - 0.212)) / 0.788))
      const curved = new T.CylinderGeometry(r * 0.9, r, b - a, 10, b - a > 0.3 ? 20 : 1)
      const vertices = curved.getAttribute('position')
      for (let j = 0; j < vertices.count; j++) {
        vertices.setZ(j, vertices.getZ(j) + bow(vertices.getY(j) + (a + b) * 0.5))
      }
      curved.computeVertexNormals()
      tube.geometry.dispose()
      tube.geometry = curved
      tube.position.y = (a + b) / 2 - 0.5
      shaft.add(tube)
    }
    const shoe = new T.Mesh(
      new T.BoxGeometry(0.08, 0.079, 0.364),
      new T.MeshStandardMaterial({ color: 0x443832 }),
    )
    const rope = new T.Mesh(
      new T.CylinderGeometry(0.006, 0.006, 1, 5),
      new T.MeshStandardMaterial({ color: 0x463729 }),
    )
    root.add(rope, shoe)
    return (tip: T.Vector3) => {
      beam(shaft, new V(s * 0.344, 3.42, 0.12), tip)
      shoe.position.copy(tip)
      beam(rope, new V(s * 0.304, 1.49, 5.72), tip)
    }
  })
  const steering = get('Steering'),
    axis = new V(0, 0.91, 0.42).normalize()
  function pose(
    doors: number,
    sweep: number,
    roll: number,
    steer: number,
    speed: number,
    states: States,
    battery: number,
  ) {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) get('Door' + j + '_' + s).rotation.y = s * doors * 1.49
      const w = get('Wiper' + s)
      w.rotation.order = 'ZXY'
      w.rotation.z = sweep * 1.323
      // Keep the second arm of each pantograph wiper parallel to its glass.
      const blade = get('Blade' + s)
      const y = 0.405 * Math.sin(w.rotation.z) + 0.488 * Math.cos(w.rotation.z)
      blade.position.set(
        s * 0.528 + 0.405 * Math.cos(w.rotation.z) - 0.488 * Math.sin(w.rotation.z),
        1.467 + y,
        -5.603 + (y - 0.488) * 0.061,
      )
      w.position.z = -5.627 + (y - 0.488) * 0.061
      for (let j = 0; j < 2; j++) {
        const wheel = get('Wheel' + j + '_' + s)
        wheel.rotation.order = 'YXZ'
        wheel.rotation.x = -roll / 0.52
        wheel.rotation.y = j ? 0 : -steer
      }
    }
    steering.quaternion.setFromAxisAngle(axis, -steer * 9)
    needles.forEach(
      (p, i) =>
        (p.rotation.z =
          2.31 -
          4.62 *
            (i === 2
              ? speed * 0.045
              : i === 0
                ? battery / 100
                : states.power
                  ? 0.47 + i * 0.023
                  : 0.08)),
    )
    controls.forEach((o, i) => o.material.emissive.setHex(states[switches[i][0]] ? 0xff9f3c : 0x290900))
    mats.Lens.emissive.setHex(states.lights ? 0xffe4ad : 0x000000)
    mats.Lens.emissiveIntensity = 3
    mats.Tube.emissive.setHex(states.cabin ? 0xfff3d9 : 0x000000)
    mats.Stop.emissive.setHex(states.power ? 0x9b1104 : 0)
  }
  poles.forEach((p, i) => p(new V(i ? 0.31 : -0.31, 5.53, 6.42)))
  pose(0, 0, 0, 0, 0, {}, 100)
  return { root, pose, screen, poles, controls, mats, lod }
}
