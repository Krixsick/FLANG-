import { useEffect, useMemo } from 'react'
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, MeshLambertMaterial, MeshStandardMaterial } from 'three'
import { Sparkles } from '@react-three/drei'
import { colliders } from '../lib/shared'

// A little cottage with warm glowing windows. Walk up to it and press E to play the house video.
function roofGeometry(w, d, h) {
  // gable roof: triangular prism with eaves
  const x = w / 2, z = d / 2
  const v = [
    -x, 0, -z, x, 0, -z, 0, h, -z,
    -x, 0, z, 0, h, z, x, 0, z,
    -x, 0, -z, 0, h, -z, 0, h, z, -x, 0, -z, 0, h, z, -x, 0, z,
    x, 0, -z, x, 0, z, 0, h, z, x, 0, -z, 0, h, z, 0, h, -z,
  ]
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

export function House({ item }) {
  const mats = useMemo(() => ({
    wall: new MeshLambertMaterial({ color: '#e2cda6' }),
    trim: new MeshLambertMaterial({ color: '#6b4426' }),
    roof: new MeshLambertMaterial({ color: '#7d3b26', side: 2 }),
    stone: new MeshLambertMaterial({ color: '#8b7d6a' }),
    glow: new MeshStandardMaterial({ color: '#ffd08a', emissive: '#ffb347', emissiveIntensity: 2.6 }),
    door: new MeshLambertMaterial({ color: '#4a2c17' }),
  }), [])
  const roof = useMemo(() => roofGeometry(7.4, 6.2, 2.9), [])
  useEffect(() => { colliders.push({ x: item.pos.x, z: item.pos.z, r: 3.6 }) }, [item])
  const W = 6.4, D = 5.2, H = 3.3
  const win = (x, y, z, ry = 0) => (
    <group position={[x, y, z]} rotation-y={ry}>
      <mesh material={mats.trim}><boxGeometry args={[1.25, 1.15, 0.12]} /></mesh>
      <mesh material={mats.glow} position-z={0.05}><boxGeometry args={[1.0, 0.9, 0.06]} /></mesh>
      <mesh material={mats.trim} position-z={0.09}><boxGeometry args={[0.07, 0.9, 0.04]} /></mesh>
      <mesh material={mats.trim} position-z={0.09}><boxGeometry args={[1.0, 0.07, 0.04]} /></mesh>
    </group>
  )
  return (
    <group position={item.pos} rotation-y={0.35}>
      {/* stone footing so it sits nicely on slopes */}
      <mesh material={mats.stone} position-y={-0.2} castShadow receiveShadow><boxGeometry args={[W + 0.4, 0.9, D + 0.4]} /></mesh>
      <mesh material={mats.wall} position-y={H / 2 + 0.2} castShadow receiveShadow><boxGeometry args={[W, H, D]} /></mesh>
      <mesh geometry={roof} material={mats.roof} position-y={H + 0.2} castShadow receiveShadow />
      {/* chimney */}
      <mesh material={mats.stone} position={[1.7, H + 2.2, -0.9]} castShadow><boxGeometry args={[0.7, 2.2, 0.7]} /></mesh>
      {/* front: door + two windows */}
      <mesh material={mats.door} position={[0, 1.25, D / 2 + 0.04]} castShadow><boxGeometry args={[1.1, 2.1, 0.1]} /></mesh>
      <mesh material={mats.glow} position={[0.36, 1.3, D / 2 + 0.1]}><sphereGeometry args={[0.06, 8, 8]} /></mesh>
      {win(-1.9, 2.0, D / 2 + 0.02)}
      {win(1.9, 2.0, D / 2 + 0.02)}
      {win(-W / 2 - 0.02, 2.0, 0, -Math.PI / 2)}
      {win(W / 2 + 0.02, 2.0, 0, Math.PI / 2)}
      {/* porch lamp + step */}
      <mesh material={mats.stone} position={[0, 0.15, D / 2 + 0.7]} receiveShadow><boxGeometry args={[1.8, 0.3, 0.9]} /></mesh>
      <mesh material={mats.glow} position={[0.95, 2.6, D / 2 + 0.15]}><sphereGeometry args={[0.14, 12, 12]} /></mesh>
      <pointLight position={[0, 2.4, D / 2 + 1.2]} color="#ffb85c" intensity={6} distance={9} decay={2} />
      <Sparkles count={24} scale={[6, 3, 3]} position={[0, 2.2, D / 2 + 1.5]} size={3} speed={0.3} color="#ffd98a" />
    </group>
  )
}
