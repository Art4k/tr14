import {
  cos,
  reference,
  materialColor,
  materialRoughness,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
} from 'three/tsl'
import { facadeLight, interior } from './windowLight.ts'
import * as T from 'three/webgpu'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { frostGlass } from './worldCommon.ts'
import { snowNormalMap, weatheredConcreteMat } from './nature.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'

type AssetPart = {
  suffix: string
  geo: T.BufferGeometry
  mat: T.Material
  tintable: boolean
  castsShadow: boolean
}

export type WorldAssets = Record<string, AssetPart[]>
export type AssetScope = 'balt' | 'classic' | 'all'

const COMMON_PACKS = [
  '/assets/cars.glb',
  '/assets/foliage.glb',
  '/assets/urban_props.glb',
  '/assets/curbs_courtyard.glb',
  '/assets/winter_stop.glb',
]
const BALT_PACKS = ['/assets/balt_props.glb']
const CLASSIC_PACKS = [
  '/assets/panel_buildings.glb',
  '/assets/kiosk_kebabai.glb',
  '/assets/kiosk_spauda.glb',
]

const sharedAssets: WorldAssets = {}
const loadedPacks = new Set<string>()
const inFlight = new Map<string, Promise<void>>()
const matMap = new Map<T.Material, T.Material>()
const sharedSnow = { mat: null as T.Material | null }
const sharedUrbanProp = { mat: null as T.Material | null }
const identity = new T.Matrix4()

function tuneTexture(tex: T.Texture | null | undefined, wrap = false) {
  if (!tex) return
  tex.anisotropy = 8
  if (wrap) {
    tex.wrapS = T.RepeatWrapping
    tex.wrapT = T.RepeatWrapping
  }
  tex.needsUpdate = true
}

