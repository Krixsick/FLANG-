import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Color } from 'three'
import { COLORS, FOG_DENSITY } from '../config'
import { interactables } from '../lib/shared'
import { useModel } from '../lib/models'
import { useStore } from '../store'
import { buildTerrain } from './terrain'
import { buildLayout } from './layout'
import { Sky } from './Sky'
import { Grass } from './Grass'
import { Trees } from './Trees'
import { Flowers } from './Flowers'
import { Atmosphere } from './Atmosphere'
import { Rocks, Well, MemoryProp, NoteProp } from './Props'
import { House } from './House'
import { Player } from './Player'

const flag = (f) => typeof location !== 'undefined' && location.search.includes(f)

// Darken the ground into dirt along the trails.
function paintTrails(terrain, layout) {
  const pos = terrain.geometry.attributes.position, col = terrain.geometry.attributes.color
  const dirt = new Color(COLORS.dirt), c = new Color()
  for (let i = 0; i < pos.count; i++) {
    const f = layout.pathFactor(pos.getX(i), pos.getZ(i))
    if (f >= 1) continue
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(dirt, 1 - f)
    col.setXYZ(i, c.r, c.g, c.b)
  }
  col.needsUpdate = true
}

export function World() {
  const memories = useStore((s) => s.memories)
  const notes = useStore((s) => s.notes)
  const terrainGltf = useModel('terrain1')
  const terrain = useMemo(() => buildTerrain(terrainGltf.scene), [terrainGltf])
  const layout = useMemo(() => {
    const l = buildLayout(terrain, memories, notes)
    paintTrails(terrain, l)
    return l
  }, [terrain, memories, notes])
  const sunLight = useRef()
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    interactables.length = 0
    interactables.push({ id: 'well', type: 'well', pos: layout.well.pos, radius: 3.6 })
    layout.memoryItems.forEach((m) => interactables.push({ id: m.id, type: 'memory', pos: m.pos, radius: m.prop === 'house' ? 5.2 : 2.6 }))
    layout.noteItems.forEach((n) => interactables.push({ id: n.id, type: 'note', pos: n.pos, radius: 1.8 }))
    const id = requestAnimationFrame(() => {
      try { gl.compile(scene, camera) } catch {}
      setTimeout(() => useStore.getState().setReady(), 400)
    })
    return () => cancelAnimationFrame(id)
  }, [layout])

  return (
    <>
      <fogExp2 attach="fog" args={[COLORS.fog, FOG_DENSITY]} />
      {!flag('nosky') && <Sky />}
      <hemisphereLight args={[COLORS.skyLight, COLORS.groundLight, 1.0]} />
      <directionalLight
        ref={sunLight}
        color={COLORS.sunLight}
        intensity={3.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-camera-near={1}
        shadow-camera-far={240}
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
      />

      <mesh geometry={terrain.geometry} receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      {/* endless meadow beyond the edge, lost in the haze */}
      <mesh geometry={terrain.outer} receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>

      {!flag('nograss') && <Grass terrain={terrain} layout={layout} />}
      {!flag('notrees') && <Trees layout={layout} />}
      <Flowers layout={layout} />
      <Rocks layout={layout} />
      <Well item={layout.well} />
      {!flag('noprops') && layout.memoryItems.map((m) => (m.prop === 'house' ? <House key={m.id} item={m} /> : <MemoryProp key={m.id} item={m} />))}
      {!flag('noprops') && layout.noteItems.map((n) => <NoteProp key={n.id} item={n} />)}
      <Player terrain={terrain} spawn={layout.spawn} sunLight={sunLight} />
      {!flag('nospark') && <Atmosphere />}
    </>
  )
}
