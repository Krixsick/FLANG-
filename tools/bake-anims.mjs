// Bakes the Mixamo FBX clips into small per-bone rotation tracks for Hammy Boom's own rig.
// Each track stores, per frame, how much a Mixamo bone has rotated (in character space)
// away from the first frame of the idle — Hammy's bind pose stands in for that pose at runtime.
import { readFileSync, writeFileSync } from 'node:fs'
import { AnimationMixer, Quaternion, Vector3 } from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
globalThis.self = globalThis

const MAP = {
  pelvis: 'mixamorigHips', body: 'mixamorigSpine1', head: 'mixamorigHead',
  'arm.L': 'mixamorigLeftArm', 'arm.R': 'mixamorigRightArm',
  'leg.L': 'mixamorigLeftUpLeg', 'leg.R': 'mixamorigRightUpLeg',
}
const FILES = { idle: 'Breathing Idle', walk: 'Walking', run: 'Slow Run' }
const FPS = 30
const loader = new FBXLoader()
const load = (f) => { const b = readFileSync(`../${f}.fbx`); return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '') }

const findBone = (root, name) => { let hit; root.traverse((o) => { if (!hit && o.isBone && o.name.replace(/[:_]/g, '') === name) hit = o }); return hit }
const objQuat = (bone, root) => { const q = new Quaternion(); const chain = []; for (let o = bone; o && o !== root; o = o.parent) chain.unshift(o); for (const o of chain) q.multiply(o.quaternion); return q }
const objPos = (bone, root) => { root.updateMatrixWorld(true); const p = new Vector3().setFromMatrixPosition(bone.matrixWorld); return p.applyMatrix4(root.matrixWorld.clone().invert()) }

let ref = null, refHipsY = 0
const out = { fps: FPS, clips: {} }
for (const [key, file] of Object.entries(FILES)) {
  const obj = load(file)
  const clip = obj.animations[0]
  // drop root motion so he walks on the spot (the game moves him)
  for (const t of clip.tracks) if (t.name.endsWith('Hips.position')) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2] }
  const mixer = new AnimationMixer(obj)
  mixer.clipAction(clip).play()
  const bones = Object.fromEntries(Object.entries(MAP).map(([k, n]) => [k, findBone(obj, n)]))
  for (const [k, b] of Object.entries(bones)) if (!b) throw new Error(`missing ${MAP[k]} in ${file}`)
  if (!ref) {
    mixer.setTime(0)
    ref = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, objQuat(b, obj).invert()]))
    refHipsY = objPos(bones.pelvis, obj).y
  }
  const frames = Math.max(2, Math.round(clip.duration * FPS))
  const tracks = Object.fromEntries(Object.keys(MAP).map((k) => [k, []]))
  const hipsY = []
  for (let f = 0; f < frames; f++) {
    mixer.setTime((f / frames) * clip.duration)
    for (const [k, b] of Object.entries(bones)) {
      const d = objQuat(b, obj).multiply(ref[k]) // delta = Q(t) * Q(ref)^-1
      tracks[k].push(...[d.x, d.y, d.z, d.w].map((v) => +v.toFixed(4)))
    }
    hipsY.push(+((objPos(bones.pelvis, obj).y - refHipsY) / refHipsY).toFixed(4))
  }
  out.clips[key] = { duration: +clip.duration.toFixed(3), frames, tracks, hipsY }
  console.log(key, frames, 'frames')
}
writeFileSync('public/anims.json', JSON.stringify(out))
console.log('wrote public/anims.json')
