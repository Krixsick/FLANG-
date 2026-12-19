import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useModel } from '../lib/models'
import { Box3, BufferAttribute, BufferGeometry, Color, Euler, MathUtils, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { LoopSubdivision } from 'three-subdivide'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  GRAVITY, JUMP_SPEED, PLAYER_HEIGHT, RUN_SPEED, SUN_DIR, WALK_SPEED, WORLD_LIMIT, WORLD_SCALE, url,
} from '../config'
import { anim, colliders, interactables, keys, player } from '../lib/shared'
import { useStore } from '../store'

const sun = new Vector3(...SUN_DIR).normalize()

function smoothSkinned(mesh, iterations) {
  if (mesh.userData.smoothed) return
  const src = mesh.geometry
  const P = src.attributes.position, SI = src.attributes.skinIndex, SW = src.attributes.skinWeight
  let g = new BufferGeometry()
  g.setAttribute('position', P.clone())
  if (src.index) g.setIndex(src.index.clone())
  g = mergeVertices(g)
  let sub = LoopSubdivision.modify(g, iterations, { split: true })
  for (const k of Object.keys(sub.attributes)) if (k !== 'position') sub.deleteAttribute(k)
  sub = mergeVertices(sub)
  const n = sub.attributes.position.count
  if (SI && SW) {
    const si = new SI.array.constructor(n * 4), sw = new Float32Array(n * 4)
    const v = new Vector3(), w = new Vector3()
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(sub.attributes.position, i)
      let best = 0, bd = Infinity
      for (let j = 0; j < P.count; j++) { const d = w.fromBufferAttribute(P, j).distanceToSquared(v); if (d < bd) { bd = d; best = j } }
      for (let k = 0; k < 4; k++) { si[i * 4 + k] = SI.getComponent(best, k); sw[i * 4 + k] = SW.getComponent(best, k) }
    }
    sub.setAttribute('skinIndex', new BufferAttribute(si, 4))
    sub.setAttribute('skinWeight', new BufferAttribute(sw, 4))
  }
  sub.computeVertexNormals()
  mesh.geometry = sub
  mesh.userData.smoothed = true
}
const tmpE = new Euler(), tmpQ = new Quaternion()

