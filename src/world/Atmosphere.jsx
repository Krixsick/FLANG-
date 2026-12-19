import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Sparkles } from '@react-three/drei'
import { CanvasTexture, Color, DoubleSide, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from 'three'
import { player } from '../lib/shared'
import { rng } from '../lib/random'

function wingTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.beginPath(); g.ellipse(34, 24, 26, 18, -0.3, 0, Math.PI * 2); g.fill()
  g.beginPath(); g.ellipse(26, 46, 16, 12, 0.4, 0, Math.PI * 2); g.fill()
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t
}

// White butterflies drifting around wherever Hammy Boom is.
function Butterflies({ count = 9 }) {
  const items = useMemo(() => {
    const R = rng(9)
    const tex = wingTexture()
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: DoubleSide, color: new Color(1.6, 1.55, 1.4), toneMapped: false })
    const wing = new PlaneGeometry(0.22, 0.22); wing.translate(0.11, 0, 0); wing.rotateX(-Math.PI / 2)
    return Array.from({ length: count }, () => ({
      mat, wing, ox: (R() - 0.5) * 26, oz: (R() - 0.5) * 26, oy: 1 + R() * 2.5, ph: R() * 10, sp: 0.25 + R() * 0.3,
    }))
  }, [count])
  const refs = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    items.forEach((b, i) => {
      const g = refs.current[i]; if (!g) return
      const a = t * b.sp + b.ph
      const x = player.pos.x + b.ox + Math.sin(a) * 4, z = player.pos.z + b.oz + Math.cos(a * 0.8) * 4
      g.position.set(x, player.pos.y + b.oy + Math.sin(a * 3) * 0.4, z)
      g.rotation.y = -a + Math.PI / 2
      const flap = Math.sin(t * 16 + b.ph) * 1.0
      g.children[0].rotation.z = flap; g.children[1].rotation.z = -flap
    })
  })
  return items.map((b, i) => (
    <group key={i} ref={(el) => (refs.current[i] = el)}>
      <mesh geometry={b.wing} material={b.mat} />
      <mesh geometry={b.wing} material={b.mat} scale-x={-1} />
    </group>
  ))
}

// A few leaves tumbling through the warm air.
function FallingLeaves({ count = 70 }) {
  const { mesh, data } = useMemo(() => {
    const R = rng(13)
    const m = new InstancedMesh(new PlaneGeometry(0.13, 0.07), new MeshLambertMaterial({ side: DoubleSide, color: '#7a4a1c', emissive: '#2a1404' }), count)
    m.frustumCulled = false
    const data = Array.from({ length: count }, () => ({ x: (R() - 0.5) * 40, y: R() * 12, z: (R() - 0.5) * 40, s: 0.3 + R() * 0.5, ph: R() * 10 }))
    return { mesh: m, data }
  }, [count])
  const d = useMemo(() => new Object3D(), [])
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    data.forEach((l, i) => {
      l.y -= l.s * dt
      l.x += (0.6 + Math.sin(t + l.ph) * 0.4) * dt
      if (l.y < 0) { l.y = 12; l.x = (Math.random() - 0.5) * 40; l.z = (Math.random() - 0.5) * 40 }
      d.position.set(player.pos.x + l.x, player.pos.y + l.y, player.pos.z + l.z)
      d.rotation.set(t * 2 + l.ph, t * 1.3 + l.ph, t * 0.7)
      d.updateMatrix()
      mesh.setMatrixAt(i, d.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

function Pollen() {
  const ref = useRef()
  useFrame(() => { if (ref.current) ref.current.position.copy(player.pos) })
  return (
    <group ref={ref}>
      <Sparkles count={90} scale={[36, 8, 36]} position={[0, 3, 0]} size={2.6} speed={0.2} opacity={0.9} color="#ffd98a" />
    </group>
  )
}

export function Atmosphere() {
  return (
    <>
      <Butterflies />
      <FallingLeaves />
      <Pollen />
    </>
  )
}
