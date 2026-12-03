import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

function TextDoor({ text }) {
  return <p className="door-text">{text}</p>
}

function PhotoDoor({ image, alt, caption }) {
  return (
    <figure className="door-photo">
      {image ? (
        <img src={image} alt={alt ?? ''} />
      ) : (
        <div className="door-photo-placeholder" aria-hidden="true">
          Foto volgt
        </div>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

// Foto die even over het scherm verschijnt bij een fout antwoord. Weg na een paar seconden of met een tik.
function WrongPopup({ image, alt, caption, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500)
    return () => clearTimeout(t)
  }, [onClose])

  return createPortal(
    <div className="quiz-oops" onClick={onClose} role="status">
      <figure className="quiz-oops-card">
        <img src={image} alt={alt ?? ''} />
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    </div>,
    document.body,
  )
}

// Confetti bij een juist antwoord: een regen van kleurige snippers die na een paar seconden weer weg is
const CONFETTI_COLORS = ['#c0392b', '#d4af37', '#1e8449', '#f5f5f5', '#e67e22', '#2e86c1']
const CONFETTI = Array.from({ length: 70 }, (_, i) => {
  const r = (n) => {
    const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  return {
    left: r(1) * 100,
    delay: r(2) * 0.6,
    duration: 2.2 + r(3) * 1.4,
    drift: (r(4) - 0.5) * 160,
    spin: (r(5) > 0.5 ? 1 : -1) * (360 + r(6) * 540),
    w: 6 + r(7) * 6,
    h: 8 + r(8) * 8,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    round: r(9) > 0.75,
  }
})

function Confetti() {
  const [done, setDone] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setDone(true), 4500)
    return () => clearTimeout(t)
  }, [])
  if (done) return null
  return createPortal(
    <div className="confetti" aria-hidden="true">
      {CONFETTI.map((c, i) => (
        <span
          key={i}
          style={{
            left: `${c.left}%`,
            width: c.w,
            height: c.round ? c.w : c.h,
            borderRadius: c.round ? '50%' : 2,
            background: c.color,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.duration}s`,
            '--drift': `${c.drift}px`,
            '--spin': `${c.spin}deg`,
          }}
        />
      ))}
    </div>,
    document.body,
  )
}

function QuizDoor({ question, options, answer, explanation, wrong }) {
  const [picked, setPicked] = useState(null)
  const [oops, setOops] = useState(0) // telt de foute pogingen; 0 = geen foto
  const solved = picked === answer

  const pick = (i) => {
    setPicked(i)
    if (i !== answer && wrong?.image) setOops((n) => n + 1)
  }

  return (
    <div className="door-quiz">
      <p className="door-quiz-question">{question}</p>
      <div className="door-quiz-options">
        {options.map((option, i) => {
          const state = picked === null ? '' : i === answer && solved ? 'is-correct' : i === picked ? 'is-wrong' : ''
          return (
            <button
              key={i}
              className={`door-quiz-option ${state}`}
              onClick={() => pick(i)}
              disabled={solved}
            >
              {option}
            </button>
          )
        })}
      </div>
      <p className="door-quiz-feedback" role="status">
        {picked === null ? '' : solved ? explanation || 'Juist!' : 'Helaas, probeer nog eens!'}
      </p>
      {solved && <Confetti />}
      {oops > 0 && <WrongPopup key={oops} {...wrong} onClose={() => setOops(0)} />}
    </div>
  )
}

// Schuifpuzzel: de foto in vakjes, één vakje leeg. Tik op een stukje naast het lege vakje om het te verschuiven.
const neighbours = (p, size) => {
  const r = Math.floor(p / size)
  const c = p % size
  return [
    r > 0 && p - size,
    r < size - 1 && p + size,
    c > 0 && p - 1,
    c < size - 1 && p + 1,
  ].filter((x) => x !== false)
}

// Husselen met echte schuifzetten vanaf de opgeloste puzzel, zo is hij altijd op te lossen
function shuffled(size) {
  const n = size * size
  const tiles = Array.from({ length: n }, (_, i) => i)
  let empty = n - 1
  let prev = -1
  for (let k = 0; k < 150 || tiles.every((t, i) => t === i); k++) {
    const options = neighbours(empty, size).filter((p) => p !== prev)
    const next = options[Math.floor(Math.random() * options.length)]
    ;[tiles[empty], tiles[next]] = [tiles[next], tiles[empty]]
    prev = empty
    empty = next
  }
  return tiles
}

// Hint: zoek de kortste oplossing vanaf de huidige stand (A* met de "Manhattan-afstand" als schatting).
// Geeft de plekken terug waarop je na elkaar moet tikken. Voor 3×3 is dit altijd de kortste weg;
// voor grotere puzzels zoekt hij sneller een goede (niet per se de kortste) weg.
function solvePuzzle(start, size) {
  const n = size * size
  const empty = n - 1
  const weight = size === 3 ? 1 : 1.8
  const h = (t) => {
    let d = 0
    for (let p = 0; p < n; p++) {
      if (t[p] === empty) continue
      d += Math.abs(Math.floor(p / size) - Math.floor(t[p] / size)) + Math.abs((p % size) - (t[p] % size))
    }
    return d
  }
  // kleine binaire heap op f-waarde
  const heap = []
  const push = (node) => {
    heap.push(node)
    let i = heap.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (heap[up].f <= heap[i].f) break
      ;[heap[up], heap[i]] = [heap[i], heap[up]]
      i = up
    }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()
    if (heap.length) {
      heap[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < heap.length && heap[l].f < heap[m].f) m = l
        if (r < heap.length && heap[r].f < heap[m].f) m = r
        if (m === i) break
        ;[heap[m], heap[i]] = [heap[i], heap[m]]
        i = m
      }
    }
    return top
  }

  const key = (t) => t.join(',')
  const from = new Map([[key(start), null]]) // stand -> [vorige stand, aangetikte plek]
  const best = new Map([[key(start), 0]])
  push({ t: start, g: 0, f: weight * h(start) })
  for (let expanded = 0; heap.length && expanded < 300000; expanded++) {
    const { t, g } = pop()
    const k = key(t)
    if (g > best.get(k)) continue
    if (h(t) === 0) {
      const path = []
      for (let cur = k; from.get(cur); cur = from.get(cur)[0]) path.unshift(from.get(cur)[1])
      return path
    }
    const hole = t.indexOf(empty)
    for (const p of neighbours(hole, size)) {
      const next = [...t]
      ;[next[hole], next[p]] = [next[p], next[hole]]
      const nk = key(next)
      if (best.has(nk) && best.get(nk) <= g + 1) continue
      best.set(nk, g + 1)
      from.set(nk, [k, p])
      push({ t: next, g: g + 1, f: g + 1 + weight * h(next) })
    }
  }
  return []
}

// Voor een hint: eerst toegeven dat hij slimmer is. De "Nee"-knop springt weg zodra ze hem probeert aan te raken.
const NO_LABELS = ['Nee', 'Echt niet', 'Nooit!', 'Nee zei ik!', 'Hmpf…', 'Oké, geef het op 😘']

function HintConfirm({ onYes }) {
  const [noPos, setNoPos] = useState(null) // null = gewoon naast de ja-knop, anders vaste plek op het scherm
  const [tries, setTries] = useState(0)
  const yesRef = useRef(null)

  useEffect(() => {
    yesRef.current?.focus()
  }, [])

  const dodge = (e) => {
    e.preventDefault()
    const btn = e.currentTarget.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const px = e.clientX ?? btn.left + btn.width / 2
    const py = e.clientY ?? btn.top + btn.height / 2
    let pos
    for (let i = 0; i < 30; i++) {
      pos = { x: 16 + Math.random() * Math.max(0, vw - btn.width - 32), y: 16 + Math.random() * Math.max(0, vh - btn.height - 32) }
      const cx = pos.x + btn.width / 2
      const cy = pos.y + btn.height / 2
      if (Math.hypot(cx - px, cy - py) > Math.min(vw, vh) * 0.35) break
    }
    setNoPos(pos)
    setTries((n) => n + 1)
  }

  const noButton = (
    <button
      className={`hint-no${noPos ? ' is-dodging' : ''}`}
      style={noPos ? { left: noPos.x, top: noPos.y } : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && dodge(e)}
      onPointerDown={dodge}
      onClick={dodge}
    >
      {NO_LABELS[Math.min(Math.floor(tries / 2), NO_LABELS.length - 1)]}
    </button>
  )

  // Eens weggesprongen staat de nee-knop buiten de (schuine) kaart, zodat hij overal op het scherm kan staan
  return createPortal(
    <div className="hint-confirm" role="dialog" aria-modal="true" aria-labelledby="hint-confirm-title">
      <div className="hint-confirm-card">
        <p id="hint-confirm-title" className="hint-confirm-title">Hint nodig? 😏</p>
        <p className="hint-confirm-text">Dan moet je eerst iets toegeven…</p>
        <div className="hint-confirm-buttons">
          <button ref={yesRef} className="hint-yes" onClick={onYes}>
            Ja, ik geef toe dat jij slimmer bent
          </button>
          {!noPos && noButton}
        </div>
      </div>
      {noPos && noButton}
    </div>,
    document.body,
  )
}

const HINT_MOVES = 5
const HINT_STEP_MS = 450

function PuzzleDoor({ image, alt, caption, size = 3 }) {
  const n = size * size
  const empty = n - 1
  const [tiles, setTiles] = useState(() => shuffled(size)) // tiles[plek] = welk stukje daar ligt
  const [moves, setMoves] = useState(0)
  const [hinting, setHinting] = useState(false)
  const hintTimers = useRef([])
  const solved = tiles.every((t, i) => t === i)

  useEffect(() => () => hintTimers.current.forEach(clearTimeout), [])

  const slide = (t, pos) => {
    const hole = t.indexOf(empty)
    if (!neighbours(hole, size).includes(pos)) return t
    const next = [...t]
    ;[next[hole], next[pos]] = [next[pos], next[hole]]
    return next
  }

  const move = (pos) => {
    if (solved || hinting) return
    const next = slide(tiles, pos)
    if (next === tiles) return
    setTiles(next)
    setMoves((m) => m + 1)
  }

  const [asking, setAsking] = useState(false)

  // Hint: eerst de vraag, daarna worden de volgende 5 beste zetten rustig na elkaar voorgedaan
  const askHint = () => {
    if (!solved && !hinting) setAsking(true)
  }
  const hint = () => {
    setAsking(false)
    if (solved || hinting) return
    const steps = solvePuzzle(tiles, size).slice(0, HINT_MOVES)
    if (!steps.length) return
    setHinting(true)
    steps.forEach((pos, i) => {
      hintTimers.current.push(
        setTimeout(() => {
          setTiles((t) => slide(t, pos))
          setMoves((m) => m + 1)
          if (i === steps.length - 1) setHinting(false)
        }, i * HINT_STEP_MS),
      )
    })
  }

  return (
    <div className="puzzle">
      <p className="puzzle-hint" style={{ visibility: solved ? 'hidden' : undefined }}>
        Tik op een stukje naast het lege vakje om het te verschuiven.
      </p>
      <div className={`puzzle-board${solved ? ' is-solved' : ''}`} role="group" aria-label={solved ? alt : 'Schuifpuzzel'}>
        {Array.from({ length: n }, (_, id) => {
          const pos = tiles.indexOf(id)
          return (
            <button
              key={id}
              className={`puzzle-tile${id === empty ? ' is-empty' : ''}`}
              style={{
                width: `${100 / size}%`,
                height: `${100 / size}%`,
                transform: `translate(${(pos % size) * 100}%, ${Math.floor(pos / size) * 100}%)`,
                backgroundImage: `url(${image})`,
                backgroundSize: `${size * 100}% ${size * 100}%`,
                backgroundPosition: `${((id % size) / (size - 1)) * 100}% ${(Math.floor(id / size) / (size - 1)) * 100}%`,
              }}
              onClick={() => move(pos)}
              disabled={solved || hinting || id === empty}
              aria-label={`Stukje ${id + 1}`}
            />
          )
        })}
        {/* Af: de hele foto erover, zodat er geen naadjes meer te zien zijn */}
        {solved && <img className="puzzle-full" src={image} alt="" />}
      </div>
      <div className="puzzle-footer">
        <p className="puzzle-status" role="status">
          {solved ? caption || 'Gelukt!' : `Zetten: ${moves}`}
        </p>
        {!solved && (
          <button className="puzzle-hint-button" onClick={askHint} disabled={hinting}>
            {hinting ? 'Kijk mee…' : '💡 Hint'}
          </button>
        )}
      </div>
      {solved && moves > 0 && <Confetti />}
      {asking && <HintConfirm onYes={hint} />}
    </div>
  )
}

const RENDERERS = {
  text: TextDoor,
  photo: PhotoDoor,
  quiz: QuizDoor,
  puzzle: PuzzleDoor,
}

function DoorContent({ content }) {
  const Renderer = content && RENDERERS[content.type]
  if (!Renderer) return <p className="door-text">Wat hier in zit, volgt binnenkort…</p>
  return <Renderer {...content} />
}

export default DoorContent