export function Player({ terrain, spawn, sunLight }) {
  const { scene } = useModel('hamiboom3')
  const root = useRef(), body = useRef()
  const { camera, gl } = useThree()

  // The body, arms, legs, ears and buns came out of Blender as un-subdivided boxes
  // (the Subdivision modifier wasn't applied on export) — smooth them here.
  const rig = useMemo(() => {
    const bones = {}
    scene.traverse((o) => {
      // three.js strips the '.' from Blender names (arm.L -> armL), so register both spellings
      if (o.isBone) { bones[o.name] = o; const m = o.name.match(/^(.*?)\.?([LR])$/); if (m) bones[`${m[1]}.${m[2]}`] = o }
      if (!o.isMesh) return
      o.castShadow = true; o.frustumCulled = false
      if (o.name !== 'Head' && o.geometry.attributes.position.count < 60) smoothSkinned(o, 2)
      if (o.material && !o.material.map && o.material.color.getHex() === new Color('#fff3e3').getHex()) {
        o.material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 })
      }
      // The golden sunset light tints everything warm, so a white body would read as yellow while the
      // textured face (lit differently) read grey. A little self-glow from each part's own colour keeps
      // Hammy's whites looking white and the face and body matching.
      const m = o.material
      if (m && m.emissive) {
        m.roughness = 0.9
        m.emissive.copy(m.color)
        if (m.map) m.emissiveMap = m.map
        m.emissiveIntensity = m.color.b > 0.5 || m.map ? 0.3 : 0.08
        m.needsUpdate = true
      }
    })
    const rest = {}
    for (const k in bones) rest[k] = bones[k].quaternion.clone()
    // each bone's rest rotation in the character's own space (for retargeting the Mixamo clips)
    const restObj = {}
    for (const k in bones) {
      const q = new Quaternion(); const chain = []
      for (let o = bones[k]; o && o !== scene; o = o.parent) chain.unshift(o)
      for (const o of chain) q.multiply(o.quaternion)
      restObj[k] = q
    }
    const restPos = {}
    for (const k in bones) restPos[k] = bones[k].position.clone()
    return { bones, rest, restObj, restPos }
  }, [scene])

  // Measure the model so Hammy Boom is PLAYER_HEIGHT tall and stands on y = 0.
  const fit = useMemo(() => {
    scene.updateMatrixWorld(true)
    const box = new Box3().setFromObject(scene, true)
    const size = box.getSize(new Vector3()), c = box.getCenter(new Vector3())
    return { scale: PLAYER_HEIGHT / size.y, offset: [-c.x, -box.min.y, -c.z] }
  }, [scene, rig])

  const s = useRef({
    vel: new Vector3(), vy: 0, grounded: true, facing: Math.PI, phase: 0, land: 0,
    camYaw: 0, camPitch: 0.32, camDist: 7.5, dragging: false, camPos: new Vector3(),
    intro: 0, introLook: new Vector3(),
  }).current

  useLayoutEffect(() => {
    player.pos.set(spawn.x, terrain.heightAt(spawn.x, spawn.z), spawn.z)
    s.camPos.set(spawn.x, player.pos.y + 14, spawn.z + 18)
    camera.position.copy(s.camPos)
    camera.lookAt(s.camPos.clone().add(new Vector3(sun.x + 0.25, sun.y + 0.12, sun.z).multiplyScalar(100)))
  }, [spawn, terrain])

  // Mouse/touch drag to orbit the camera, wheel to zoom.
  useEffect(() => {
    const el = gl.domElement
    let lx = 0, ly = 0
    const down = (e) => { s.dragging = true; lx = e.clientX; ly = e.clientY; el.setPointerCapture?.(e.pointerId) }
    const move = (e) => {
      if (!s.dragging) return
      s.camYaw -= (e.clientX - lx) * 0.006
      s.camPitch = MathUtils.clamp(s.camPitch + (e.clientY - ly) * 0.004, -0.05, 1.2)
      lx = e.clientX; ly = e.clientY
    }
    const up = () => { s.dragging = false }
    const wheel = (e) => { s.camDist = MathUtils.clamp(s.camDist + e.deltaY * 0.01, 3, 16) }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    el.addEventListener('wheel', wheel, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl])

  // Blend the baked idle / walk / slow-run clips by speed and retarget them onto Hammy's bones.
  const MAPPED = [['pelvis', 'root'], ['body', 'pelvis'], ['head', 'body'], ['arm.L', 'body'], ['arm.R', 'body'], ['leg.L', 'pelvis'], ['leg.R', 'pelvis']]
  const qa = useMemo(() => [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()], [])
  const sample = (clip, bone, time, out) => {
    const tr = clip.tracks[bone]; const f = ((time / clip.duration) * clip.frames) % clip.frames
    const i0 = Math.floor(f), i1 = (i0 + 1) % clip.frames, u = f - i0
    qa[3].fromArray(tr, i1 * 4)
    return out.fromArray(tr, i0 * 4).slerp(qa[3], u)
  }
  const sampleY = (clip, time) => { const f = ((time / clip.duration) * clip.frames) % clip.frames; const i0 = Math.floor(f); return MathUtils.lerp(clip.hipsY[i0], clip.hipsY[(i0 + 1) % clip.frames], f - i0) }
  const objNow = useMemo(() => ({}), [])
  const off = useMemo(() => new Vector3(), [])
  // how strongly the Mixamo swing is applied (1 = as authored) and how far the stub travels on its arc
  const BOOST = { 'arm.L': 0.75, 'arm.R': 0.75, 'leg.L': 1.0, 'leg.R': 1.0 }
  const LEVER = { 'arm.L': 0.32, 'arm.R': 0.32, 'leg.L': 0.4, 'leg.R': 0.4 }
  const amplify = (q, k) => {
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
    const ang = 2 * Math.acos(Math.min(1, q.w)), sn = Math.sqrt(Math.max(0, 1 - q.w * q.w))
    if (sn < 1e-5) return q
    const a2 = Math.min(ang * k, 2.4), s2 = Math.sin(a2 / 2) / sn
    return q.set(q.x * s2, q.y * s2, q.z * s2, Math.cos(a2 / 2))
  }
  const driveMixamo = (dt, speed, air) => {
    const C = anim.data.clips
    let wWalk, wRun
    if (speed <= WALK_SPEED) { wWalk = speed / WALK_SPEED; wRun = 0 } else { wWalk = 1; wRun = MathUtils.clamp((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1) }
    if (wWalk < 0.04) wWalk = 0
    s.tIdle = (s.tIdle || 0) + dt
    s.tWalk = (s.tWalk || 0) + dt * Math.max(0.7, speed / WALK_SPEED) * 1.2
    s.tRun = (s.tRun || 0) + dt * Math.max(0.6, speed / RUN_SPEED) * 1.05
    const target = new Quaternion(), inv = new Quaternion()
    objNow.root = rig.restObj.root
    for (const [b, parent] of MAPPED) {
      const bone = rig.bones[b]; if (!bone) continue
      const q = sample(C.idle, b, s.tIdle, qa[0])
      if (wWalk > 0) q.slerp(sample(C.walk, b, s.tWalk, qa[1]), wWalk)
      if (wRun > 0) q.slerp(sample(C.run, b, s.tRun, qa[2]), wRun)
      if (air) q.slerp(new Quaternion(), 0.5)
      const boost = BOOST[b]
      if (boost) amplify(q, boost)
      target.copy(q).multiply(rig.restObj[b])
      inv.copy(objNow[parent] || rig.restObj[parent]).invert()
      bone.quaternion.copy(inv).multiply(target)
      objNow[b] = (objNow[b] || new Quaternion()).copy(target)
      // Hammy's arms and legs are short stubs whose bones sit in their middle, so a rotation alone
      // just spins them in place. Swing them on an arc around a shoulder/hip point above instead.
      const lever = LEVER[b]
      if (lever && rig.restPos[b]) {
        off.set(0, -lever, 0).applyQuaternion(q); off.y += lever
        off.applyQuaternion(inv)
        bone.position.copy(rig.restPos[b]).add(off)
      }
    }
    let hy = sampleY(C.idle, s.tIdle)
    if (wWalk > 0) hy = MathUtils.lerp(hy, sampleY(C.walk, s.tWalk), wWalk)
    if (wRun > 0) hy = MathUtils.lerp(hy, sampleY(C.run, s.tRun), wRun)
    return { bob: hy * PLAYER_HEIGHT * 0.5 }
  }

  const pose = (name, x, y, z) => {
    const b = rig.bones[name]; if (!b) return
    tmpQ.setFromEuler(tmpE.set(x, y, z))
    b.quaternion.copy(rig.rest[name]).premultiply(tmpQ)
  }

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = state.clock.elapsedTime
    const { started, open, ready } = useStore.getState()
    const canMove = started && !open

    // ── movement relative to the camera ──
    let ix = 0, iz = 0
    if (canMove) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1
      if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1
    }
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const len = Math.hypot(ix, iz)
    const target = new Vector3()
    if (len > 0) {
      const sin = Math.sin(s.camYaw), cos = Math.cos(s.camYaw)
      const dx = (ix * cos + iz * sin) / len, dz = (-ix * sin + iz * cos) / len
      target.set(dx, 0, dz).multiplyScalar(run ? RUN_SPEED : WALK_SPEED)
    }
    s.vel.lerp(target, 1 - Math.exp(-dt * (len > 0 ? 9 : 7)))
    const p = player.pos
    p.x += s.vel.x * dt
    p.z += s.vel.z * dt

    // bump into rocks, the well, props
    for (const c of colliders) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + 0.38
      if (d < min && d > 1e-4) { p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min }
    }
    p.x = MathUtils.clamp(p.x, -WORLD_LIMIT, WORLD_LIMIT)
    p.z = MathUtils.clamp(p.z, -WORLD_LIMIT, WORLD_LIMIT)

    // gravity + hop
    const ground = terrain.heightAt(p.x, p.z)
    if (canMove && keys.has('Space') && s.grounded) { s.vy = JUMP_SPEED; s.grounded = false }
    s.vy -= GRAVITY * dt
    p.y += s.vy * dt
    if (p.y <= ground) {
      if (!s.grounded && s.vy < -3) s.land = 1
      p.y = ground; s.vy = 0; s.grounded = true
    } else if (p.y - ground > 0.25) s.grounded = false

    const speed = Math.hypot(s.vel.x, s.vel.z)
    player.speed = speed
    if (speed > 0.3) {
      const want = Math.atan2(s.vel.x, s.vel.z)
      let diff = want - s.facing
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      s.facing += diff * (1 - Math.exp(-dt * 12))
    }
    root.current.position.copy(p)
    root.current.rotation.y = s.facing

    // ── procedural waddle on Hammy Boom's bones ──
    const w = MathUtils.clamp(speed / WALK_SPEED, 0, 1.6)
    s.phase += dt * (4 + speed * 1.55)
    const ph = s.phase
    const air = s.grounded ? 0 : 1
    const mixamo = anim.data && driveMixamo(dt, speed, air)
    if (!mixamo) {
    pose('leg.L', Math.sin(ph) * 0.65 * Math.min(w, 1.2) + air * 0.5, 0, 0)
    pose('leg.R', -Math.sin(ph) * 0.65 * Math.min(w, 1.2) + air * 0.5, 0, 0)
    pose('arm.L', -Math.sin(ph) * 0.55 * w, 0, Math.sin(t * 1.6) * 0.05 - air * 0.6)
    pose('arm.R', Math.sin(ph) * 0.55 * w, 0, -Math.sin(t * 1.6) * 0.05 + air * 0.6)
    pose('pelvis', 0, 0, Math.sin(ph) * 0.1 * Math.min(w, 1))
    pose('body', 0.1 * Math.min(w, 1.3), 0, 0)
    pose('head', Math.sin(t * 0.8) * 0.04 - 0.05 * w, Math.sin(t * 0.5) * 0.08 * (1 - Math.min(w, 1)), 0)
    }
    const flop = Math.sin(ph * 2) * 0.18 * Math.min(w, 1) + Math.sin(t * 1.4) * 0.05 + air * 0.3
    pose('ear.L', 0, 0, -flop)
    pose('ear.R', 0, 0, flop)
    const bob = mixamo ? mixamo.bob : Math.abs(Math.sin(ph)) * 0.09 * Math.min(w, 1.2) + Math.sin(t * 2.2) * 0.012 * (1 - Math.min(w, 1))
    s.land = Math.max(0, s.land - dt * 5)
    const squash = 1 - s.land * 0.18 + air * 0.06
    body.current.position.y = bob
    body.current.scale.set(fit.scale * (2 - squash), fit.scale * squash, fit.scale * (2 - squash))

    // ── interaction: closest Easter egg within reach ──
    let best = null, bestD = 6
    for (const it of interactables) {
      const d = Math.hypot(it.pos.x - p.x, it.pos.z - p.z)
      if (d < (it.radius || 2.8) && d < bestD) { best = it.id; bestD = d }
    }
    useStore.getState().setNearby(canMove ? best : null)

    // ── third-person camera ──
    const look = new Vector3(p.x, p.y + PLAYER_HEIGHT * 0.75, p.z)
    const cp = Math.cos(s.camPitch)
    const want = new Vector3(
      look.x + Math.sin(s.camYaw) * cp * s.camDist,
      look.y + Math.sin(s.camPitch) * s.camDist,
      look.z + Math.cos(s.camYaw) * cp * s.camDist,
    )
    const floor = terrain.heightAt(want.x, want.z) + 0.6
    if (want.y < floor) want.y = floor
    if (!started) {
      // opening shot: drift down out of the sky onto Hammy Boom
      if (ready) s.intro = Math.min(1, s.intro + dt / 6)
      const k = s.intro < 0.5 ? 4 * s.intro ** 3 : 1 - (-2 * s.intro + 2) ** 3 / 2
      const skyPos = new Vector3(p.x, p.y + 14, p.z + 18)
      const skyLook = skyPos.clone().add(new Vector3(sun.x + 0.25, sun.y + 0.12, sun.z).multiplyScalar(100))
      s.camPos.copy(skyPos).lerp(want, k)
      s.introLook.copy(skyLook).lerp(look, k)
      camera.position.copy(s.camPos)
      camera.lookAt(s.introLook)
      if (s.intro >= 1) useStore.getState().start()
    } else {
      s.camPos.lerp(want, 1 - Math.exp(-dt * 8))
      camera.position.copy(s.camPos)
      camera.lookAt(look)
    }

    // keep the sun's shadow box centred on the player
    if (sunLight.current) {
      sunLight.current.position.set(p.x + sun.x * 110, p.y + sun.y * 110, p.z + sun.z * 110)
      sunLight.current.target.position.copy(p)
      sunLight.current.target.updateMatrixWorld()
    }
  })

  useEffect(() => { window.__lastyr = { player, s, store: useStore, rig } }, [])

  // P prints your position in map coordinates (handy for placing Easter eggs).
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'KeyP') {
        const x = +(player.pos.x / WORLD_SCALE).toFixed(1), z = +(player.pos.z / WORLD_SCALE).toFixed(1)
        console.log(`📍 "at": [${x}, ${z}]`)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <group ref={root}>
      <group ref={body} scale={fit.scale}>
        <group position={fit.offset}><primitive object={scene} /></group>
      </group>
    </group>
  )
}
