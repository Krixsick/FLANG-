import { create } from 'zustand'

const loadFound = () => {
  try { return JSON.parse(localStorage.getItem('lastyr-found') || '[]') } catch { return [] }
}

export const useStore = create((set, get) => ({
  ready: false,
  modelsLoaded: false,
  progress: 0,
  started: false,
  musicOn: true,
  musicBlocked: false,
  musicMissing: false,
  nearby: null, // id of the closest interactable
  open: null, // { type: 'memory' | 'note' | 'well', id }
  found: loadFound(),
  memories: [],
  notes: [],

  setData: (memories, notes) => set({ memories, notes }),
  setReady: () => set({ ready: true }),
  setProgress: (progress) => set({ progress }),
  setModelsLoaded: () => set({ modelsLoaded: true }),
  start: () => set({ started: true }),
  setNearby: (id) => { if (get().nearby !== id) set({ nearby: id }) },
  openItem: (item) => {
    set({ open: item })
    if (item.type === 'memory') {
      const found = [...new Set([...get().found, item.id])]
      try { localStorage.setItem('lastyr-found', JSON.stringify(found)) } catch {}
      set({ found })
    }
  },
  close: () => set({ open: null }),
  toggleMusic: () => set((s) => ({ musicOn: !s.musicOn })),
}))
