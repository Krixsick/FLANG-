import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferAttribute, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, MeshDepthMaterial,
  MeshLambertMaterial, PlaneGeometry, Quaternion, RGBADepthPacking, SRGBColorSpace, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COLORS, SUN_DIR } from '../config'
import { colliders } from '../lib/shared'
import { rng } from '../lib/random'

// Feathery leaf-spray texture (acacia / rowan-like fronds), drawn once on a canvas.
function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')
  const R = rng(3)
  const frond = (x0, y0, ang, len) => {
    const steps = 14
    let x = x0, y = y0
    for (let i = 0; i < steps; i++) {
      const t = i / steps
      const a = ang + t * 0.5
      const nx = x + Math.cos(a) * len / steps, ny = y + Math.sin(a) * len / steps
      g.strokeStyle = 'rgba(60,70,30,1)'; g.lineWidth = 2.2 * (1 - t) + 0.6
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke()
      for (const side of [-1, 1]) {
        const la = a + side * (0.95 + R() * 0.25)
        const ll = (len * 0.2) * (1 - t * 0.55)
        const shade = 70 + Math.floor(R() * 55)
        g.fillStyle = `rgb(${shade - 10},${shade + 25},${Math.floor(shade * 0.35)})`
        g.save(); g.translate(nx, ny); g.rotate(la)
        g.beginPath(); g.ellipse(ll / 2, 0, ll / 2, ll * 0.13 + 1.2, 0, 0, Math.PI * 2); g.fill()
        g.restore()
      }
      x = nx; y = ny
    }
  }
  for (let i = 0; i < 6; i++) frond(128 + (R() - 0.5) * 40, 128 + (R() - 0.5) * 40, R() * Math.PI * 2, 95 + R() * 25)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return t
}

function buildTree(seed) {
  const R = rng(seed)
  const up = new Vector3(0, 1, 0)
  const barks = [], clusters = []
  const rv = (s) => new Vector3((R() - 0.5) * s, (R() - 0.5) * s, (R() - 0.5) * s)
  const seg = (a0, b, r0, r1) => {
    // start each piece a little inside the previous one so the joints never show gaps
    const a = a0.clone().addScaledVector(b.clone().sub(a0).normalize(), -r0 * 0.9)
    const len = a.distanceTo(b)
    const g = new CylinderGeometry(r1, r0, len, 8, 1, true)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()))
    const m = a.clone().add(b).multiplyScalar(0.5)
    g.translate(m.x, m.y, m.z)
    barks.push(g)
  }
  const grow = (p, dir, len, r, depth) => {
    const mid = p.clone().addScaledVector(dir, len * 0.5)
    const d2 = dir.clone().add(rv(0.5)).normalize()
    const end = mid.clone().addScaledVector(d2, len * 0.5)
    seg(p, mid, r, r * 0.86); seg(mid, end, r * 0.86, r * 0.72)
    if (depth === 0) { clusters.push({ c: end, r: 1.5 + R() * 0.9 }); return }
    if (depth <= 2 && R() < 0.45) clusters.push({ c: mid, r: 1.1 + R() * 0.6 })
    const n = depth >= 3 ? 3 : 2 + (R() < 0.5 ? 1 : 0)
    const perpBase = new Vector3().crossVectors(d2, Math.abs(d2.y) > 0.9 ? new Vector3(1, 0, 0) : up).normalize()
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + R() * 0.9
      const perp = perpBase.clone().applyAxisAngle(d2, az)
      const tilt = 0.45 + R() * 0.5
      const nd = d2.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(perp, Math.sin(tilt))
      nd.y += 0.18; nd.normalize()
      grow(end, nd, len * (0.66 + R() * 0.14), r * 0.62, depth - 1)
    }
  }
  // root flare + trunk
  seg(new Vector3(0, -0.3, 0), new Vector3(0, 0.6, 0), 0.75, 0.48)
  grow(new Vector3(0, 0.6, 0), new Vector3((R() - 0.5) * 0.35, 1, (R() - 0.5) * 0.35).normalize(), 4.2, 0.48, 4)

  const bark = mergeGeometries(barks)
  // leaf cards around each cluster, with normals pointing outward for soft, rounded canopy lighting
  const cards = []
  const e = new Euler()
  for (const { c, r } of clusters) {
    const k = 7 + Math.floor(R() * 5)
    for (let i = 0; i < k; i++) {
      const size = r * (1.1 + R() * 0.6)
      const g = new PlaneGeometry(size, size)
      g.applyQuaternion(new Quaternion().setFromEuler(e.set(R() * Math.PI, R() * Math.PI * 2, R() * Math.PI)))
      const off = rv(r * 1.2); off.y *= 0.6
      const p = c.clone().add(off)
      g.translate(p.x, p.y, p.z)
      const pos = g.attributes.position, nor = g.attributes.normal
      const v = new Vector3()
      for (let j = 0; j < pos.count; j++) {
        v.fromBufferAttribute(pos, j).sub(c).add(new Vector3(0, r * 0.6, 0)).normalize()
        nor.setXYZ(j, v.x, v.y, v.z)
      }
      cards.push(g)
    }
  }
  const leaves = mergeGeometries(cards)
  leaves.computeBoundingBox()
  const top = leaves.boundingBox.max.y || 1
  const sway = new Float32Array(leaves.attributes.position.count)
  for (let i = 0; i < sway.length; i++) sway[i] = Math.max(0, leaves.attributes.position.getY(i) / top)
  leaves.setAttribute('aSway', new BufferAttribute(sway, 1))
  return { bark, leaves }
}

