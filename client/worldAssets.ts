import * as T from 'three'
import { frostGlass } from './transit.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'

export type AssetPart = {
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
  const repeat = name === 'PanelConcrete' || name.endsWith('Snow') || name === 'PanelWindows'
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
    raw.roughness = 0.91
    raw.metalness = 0.0
    raw.normalScale.set(1.35, 1.35)
    raw.envMapIntensity = 0.65
    raw.side = T.FrontSide
    sharedSnow.mat = raw
    return raw
  }

  if (name === 'PanelWindows') {
    raw.emissive.setHex(0xffe7c6)
    raw.emissiveIntensity = 1.65
    raw.roughness = 0.28
    raw.metalness = 0.12
    raw.envMapIntensity = 0.9
    raw.side = T.FrontSide
    // Shift apartment window atlas lookup by whole 1/8 x 1/4 cells per instanced building
    raw.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        #ifdef USE_INSTANCING
          vec2 winShift = vec2(
            floor(8.0 * fract(dot(instanceMatrix[3].xz, vec2(0.137, 0.041)))) / 8.0,
            floor(4.0 * fract(dot(instanceMatrix[3].xz, vec2(0.029, 0.173)))) / 4.0
          );
          #ifdef USE_MAP
            vMapUv += winShift;
          #endif
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv += winShift;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv += winShift;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv += winShift;
          #endif
        #endif
        `,
      )
    }
    raw.customProgramCacheKey = () => 'panel-windows-pbr-v3'
    return raw
  }

  if (name === 'SpruceMat' || name === 'TwigsMat') {
    const fol = new T.MeshLambertMaterial({
      name,
      color: raw.color.clone(),
      map: raw.map,
      alphaTest: name === 'SpruceMat' ? 0.36 : 0.3,
      side: T.DoubleSide,
    })
    raw.roughnessMap?.dispose()
    raw.normalMap?.dispose()
    raw.dispose()
    return fol
  }

  if (name === 'PanelConcrete' || name === 'PanelStairwell' || name === 'PanelNumbers') {
    raw.roughness = 0.9
    raw.metalness = 0.0
    raw.normalScale.set(1.25, 1.25)
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'PanelBalcony' || name === 'PanelMetal') {
    raw.emissive.setHex(name === 'PanelBalcony' ? 0xffdfa8 : 0xffc97a)
    raw.emissiveIntensity = name === 'PanelBalcony' ? 1.15 : 1.9
    raw.roughness = 0.72
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'UrbanPropMat') {
    raw.emissive.setHex(0xffc97a)
    raw.emissiveIntensity = 2.1
    raw.normalScale.set(1.25, 1.25)
    raw.side = T.FrontSide
    return raw
  }

  if (name === 'CurbConcreteMat') {
    raw.roughness = 0.91
    raw.metalness = 0.0
    raw.normalScale.set(1.55, 1.55)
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
    raw.emissiveIntensity = 0.92
    raw.side = T.FrontSide
  } else if (name === 'KebabaiMain') {
    raw.emissive.setHex(0xfff0d8)
    raw.emissiveIntensity = 1.08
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
  } else if (name === 'CarTrim') {
    raw.emissive.setHex(0x000000)
    raw.emissiveIntensity = 0.0
    raw.roughness = 0.44
    raw.metalness = 0.34
    raw.normalScale.set(1.35, 1.35)
    raw.envMapIntensity = 1.20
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
    // Matte-damp winter slush/water inside carved tire ruts (no glaring specular rim!)
    raw.color.setHex(0x212730)
    raw.roughness = 0.42
    raw.metalness = 0.04
    raw.polygonOffset = true
    raw.polygonOffsetFactor = -1
    raw.polygonOffsetUnits = -6
    raw.side = T.FrontSide
  } else if (name === 'RoadPotholeRimMat') {
    raw.color.setHex(0x4b4e54)
    raw.roughness = 0.9
    raw.metalness = 0.0
    raw.polygonOffset = true
    raw.polygonOffsetFactor = -1
    raw.polygonOffsetUnits = -4
    raw.side = T.FrontSide
  } else if (name === 'RoadSlushMat') {
    raw.color.setHex(0x5b554f)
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
    ]

    const loaded = await Promise.all(packs.map((url) => loader.loadAsync(url)))
    const assets: WorldAssets = {}
    const matMap = new Map<T.Material, T.Material>()
    const sharedSnow = { mat: null as T.Material | null }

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

        const geo = obj.geometry.clone()
        if (!obj.matrixWorld.equals(new T.Matrix4())) {
          geo.applyMatrix4(obj.matrixWorld)
        }
        geo.computeBoundingSphere()

        const tintable =
          mat.name === 'CarPaint' || suffix === 'Concrete' || mat.name === 'CurbConcreteMat'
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

    draco.dispose()
    return assets
  })()
  return cached
}
