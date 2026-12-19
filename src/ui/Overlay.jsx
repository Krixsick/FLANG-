import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { openNearby } from '../App'
import { url } from '../config'

function Loader() {
  const progress = useStore((s) => s.progress)
  const ready = useStore((s) => s.ready)
  const blocked = useStore((s) => s.musicBlocked && s.musicOn)
  const [gone, setGone] = useState(false)
  useEffect(() => { if (ready) { const t = setTimeout(() => setGone(true), 3200); return () => clearTimeout(t) } }, [ready])
  if (gone) return null
  const total = 1635
  const done = ready ? total : Math.round(progress * total)
  return (
    <div className={`loader ${ready ? 'loader--out' : ''}`}>
      <div className="loader__glow" />
      <div className="loader__bottom">
        <div className="loader__bar"><div className="loader__fill" style={{ width: `${(done / total) * 100}%` }} /></div>
        <p className="loader__title">{ready ? 'welcome home' : 'loading the meadow'}</p>
        <p className="loader__sub">Preparing To Load Data: {done}/{total}</p>
        {blocked && <p className="loader__tap">click anywhere for sound \u266a</p>}
      </div>
    </div>
  )
}

function MusicButton() {
  const started = useStore((s) => s.started)
  const on = useStore((s) => s.musicOn)
  const toggle = useStore((s) => s.toggleMusic)
  const missing = useStore((s) => s.musicMissing)
  if (!started) return null
  return (
    <>
    {missing && on && <div className="music-note">playing the meadow tune · song file missing</div>}
    <button className={`music ${on ? 'is-on' : ''}`} onClick={toggle} aria-label={on ? 'Turn music off' : 'Turn music on'}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M9 18.5a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .1 1.5.4V5.2l11-2.2v12.5a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .1 1.5.4V7.3l-9 1.8v9.4z" fill="currentColor" />
        {!on && <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />}
      </svg>
    </button>
    </>
  )
}

function Prompt() {
  const nearby = useStore((s) => s.nearby)
  const memories = useStore((s) => s.memories)
  if (!nearby) return null
  let label = 'open'
  if (nearby === 'well') label = 'look into the well'
  else if (nearby.startsWith('note-')) label = 'read the note'
  else label = memories.find((m) => m.id === nearby)?.title || 'open'
  return (
    <button className="prompt" onClick={openNearby}>
      <span className="prompt__key">E</span>{label}
    </button>
  )
}

function Slideshow({ photos, audio }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % photos.length), 4200)
    return () => clearInterval(id)
  }, [photos.length])
  return (
    <div className="slides">
      {photos.map((p, k) => (
        <img key={p} src={url(p)} className={`slides__img ${k === i ? 'is-on' : ''} ${k % 2 ? 'pan-b' : 'pan-a'}`} alt="" />
      ))}
      {audio && <audio src={url(audio)} autoPlay />}
    </div>
  )
}

function MemoryCard({ memory }) {
  const hasVideo = !!memory.video
  const hasPhotos = memory.photos?.length > 0
  const single = !hasVideo && memory.photos?.length === 1
  return (
    <div className={`polaroid ${single ? 'polaroid--photo' : ''}`}>
      <div className="polaroid__media">
        {hasVideo && <video src={url(memory.video)} autoPlay controls playsInline />}
        {single && <img className="polaroid__img" src={url(memory.photos[0])} alt={memory.title} />}
        {!hasVideo && hasPhotos && !single && <Slideshow photos={memory.photos} audio={memory.audio} />}
        {!hasVideo && !hasPhotos && (
          <div className="polaroid__empty">
            <p>this memory is still empty</p>
            <code>public/{memory.video || `memories/${memory.id}.mp4`}</code>
            <span>drop the edit there and set <b>"video"</b> in memories.json</span>
          </div>
        )}
      </div>
      <div className="polaroid__caption">
        <h2>{memory.title}</h2>
        {memory.caption && <p>{memory.caption}</p>}
      </div>
    </div>
  )
}

function NoteCard({ note, tilt = 0 }) {
  return (
    <div className="paper" style={{ '--tilt': `${tilt}deg` }}>
      {note.to && <span className="paper__to">to {note.to},</span>}
      <p>{note.text || '\u00a0'}</p>
      {note.from && <span className="paper__from">— {note.from}</span>}
    </div>
  )
}

function Modal() {
  const open = useStore((s) => s.open)
  const close = useStore((s) => s.close)
  const memories = useStore((s) => s.memories)
  const notes = useStore((s) => s.notes)
  if (!open) return null
  let content = null
  if (open.type === 'memory') {
    const m = memories.find((x) => x.id === open.id)
    content = m && <MemoryCard memory={m} />
  } else if (open.type === 'note') {
    const n = notes[+open.id.split('-')[1]]
    content = n && <NoteCard note={n} tilt={-2} />
  } else if (open.type === 'well') {
    content = (
      <div className="well">
        <h2 className="well__title">the wishing well</h2>
        <p className="well__sub">the notes we leave behind for everyone</p>
        <div className="well__grid">
          {notes.map((n, i) => <NoteCard key={i} note={n} tilt={((i * 37) % 7) - 3} />)}
        </div>
      </div>
    )
  }
  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal__body">{content}</div>
      <button className="modal__close" onClick={close}>close · esc</button>
    </div>
  )
}

function Hint() {
  const started = useStore((s) => s.started)
  const [show, setShow] = useState(true)
  useEffect(() => { if (started) { const t = setTimeout(() => setShow(false), 9000); return () => clearTimeout(t) } }, [started])
  if (!started || !show) return null
  return <div className="hint">wasd to walk · shift to run · space to hop · drag to look · e to open</div>
}

export function Overlay() {
  return (
    <>
      <MusicButton />
      <Prompt />
      <Modal />
      <Loader />
      <Hint />
    </>
  )
}
