import * as T from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { frostGlass } from './transit.ts'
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

let cached: Promise<WorldAssets> | null = null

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
function configureMaterial(raw: T.Material, sharedSnow: { mat: T.Material | null }): T.Material {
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

  if (name === 'PanelWindows') {
    // Keep emissive tint pure white so multi-hue window colors in panel_windows_emissive.png
    // (warm tungsten #ffd28a, cool TV blue #7aa8ff, dim stairwell green #b8e6c8) render true-to-hue!
    raw.emissive.setHex(0xffffff)
    raw.emissiveIntensity = 1.65
    raw.roughness = 0.28
    raw.metalness = 0.12
    raw.envMapIntensity = 0.9
    raw.side = T.FrontSide
    // Shift ONLY U (column) by whole 1/8 steps per instanced building so apartment rows (0..2)
    // and the stairwell fluorescent-green row (3) never cross!
    raw.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        #ifdef USE_INSTANCING
          float winShiftX = floor(8.0 * fract(dot(instanceMatrix[3].xz, vec2(0.137, 0.041)))) / 8.0;
          #ifdef USE_MAP
            vMapUv.x += winShiftX;
          #endif
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv.x += winShiftX;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv.x += winShiftX;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv.x += winShiftX;
          #endif
        #endif
        `,
      )
    }
    raw.customProgramCacheKey = () => 'panel-windows-pbr-v4'
    return raw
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

  if (name === 'PanelBalcony' || name === 'PanelMetal') {
    // Pure white emissive multiplier on PanelBalcony preserves exact window colors; PanelMetal uses warm sodium.
    raw.emissive.setHex(name === 'PanelBalcony' ? 0xffffff : 0xffb35c)
    raw.emissiveIntensity = name === 'PanelBalcony' ? 0.85 : 1.45
    raw.roughness = name === 'PanelBalcony' ? 0.88 : 0.65
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'UrbanPropMat') {
    raw.emissive.setHex(0xffb35c)
    raw.emissiveIntensity = 1.85
    raw.normalScale.set(1.45, 1.45)
    raw.side = T.FrontSide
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
    raw.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 vObjPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vObjPos = position;
          `,
        )
      shader.fragmentShader =
        'varying vec3 vObjPos;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
            #include <color_fragment>
            float grimeNoise = 0.5 + 0.3 * sin(vObjPos.z * 9.0 + vObjPos.x * 5.0) + 0.2 * cos(vObjPos.z * 21.0 - vObjPos.y * 14.0);
            float saltSpray = (1.0 - smoothstep(0.18, 0.52, vObjPos.y)) * (0.48 + 0.52 * grimeNoise);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.55, 0.53), clamp(saltSpray * 0.68, 0.0, 0.68));
            float frostPatina = smoothstep(0.65, 1.15, vObjPos.y) * smoothstep(0.35, 0.85, grimeNoise) * 0.14;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.90), frostPatina);
            `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
            #include <roughnessmap_fragment>
            float rSalt = (1.0 - smoothstep(0.18, 0.52, vObjPos.y));
            roughnessFactor = mix(roughnessFactor, 0.80, rSalt * 0.72);
            `,
          )
    }
    raw.customProgramCacheKey = () => 'car-paint-winter-grime-v1'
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

export function loadWorldAssets(): Promise<WorldAssets> {
  if (cached) return cached
  cached = (async () => {
    const draco = new DRACOLoader()
    draco.setDecoderPath('/draco/').setWorkerLimit(2)
    const loader = new GLTFLoader()
    loader.setDRACOLoader(draco)

    const packs = [
      '/assets/panel_buildings.glb',
      '/assets/kiosk_spauda.glb',
      '/assets/kiosk_kebabai.glb',
      '/assets/cars.glb',
      '/assets/foliage.glb',
      '/assets/urban_props.glb',
      '/assets/curbs_courtyard.glb',
      '/assets/winter_stop.glb',
      '/assets/balt_props.glb',
    ]

    const loaded = await Promise.all(packs.map((url) => loader.loadAsync(url)))
    const assets: WorldAssets = {}
    const matMap = new Map<T.Material, T.Material>()
    const sharedSnow = { mat: null as T.Material | null }

    const identity = new T.Matrix4()
    for (const gltf of loaded) {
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
          mat = configureMaterial(rawMat, sharedSnow)
          matMap.set(rawMat, mat)
        }

        // Blender usually exports the scenery in world space. A local
        // transform is the only reason to copy a shared vertex buffer.
        const geo = obj.matrixWorld.equals(identity)
          ? obj.geometry
          : obj.geometry.clone().applyMatrix4(obj.matrixWorld)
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
        if (!assets[key]) assets[key] = []
        assets[key].push({ suffix, geo, mat, tintable, castsShadow })
      })
    }

    // A second index buffer shares the original attributes, UVs and paint.
    // Keep silhouettes and full glass, simplify wheels, trim and snow first.
    if (MeshoptSimplifier.supported) {
      await MeshoptSimplifier.ready
      for (const [key, parts] of Object.entries(assets)) {
        if (!key.startsWith('Car') && !key.startsWith('Spruce')) continue
        assets[key + 'Distant'] = parts.map((part) => {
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
    draco.dispose()
    return assets
  })()
  return cached
}
