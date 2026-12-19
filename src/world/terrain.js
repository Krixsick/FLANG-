import { BufferAttribute, Color, PlaneGeometry, Vector3 } from 'three'
import { WORLD_SCALE, COLORS } from '../config'

// Turns the Blender terrain into a scaled geometry + a fast height lookup.
export function buildTerrain(scene) {
  let mesh
  scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o })
  const geometry = mesh.geometry.clone()
  geometry.scale(WORLD_SCALE, WORLD_SCALE, WORLD_SCALE)
  geometry.computeBoundingBox()
  const bb = geometry.boundingBox

  // Rasterise triangles into a height grid (0.5 unit cells).
  const cell = 0.5
  const minX = bb.min.x, minZ = bb.min.z
  const nx = Math.ceil((bb.max.x - minX) / cell) + 1
  const nz = Math.ceil((bb.max.z - minZ) / cell) + 1
  const grid = new Float32Array(nx * nz).fill(NaN)
  const pos = geometry.attributes.position
  const idx = geometry.index
  const tri = idx ? idx.count / 3 : pos.count / 3
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let t = 0; t < tri; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2)
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - minX) / cell))
    const x1 = Math.min(nx - 1, Math.ceil((Math.max(a.x, b.x, c.x) - minX) / cell))
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) - minZ) / cell))
    const z1 = Math.min(nz - 1, Math.ceil((Math.max(a.z, b.z, c.z) - minZ) / cell))
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
    if (Math.abs(d) < 1e-9) continue
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const px = minX + gx * cell, pz = minZ + gz * cell
      const w0 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / d
      const w1 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / d
      const w2 = 1 - w0 - w1
      if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue
      grid[gz * nx + gx] = w0 * a.y + w1 * b.y + w2 * c.y
    }
  }
  for (let i = 0; i < grid.length; i++) if (Number.isNaN(grid[i])) grid[i] = 0

  const gridHeight = (x, z) => {
    const fx = Math.min(Math.max((x - minX) / cell, 0), nx - 1.001)
    const fz = Math.min(Math.max((z - minZ) / cell, 0), nz - 1.001)
    const ix = Math.floor(fx), iz = Math.floor(fz)
    const tx = fx - ix, tz = fz - iz
    const h00 = grid[iz * nx + ix], h10 = grid[iz * nx + ix + 1]
    const h01 = grid[(iz + 1) * nx + ix], h11 = grid[(iz + 1) * nx + ix + 1]
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz
  }
  // Beyond the Blender terrain: hills that start at the terrain's own edge height and
  // swell into big soft rises, so the world never just ends.
  const vhash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
  const vnoise = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz)
    const a = vhash(ix, iz), b = vhash(ix + 1, iz), c = vhash(ix, iz + 1), d = vhash(ix + 1, iz + 1)
    return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz
  }
  const fbm = (x, z) => { let v = 0, a = 0.5; for (let i = 0; i < 4; i++) { v += a * vnoise(x, z); x *= 2.1; z *= 2.1; a *= 0.5 } return v }
  const ex = Math.min(-bb.min.x, bb.max.x), ez = Math.min(-bb.min.z, bb.max.z)
  const outerHeight = (x, z) => {
    const d = Math.max(Math.abs(x) - ex, Math.abs(z) - ez, 0)
    const edgeH = gridHeight(Math.max(-ex, Math.min(ex, x)), Math.max(-ez, Math.min(ez, z)))
    const t = Math.min(1, d / 50); const k = t * t * (3 - 2 * t)
    return edgeH * (1 - k) + k * (fbm(x * 0.012 + 3.1, z * 0.012 - 1.7) * 30 + d * 0.06 - 4)
  }
  const heightAt = (x, z) => (Math.abs(x) <= ex && Math.abs(z) <= ez ? gridHeight(x, z) : outerHeight(x, z))

  const n = new Vector3()
  const normalAt = (x, z, out = n) => {
    const e = 0.6
    return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize()
  }

  // Soft two-tone ground colours (grass covers most of it).
  geometry.computeVertexNormals()
  const lo = new Color(COLORS.ground), hi = new Color(COLORS.groundHigh), col = new Color()
  const colors = new Float32Array(pos.count * 3)
  const maxH = bb.max.y || 1
  for (let i = 0; i < pos.count; i++) {
    col.copy(lo).lerp(hi, Math.min(1, pos.getY(i) / maxH * 1.3))
    colors.set([col.r, col.g, col.b], i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))

  // outer hills mesh (sits just under the real terrain inside the map)
  const outer = new PlaneGeometry(1000, 1000, 200, 200)
  outer.rotateX(-Math.PI / 2)
  const op = outer.attributes.position
  const ocol = new Float32Array(op.count * 3)
  for (let i = 0; i < op.count; i++) {
    const x = op.getX(i), z = op.getZ(i)
    const inside = Math.abs(x) < ex - 1 && Math.abs(z) < ez - 1
    const y = inside ? gridHeight(x, z) - 0.6 : outerHeight(x, z)
    op.setY(i, y)
    col.copy(lo).lerp(hi, Math.min(1, Math.max(0, y) / (maxH * 2)))
    ocol.set([col.r, col.g, col.b], i * 3)
  }
  outer.setAttribute('color', new BufferAttribute(ocol, 3))
  outer.computeVertexNormals()

  return { geometry, outer, heightAt, normalAt, bounds: bb, maxH, edge: Math.min(ex, ez) }
}
