import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, Sparkles } from '@react-three/drei'
import { useModel } from '../lib/models'
import {
  AdditiveBlending, Box3, CanvasTexture, Color, DoubleSide, Euler, InstancedMesh, LoopOnce,
  MeshStandardMaterial, Object3D, Quaternion, SRGBColorSpace, ShaderMaterial, Vector3,
} from 'three'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { COLORS, WORLD_SCALE, url } from '../config'
import { colliders } from '../lib/shared'
import { useStore } from '../store'

const firstMesh = (scene) => { let m; scene.traverse((o) => { if (o.isMesh && !m) m = o }); return m }

// Centre a geometry on x/z and put its base at y = 0.
function baseGeometry(scene) {
  const mesh = firstMesh(scene)
  const g = mesh.geometry.clone()
  g.computeBoundingBox()
  const b = g.boundingBox
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
  g.computeBoundingBox()
  return { geometry: g, material: mesh.material, size: g.boundingBox.getSize(new Vector3()) }
}

// Wrap any model so it is `size` tall (or wide) and sits on the ground.
export function Normalized({ object, size, by = 'y', ...props }) {
  const { scale, offset } = useMemo(() => {
    object.updateMatrixWorld(true)
    const box = new Box3().setFromObject(object, true)
    const s = box.getSize(new Vector3())
    const c = box.getCenter(new Vector3())
    const ref = by === 'max' ? Math.max(s.x, s.y, s.z) : s.y
    return { scale: size / ref, offset: [-c.x, -box.min.y, -c.z] }
  }, [object, size, by])
  return (
    <group {...props}>
      <group scale={scale}>
        <group position={offset}><primitive object={object} /></group>
      </group>
    </group>
  )
}

const shadowAll = (o) => o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true } })

// ── Rocks: one InstancedMesh per rock model ──
function RockSet({ name, items }) {
  const { scene } = useModel(name)
  const mesh = useMemo(() => {
    const { geometry, material, size } = baseGeometry(scene)
    const mat = material.clone(); mat.color.set('#8d7a5c'); mat.metalness = 0; mat.roughness = 1
    const m = new InstancedMesh(geometry, mat, items.length)
    const d = new Object3D()
    items.forEach((it, i) => {
      const s = it.s * WORLD_SCALE
      d.position.set(it.x, it.y - size.y * s * 0.4, it.z)
      d.rotation.set(it.rx, it.ry, it.rz)
      d.scale.setScalar(s)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      const r = Math.max(size.x, size.z) * s * 0.42
      if (r > 0.45) colliders.push({ x: it.x, z: it.z, r })
    })
    m.castShadow = true
    m.receiveShadow = true
    m.computeBoundingSphere()
    return m
  }, [scene, items])
  return <primitive object={mesh} />
}

export function Rocks({ layout }) {
  return Object.entries(layout.rocks).map(([name, items]) => <RockSet key={name} name={name} items={items} />)
}

// ── Lavender stepping-stone tiles ──
const TILE_FILES = ['floor_tile_a1', 'floor_tile_b1', 'floor_tile_c1', 'floor_tile_e1', 'floor_tile_f1', 'floor_tile_41']
function TileSet({ file, items, terrain }) {
  const { scene } = useModel(file)
  const mesh = useMemo(() => {
    const { geometry, size } = baseGeometry(scene)
    const material = new MeshStandardMaterial({ color: COLORS.tile, roughness: 0.85, side: DoubleSide })
    const m = new InstancedMesh(geometry, material, Math.max(items.length, 1))
    m.count = items.length
    const d = new Object3D(), up = new Vector3(0, 1, 0), q = new Quaternion(), n = new Vector3()
    const k = 1.15 / Math.max(size.x, size.z)
    items.forEach((it, i) => {
      terrain.normalAt(it.x, it.z, n)
      q.setFromUnitVectors(up, n)
      d.position.set(it.x, it.y + 0.04, it.z)
      d.quaternion.copy(q).multiply(new Quaternion().setFromEuler(new Euler(0, it.rot, 0)))
      d.scale.set(k * it.scale, k, k * it.scale)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    })
    m.receiveShadow = true
    m.computeBoundingSphere()
    return m
  }, [scene, items, terrain])
  return <primitive object={mesh} />
}

export function Tiles({ layout, terrain }) {
  return TILE_FILES.map((f, v) => (
    <TileSet key={f} file={f} terrain={terrain} items={layout.tiles.filter((t) => t.variant === v)} />
  ))
}

// ── A soft light beam so Easter eggs can be spotted from far away ──
const beamMaterial = (color) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  uniforms: { uColor: { value: new Color(color) }, uTime: { value: 0 }, uStrength: { value: 1 } },
  vertexShader: `varying vec2 vUv; varying float vCam; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vCam = length(cameraPosition.xz - (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform vec3 uColor; uniform float uTime, uStrength; varying vec2 vUv; varying float vCam;
    void main(){
      float fade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.6);
      float edge = max(sin(vUv.x * 3.14159), 0.0);
      float pulse = 0.75 + 0.25 * sin(uTime * 2.0 - vUv.y * 6.0);
      float near = smoothstep(3.0, 12.0, vCam); // fade out when you're standing in it
      gl_FragColor = vec4(uColor * fade * edge * pulse * uStrength * near * 0.3, 1.0);
    }`,
})

