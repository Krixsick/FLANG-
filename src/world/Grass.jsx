import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, MeshLambertMaterial, Object3D, Vector3,
} from 'three'
import { COLORS, GRASS_DENSITY, GRASS_HEIGHT, SUN_DIR, WORLD_LIMIT } from '../config'
import { player } from '../lib/shared'
import { useModel } from '../lib/models'
import { rng } from '../lib/random'

const noise = /* glsl */ `
  float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(gHash(i), gHash(i+vec2(1,0)), u.x), mix(gHash(i+vec2(0,1)), gHash(i+vec2(1,1)), u.x), u.y);
  }`

// Tall golden grass. A Lambert material (so it gets real sun shadows + fog)
// with wind, player push, a root→tip gradient and back-lit glowing tips.
function makeGrassMaterial(bladeH) {
  const m = new MeshLambertMaterial({ side: DoubleSide, color: '#ffffff' })
  const uniforms = {
    uTime: { value: 0 },
    uPlayer: { value: new Vector3() },
    uBladeH: { value: bladeH },
    uRoot: { value: new Color(COLORS.grassRoot) },
    uMid: { value: new Color(COLORS.grassMid) },
    uTip: { value: new Color(COLORS.grassTip) },
    uTipGreen: { value: new Color(COLORS.grassTipGreen) },
    uGlow: { value: new Color(COLORS.grassGlow) },
    uSun: { value: new Vector3(...SUN_DIR).normalize() },
  }
  m.userData.uniforms = uniforms
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aTerrainN;
        attribute float aVar;
        uniform float uTime, uBladeH;
        uniform vec3 uPlayer, uSun;
        varying float vH;
        varying float vVar;
        varying float vHill;
        varying vec3 vGW;
        ${noise}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        transformedNormal = normalize(mat3(viewMatrix) * normalize(aTerrainN + vec3(0.0, 0.45, 0.0)));`)
      .replace('#include <project_vertex>', `
        vec4 gWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vec3 gRoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float gh = clamp(transformed.y / uBladeH, 0.0, 1.0);
        float bend = gh * gh;
        float gust = gNoise(gRoot.xz * 0.03 + vec2(uTime * 0.35, uTime * 0.12));
        float sway = sin(uTime * 1.7 + gRoot.x * 0.21 + gRoot.z * 0.16 + aVar * 3.0) * 0.5 + 0.5;
        vec2 wind = normalize(vec2(1.0, 0.45)) * (0.05 + sway * 0.08 + gust * 0.32);
        gWorld.xz += wind * bend;
        gWorld.y -= length(wind) * bend * 0.3;
        vec2 dP = gRoot.xz - uPlayer.xz;
        float dist = length(dP);
        float push = (1.0 - smoothstep(0.2, 1.3, dist)) * (1.0 - smoothstep(1.0, 2.5, abs(gRoot.y - uPlayer.y)));
        gWorld.xz += (dP / max(dist, 0.001)) * push * 0.55 * bend;
        gWorld.y -= push * 0.35 * bend;
        vH = gh; vVar = aVar; vGW = gWorld.xyz;
        vHill = clamp(dot(aTerrainN, uSun) * 3.0 + 0.35, 0.0, 1.0);
        vec4 mvPosition = viewMatrix * gWorld;
        gl_Position = projectionMatrix * mvPosition;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uRoot, uMid, uTip, uTipGreen, uGlow, uSun;
        varying float vH;
        varying float vVar;
        varying float vHill;
        varying vec3 vGW;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 tipC = mix(uTip, uTipGreen, smoothstep(0.55, 0.9, vVar));
        vec3 gCol = mix(uRoot, uMid, smoothstep(0.0, 0.45, vH));
        gCol = mix(gCol, tipC, smoothstep(0.35, 1.0, vH));
        diffuseColor.rgb = gCol * (0.85 + vVar * 0.3);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);`)
      .replace('#include <opaque_fragment>', `
        float sunLit = clamp(length(reflectedLight.directDiffuse) / (length(diffuseColor.rgb) * 1.6 + 1e-3), 0.0, 1.0);
        float back = pow(max(dot(normalize(vGW - cameraPosition), uSun), 0.0), 3.0);
        outgoingLight += uGlow * (back * 2.2 + 0.32) * vH * vH * sunLit * vHill;
        #include <opaque_fragment>`)
  }
  return m
}

export function Grass({ terrain, layout }) {
  const { scene } = useModel('singular_grass1')

  const { blade, bladeH } = useMemo(() => {
    let mesh
    scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o })
    const g = mesh.geometry.clone()
    g.computeBoundingBox()
    const b = g.boundingBox
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
    const k = GRASS_HEIGHT / (b.max.y - b.min.y)
    g.scale(k * 2.1, k, k * 2.1)
    return { blade: g, bladeH: GRASS_HEIGHT }
  }, [scene])

  const material = useMemo(() => makeGrassMaterial(bladeH), [bladeH])

  const chunks = useMemo(() => {
    const R = rng(42)
    const size = 16
    const out = []
    const dummy = new Object3D()
    const n = new Vector3()
    const reach = WORLD_LIMIT + 36
    for (let cx = -reach; cx < reach; cx += size) {
      for (let cz = -reach; cz < reach; cz += size) {
        const outside = Math.max(Math.abs(cx + size / 2), Math.abs(cz + size / 2)) > WORLD_LIMIT + 10
        const target = Math.floor(size * size * GRASS_DENSITY * (outside ? 0.4 : 1))
        const mats = [], normals = [], vars = []
        for (let i = 0; i < target; i++) {
          const x = cx + R() * size, z = cz + R() * size
          const clear = layout.grassClear(x, z)
          if (clear < 0.05) continue
          const s = (0.55 + R() * 0.75) * (0.45 + clear * 0.55)
          dummy.position.set(x, terrain.heightAt(x, z) - 0.05, z)
          dummy.rotation.set((R() - 0.5) * 0.3, R() * Math.PI * 2, (R() - 0.5) * 0.3)
          dummy.scale.set(s * (0.8 + R() * 0.5), s, s * (0.8 + R() * 0.5))
          dummy.updateMatrix()
          mats.push(dummy.matrix.clone())
          terrain.normalAt(x, z, n)
          normals.push(n.x, n.y, n.z)
          vars.push(R())
        }
        if (!mats.length) continue
        const geo = blade.clone()
        geo.setAttribute('aTerrainN', new InstancedBufferAttribute(new Float32Array(normals), 3))
        geo.setAttribute('aVar', new InstancedBufferAttribute(new Float32Array(vars), 1))
        const mesh = new InstancedMesh(geo, material, mats.length)
        mats.forEach((m, i) => mesh.setMatrixAt(i, m))
        mesh.receiveShadow = true
        mesh.computeBoundingSphere()
        mesh.center = new Vector3(cx + size / 2, 0, cz + size / 2)
        out.push(mesh)
      }
    }
    return out
  }, [blade, material, terrain, layout])

  useEffect(() => () => chunks.forEach((c) => { c.geometry.dispose(); c.dispose() }), [chunks])

  useFrame(({ clock, camera }) => {
    const u = material.userData.uniforms
    u.uTime.value = clock.elapsedTime
    u.uPlayer.value.copy(player.pos)
    for (const c of chunks) {
      const dx = c.center.x - camera.position.x, dz = c.center.z - camera.position.z
      c.visible = dx * dx + dz * dz < 125 * 125
    }
  })

  return chunks.map((c, i) => <primitive key={i} object={c} />)
}
