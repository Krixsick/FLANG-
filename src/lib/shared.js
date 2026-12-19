import { Vector3 } from 'three'

// Mutable state shared between systems every frame (kept out of React on purpose).
export const player = {
  pos: new Vector3(),
  speed: 0,
}

export const keys = new Set()

// { id, type: 'memory' | 'note' | 'well', pos: Vector3, radius }
export const interactables = []

// { x, z, r }
export const colliders = []

// Mixamo clips baked for Hammy Boom's rig (public/anims.json)
export const anim = { data: null }