// Preserve FULL physically-based MeshStandardMaterial (albedo + normal + roughness + emissive) across all
// Blender assets for maximum realism with PMREM winter twilight IBL and real dynamic shadows!
function configureMaterial(raw: T.Material): T.Material {
  if (!(raw instanceof T.MeshStandardMaterial)) return raw
  const name = raw.name
  if (name === 'StopGlass') {
    raw.dispose()
    return frostGlass()
  }
  const repeat =
    name === 'PanelConcrete' ||
    name === 'PanelStairwell' ||
    name === 'BarkMat' ||
    name.endsWith('Snow') ||
    name === 'PanelWindows'
  tuneTexture(raw.map, repeat)
  tuneTexture(raw.roughnessMap, repeat)
  tuneTexture(raw.normalMap, repeat)
  tuneTexture(raw.emissiveMap, repeat)

  // Deduplicate identical snow textures across all packs into ONE high-detail matte normal-mapped PBR Snow material!
  if (name.endsWith('Snow')) {
    if (sharedSnow.mat) {
      raw.map?.dispose()
      raw.roughnessMap?.dispose()
      raw.normalMap?.dispose()
      raw.dispose()
      return sharedSnow.mat
    }
    raw.name = 'SharedWinterSnow'
    raw.roughness = 1.0
    raw.metalness = 0.0
    raw.normalScale.set(1.55, 1.55)
    raw.envMapIntensity = 0.62
    raw.side = T.FrontSide
    sharedSnow.mat = raw
    return raw
  }

  // Deduplicate identical UrbanPropMat across urban_props.glb and kiosk_kebabai.glb.
  if (name === 'UrbanPropMat' && sharedUrbanProp.mat) {
    raw.map?.dispose()
    raw.roughnessMap?.dispose()
    raw.normalMap?.dispose()
    raw.emissiveMap?.dispose()
    raw.dispose()
    return sharedUrbanProp.mat
  }

  if ((name === 'PanelWindows' || name === 'PanelBalcony') && raw.roughnessMap) {
    // The Blender pack bakes a few lit rooms into both albedo and emission.
    // Isolate actual glass via its low roughness, preserving frosted edges,
    // transoms, solid parapets, reveals and the original tangent normals.
    const balcony = name === 'PanelBalcony'
    const windows = new T.MeshStandardNodeMaterial().copy(raw)
    windows.emissiveMap = null
    windows.roughness = balcony ? 0.88 : 0.46
    windows.metalness = balcony ? 0 : 0.09
    windows.envMapIntensity = 0.9
    windows.side = T.FrontSide
    const atlas = uv().mul(vec2(balcony ? 4 : 8, balcony ? 1 : 4))
    // Reuse the same binding for the BRDF and the pane mask.
    const rough = texture(raw.roughnessMap, uv()).g
    windows.roughnessNode = rough.mul(windows.roughness)
    const glass = smoothstep(0.21, 0.59, rough).oneMinus()
    const p = positionGeometry
    const column = p.z
      .div(reference('geometry.userData.baySpan', 'float', null))
      .add(4)
      .floor()
      .clamp(0, 7)
    const floor = p.y.sub(0.92).div(2.82).floor().max(0)
    const face = p.x.greaterThan(0).select(1, 0)
    const state = facadeLight(column, floor, face)
    const pane = vec2(atlas.x.fract(), balcony ? atlas.y.mul(2).saturate() : atlas.y.fract())
    const glow = interior(pane, state).mul(balcony ? 0.62 : 1)
    windows.colorNode = mix(materialColor.rgb, vec3(0.007, 0.012, 0.022), glass)
    // Subdued fluorescent landings, with a brighter patch on occupied floors.
    const hall = vec3(0.14, 0.22, 0.177).mul(
      state.a.mul(0.5).add(0.18).add(state.rgb.length().mul(0.58)),
    )
    windows.emissiveNode = (balcony ? glow : atlas.y.greaterThanEqual(3).select(hall, glow)).mul(glass)
    return windows
  }

  if (name === 'BarkMat') {
    raw.roughness = 0.92
    raw.metalness = 0.0
    raw.normalScale.set(1.45, 1.45)
    raw.envMapIntensity = 0.55
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'SpruceMat' || name === 'TwigsMat') {
    // Keep conifer fronds and twigs as full PBR MeshStandardMaterial so needle normal maps
    // catch warm sodium streetlamps and cold moonlight naturally.
    raw.alphaTest = name === 'SpruceMat' ? 0.26 : 0.32
    raw.roughness = name === 'SpruceMat' ? (raw.roughnessMap ? 1.0 : 0.88) : 0.88
    raw.metalness = 0.0
    raw.normalScale.set(name === 'SpruceMat' ? 1.25 : 1.15, name === 'SpruceMat' ? 1.25 : 1.15)
    raw.envMapIntensity = name === 'SpruceMat' ? 0.58 : 0.55
    raw.side = T.DoubleSide
    return raw
  }

  if (name === 'PanelConcrete' || name === 'PanelStairwell' || name === 'PanelNumbers') {
    // Authentic gritty matte weathered Soviet concrete (0.85–0.95 roughness)
    raw.roughness = 0.92
    raw.metalness = 0.0
    raw.normalScale.set(1.45, 1.45)
    if (name === 'PanelStairwell') raw.color.setHex(0xd2d5d0)
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'PanelMetal') {
    raw.emissive.setHex(0xffb35c)
    raw.emissiveIntensity = 1.45
    raw.roughness = 0.65
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'UrbanPropMat') {
    raw.emissive.setHex(0xffb35c)
    raw.emissiveIntensity = 1.85
    raw.normalScale.set(1.45, 1.45)
    raw.side = T.FrontSide
    sharedUrbanProp.mat = raw
    return raw
  }

  if (name === 'CurbConcreteMat') {
    raw.roughness = 0.92
    raw.metalness = 0.0
    raw.normalScale.set(1.7, 1.7)
    raw.envMapIntensity = 0.6
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'CourtyardPropMat') {
    raw.roughness = 0.78
    raw.metalness = 0.16
    raw.normalScale.set(1.3, 1.3)
    raw.envMapIntensity = 0.85
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'SpaudaMain') {
    raw.emissive.setHex(0xffe9cc)
    raw.emissiveIntensity = 0.5
    raw.side = T.FrontSide
  } else if (name === 'KebabaiMain') {
    raw.emissive.setHex(0xfff0d8)
    raw.emissiveIntensity = 0.55
    raw.side = T.FrontSide
  } else if (name === 'SpaudaGlass' || name === 'KebabaiGlass') {
    raw.transparent = true
    raw.opacity = 0.24
    raw.roughness = 0.12
    raw.depthWrite = false
    raw.side = T.FrontSide
  } else if (name === 'CarPaint') {
    raw.color.setHex(0xffffff)
    raw.roughness = 0.26
    raw.metalness = 0.38
    raw.envMapIntensity = 1.25
    raw.side = T.FrontSide
    // Realistic matte grey-white winter road-salt grime & slush spray on lower 0.48 m + subtle frost patina
    const car = new T.MeshStandardNodeMaterial().copy(raw)
    const p = positionGeometry
    const grit = sin(p.z.mul(9).add(p.x.mul(5)))
      .mul(0.3)
      .add(cos(p.z.mul(21).sub(p.y.mul(14))).mul(0.2))
      .add(0.5)
    const skirt = smoothstep(0.18, 0.52, p.y).oneMinus()
    const salt = skirt.mul(grit.mul(0.52).add(0.48)).mul(0.68)
    const frost = smoothstep(0.65, 1.15, p.y)
      .mul(smoothstep(0.35, 0.85, grit))
      .mul(0.14)
    car.colorNode = mix(
      mix(materialColor.rgb, vec3(0.56, 0.55, 0.53), salt),
      vec3(0.78, 0.83, 0.9),
      frost,
    )
    car.roughnessNode = mix(materialRoughness, 0.8, skirt.mul(0.72))
    return car
  } else if (name === 'CarTrim') {
    raw.emissive.setHex(0x000000)
    raw.emissiveIntensity = 0.0
    raw.roughness = 0.44
    raw.metalness = 0.34
    raw.normalScale.set(1.35, 1.35)
    raw.envMapIntensity = 1.2
    raw.side = T.FrontSide
  } else if (name === 'CarGlass') {
    raw.transparent = true
    raw.opacity = 0.86
    raw.roughness = 0.16
    raw.metalness = 0.18
    raw.envMapIntensity = 1.75
    raw.depthWrite = false
    raw.side = T.FrontSide
  } else if (name === 'RoadPuddleMat') {
    // Shallow reflective Baltic evening puddles (roughness: 0.15) catching sodium lamps & night sky
    raw.color.setHex(0x161b24)
    raw.roughness = 0.15
    raw.metalness = 0.06
    raw.envMapIntensity = 1.7
    raw.polygonOffset = true
    raw.polygonOffsetFactor = -1
    raw.polygonOffsetUnits = -6
    raw.side = T.FrontSide
  } else if (name === 'RoadPotholeRimMat') {
    raw.color.setHex(0x4b4e54)
    raw.normalMap = weatheredConcreteMat.normalMap
    raw.normalScale.set(1.45, 1.45)
    raw.roughness = 0.9
    raw.metalness = 0.0
    raw.polygonOffset = true
    raw.polygonOffsetFactor = -1
    raw.polygonOffsetUnits = -4
    raw.side = T.FrontSide
  } else if (name === 'RoadSlushMat') {
    raw.color.setHex(0x5b554f)
    raw.normalMap = snowNormalMap
    raw.normalScale.set(1.55, 1.55)
    raw.roughness = 0.88
    raw.metalness = 0.0
    raw.side = T.FrontSide
  }
  return raw
}

