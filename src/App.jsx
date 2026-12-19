import { Suspense, useEffect, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { World } from './world/World'
import { Overlay } from './ui/Overlay'
import { useStore } from './store'
import { anim, keys } from './lib/shared'
import { FALLBACK_MUSIC, MUSIC, url } from './config'
import { loadModels } from './lib/models'

const NO_FX = typeof location !== 'undefined' && location.search.includes('nofx')

function useInput() {
  useEffect(() => {
    const down = (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
      keys.add(e.code)
      const st = useStore.getState()
      if (e.code === 'KeyE' && st.started && !st.open && st.nearby) openNearby()
      if (e.code === 'Escape' && st.open) st.close()
      if (e.code === 'KeyM') st.toggleMusic()
    }
    const up = (e) => keys.delete(e.code)
    const blur = () => keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
}

export function openNearby() {
  const st = useStore.getState()
  const id = st.nearby
  if (!id) return
  const type = id === 'well' ? 'well' : id.startsWith('note-') ? 'note' : 'memory'
  st.openItem({ type, id })
}

// Background music: starts as soon as the page opens. Browsers only allow sound after the
// first click or key press, so if it's blocked it starts on the very first interaction.
function useMusic() {
  const audio = useRef(null)
  const musicOn = useStore((s) => s.musicOn)
  const open = useStore((s) => s.open)
  useEffect(() => {
    const a = new Audio(url(MUSIC))
    a.loop = true
    a.volume = 0.55
    a.preload = 'auto'
    a.addEventListener('error', () => {
      if (a.src.includes(FALLBACK_MUSIC)) return
      useStore.setState({ musicMissing: true })
      a.src = url(FALLBACK_MUSIC)
      if (useStore.getState().musicOn) a.play().catch(() => {})
    })
    audio.current = a
    const unlock = () => {
      if (!useStore.getState().musicOn) return cleanup()
      a.play().then(() => { useStore.setState({ musicBlocked: false }); cleanup() }).catch(() => {})
    }
    const evts = ['pointerdown', 'keydown', 'touchstart']
    const cleanup = () => evts.forEach((e) => window.removeEventListener(e, unlock, true))
    a.play().then(() => useStore.setState({ musicBlocked: false })).catch(() => {
      useStore.setState({ musicBlocked: true })
      evts.forEach((e) => window.addEventListener(e, unlock, true))
    })
    return () => { cleanup(); a.pause() }
  }, [])
  useEffect(() => {
    const a = audio.current
    if (!a) return
    if (musicOn) a.play().then(() => useStore.setState({ musicBlocked: false })).catch(() => {})
    else a.pause()
  }, [musicOn])
  useEffect(() => {
    const a = audio.current
    if (!a) return
    const target = open?.type === 'memory' ? 0.06 : 0.55
    let raf
    const step = () => {
      a.volume += (target - a.volume) * 0.08
      if (Math.abs(target - a.volume) > 0.005) raf = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(raf)
  }, [open, musicOn])
}

export default function App() {
  const setData = useStore((s) => s.setData)
  const hasData = useStore((s) => s.modelsLoaded && (s.memories.length > 0 || s.notes.length > 0))
  useInput()
  useMusic()

  useEffect(() => {
    Promise.all([
      fetch(url('memories/memories.json')).then((r) => r.json()).catch(() => []),
      fetch(url('notes.json')).then((r) => r.json()).catch(() => []),
      fetch(url('anims.json')).then((r) => r.json()).catch(() => null),
    ]).then(([m, n, a]) => { anim.data = a; setData(m, n) })
    const st = useStore.getState()
    loadModels((v) => st.setProgress(v * 0.9)).then(st.setModelsLoaded).catch((e) => console.error('model load failed', e))
  }, [])

  return (
    <>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        camera={{ fov: 55, near: 0.1, far: 1000, position: [0, 6, 10] }}
      >
        <Suspense fallback={null}>
          {hasData && <World />}
          {!NO_FX && <EffectComposer multisampling={4}>
            {!location.search.includes('nobloom') && <Bloom mipmapBlur luminanceThreshold={0.72} luminanceSmoothing={0.3} intensity={0.85} radius={0.8} />}
            <Vignette offset={0.28} darkness={0.62} />
            {!location.search.includes('notm') && <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />}
          </EffectComposer>}
        </Suspense>
      </Canvas>
      <Overlay />
    </>
  )
}