function Beacon({ color = '#ffd27a', found = false, height = 9 }) {
  const mat = useMemo(() => beamMaterial(color), [color])
  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.elapsedTime
    mat.uniforms.uStrength.value = found ? 0.35 : 1
  })
  return (
    <group>
      <mesh material={mat} position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.35, 0.6, height, 24, 1, true]} />
      </mesh>
      <Sparkles count={found ? 10 : 28} scale={[2.2, 3.2, 2.2]} position={[0, 1.6, 0]} size={4} speed={0.5} color={color} />
    </group>
  )
}

// ── The well (opens the notes) ──
export function Well({ item }) {
  const { scene } = useModel('well3')
  useLayoutEffect(() => shadowAll(scene), [scene])
  useEffect(() => { colliders.push({ x: item.pos.x, z: item.pos.z, r: 1.9 }) }, [item])
  return (
    <group position={item.pos}>
      <Normalized object={scene} size={3.6} />
      <Beacon color="#ffe2a0" height={12} />
    </group>
  )
}

// ── Memory props ──
function Laptop() {
  const gltf = useModel('laptop2')
  const scene = useMemo(() => skeletonClone(gltf.scene), [gltf.scene])
  const group = useRef()
  const { actions, names } = useAnimations(gltf.animations, group)
  useLayoutEffect(() => shadowAll(scene), [scene])
  useEffect(() => {
    const a = actions[names[0]]
    if (!a) return
    a.setLoop(LoopOnce, 1); a.clampWhenFinished = true; a.play()
  }, [actions, names])
  return <group ref={group}><Normalized object={scene} size={1.25} by="max" /></group>
}

function CameraProp() {
  const { scene } = useModel('camera1')
  const s = useMemo(() => scene.clone(), [scene])
  useLayoutEffect(() => shadowAll(s), [s])
  return <Normalized object={s} size={0.85} by="max" />
}

function Orb() {
  return (
    <mesh position={[0, 0.5, 0]} castShadow>
      <icosahedronGeometry args={[0.38, 3]} />
      <meshStandardMaterial color="#fff6d0" emissive="#ffe08a" emissiveIntensity={2.2} roughness={0.4} />
    </mesh>
  )
}

function Pedestal() {
  return (
    <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.75, 0.9, 0.5, 9]} />
      <meshStandardMaterial color="#cfc6f6" roughness={0.9} />
    </mesh>
  )
}

export function MemoryProp({ item }) {
  const found = useStore((s) => s.found.includes(item.id))
  const inner = useRef()
  useEffect(() => { colliders.push({ x: item.pos.x, z: item.pos.z, r: 0.95 }) }, [item])
  useFrame(({ clock }) => {
    if (inner.current) {
      inner.current.position.y = 0.5 + Math.sin(clock.elapsedTime * 1.6 + item.pos.x) * 0.07
      inner.current.rotation.y = clock.elapsedTime * 0.35
    }
  })
  return (
    <group position={item.pos}>
      <Pedestal />
      <group ref={inner}>
        {item.prop === 'laptop' && <Laptop />}
        {item.prop === 'camera' && <CameraProp />}
        {(!item.prop || item.prop === 'orb') && <Orb />}
      </group>
      <Beacon found={found} />
    </group>
  )
}

// ── Floating paper notes ──
function noteTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320
  const g = c.getContext('2d')
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 320)
  g.strokeStyle = '#bcd7f2'; g.lineWidth = 3
  for (let y = 70; y < 300; y += 34) { g.beginPath(); g.moveTo(24, y); g.lineTo(232, y); g.stroke() }
  g.fillStyle = '#ff8fa3'; g.font = '84px serif'; g.textAlign = 'center'; g.fillText('♡', 128, 200)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t
}
let _noteTex
export function NoteProp({ item }) {
  _noteTex = _noteTex || noteTexture()
  const ref = useRef()
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime + item.pos.x
    ref.current.position.y = 1.0 + Math.sin(t * 1.3) * 0.12
    ref.current.rotation.y = t * 0.6
    ref.current.rotation.z = Math.sin(t * 0.9) * 0.15
  })
  return (
    <group position={item.pos}>
      <mesh ref={ref} castShadow>
        <planeGeometry args={[0.5, 0.62]} />
        <meshStandardMaterial map={_noteTex} side={DoubleSide} emissive="#fff3c4" emissiveIntensity={0.35} roughness={1} />
      </mesh>
      <Sparkles count={10} scale={[1.2, 1.8, 1.2]} position={[0, 1, 0]} size={3} speed={0.4} color="#fff7d6" />
    </group>
  )
}