function leafMaterial(tex) {
  const m = new MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: DoubleSide, color: new Color(COLORS.leaves) })
  const uniforms = { uTime: { value: 0 }, uSun: { value: new Vector3(...SUN_DIR).normalize() }, uGlow: { value: new Color(COLORS.grassGlow) } }
  m.userData.uniforms = uniforms
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSway;\nuniform float uTime;\nvarying vec3 vLW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += sin(uTime * 1.3 + position.y * 0.7 + position.x * 0.4) * 0.09 * aSway;
        transformed.z += cos(uTime * 1.1 + position.y * 0.5 + position.z * 0.4) * 0.07 * aSway;`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSun, uGlow;\nvarying vec3 vLW;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <opaque_fragment>', `
        float back = pow(max(dot(normalize(vLW - cameraPosition), uSun), 0.0), 6.0);
        outgoingLight += uGlow * back * 0.35 * diffuseColor.rgb * 2.0;
        #include <opaque_fragment>`)
  }
  return m
}

export function Trees({ layout }) {
  const parts = useMemo(() => {
    const tex = leafTexture()
    const variants = [11, 29, 47].map(buildTree)
    const barkMat = new MeshLambertMaterial({ color: COLORS.bark })
    const leafMat = leafMaterial(tex)
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: tex, alphaTest: 0.5, side: DoubleSide })
    return { variants, barkMat, leafMat, depth }
  }, [])

  useEffect(() => {
    for (const t of layout.trees) if (!t.scenery) colliders.push({ x: t.x, z: t.z, r: 0.55 * t.s })
  }, [layout])

  useFrame(({ clock }) => { parts.leafMat.userData.uniforms.uTime.value = clock.elapsedTime })

  return layout.trees.map((t, i) => {
    const v = parts.variants[t.variant]
    return (
      <group key={i} position={[t.x, t.y, t.z]} rotation-y={t.ry} scale={t.s}>
        <mesh geometry={v.bark} material={parts.barkMat} castShadow receiveShadow />
        <mesh geometry={v.leaves} material={parts.leafMat} customDepthMaterial={parts.depth} castShadow receiveShadow />
      </group>
    )
  })
}
