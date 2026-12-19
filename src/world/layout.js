import { Vector3 } from 'three'
import { WORLD_SCALE, LANDMARKS, WORLD_LIMIT } from '../config'
import { rng } from '../lib/random'

const toWorld = ([x, z]) => [x * WORLD_SCALE, z * WORLD_SCALE]

// Decides where everything goes: dirt trails, trees, rocks, flowers, landmarks, notes.
export function buildLayout(terrain, memories, notes) {
  const R = rng(20260518)
  const H = terrain.heightAt
  const at = (xz, lift = 0) => { const [x, z] = toWorld(xz); return new Vector3(x, H(x, z) + lift, z) }

  const spawn = at(LANDMARKS.spawn)
  const well = { id: 'well', type: 'well', pos: at(LANDMARKS.well) }
  const memoryItems = memories.map((m) => ({ ...m, type: 'memory', pos: at(m.at) }))
  const noteItems = notes.map((n, i) => ({ ...n, id: `note-${i}`, type: 'note' })).filter((n) => n.at).map((n) => ({ ...n, pos: at(n.at) }))

  // ── winding dirt trails from spawn to every landmark ──
  const path = []
  const hash = new Map()
  const cellOf = (x, z) => `${Math.floor(x / 3)},${Math.floor(z / 3)}`
  for (const target of [well, ...memoryItems]) {
    const sx = spawn.x, sz = spawn.z, tx = target.pos.x, tz = target.pos.z
    const len = Math.hypot(tx - sx, tz - sz)
    const bend = (R() - 0.5) * 0.45 * len
    const cx = (sx + tx) / 2 + (-(tz - sz) / len) * bend
    const cz = (sz + tz) / 2 + ((tx - sx) / len) * bend
    const steps = Math.floor(len / 0.7)
    const wob = R() * 10
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      let x = (1 - t) ** 2 * sx + 2 * (1 - t) * t * cx + t * t * tx
      let z = (1 - t) ** 2 * sz + 2 * (1 - t) * t * cz + t * t * tz
      x += Math.sin(t * 9 + wob) * 1.2; z += Math.cos(t * 7 + wob) * 1.2
      const w = 0.55 + 0.35 * Math.sin(t * 13 + wob) ** 2
      if (Math.hypot(x - sx, z - sz) < 4.5) continue
      path.push([x, z, w])
      const k = cellOf(x, z); if (!hash.has(k)) hash.set(k, []); hash.get(k).push([x, z, w])
    }
  }
  // 0 on the trail, 1 well away from it
  const pathFactor = (x, z) => {
    const gx = Math.floor(x / 3), gz = Math.floor(z / 3)
    let best = 9
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = hash.get(`${gx + i},${gz + j}`); if (!list) continue
      for (const [px, pz, w] of list) best = Math.min(best, Math.hypot(px - x, pz - z) / w)
    }
    return Math.min(1, Math.max(0, (best - 0.4) / 0.6))
  }

  const landmarks = [
    { pos: well.pos, r: 3.4 },
    ...memoryItems.map((m) => ({ pos: m.pos, r: m.prop === 'house' ? 5.5 : 1.7 })),
    { pos: spawn, r: 1.2 },
  ]
  const nearLandmark = (x, z, extra = 0) => landmarks.some((l) => (l.pos.x - x) ** 2 + (l.pos.z - z) ** 2 < (l.r + extra) ** 2)
  const freeSpot = (x, z, pathGap, landGap) => Math.abs(x) < WORLD_LIMIT - 3 && Math.abs(z) < WORLD_LIMIT - 3 && pathFactor(x, z) >= (pathGap ? 1 : 0.6) && !nearLandmark(x, z, landGap)

  // ── trees: a few big ones near the path and on slopes, plus distant groves ──
  const trees = []
  const tryTree = (x, z, s) => {
    if (!freeSpot(x, z, true, 5)) return false
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 9)) return false
    trees.push({ x, z, y: H(x, z), s, ry: R() * Math.PI * 2, variant: trees.length % 3 })
    return true
  }
  // one hero tree close to spawn, like the reference shot
  for (let k = 0; k < 40 && !tryTree(spawn.x + 6 + R() * 4, spawn.z - 7 - R() * 4, 1.15); k++);
  let guard = 0
  while (trees.length < 26 && guard++ < 4000) {
    const along = path[Math.floor(R() * path.length)]
    const ang = R() * Math.PI * 2, d = 6 + R() * 10
    const [x, z] = R() < 0.55 ? [along[0] + Math.cos(ang) * d, along[1] + Math.sin(ang) * d] : [(R() * 2 - 1) * (WORLD_LIMIT - 6), (R() * 2 - 1) * (WORLD_LIMIT - 6)]
    tryTree(x, z, 0.75 + R() * 0.5)
  }

  // scenery groves out past the invisible wall
  guard = 0
  while (guard++ < 400 && trees.length < 60) {
    const x = (R() * 2 - 1) * 150, z = (R() * 2 - 1) * 150
    const m = Math.max(Math.abs(x), Math.abs(z))
    if (m < WORLD_LIMIT + 8) continue
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 12)) continue
    trees.push({ x, z, y: H(x, z), s: 0.9 + R() * 0.6, ry: R() * Math.PI * 2, variant: trees.length % 3, scenery: true })
  }

  // ── rocks: sparse, half-buried, clustered around tree roots and trail edges ──
  const rockSpecs = [
    ['large_rock_a1', 2, 0.6, 1.1], ['large_rock_b1', 2, 0.6, 1.1], ['large_rock_c1', 2, 0.6, 1.1],
    ['medium_rock_a1', 4, 0.7, 1.3], ['medium_rock_b1', 4, 0.7, 1.3], ['medium_rock_c1', 4, 0.7, 1.3],
    ['small_rock1', 10, 0.9, 1.8], ['small_rock2', 10, 1, 2], ['small_rock_c1', 10, 1, 2],
  ]
  const rocks = {}
  for (const [name, count, s0, s1] of rockSpecs) {
    rocks[name] = []
    let tries = 0
    while (rocks[name].length < count && tries++ < 2000) {
      let x, z
      if (R() < 0.6 && trees.length) {
        const t = trees[Math.floor(R() * trees.length)]; const a = R() * Math.PI * 2, d = 1.6 + R() * 3
        x = t.x + Math.cos(a) * d; z = t.z + Math.sin(a) * d
      } else {
        const p = path[Math.floor(R() * path.length)]; const a = R() * Math.PI * 2, d = 1.4 + R() * 2
        x = p[0] + Math.cos(a) * d; z = p[1] + Math.sin(a) * d
      }
      if (!freeSpot(x, z, false, 2.5) || pathFactor(x, z) < 0.7) continue
      rocks[name].push({ x, z, y: H(x, z), s: s0 + R() * (s1 - s0), ry: R() * Math.PI * 2, rx: (R() - 0.5) * 0.5, rz: (R() - 0.5) * 0.5 })
    }
  }

  // ── flower patches ──
  const flowers = []
  for (let p = 0; p < 34; p++) {
    const cx = (R() * 2 - 1) * (WORLD_LIMIT - 6), cz = (R() * 2 - 1) * (WORLD_LIMIT - 6)
    const kind = R() < 0.6 ? 0 : 1 // 0 red/pink, 1 small yellow
    const n = 10 + Math.floor(R() * 22)
    for (let i = 0; i < n; i++) {
      const x = cx + (R() - 0.5) * 7, z = cz + (R() - 0.5) * 7
      if (pathFactor(x, z) < 0.8 || nearLandmark(x, z, 0.5)) continue
      flowers.push({ x, z, y: H(x, z), kind, s: 0.7 + R() * 0.6, ry: R() * Math.PI * 2, h: 0.45 + R() * 0.45 })
    }
  }
  // a few hydrangea bushes at tree feet
  const bushes = trees.filter(() => R() < 0.55).map((t) => {
    const a = R() * Math.PI * 2
    const x = t.x + Math.cos(a) * 3.2, z = t.z + Math.sin(a) * 3.2
    return { x, z, y: H(x, z), s: 0.8 + R() * 0.5 }
  }).filter((b) => pathFactor(b.x, b.z) > 0.8)

  const grassClear = (x, z) => (nearLandmark(x, z, -0.7) ? 0 : pathFactor(x, z))

  return { spawn, well, memoryItems, noteItems, path, pathFactor, trees, rocks, flowers, bushes, grassClear, tiles: [] }
}
