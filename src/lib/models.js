import { Color, TextureLoader } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { url } from '../config'

export const MODEL_NAMES = [
  'terrain1', 'hamiboom3', 'singular_grass1', 'well3', 'laptop2', 'camera1',
  'large_rock_a1', 'large_rock_b1', 'large_rock_c1',
  'medium_rock_a1', 'medium_rock_b1', 'medium_rock_c1',
  'small_rock1', 'small_rock2', 'small_rock_c1',
  'floor_tile_a1', 'floor_tile_b1', 'floor_tile_c1', 'floor_tile_e1', 'floor_tile_f1', 'floor_tile_41',
]

const cache = {}
// When built with VITE_EMBED=1 the models ship inside the JS (for hosts that can't serve .glb files).
const embeddedModule = import.meta.glob('./embedded-models.js')

const toBuffer = (b64) => {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

export async function loadModels(onProgress = () => {}) {
  const loader = new GLTFLoader()
  // plain <img> texture loading works everywhere (incl. sandboxed pages)
  loader.register((parser) => { parser.textureLoader = new TextureLoader(parser.options.manager); return { name: 'img-textures' } })
  let embedded = null
  const key = Object.keys(embeddedModule)[0]
  if (import.meta.env.VITE_EMBED && key) embedded = (await embeddedModule[key]()).default
  let done = 0
  await Promise.all(MODEL_NAMES.map(async (name) => {
    const buf = embedded
      ? toBuffer(embedded[name])
      : await fetch(url(`models/${name}.glb`)).then((r) => r.arrayBuffer())
    const gltf = await loader.parseAsync(buf, '')
    // Blender objects with no material export as glTF's default, which is fully metallic (renders black).
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      for (const m of [].concat(o.material)) {
        if (!m.name && m.metalness === 1 && !m.map) m.color = new Color('#fff3e3')
        m.metalness = 0
      }
    })
    cache[name] = gltf
    onProgress(++done / MODEL_NAMES.length)
  }))
}

export const useModel = (name) => cache[name]