export async function loadWorldAssets(scope: AssetScope = 'all'): Promise<WorldAssets> {
  const wanted = [
    ...COMMON_PACKS,
    ...(scope === 'balt' || scope === 'all' ? BALT_PACKS : []),
    ...(scope === 'classic' || scope === 'all' ? CLASSIC_PACKS : []),
  ]
  const missing = wanted.filter((url) => !loadedPacks.has(url))
  if (!missing.length) return sharedAssets

  const draco = new DRACOLoader()
  draco.setDecoderPath('/draco/').setWorkerLimit(2)
  const loader = new GLTFLoader()
  loader.setDRACOLoader(draco)

  const newKeys = new Set<string>()
  try {
    await Promise.all(
      missing.map((url) => {
        let task = inFlight.get(url)
        if (!task) {
          task = loader
            .loadAsync(url)
            .then((gltf) => {
              gltf.scene.updateMatrixWorld(true)
              gltf.scene.traverse((obj) => {
                if (!(obj instanceof T.Mesh)) return
                const rawName = obj.name || ''
                const splitIdx = rawName.indexOf('_')
                const key = splitIdx > 0 ? rawName.slice(0, splitIdx) : rawName
                const suffix = splitIdx > 0 ? rawName.slice(splitIdx + 1) : 'Body'

                const rawMat = obj.material as T.Material
                let mat = matMap.get(rawMat)
                if (!mat) {
                  mat = configureMaterial(rawMat)
                  matMap.set(rawMat, mat)
                }

                // Blender usually exports the scenery in world space. A local
                // transform is the only reason to copy a shared vertex buffer.
                const geo = obj.matrixWorld.equals(identity)
                  ? obj.geometry
                  : obj.geometry.clone().applyMatrix4(obj.matrixWorld)
                if (rawMat.name === 'PanelWindows' || rawMat.name === 'PanelBalcony') {
                  // build_panels.py reserves 0.7 m at each end of its eight bays.
                  const span = ((key.startsWith('Panel5') ? 28 : 30) - 1.4) / 8
                  geo.userData.baySpan = span
                }
                geo.computeBoundingSphere()

                const tintable =
                  mat.name === 'CarPaint' ||
                  suffix === 'Coat' ||
                  suffix === 'Concrete' ||
                  mat.name === 'CurbConcreteMat'
                const castsShadow =
                  suffix !== 'Glass' &&
                  suffix !== 'Canopy' &&
                  suffix !== 'Twigs' &&
                  !key.startsWith('RoadPothole') &&
                  !key.startsWith('Manhole') &&
                  !key.startsWith('DrainGrate') &&
                  !key.startsWith('SlushChunk') &&
                  !key.startsWith('SnowDrift') &&
                  !key.startsWith('Snowbank')
                if (!sharedAssets[key]) sharedAssets[key] = []
                sharedAssets[key].push({ suffix, geo, mat, tintable, castsShadow })
                newKeys.add(key)
              })
              loadedPacks.add(url)
            })
            .finally(() => inFlight.delete(url))
          inFlight.set(url, task)
        }
        return task
      }),
    )

    // A second index buffer shares the original attributes, UVs and paint.
    // Keep silhouettes and full glass, simplify wheels, trim and snow first.
    if (MeshoptSimplifier.supported) {
      await MeshoptSimplifier.ready
      for (const key of newKeys) {
        if ((!key.startsWith('Car') && !key.startsWith('Spruce')) || sharedAssets[key + 'Distant'])
          continue
        const parts = sharedAssets[key]
        sharedAssets[key + 'Distant'] = parts.map((part) => {
          const g = part.geo,
            positions = g.getAttribute('position')
          if (!g.index || g.index.count < 240 || !(positions.array instanceof Float32Array)) return part
          const [indices] = MeshoptSimplifier.simplify(
            new Uint32Array(g.index.array),
            positions.array,
            3,
            3 * Math.max(20, Math.floor(g.index.count * 0.054)),
            0.04,
            ['Permissive', 'Prune'],
          )
          const geo = new T.BufferGeometry()
          for (const [name, attribute] of Object.entries(g.attributes))
            geo.setAttribute(name, attribute)
          geo.setIndex(new T.BufferAttribute(indices, 1))
          geo.boundingSphere = g.boundingSphere
          return { ...part, geo, castsShadow: part.suffix === 'Body' }
        })
      }
    }
  } finally {
    draco.dispose()
  }
  return sharedAssets
}
