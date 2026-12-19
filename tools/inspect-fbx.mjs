import { readFileSync } from 'node:fs'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
globalThis.self = globalThis
const loader = new FBXLoader()
for (const f of ['Breathing Idle', 'Slow Run', 'Walking']) {
  const buf = readFileSync(`../${f}.fbx`)
  const obj = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
  let bones = 0, meshes = 0
  obj.traverse((o) => { if (o.isBone) bones++; if (o.isMesh) meshes++ })
  const a = obj.animations[0]
  console.log(f, 'bones', bones, 'meshes', meshes, 'clip', a.name, a.duration.toFixed(2), 'tracks', a.tracks.length)
  const hips = a.tracks.find((t) => t.name.endsWith('Hips.position'))
  if (hips) { const v = hips.values; console.log('  hips start', v.slice(0, 3).map((x) => x.toFixed(1)).join(','), 'end', v.slice(-3).map((x) => x.toFixed(1)).join(',')) }
}
