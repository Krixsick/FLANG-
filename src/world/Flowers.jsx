import { useMemo } from 'react'
import {
  Color, DoubleSide, DodecahedronGeometry, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial,
  Object3D, Shape, ShapeGeometry, BufferAttribute,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from '../lib/random'

function petalFlower(petals, r) {
  const s = new Shape()
  const steps = petals * 16
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const rr = r * (0.35 + 0.65 * Math.abs(Math.cos((a * petals) / 2)) ** 0.8)
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr
    i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)
  }
  const g = new ShapeGeometry(s)
  g.rotateX(-Math.PI / 2)
  return g
}

const paint = (g, hex) => {
  const c = new Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}

function bushGeometry() {
  const R = rng(5), parts = []
  for (let i = 0; i < 7; i++) {
    const g = new DodecahedronGeometry(0.55 + R() * 0.35, 0)
    g.translate((R() - 0.5) * 1.4, 0.35 + R() * 0.5, (R() - 0.5) * 1.4)
    parts.push(paint(g.index ? g.toNonIndexed() : g, R() < 0.5 ? '#2c3816' : '#3a4a1c'))
  }
  for (let i = 0; i < 12; i++) {
    const g = new IcosahedronGeometry(0.2 + R() * 0.12, 1)
    g.translate((R() - 0.5) * 1.6, 0.7 + R() * 0.55, (R() - 0.5) * 1.6)
    parts.push(paint(g.index ? g.toNonIndexed() : g, ['#8f6bb7', '#a37cc4', '#b48fd0', '#7f5aa6'][i % 4]))
  }
  parts.forEach((p) => { delete p.attributes.uv })
  return mergeGeometries(parts.map((p) => { const q = p.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k); return q }))
}

export function Flowers({ layout }) {
  const meshes = useMemo(() => {
    const R = rng(77)
    const d = new Object3D()
    const out = []
    const mat = new MeshLambertMaterial({ side: DoubleSide, emissive: '#2a0a08' })
    const kinds = [
      { geo: petalFlower(5, 0.16), colors: ['#d8343f', '#e04a5c', '#c92a48', '#ef6a7a'] },
      { geo: petalFlower(6, 0.08), colors: ['#f2c23a', '#f7d65a', '#e8a92c'] },
    ]
    kinds.forEach((k, ki) => {
      const items = layout.flowers.filter((f) => f.kind === ki)
      if (!items.length) return
      const m = new InstancedMesh(k.geo, mat, items.length)
      items.forEach((f, i) => {
        d.position.set(f.x, f.y + f.h, f.z)
        d.rotation.set((R() - 0.5) * 0.9, f.ry, (R() - 0.5) * 0.9)
        d.scale.setScalar(f.s)
        d.updateMatrix()
        m.setMatrixAt(i, d.matrix)
        m.setColorAt(i, new Color(k.colors[Math.floor(R() * k.colors.length)]))
      })
      m.castShadow = false; m.receiveShadow = true
      m.computeBoundingSphere()
      out.push(m)
    })
    if (layout.bushes.length) {
      const bm = new InstancedMesh(bushGeometry(), new MeshLambertMaterial({ vertexColors: true, flatShading: true }), layout.bushes.length)
      layout.bushes.forEach((b, i) => {
        d.position.set(b.x, b.y - 0.15, b.z); d.rotation.set(0, R() * 6.28, 0); d.scale.setScalar(b.s); d.updateMatrix()
        bm.setMatrixAt(i, d.matrix)
      })
      bm.castShadow = true; bm.receiveShadow = true
      bm.computeBoundingSphere()
      out.push(bm)
    }
    return out
  }, [layout])
  return meshes.map((m, i) => <primitive key={i} object={m} />)
}
