import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SHOE_VIEWBOX, ShoeArt } from './Shoe.jsx'
import { isTouch, reducedMotion } from '../utils/framing.js'
import { playSound } from '../audio/clawSounds.js'
import { MAP_H, MAP_REGIONS, MAP_RIVERS, MAP_ROADS, MAP_W, mapPoint } from '../content/flanders-map.js'
import { getDraft, isLetterRead, markLetterRead, markSent, saveDraft, sendCapsule, sentCount } from '../utils/capsule.js'

// note: true → de eerste alinea als inleiding, de rest gecentreerd op een opgeplakt briefje (bv. een raadsel)
function TextDoor({ text, note }) {
  if (!note) return <p className="door-text">{text}</p>
  const [intro, ...rest] = text.split(/\n\s*\n/)
  return (
    <div className="text-note-door">
      {rest.length > 0 && <p className="text-note-intro">{intro}</p>}
      <div className="text-note">
        <p>
          {/* Elke regel apart: is het scherm te smal, dan breekt een regel in twee gelijke helften */}
          {(rest.length > 0 ? rest.join('\n\n') : intro).split('\n').map((line, i) => (
            <span key={i} className="text-note-line">
              {line || '\u00a0'}
            </span>
          ))}
        </p>
      </div>
    </div>
  )
}

// Filmpje dat speelt als een gif: vanzelf, zonder geluid en telkens opnieuw
function VideoDoor({ video, alt, caption }) {
  return (
    <figure className="door-photo">
      <video src={video} autoPlay muted loop playsInline preload="auto" aria-label={alt} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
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
function WrongPopup({ image, alt, emoji, caption, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500)
    return () => clearTimeout(t)
  }, [onClose])

  return createPortal(
    <div className="quiz-oops" onClick={onClose} role="status">
      <figure className={`quiz-oops-card${image ? '' : ' is-text'}`}>
        {image ? <img src={image} alt={alt ?? ''} /> : emoji && <span className="quiz-oops-emoji">{emoji}</span>}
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

// Foto onder een laag sneeuw: veeg met je vinger of muis de sneeuw weg. Is (bijna) alles weg,
// dan smelt de rest, verschijnt het tekstje en volgt er confetti.
const SNOW_CLEAR = 0.9 // vanaf dit deel weggeveegd telt het als klaar

function paintSnow(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#f7faff')
  g.addColorStop(1, '#dbe6f4')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // Korrelige sneeuw met hier en daar een glinstering
  const n = Math.round((w * h) / 90)
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(176, 197, 224, 0.35)' : 'rgba(255, 255, 255, 0.9)'
    ctx.beginPath()
    ctx.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.8, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < n / 40; i++) {
    const x = Math.random() * w
    const y = Math.random() * h
    const r = 2 + Math.random() * 3
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x - r, y)
    ctx.lineTo(x + r, y)
    ctx.moveTo(x, y - r)
    ctx.lineTo(x, y + r)
    ctx.stroke()
  }
  ctx.fillStyle = '#8fa6c4'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `italic ${Math.round(w / 14)}px Georgia, 'Times New Roman', serif`
  ctx.fillText('Veeg de sneeuw weg…', w / 2, h / 2)
  ctx.font = `${Math.round(w / 9)}px sans-serif`
  ctx.fillText('❄️', w / 2, h / 2 - w / 7)
}

function SnowDoor({ image, alt, caption }) {
  const canvasRef = useRef(null)
  const last = useRef(null)
  const strokes = useRef(0)
  const painted = useRef(false)
  const [cleared, setCleared] = useState(false)

  // Sneeuw tekenen zodra de foto zijn plaats heeft; bij een andere grootte de sneeuw meeschalen
  const setup = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    // Echte maat in de lay-out (zonder de pop-in animatie van de kaart)
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.round(width * dpr)
    const h = Math.round(height * dpr)
    if (canvas.width === w && canvas.height === h) return
    // Al sneeuw getekend? Dan de (deels weggeveegde) sneeuw meeschalen naar de nieuwe maat
    let copy = null
    if (painted.current) {
      copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d').drawImage(canvas, 0, 0)
    }
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (copy) ctx.drawImage(copy, 0, 0, w, h)
    else paintSnow(ctx, w, h)
    painted.current = true
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(setup)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  const point = (e) => {
    const canvas = canvasRef.current
    const r = canvas.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height }
  }

  const checkCleared = () => {
    const canvas = canvasRef.current
    if (!painted.current) return
    const { data } = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height)
    let clear = 0
    let total = 0
    for (let i = 3; i < data.length; i += 4 * 16) {
      total++
      if (data[i] < 128) clear++
    }
    if (clear / total >= SNOW_CLEAR) setCleared(true)
  }

  const sweep = (e) => {
    if (cleared || !last.current || !painted.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const p = point(e)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = canvas.width * 0.16
    ctx.shadowColor = '#000'
    ctx.shadowBlur = canvas.width * 0.03
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    ctx.lineTo(p.x + 0.01, p.y)
    ctx.stroke()
    last.current = p
    if (++strokes.current % 12 === 0) checkCleared()
  }

  const start = (e) => {
    if (cleared) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    last.current = point(e)
    sweep(e)
  }
  const stop = () => {
    if (!last.current) return
    last.current = null
    checkCleared()
  }

  return (
    <figure className={`door-photo snow-photo${cleared ? ' is-cleared' : ''}`}>
      <div className="snow-frame">
        <img src={image} alt={alt ?? ''} onLoad={setup} />
        <canvas
          ref={canvasRef}
          className="snow-layer"
          role="img"
          aria-label="Foto onder een laag sneeuw. Veeg om de sneeuw weg te halen, of druk op Enter."
          tabIndex={cleared ? -1 : 0}
          onPointerDown={start}
          onPointerMove={sweep}
          onPointerUp={stop}
          onPointerCancel={stop}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setCleared(true))}
        />
      </div>
      <figcaption className="snow-caption" aria-live="polite">
        {cleared ? caption : ''}
      </figcaption>
      {cleared && <Confetti />}
    </figure>
  )
}

// Sinterklaas-schoentje: tik erop, het snoepgoed springt eruit en daarna verschijnen een foto en een briefje van de Sint
const SHOE_POP_MS = 1300

function ShoeDoor({ intro, image, alt, note, signature, letter, shoeOpened, onShoeOpened }) {
  // Al eens uitgepakt: meteen de foto en het briefje tonen
  const [alreadyOpened] = useState(() => !!shoeOpened)
  const [phase, setPhase] = useState(alreadyOpened ? 'open' : 'closed') // closed -> popping -> open

  const onOpenedRef = useRef(onShoeOpened)
  useEffect(() => {
    onOpenedRef.current = onShoeOpened
  }, [onShoeOpened])

  useEffect(() => {
    if (phase !== 'popping') return
    const t = setTimeout(() => {
      setPhase('open')
      onOpenedRef.current?.() // het schoentje onder de boom verdwijnt
    }, reducedMotion() ? 0 : SHOE_POP_MS)
    return () => clearTimeout(t)
  }, [phase])

  return (
    <div className={`shoe-door is-${phase}`}>
      {phase === 'closed' && <p className="shoe-intro">{intro || 'Sinterklaas is langs geweest… Tik op je schoentje!'}</p>}
      {/* Het schoentje zelf verdwijnt zodra de verrassing verschijnt */}
      {phase !== 'open' && (
        <button className="shoe-button" onClick={() => setPhase('popping')} disabled={phase !== 'closed'} aria-label="Open je schoentje">
          <svg viewBox={SHOE_VIEWBOX} aria-hidden="true">
            <ShoeArt letter={letter} />
          </svg>
        </button>
      )}
      {phase === 'open' && (
        <div className="shoe-reveal">
          {(image !== undefined || alt) && <PhotoDoor image={image} alt={alt} />}
          {(note || signature) && (
            <div className="shoe-note">
              {note && <p>{note}</p>}
              {signature && <p className="shoe-signature">{signature}</p>}
            </div>
          )}
          {!alreadyOpened && <Confetti />}
        </div>
      )}
    </div>
  )
}

// Cijferslot: vier wieltjes die je met de pijltjes of door te vegen draait.
// Druk op de knop om te proberen: fout = het slot schudt, juist = het slot springt open en valt weg.
const WHEEL_H = 52 // hoogte van één cijfer in het venstertje (px)
const mod10 = (n) => ((n % 10) + 10) % 10

function LockWheel({ value, onTurn, onEnter, disabled, index }) {
  const drag = useRef(null)

  const down = (e) => {
    if (disabled) return
    e.preventDefault() // geen tekst selecteren tijdens het vegen
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = e.clientY
  }
  const move = (e) => {
    if (drag.current === null) return
    const dy = e.clientY - drag.current
    if (Math.abs(dy) >= WHEEL_H * 0.6) {
      onTurn(dy < 0 ? 1 : -1) // naar boven vegen = volgend cijfer
      drag.current = e.clientY
    }
  }
  const up = () => (drag.current = null)

  const key = (e) => {
    if (disabled) return
    if (e.key === 'ArrowUp') onTurn(1)
    else if (e.key === 'ArrowDown') onTurn(-1)
    else if (/^[0-9]$/.test(e.key)) onTurn(Number(e.key) - mod10(value))
    else if (e.key === 'Enter') onEnter?.()
    else return
    e.preventDefault()
  }

  // Een paar cijfers rond het huidige; elk cijfer houdt zijn eigen sleutel zodat het vloeiend meeschuift
  const strip = []
  for (let n = value - 2; n <= value + 2; n++) strip.push(n)

  return (
    <div className="lock-wheel">
      <button className="lock-arrow" onClick={() => onTurn(1)} disabled={disabled} aria-label={`Wieltje ${index + 1} hoger`} tabIndex={-1}>
        ▲
      </button>
      <div
        className="lock-window"
        role="spinbutton"
        aria-label={`Wieltje ${index + 1}`}
        aria-valuenow={mod10(value)}
        aria-valuemin={0}
        aria-valuemax={9}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={key}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {strip.map((n) => (
          <span key={n} className="lock-digit" style={{ transform: `translateY(${(n - value) * WHEEL_H}px)` }} aria-hidden="true">
            {mod10(n)}
          </span>
        ))}
      </div>
      <button className="lock-arrow" onClick={() => onTurn(-1)} disabled={disabled} aria-label={`Wieltje ${index + 1} lager`} tabIndex={-1}>
        ▼
      </button>
    </div>
  )
}

// Het slot met de knop. Zat het juist, dan valt het slot van het scherm (in een portal, los van de kaart,
// zodat het echt tot onder het scherm kan vallen) en wordt de geblurde foto erachter scherp.
function LockDoor({ code, hint, image, alt, caption }) {
  const digits = String(code).split('').map(Number)
  const [wheels, setWheels] = useState(() => digits.map(() => 0))
  const [phase, setPhase] = useState('locked') // locked -> wrong -> locked ... -> opening -> falling -> open
  const [tries, setTries] = useState(0)
  const [fallRect, setFallRect] = useState(null)
  const lockRef = useRef(null)
  const locked = phase === 'locked' || phase === 'wrong'

  useEffect(() => {
    const quick = reducedMotion()
    const next = { wrong: ['locked', 650], opening: ['falling', 750], falling: ['open', 1100] }[phase]
    if (!next) return
    if (phase === 'opening') {
      // Midden van het (verkleinde) slot en zijn echte breedte; het vallende slot krijgt dezelfde verkleining
      const el = lockRef.current
      const r = el?.getBoundingClientRect()
      if (r) setFallRect({ cx: r.left + r.width / 2, cy: r.top + r.height / 2, width: el.offsetWidth })
    }
    const t = setTimeout(() => setPhase(next[0]), quick && phase !== 'wrong' ? 0 : next[1])
    return () => clearTimeout(t)
  }, [phase])

  const turn = (i, step) => phase === 'locked' && setWheels((ws) => ws.map((w, k) => (k === i ? w + step : w)))

  const check = () => {
    if (phase !== 'locked') return
    const correct = wheels.every((w, i) => mod10(w) === digits[i])
    setTries((n) => n + 1)
    setPhase(correct ? 'opening' : 'wrong')
  }

  const lock = (extra = '') => (
    <div className={`lock${extra}`} ref={extra ? undefined : lockRef}>
      <div className="lock-shackle" aria-hidden="true" />
      <div className="lock-body">
        <div className="lock-wheels">
          {wheels.map((w, i) => (
            <LockWheel key={i} index={i} value={w} onTurn={(step) => turn(i, step)} onEnter={check} disabled={!locked} />
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <div className={`lock-door is-${phase}`}>
      {locked && hint && <p className="lock-hint">{hint}</p>}
      {locked && (
        <p className="lock-feedback" role="status">
          {tries > 0 ? 'Helaas, dat is niet de juiste code… 🔒' : ''}
        </p>
      )}
      <figure className="lock-photo">
        <div className="lock-stage">
          {/* Alleen de foto wordt afgeknipt (voor de vage randen van de blur), het slot mag erbuiten komen */}
          <div className="lock-clip">
            <img src={image} alt={phase === 'open' ? alt ?? '' : 'Een wazige foto achter een slot'} />
          </div>
          {(locked || phase === 'opening') && <div className="lock-holder">{lock()}</div>}
        </div>
        {phase === 'open' && caption && <figcaption className="lock-caption">{caption}</figcaption>}
      </figure>
      {locked && (
        <>
          <button className="lock-try" onClick={check} disabled={phase !== 'locked'}>
            🔓 Open het slot
          </button>
        </>
      )}
      {phase === 'falling' && fallRect &&
        createPortal(
          <div className="lock-fall" style={{ left: fallRect.cx, top: fallRect.cy, width: fallRect.width }} aria-hidden="true">
            {lock(' is-falling')}
          </div>,
          document.body,
        )}
      {phase === 'open' && <Confetti />}
    </div>
  )
}

// Typvraag: ze typt het antwoord zelf. Hoofdletters, leestekens, accenten en een kleine typfout tellen niet mee.
const normalize = (t) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')

const distance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return row[b.length]
}

const isRightAnswer = (input, answers) => {
  const given = normalize(input)
  if (!given) return false
  return answers.some((a) => {
    const want = normalize(a)
    // juist als het (bijna) hetzelfde is, of als het juiste antwoord erin staat (bv. met de zanger erbij)
    return given.includes(want) || distance(given, want) <= Math.max(1, Math.floor(want.length / 6))
  })
}

function AnswerDoor({ question, answers, explanation, hint, hintAfter = 3 }) {
  const [value, setValue] = useState('')
  const [tries, setTries] = useState(0)
  const [solved, setSolved] = useState(false)
  const [shake, setShake] = useState(0)

  const check = (e) => {
    e.preventDefault()
    if (solved || !value.trim()) return
    if (isRightAnswer(value, answers)) setSolved(true)
    else {
      setTries((n) => n + 1)
      setShake((n) => n + 1)
    }
  }

  return (
    <div className="answer-door">
      <p className="door-quiz-question">{question}</p>
      <form className="answer-form" onSubmit={check}>
        <input
          key={shake}
          className={`answer-input${solved ? ' is-correct' : shake ? ' is-wrong' : ''}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={solved}
          placeholder="Typ je antwoord…"
          aria-label="Je antwoord"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck="false"
          enterKeyHint="send"
          autoFocus={shake > 0}
        />
        {!solved && (
          <button className="answer-submit" type="submit" disabled={!value.trim()}>
            Controleer
          </button>
        )}
      </form>
      <p className="door-quiz-feedback" role="status">
        {solved
          ? explanation || 'Juist!'
          : tries === 0
            ? ''
            : hint && tries >= hintAfter
              ? `Helaas… Tip: ${hint}`
              : 'Helaas, probeer nog eens!'}
      </p>
      {solved && <Confetti />}
    </div>
  )
}

// Waar was dit?: de foto begint sterk ingezoomd op één plek (focus, in % van links/boven) en zoomt bij elk
// fout antwoord wat verder uit. Na zooms.length foute pogingen zie je de volle foto; juist = volle foto + confetti.
const ZOOMS = [5, 3.6, 2.6, 1.9, 1.4]

function ZoomDoor({ question, image, alt, answers, focus = [27, 28], zooms = ZOOMS, explanation, hint }) {
  const [value, setValue] = useState('')
  const [tries, setTries] = useState(0)
  const [solved, setSolved] = useState(false)
  const [shake, setShake] = useState(0)

  const full = solved || tries >= zooms.length
  const scale = full ? 1 : zooms[tries]

  const check = (e) => {
    e.preventDefault()
    if (solved || !value.trim()) return
    if (isRightAnswer(value, answers)) setSolved(true)
    else {
      setTries((n) => n + 1)
      setShake((n) => n + 1)
      setValue('')
    }
  }

  const feedback = solved
    ? explanation || 'Juist!'
    : tries === 0
      ? ''
      : tries >= zooms.length
        ? hint || 'Nu zie je alles… kijk eens goed 😉'
        : `Nee… ik zoom wat verder uit 🔍 (nog ${zooms.length - tries} keer)`

  return (
    <div className="zoom-door">
      <p className="door-quiz-question">{question}</p>
      <figure className={`zoom-frame${full ? ' is-full' : ''}`}>
        <img
          src={image}
          alt={full ? alt : 'Een sterk ingezoomd stukje van een foto'}
          draggable="false"
          style={{ transformOrigin: `${focus[0]}% ${focus[1]}%`, transform: `scale(${scale})` }}
        />
      </figure>
      <form className="answer-form" onSubmit={check}>
        <input
          key={shake}
          className={`answer-input${solved ? ' is-correct' : shake ? ' is-wrong' : ''}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={solved}
          placeholder="Typ de plek…"
          aria-label="Waar was dit?"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck="false"
          enterKeyHint="send"
        />
        {!solved && (
          <button className="answer-submit" type="submit" disabled={!value.trim()}>
            Controleer
          </button>
        )}
      </form>
      <p className="door-quiz-feedback" role="status">
        {feedback}
      </p>
      {solved && <Confetti />}
    </div>
  )
}

// Tijdcapsule: zij schrijft een berichtje dat versleuteld op Netlify bewaard wordt en pas op 24 december open mag.
function CapsuleDoor({ intro, sealedText }) {
  const [text, setText] = useState(() => getDraft())
  const [sent, setSent] = useState(() => sentCount())
  const [writing, setWriting] = useState(() => sentCount() === 0)
  const [status, setStatus] = useState('idle') // idle | sending | error
  const [justSealed, setJustSealed] = useState(false)

  const change = (e) => {
    setText(e.target.value)
    saveDraft(e.target.value)
    if (status === 'error') setStatus('idle')
  }

  const seal = async () => {
    const message = text.trim()
    if (!message || status === 'sending') return
    setStatus('sending')
    try {
      await sendCapsule(message)
      markSent()
      saveDraft('')
      setText('')
      setSent(sentCount())
      setStatus('idle')
      setWriting(false)
      setJustSealed(true)
    } catch {
      setStatus('error') // de kladversie blijft bewaard
    }
  }

  if (!writing) {
    return (
      <div className={`capsule-sealed${justSealed ? ' is-new' : ''}`}>
        <svg className="capsule-envelope" viewBox="0 0 200 140" aria-hidden="true">
          <rect x="10" y="20" width="180" height="110" rx="8" fill="#fdf3dc" stroke="#d4af37" strokeWidth="3" />
          <path d="M10 28 L 100 88 L 190 28" fill="none" stroke="#d4af37" strokeWidth="3" strokeLinejoin="round" />
          <path d="M10 130 L 80 74 M190 130 L 120 74" stroke="#e6d5b0" strokeWidth="2" />
          <circle cx="100" cy="88" r="20" fill="#b03a2e" />
          <circle cx="100" cy="88" r="15" fill="none" stroke="#922b21" strokeWidth="2" />
          <path d="M100 97 C 88 89 90 79 96 79 C 98.5 79 100 81 100 83 C 100 81 101.5 79 104 79 C 110 79 112 89 100 97 Z" fill="#f5b7b1" />
        </svg>
        <p className="capsule-sealed-text" role="status">
          {sealedText || 'Verzegeld! Ik mag het pas op 24 december openen 🔒'}
        </p>
        {sent > 1 && <p className="capsule-count">Er zitten nu {sent} berichtjes in de tijdcapsule.</p>}
        <button className="capsule-more" onClick={() => setWriting(true)}>
          ✏️ Nog iets toevoegen
        </button>
        {justSealed && <Confetti />}
      </div>
    )
  }

  return (
    <div className="capsule-write">
      {intro && <p className="capsule-intro">{intro}</p>}
      <textarea
        className="capsule-text"
        value={text}
        onChange={change}
        maxLength={5000}
        rows={6}
        placeholder="Lieve…"
        aria-label="Je berichtje voor de tijdcapsule"
      />
      <div className="capsule-actions">
        {sent > 0 && (
          <button className="capsule-cancel" onClick={() => setWriting(false)} disabled={status === 'sending'}>
            Annuleer
          </button>
        )}
        <button className="capsule-seal" onClick={seal} disabled={!text.trim() || status === 'sending'}>
          {status === 'sending' ? 'Even verzegelen…' : 'Verzegel 🔒'}
        </button>
      </div>
      <p className="capsule-status" role="status">
        {status === 'error' ? 'Oei, versturen lukte niet. Je berichtje is bewaard, probeer het zo opnieuw.' : ''}
      </p>
    </div>
  )
}

// Brief in de tijdcapsule (luikje 24): eerst de dichte capsule met een vraag erboven,
// tik = dop eraf en de opgerolde brief schuift eruit, tik op de brief = lintje eraf en hij gaat open.
// Al eens gelezen: meteen de brief.
const LETTER_OPEN_MS = 2100 // dop eraf draaien + brief schuift eruit
const LETTER_UNFOLD_MS = 550 // lintje springt eraf

function LetterDoor({ intro, text, signature }) {
  const [alreadyRead] = useState(() => isLetterRead())
  const [phase, setPhase] = useState(alreadyRead ? 'read' : 'closed') // closed -> opening -> scroll -> unfolding -> read

  useEffect(() => {
    if (phase !== 'opening' && phase !== 'unfolding') return
    const next = phase === 'opening' ? 'scroll' : 'read'
    const t = setTimeout(() => {
      setPhase(next)
      if (next === 'read') markLetterRead()
    }, reducedMotion() ? 0 : phase === 'opening' ? LETTER_OPEN_MS : LETTER_UNFOLD_MS)
    return () => clearTimeout(t)
  }, [phase])

  if (phase === 'read') {
    return (
      <div className="letter-door is-read">
        <div className="letter-paper">
          <p className="letter-text">{text}</p>
          {signature && <p className="letter-signature">{signature}</p>}
        </div>
        {!alreadyRead && <Confetti />}
      </div>
    )
  }

  const click = () => {
    if (phase === 'closed') setPhase('opening')
    else if (phase === 'scroll') setPhase('unfolding')
  }
  const label = phase === 'closed' ? 'Open de tijdcapsule' : 'Open de brief'

  return (
    <div className={`letter-door is-${phase}`}>
      <p className="letter-intro">{intro || 'Weet je nog, de tijdcapsule van 10 december? 💭'}</p>
      <button className="letter-stage" onClick={click} disabled={phase === 'opening' || phase === 'unfolding'} aria-label={label}>
        <svg viewBox="0 0 340 220" aria-hidden="true">
          <defs>
            <linearGradient id="tc-steel" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#6b7684" />
              <stop offset="0.25" stopColor="#e4eaf0" />
              <stop offset="0.5" stopColor="#a9b4c0" />
              <stop offset="1" stopColor="#4b5561" />
            </linearGradient>
            <linearGradient id="tc-brass" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#7a5c18" />
              <stop offset="0.25" stopColor="#f6e39a" />
              <stop offset="0.55" stopColor="#c9a23a" />
              <stop offset="1" stopColor="#6e5214" />
            </linearGradient>
          </defs>
          {/* de opgerolde brief: zit eerst verstopt in de capsule en schuift er dan uit */}
          <g className="tc-scroll">
            <g className="tc-scroll-float">
              <rect x="100" y="125" width="120" height="30" fill="#fdf3dc" stroke="#d4af37" strokeWidth="2" />
              <ellipse cx="100" cy="140" rx="6" ry="15" fill="#f3e2b8" stroke="#d4af37" strokeWidth="2" />
              <ellipse cx="220" cy="140" rx="6" ry="15" fill="#f3e2b8" stroke="#d4af37" strokeWidth="2" />
              <g className="tc-ribbon">
                <rect x="155" y="123" width="10" height="34" fill="#b03a2e" />
                <path d="M160 123 L 146 112 L 150 124 Z M160 123 L 174 112 L 170 124 Z" fill="#c0392b" />
              </g>
            </g>
          </g>
          {/* de capsule: liggende stalen cilinder, links bol, rechts de dop */}
          <g className="tc-body">
            <path d="M100 100 H236 V180 H100 A40 40 0 0 1 100 100 Z" fill="url(#tc-steel)" />
            <rect x="78" y="108" width="150" height="6" rx="3" fill="#fff" opacity="0.35" />
            <rect x="112" y="100" width="9" height="80" fill="url(#tc-brass)" />
            <rect x="186" y="100" width="9" height="80" fill="url(#tc-brass)" />
            {[112, 186].flatMap((x) =>
              [110, 140, 170].map((y) => <circle key={`${x}-${y}`} cx={x + 4.5} cy={y} r="2.2" fill="#5a430f" />),
            )}
            <rect x="130" y="127" width="48" height="26" rx="4" fill="#fdf3dc" stroke="#5a430f" strokeWidth="2" />
            <text x="154" y="145" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5a430f" fontFamily="Georgia, serif">
              10/12
            </text>
            <ellipse cx="236" cy="140" rx="7" ry="38" fill="#2b2f36" />
          </g>
          <g className="tc-cap">
            <rect x="228" y="93" width="52" height="94" rx="14" fill="url(#tc-steel)" />
            <rect x="228" y="93" width="9" height="94" fill="url(#tc-brass)" />
            {[246, 255, 264, 272].map((x) => (
              <line key={x} x1={x} x2={x} y1="98" y2="182" stroke="rgba(0,0,0,0.22)" strokeWidth="2" />
            ))}
          </g>
        </svg>
      </button>
    </div>
  )
}

// Memory: 5 foto's, elk twee keer. Draai er twee om; zijn ze gelijk, dan blijven ze open.
const MEMORY_FLIP_BACK_MS = 900

function memoryDeck(images) {
  const cards = images.flatMap((img, pair) => [0, 1].map((k) => ({ id: pair * 2 + k, pair, ...img })))
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

function MemoryDoor({ intro, images, caption }) {
  const [cards] = useState(() => memoryDeck(images))
  const [up, setUp] = useState([]) // de (max. 2) kaartjes die nu omgedraaid liggen
  const [found, setFound] = useState(() => new Set()) // gevonden paren
  const [turns, setTurns] = useState(0)
  const done = found.size === images.length

  // Twee verschillende kaartjes open: na even kijken terug omdraaien
  useEffect(() => {
    if (up.length !== 2) return
    const t = setTimeout(() => setUp([]), MEMORY_FLIP_BACK_MS)
    return () => clearTimeout(t)
  }, [up])

  const flip = (i) => {
    if (up.length === 2 || up.includes(i) || found.has(cards[i].pair)) return
    if (up.length === 0) return setUp([i])
    setTurns((t) => t + 1)
    if (cards[up[0]].pair === cards[i].pair) {
      setFound((f) => new Set(f).add(cards[i].pair))
      setUp([])
    } else {
      setUp([up[0], i])
    }
  }

  return (
    <div className="memory-door">
      {intro && <p className="door-quiz-question">{intro}</p>}
      <div className="memory-grid">
        {cards.map((card, i) => {
          const isFound = found.has(card.pair)
          const isUp = isFound || up.includes(i)
          return (
            <button
              key={card.id}
              className={`memory-card${isUp ? ' is-up' : ''}${isFound ? ' is-found' : ''}`}
              onClick={() => flip(i)}
              aria-label={isUp ? card.alt : `Kaartje ${i + 1}, nog niet omgedraaid`}
              aria-pressed={isUp}
            >
              <span className="memory-inner" aria-hidden="true">
                <span className="memory-back">🎄</span>
                <img className="memory-front" src={card.image} alt="" draggable="false" />
              </span>
            </button>
          )
        })}
      </div>
      <p className="door-quiz-feedback" role="status">
        {done ? `${caption} (in ${turns} beurten)` : turns > 0 ? `${turns} ${turns === 1 ? 'beurt' : 'beurten'}` : ''}
      </p>
      {done && <Confetti />}
    </div>
  )
}

// Raad het getal: hoeveel dagen sinds `since` (JJJJ-MM-DD)? Na elke gok: meer/minder + een thermometer
// die opwarmt naarmate ze dichterbij komt, en optioneel een foto die even verschijnt bij een foute gok (wrong).
// In caption kan je {n} (dagen), {weeks} en {hours} gebruiken.
function daysSince(since, now = new Date()) {
  const [y, m, d] = since.split('-').map(Number)
  const start = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((today - start) / 86400000)
}

function heat(diff) {
  if (diff <= 10) return '🔥 Gloeiend heet!'
  if (diff <= 50) return '♨️ Warm…'
  if (diff <= 150) return '🙂 Lauw'
  if (diff <= 400) return '🌬️ Fris'
  return '🥶 IJskoud!'
}

function GuessDoor({ question, since, caption, wrong }) {
  const [answer] = useState(() => daysSince(since))
  const [value, setValue] = useState('')
  const [guesses, setGuesses] = useState([])
  const [shake, setShake] = useState(0)
  const [oops, setOops] = useState(0)
  const last = guesses.at(-1)
  const solved = last === answer

  const check = (e) => {
    e.preventDefault()
    const n = Number(value)
    if (solved || value === '' || !Number.isFinite(n)) return
    setGuesses((g) => [...g, Math.round(n)])
    setValue('')
    if (Math.round(n) !== answer) {
      setShake((k) => k + 1)
      if (wrong?.image) setOops((k) => k + 1)
    }
  }

  // 0 = ijskoud, 1 = raak (logaritmisch, zodat het ook bij de laatste stapjes nog zichtbaar opwarmt)
  const closeness = solved
    ? 1
    : last === undefined
      ? 0
      : Math.max(0, 1 - Math.log10(1 + Math.abs(last - answer)) / Math.log10(1 + answer))
  const text = (caption || 'Juist! {n} dagen ❤️')
    .replaceAll('{n}', answer)
    .replaceAll('{weeks}', Math.floor(answer / 7))
    .replaceAll('{hours}', (answer * 24).toLocaleString('nl-BE'))

  return (
    <div className="guess-door">
      <p className="door-quiz-question">{question}</p>
      <div className="guess-thermo-row" aria-hidden="true">
        <span>🥶</span>
        <div className="guess-thermo">
          <span
            className="guess-thermo-fill"
            style={{ width: `${Math.max(4, closeness * 100)}%`, background: `hsl(${220 - closeness * 220} 80% 52%)` }}
          />
        </div>
        <span>🔥</span>
      </div>
      <form className="answer-form" onSubmit={check}>
        <input
          key={shake}
          className={`answer-input${solved ? ' is-correct' : shake ? ' is-wrong' : ''}`}
          value={solved ? String(last) : value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 5))}
          disabled={solved}
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="Aantal dagen…"
          aria-label="Je gok: aantal dagen"
          autoComplete="off"
          enterKeyHint="send"
          autoFocus={shake > 0}
        />
        {!solved && (
          <button className="answer-submit" type="submit" disabled={value === ''}>
            Raad
          </button>
        )}
      </form>
      <p className="door-quiz-feedback" role="status">
        {solved
          ? text
          : last === undefined
            ? ''
            : `${last < answer ? 'Meer! ⬆️' : 'Minder! ⬇️'}  ${heat(Math.abs(last - answer))}`}
      </p>
      {guesses.length > 1 && (
        <ol className="guess-history" aria-label="Je vorige gokken">
          {guesses.slice(0, solved ? -1 : undefined).map((g, i) => (
            <li key={i}>
              {g} {g < answer ? '⬆️' : '⬇️'}
            </li>
          ))}
        </ol>
      )}
      {oops > 0 && <WrongPopup key={oops} {...wrong} onClose={() => setOops(0)} />}
      {solved && <Confetti />}
    </div>
  )
}

// Datum raden: foto met een vraag; een knop opent een kalender waarop ze eender welke dag kan aantikken.
// Fout: één van de reacties (wrongs, elk even veel kans) verschijnt even, daarna een hint: vroeger of later.
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const WEEKDAYS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']
const ymd = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const niceDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

function DatePickerSheet({ firstYear, tried, onPick, onClose }) {
  const [now] = useState(() => new Date())
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const todayIso = ymd(now.getFullYear(), now.getMonth(), now.getDate())
  const years = Array.from({ length: now.getFullYear() - firstYear + 1 }, (_, i) => firstYear + i)
  const days = new Date(view.y, view.m + 1, 0).getDate()
  const lead = (new Date(view.y, view.m, 1).getDay() + 6) % 7 // maandag eerst
  const go = (delta) =>
    setView(({ y, m }) => {
      const t = y * 12 + m + delta
      const ny = Math.floor(t / 12)
      if (ny < firstYear || t > now.getFullYear() * 12 + now.getMonth()) return { y, m }
      return { y: ny, m: t % 12 }
    })

  return createPortal(
    <div className="date-sheet-backdrop" onClick={onClose}>
      <div className="date-sheet" role="dialog" aria-label="Kies een datum" onClick={(e) => e.stopPropagation()}>
        <div className="date-sheet-head">
          <button className="date-nav" onClick={() => go(-1)} aria-label="Vorige maand">
            ‹
          </button>
          <select value={view.m} onChange={(e) => setView((v) => ({ ...v, m: Number(e.target.value) }))} aria-label="Maand">
            {MONTHS.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          <select value={view.y} onChange={(e) => setView((v) => ({ ...v, y: Number(e.target.value) }))} aria-label="Jaar">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button className="date-nav" onClick={() => go(1)} aria-label="Volgende maand">
            ›
          </button>
        </div>
        <div className="date-grid">
          {WEEKDAYS.map((w) => (
            <span key={w} className="date-weekday">
              {w}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`x${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const iso = ymd(view.y, view.m, i + 1)
            const future = iso > todayIso
            return (
              <button
                key={iso}
                className={`date-day${tried.includes(iso) ? ' is-tried' : ''}`}
                disabled={future}
                onClick={() => onPick(iso)}
                aria-label={niceDate(iso)}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
        <button className="date-sheet-close" onClick={onClose}>
          Annuleren
        </button>
      </div>
    </div>,
    document.body,
  )
}

function DateGuessDoor({ image, alt, caption, date, explanation, wrongs = [], firstYear = 2020 }) {
  const [open, setOpen] = useState(false)
  const [tried, setTried] = useState([])
  const [solved, setSolved] = useState(false)
  const [oops, setOops] = useState(null) // { key, reaction } zolang een reactie in beeld is
  const last = tried.at(-1)
  // Strengste hints: de laatste gok vóór en ná de juiste datum
  const before = tried.filter((d) => d < date).sort().at(-1)
  const after = tried.filter((d) => d > date).sort()[0]

  const pick = (iso) => {
    setOpen(false)
    if (iso === date) {
      setSolved(true)
      return
    }
    setTried((t) => [...t, iso])
    if (wrongs.length) setOops({ key: Date.now(), reaction: wrongs[Math.floor(Math.random() * wrongs.length)] })
  }

  return (
    <div className="date-door">
      <figure className="door-photo">
        <img src={image} alt={alt ?? ''} />
        {caption && <figcaption>{caption}</figcaption>}
      </figure>

      {solved ? (
        <p className="door-quiz-feedback date-solved" role="status">
          {explanation || `Juist! ${niceDate(date)} 📸`}
        </p>
      ) : (
        <>
          <button className="answer-submit date-open" onClick={() => setOpen(true)}>
            📅 {tried.length ? 'Probeer nog eens' : 'Kies de datum'}
          </button>
          {last && !oops && (
            <div className="date-hint" role="status">
              <p className="date-hint-main">
                {last < date ? 'Later!' : 'Vroeger!'} ⏳ Het was {last < date ? 'ná' : 'vóór'} {niceDate(last)}.
              </p>
              {before && after && (
                <p className="date-hint-range">
                  Ergens tussen {niceDate(before)} en {niceDate(after)}
                </p>
              )}
            </div>
          )}
        </>
      )}

      {open && <DatePickerSheet firstYear={firstYear} tried={tried} onPick={pick} onClose={() => setOpen(false)} />}
      {oops && <WrongPopup key={oops.key} {...oops.reaction} onClose={() => setOops(null)} />}
      {solved && <Confetti />}
    </div>
  )
}

// Galgje met een smeltende sneeuwman: bij elke foute letter verliest hij iets en zakt hij verder in elkaar.
// Meerdere rondes (rounds: [{ word, hint }]); is hij gesmolten, dan mag ze hetzelfde woord opnieuw proberen.
const HANG_MAX = 7
const hangBase = (l) => l.normalize('NFD')[0] // Ë telt als E
const HANG_KEYS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'] // zoals op een Belgisch toetsenbord

function MeltingSnowman({ wrong, happy }) {
  const m = wrong / HANG_MAX // 0 = heel, 1 = gesmolten
  const melted = wrong >= HANG_MAX
  // Wat eraf valt, ligt daarna op de grond: [vanaf welke fout, plek op de grond]
  const fall = (n, x, y, deg) => (wrong >= n ? { transform: `translate(${x}px, ${y}px) rotate(${deg}deg)` } : undefined)
  return (
    <svg className={`melt-snowman${happy ? ' is-happy' : ''}`} viewBox="0 0 240 200" role="img" aria-label={melted ? 'De sneeuwman is gesmolten' : `Sneeuwman, ${wrong} van de ${HANG_MAX} fouten`}>
      <rect width="240" height="200" rx="14" fill="#1d2d5a" />
      <circle cx="206" cy="32" r="14" fill="#fdf3c9" />
      {[[24, 30], [62, 18], [40, 74], [172, 60], [212, 92], [146, 22], [18, 118], [192, 128]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#fff" opacity="0.8" />
      ))}
      <path d="M0 168 Q 60 154 120 164 T 240 160 V 186 Q 240 200 226 200 H 14 Q 0 200 0 186 Z" fill="#eaf2fb" />
      <ellipse className="melt-part" cx="120" cy="177" rx="82" ry="11" fill="#9fcbe8" style={{ transform: `scale(${m})`, transformOrigin: '120px 177px' }} />

      {/* Armen vallen eerst */}
      <g className="melt-part" style={{ ...fall(1, -22, 78, -20), transformOrigin: '78px 100px' }}>
        <path d="M94 106 L 58 88 M70 94 l-4 -12" stroke="#6b4226" strokeWidth="4" strokeLinecap="round" fill="none" />
      </g>
      <g className="melt-part" style={{ ...fall(2, 22, 78, 20), transformOrigin: '162px 100px' }}>
        <path d="M146 106 L 182 88 M170 94 l4 -12" stroke="#6b4226" strokeWidth="4" strokeLinecap="round" fill="none" />
      </g>

      {/* Lijf en hoofd: zakken in elkaar en worden breder */}
      <g className="melt-part" style={{ transform: `scale(${1 + m * 0.35}, ${1 - m * 0.88})`, transformOrigin: '120px 178px' }}>
        <circle cx="120" cy="146" r="34" fill="#fff" />
        <circle cx="120" cy="103" r="26" fill="#fff" />
        <circle cx="120" cy="65" r="20" fill="#fff" />
        <path d="M96 168 A 34 34 0 0 0 150 162 A 40 40 0 0 1 96 168 Z" fill="#d3e2f2" />
        {!melted && (
          <>
            <circle cx="113" cy="61" r="2.6" fill="#222" />
            <circle cx="127" cy="61" r="2.6" fill="#222" />
            <path d={wrong >= 4 && !happy ? 'M112 77 Q 120 71 128 77' : 'M112 74 Q 120 81 128 74'} stroke="#222" strokeWidth="2" strokeLinecap="round" fill="none" />
            {[94, 105, 116].map((y) => (
              <circle key={y} cx="120" cy={y} r="2.6" fill="#222" />
            ))}
          </>
        )}
        <path className="melt-part" d="M102 80 Q 120 91 138 80 L 138 87 Q 120 98 102 87 Z M130 88 l 9 22 l -9 3 l -6 -22 Z" fill="#c0392b" opacity={wrong >= 3 ? 0 : 1} />
      </g>

      {/* Sjaal, wortel en hoed blijven achter */}
      {wrong >= 3 && <path d="M52 184 q 10 -8 20 0 t 20 0" stroke="#c0392b" strokeWidth="7" strokeLinecap="round" fill="none" />}
      <path
        className="melt-part"
        d="M120 65 L 138 69 L 120 71 Z"
        fill="#e67e22"
        style={{ transform: wrong >= 5 ? 'translate(36px, 112px)' : `translate(0, ${m * 99}px)` }}
      />
      <g className="melt-part" style={{ transform: melted ? 'translate(-4px, 122px) rotate(-10deg)' : `translate(0, ${m * 117}px)`, transformOrigin: '120px 48px' }}>
        <rect x="98" y="45" width="44" height="6" rx="3" fill="#222" />
        <rect x="106" y="20" width="28" height="27" rx="2" fill="#222" />
        <rect x="106" y="38" width="28" height="6" fill="#c0392b" />
      </g>
    </svg>
  )
}

function HangmanDoor({ intro, rounds, caption }) {
  const [round, setRound] = useState(0)
  const [guessed, setGuessed] = useState([])
  const { word, hint } = rounds[round]
  const letters = [...word.toUpperCase()].map(hangBase)
  const wrong = guessed.filter((l) => !letters.includes(l)).length
  const lost = wrong >= HANG_MAX
  const won = letters.every((l) => !/[A-Z]/.test(l) || guessed.includes(l))
  const isLast = round === rounds.length - 1
  const finished = won && isLast

  const guess = (l) => {
    if (won || lost) return
    setGuessed((g) => (g.includes(l) ? g : [...g, l]))
  }

  // Op een computer mag ze gewoon typen
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^[a-z]$/i.test(e.key)) return
      guess(e.key.toUpperCase())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="hang-door">
      {intro && <p className="door-quiz-question">{intro}</p>}
      <MeltingSnowman wrong={wrong} happy={won} />
      <p className="hang-hint">
        {rounds.length > 1 && <strong>Woord {round + 1}/{rounds.length}</strong>}
        {hint && `: ${hint}`}
      </p>

      <div className="hang-word" aria-label={`Woord: ${letters.map((l) => (guessed.includes(l) || l === ' ' ? l : 'streepje')).join(' ')}`}>
        {word.toUpperCase().split(' ').map((part, w) => (
          <span key={w} className="hang-part" aria-hidden="true">
            {[...part].map((l, i) => {
              const known = !/[A-Z]/.test(hangBase(l)) || guessed.includes(hangBase(l))
              return (
                <span key={i} className={`hang-letter${known ? ' is-known' : lost ? ' is-missed' : ''}${won ? ' is-won' : ''}`}>
                  {known ? l : ''}
                </span>
              )
            })}
          </span>
        ))}
      </div>

      {!won && !lost && (
        <div className="hang-keys">
          {HANG_KEYS.map((row) => (
            <div key={row} className="hang-row">
              {[...row].map((l) => {
                const used = guessed.includes(l)
                return (
                  <button key={l} className={`hang-key${used ? (letters.includes(l) ? ' is-right' : ' is-wrong') : ''}`} disabled={used} onClick={() => guess(l)}>
                    {l}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}

      <p className="door-quiz-feedback" role="status">
        {finished ? caption || 'Alles geraden! ⛄' : won ? 'Juist! De sneeuwman is gered ⛄' : lost ? 'Oei, gesmolten… 💧' : ''}
      </p>
      {lost && (
        <button className="answer-submit" onClick={() => setGuessed([])}>
          Nieuwe sneeuwman ⛄
        </button>
      )}
      {won && !isLast && (
        <button
          className="answer-submit"
          onClick={() => {
            setRound((r) => r + 1)
            setGuessed([])
          }}
        >
          Volgend woord
        </button>
      )}
      {finished && <Confetti />}
    </div>
  )
}

// Liefdestest: ze houdt haar vinger op de scanner en de machine toont een voor een haar metingen (measurements).
// Laat ze te vroeg los, dan pauzeert de scan en moppert de machine (early). Daarna een paar vragen waarop elk
// antwoord goed is (options: [{ label, reply }]), dan slaat de machine op hol en volgt de uitslag.
const TEST_STEP_MS = 4250 // zo lang blijft elke meting staan
const TEST_REVEAL_MS = 1750 // het resultaat (alles na '… ') komt zoveel later dan de tekst ervoor
const TEST_TICK_MS = 50
const TEST_OVERLOAD_MS = 4500

function LoveGear({ x, y, r, color, reverse }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`love-gear${reverse ? ' is-reverse' : ''}`}>
        <circle r={r} fill="none" stroke={color} strokeWidth="7" pathLength="80" strokeDasharray="5 5" />
        <circle r={r - 2} fill={color} />
        <circle r={r * 0.42} fill="#922b21" />
        <path d={`M0 ${-r + 4} V ${r - 4} M${-r + 4} 0 H ${r - 4}`} stroke="#922b21" strokeWidth="2.5" />
      </g>
    </g>
  )
}

// Het toestel zelf. children = het scherm en de scanner, die er als HTML bovenop liggen.
function LoveMachine({ level, state, children }) {
  // level 0..1 = wijzer en buisje; op hol geslagen schiet de wijzer voorbij het einde
  const wild = state === 'overload' || state === 'done'
  const fill = wild ? 1 : level
  return (
    <div className={`love-rig is-${state}`}>
      <svg viewBox="0 0 360 400" aria-hidden="true">
        {wild &&
          [[104, 0], [180, 0.6], [252, 0.3], [130, 0.9], [226, 1.1]].map(([x, d]) => (
            <circle key={x} className="love-smoke" cx={x} cy="52" r="15" fill="#9a9a9a" style={{ animationDelay: `${d}s` }} />
          ))}

        {/* Schoorsteentjes */}
        {[104, 252].map((x) => (
          <g key={x}>
            <rect x={x - 9} y="44" width="18" height="30" fill="#7d6b52" />
            <rect x={x - 12} y="40" width="24" height="8" rx="3" fill="#a08a68" />
          </g>
        ))}
        {/* Toeter */}
        <g className="love-horn">
          <path d="M66 72 V 52 Q 66 42 56 42 H 44" fill="none" stroke="#b8922a" strokeWidth="7" strokeLinecap="round" />
          <path d="M48 36 L 14 22 V 62 L 48 48 Z" fill="#d4af37" stroke="#b8922a" strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="14" cy="42" rx="6" ry="20" fill="#8a6a1c" />
        </g>
        {/* Zwaailicht */}
        <g>
          <path className="love-beam" d="M180 46 L 96 8 V 62 Z M180 46 L 264 8 V 62 Z" fill="#ff6b5e" />
          <path d="M162 62 V 46 A 18 18 0 0 1 198 46 V 62 Z" fill="#e53935" className="love-siren" />
          <path d="M170 56 V 46 A 10 10 0 0 1 178 37" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />
          <rect x="154" y="60" width="52" height="12" rx="4" fill="#4a2c1c" />
        </g>
        {/* Bel */}
        <g>
          <path d="M300 72 V 18 Q 300 12 308 12 H 318" fill="none" stroke="#7d6b52" strokeWidth="5" strokeLinecap="round" />
          <g className="love-bell">
            <circle cx="320" cy="50" r="5" fill="#8a6a1c" />
            <path d="M320 14 Q 336 16 337 34 L 342 46 H 298 L 303 34 Q 304 16 320 14 Z" fill="#ffd45c" stroke="#b8922a" strokeWidth="2" />
          </g>
        </g>

        {/* Kast, pootjes en hendel */}
        <rect x="52" y="378" width="40" height="18" rx="5" fill="#4a2c1c" />
        <rect x="268" y="378" width="40" height="18" rx="5" fill="#4a2c1c" />
        <g className="love-lever">
          <path d="M338 300 L 352 254" stroke="#7d6b52" strokeWidth="6" strokeLinecap="round" />
          <circle cx="352" cy="250" r="8" fill="#e53935" />
        </g>
        <rect x="20" y="70" width="320" height="314" rx="26" fill="#922b21" />
        <rect x="20" y="70" width="320" height="302" rx="26" fill="#c0392b" />
        <rect x="28" y="78" width="304" height="286" rx="20" fill="none" stroke="#d4af37" strokeWidth="2" />

        {/* Rij kermislampjes */}
        {Array.from({ length: 12 }, (_, k) => (
          <circle key={k} className="love-bulb" cx={48 + k * 24} cy="93" r="5.5" fill={MAZE_LIGHTS[k % MAZE_LIGHTS.length]} style={{ animationDelay: `${(k % 3) * -0.2}s` }} />
        ))}

        {/* Buisje met liefde */}
        <rect x="42" y="110" width="36" height="78" rx="17" fill="#fff" fillOpacity="0.25" />
        <clipPath id="love-tube">
          <rect x="45" y="113" width="30" height="72" rx="14" />
        </clipPath>
        <g clipPath="url(#love-tube)">
          <rect className="love-liquid" x="45" y="113" width="30" height="72" fill="#ff7de9" style={{ transform: `translateY(${(1 - fill) * 66}px)` }} />
          {[[53, 0], [62, 0.5], [68, 0.9]].map(([x, d]) => (
            <circle key={x} className="love-bubble" cx={x} cy="182" r="3" fill="#fff" style={{ animationDelay: `${d}s` }} />
          ))}
        </g>
        <rect x="42" y="110" width="36" height="78" rx="17" fill="none" stroke="#d4af37" strokeWidth="4" />
        <path d="M50 126 V 160" stroke="#fff" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />

        {/* Meter */}
        <path d="M110 182 A 70 70 0 0 1 250 182 Z" fill="#fffaf0" stroke="#d4af37" strokeWidth="5" strokeLinejoin="round" />
        <g fill="none" strokeWidth="10">
          <path d="M126 180 A 54 54 0 0 1 153 133" stroke="#2e86c1" />
          <path d="M157 131 A 54 54 0 0 1 203 131" stroke="#ffcc00" />
          <path d="M207 133 A 54 54 0 0 1 234 180" stroke="#e53935" />
        </g>
        <g className="love-needle" style={{ transform: `rotate(${wild ? 104 : -80 + level * 150}deg)` }}>
          <path d="M175 182 L 180 126 L 185 182 Z" fill="#4a2c1c" />
        </g>
        <circle cx="180" cy="182" r="9" fill="#4a2c1c" />

        {/* Tandwielen */}
        <LoveGear x={292} y={130} r={18} color="#d4af37" />
        <LoveGear x={307} y={167} r={14} color="#e8d5b5" reverse />

        {/* Scherm (de tekst ligt erbovenop) */}
        <rect x="40" y="200" width="280" height="74" rx="10" fill="#12251a" stroke="#d4af37" strokeWidth="4" />

        {/* Hartslag */}
        <rect x="42" y="292" width="88" height="46" rx="8" fill="#12251a" stroke="#d4af37" strokeWidth="3" />
        <path d="M47 316 H 64 L 69 308 L 74 328 L 81 299 L 88 322 L 92 316 H 125" className="love-ecg" pathLength="100" />
        {[[54, '#7dff6b'], [74, '#ffd84d'], [94, '#4dd2ff'], [114, '#ff7de9']].map(([x, c], k) => (
          <rect key={x} className="love-bulb" x={x - 7} y="346" width="14" height="9" rx="3" fill={c} style={{ animationDelay: `${k * -0.15}s` }} />
        ))}

        {/* Radar met een hartje */}
        <circle cx="272" cy="322" r="31" fill="#12251a" stroke="#d4af37" strokeWidth="3" />
        <circle cx="272" cy="322" r="19" fill="none" stroke="#2f7a4b" strokeWidth="1.5" />
        <path d="M241 322 H 303 M272 291 V 353" stroke="#2f7a4b" strokeWidth="1.5" />
        <g className="love-radar">
          <path d="M272 322 L 272 293 A 29 29 0 0 1 297 307.5 Z" fill="#7dff6b" fillOpacity="0.45" />
        </g>
        <path d={MAZE_HEART} fill="#ff4d6d" transform="translate(283 311)" className="love-bulb" />
      </svg>
      {children}
    </div>
  )
}

function LoveTestDoor({ intro, measurements, early = ['Hé, niet loslaten!'], questions = [], result, caption }) {
  const total = measurements.length * TEST_STEP_MS
  const [elapsed, setElapsed] = useState(0)
  const [holding, setHolding] = useState(false)
  const [drops, setDrops] = useState(0) // hoe vaak ze te vroeg losliet
  const [step, setStep] = useState(0) // welke vraag
  const [reply, setReply] = useState(null)
  const [done, setDone] = useState(false)

  const scanned = elapsed >= total
  const asking = scanned && step < questions.length
  const overload = scanned && !asking && !done
  const scanning = holding && !scanned

  useEffect(() => {
    if (!scanning) return
    const t = setInterval(() => setElapsed((e) => Math.min(total, e + TEST_TICK_MS)), TEST_TICK_MS)
    return () => clearInterval(t)
  }, [scanning, total])

  useEffect(() => {
    if (!overload) return
    const t = setTimeout(() => setDone(true), TEST_OVERLOAD_MS)
    return () => clearTimeout(t)
  }, [overload])

  const press = () => !scanned && setHolding(true)
  const release = () => {
    if (!holding) return
    setHolding(false)
    if (!scanned) setDrops((d) => d + 1)
  }

  const current = elapsed === 0 ? null : measurements[Math.min(measurements.length - 1, Math.floor(elapsed / TEST_STEP_MS))]
  const [label, outcome] = scanning && current ? current.split(/(?<=…) /) : []
  const revealed = elapsed % TEST_STEP_MS >= TEST_REVEAL_MS
  const level = scanned ? 0.6 + (0.4 * step) / Math.max(1, questions.length) : (0.6 * elapsed) / total
  const state = done ? 'done' : overload ? 'overload' : scanning ? 'active' : 'idle'
  // Scherm: kleine statusregel met daaronder de meting of melding
  const status = done ? 'UITSLAG' : overload ? '!!! ALARM !!!' : asking ? 'ONDERVRAGING' : scanning ? `SCAN ${Math.floor((100 * elapsed) / total)}%` : elapsed ? 'GEPAUZEERD' : 'STAND-BY'
  const line = done
    ? result
    : overload
      ? 'ERROR ERROR ERROR'
      : asking
        ? `Vraag ${step + 1} van ${questions.length}`
        : scanning
          ? current
          : drops > 0
            ? early[(drops - 1) % early.length]
            : 'Houd je vinger op de scanner'

  return (
    <div className="love-door">
      {intro && !scanned && <p className="door-quiz-question">{intro}</p>}
      <LoveMachine level={level} state={state}>
        <div className="love-screen" role="status">
          <span className="love-status">{status}</span>
          <span key={line} className="love-line">
            {outcome ? (
              <>
                {label} <span className={`love-outcome${revealed ? ' is-shown' : ''}`}>{outcome}</span>
              </>
            ) : (
              line
            )}
          </span>
        </div>
        <button
          className={`love-scanner${scanning ? ' is-holding' : ''}`}
          disabled={scanned}
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId)
            } catch {
              // geen capture: de scan stopt dan ook als de vinger van de knop schuift
            }
            press()
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key !== ' ' && e.key !== 'Enter') return
            e.preventDefault()
            press()
          }}
          onKeyUp={release}
          onBlur={release}
          aria-label="Scanner: houd ingedrukt"
        >
          <svg viewBox="0 0 60 60" aria-hidden="true">
            <path
              d="M18 46 Q 14 36 15 28 A 15 15 0 0 1 45 28 Q 46 38 43 47 M23 49 Q 20 37 21 29 A 9 9 0 0 1 39 29 Q 40 40 37 50 M30 51 Q 27 38 30 29"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </LoveMachine>

      {asking && (
        <div className="love-question" key={step}>
          <p className="door-quiz-question">{questions[step].question}</p>
          {reply === null ? (
            <div className="door-quiz-options">
              {questions[step].options.map((o) => (
                <button key={o.label} className="door-quiz-option" disabled={o.disabled} onClick={() => setReply(o.reply)}>
                  {o.label}
                </button>
              ))}
            </div>
          ) : (
            <>
              <p className="love-reply" role="status">{reply}</p>
              <button
                className="answer-submit"
                onClick={() => {
                  setReply(null)
                  setStep((n) => n + 1)
                }}
              >
                {step === questions.length - 1 ? 'Toon de uitslag' : 'Volgende vraag'}
              </button>
            </>
          )}
        </div>
      )}

      {overload && <p className="love-reply">Uitslag berekenen… wacht… dit klopt niet…</p>}
      {done && (
        <div className="love-result" role="status">
          <p className="love-score">{result}</p>
          <p>{caption}</p>
        </div>
      )}
      {done && <Confetti />}
    </div>
  )
}

// Geheime boodschap: de tekst staat versleuteld (elke letter `shift` plaatsen verder in het alfabet).
// Met het codewiel draait ze de binnenste ring; onder elke geheime letter verschijnt live wat ze nu betekent.
// Bij de juiste stand wordt de boodschap groen, komt er confetti en gaat het wiel op slot.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const CIPHER_STEP = 360 / 26
const shiftLetter = (ch, n) => {
  const i = ABC.indexOf(ch)
  return i < 0 ? ch : ABC[(((i + n) % 26) + 26) % 26]
}

function CipherDoor({ intro, message, shift = 7, explanation }) {
  const plain = message.toUpperCase()
  const secret = [...plain].map((ch) => shiftLetter(ch, shift)).join('')
  const [rot, setRot] = useState(0) // draaiing van de binnenste ring in graden (vrij tijdens het slepen)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef(null)
  const svgRef = useRef(null)
  const [shown, setShown] = useState(0) // getekende draaiing: volgt `rot`, na loslaten met een korte animatie
  const shownRef = useRef(0)

  useEffect(() => {
    if (dragging || reducedMotion()) {
      shownRef.current = rot // tijdens het slepen volgt het wiel de vinger rechtstreeks (zie `angle`)
      return
    }
    const from = shownRef.current
    const t0 = performance.now()
    let frame
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / 220)
      const v = from + (rot - from) * (1 - (1 - k) ** 3)
      shownRef.current = v
      setShown(v)
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [rot, dragging])
  const angle = dragging || reducedMotion() ? rot : shown
  const pos = (((Math.round(rot / CIPHER_STEP)) % 26) + 26) % 26 // stand van het wiel: 0..25
  const solved = !dragging && pos === shift

  const angleAt = (e) => {
    const b = svgRef.current.getBoundingClientRect()
    return (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI
  }
  const onPointerDown = (e) => {
    if (solved) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // geen capture: slepen werkt nog zolang de vinger op het wiel blijft
    }
    dragRef.current = { start: angleAt(e), rot }
    setDragging(true)
  }
  const onPointerMove = (e) => {
    if (!dragRef.current) return
    let d = angleAt(e) - dragRef.current.start
    if (d > 180) d -= 360
    if (d < -180) d += 360
    dragRef.current.start += d
    dragRef.current.rot += d
    setRot(dragRef.current.rot)
  }
  const onPointerUp = () => {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    setRot((r) => Math.round(r / CIPHER_STEP) * CIPHER_STEP) // vastklikken op een letter
  }
  const turn = (n) => !solved && setRot((r) => Math.round(r / CIPHER_STEP) * CIPHER_STEP + n * CIPHER_STEP)

  // Elk woord met de plek waar het begint (om de leestekens/cijfers van de echte tekst te tonen)
  const words = secret.split(' ').reduce((list, word) => {
    const prev = list.at(-1)
    return [...list, { word, start: prev ? prev.start + prev.word.length + 1 : 0 }]
  }, [])
  return (
    <div className={`cipher-door${solved ? ' is-solved' : ''}`}>
      {intro && <p className="door-quiz-question">{intro}</p>}

      <div className="cipher-message" aria-live="polite">
        {words.map(({ word, start }, w) => {
          return (
            <span key={w} className="cipher-word">
              {[...word].map((ch, i) => {
                const isLetter = ABC.includes(ch)
                return (
                  <span key={i} className={`cipher-tile${isLetter ? '' : ' is-plain'}`}>
                    <span className="cipher-secret">{ch}</span>
                    <span className="cipher-plain">{isLetter ? shiftLetter(ch, -pos) : plain[start + i]}</span>
                  </span>
                )
              })}
            </span>
          )
        })}
      </div>

      <div className="cipher-wheel-row">
        <button className="cipher-turn" onClick={() => turn(-1)} disabled={solved} aria-label="Wiel naar links draaien">
          ◀
        </button>
        <svg
          ref={svgRef}
          className={`cipher-wheel${dragging ? ' is-dragging' : ''}`}
          viewBox="-150 -150 300 300"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="slider"
          tabIndex={0}
          aria-label="Codewiel"
          aria-valuemin={0}
          aria-valuemax={25}
          aria-valuenow={pos}
          aria-valuetext={`Geheime A betekent ${shiftLetter('A', -pos)}`}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') turn(-1)
            else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') turn(1)
            else return
            e.preventDefault()
          }}
        >
          {/* Buitenste ring: de geheime letters (staat stil) */}
          <circle r="146" className="cipher-ring-outer" />
          <circle r="112" className="cipher-ring-line" />
          {[...ABC].map((ch, i) => (
            <text key={ch} className="cipher-outer-letter" transform={`rotate(${i * CIPHER_STEP}) translate(0 -127)`}>
              {ch}
            </text>
          ))}
          {/* Binnenste ring: de echte letters (draait) */}
          <g transform={`rotate(${angle})`}>
            <circle r="110" className="cipher-ring-inner" />
            {[...ABC].map((ch, i) => (
              <text key={ch} className="cipher-inner-letter" transform={`rotate(${i * CIPHER_STEP}) translate(0 -92)`}>
                {ch}
              </text>
            ))}
            <circle r="72" className="cipher-hub" />
            {Array.from({ length: 6 }, (_, k) => (
              <line key={k} y1="-30" y2="-62" className="cipher-spoke" transform={`rotate(${k * 60})`} />
            ))}
          </g>
          <circle r="26" className="cipher-center" />
          <text className="cipher-center-icon" y="8">
            {solved ? '🔓' : '🔒'}
          </text>
          {/* Wijzer bovenaan: welke geheime letter bij welke echte hoort */}
          <path d="M0 -112 l-7 -9 h14 z" className="cipher-pointer" />
        </svg>
        <button className="cipher-turn" onClick={() => turn(1)} disabled={solved} aria-label="Wiel naar rechts draaien">
          ▶
        </button>
      </div>

      <p className="door-quiz-feedback" role="status">
        {solved ? explanation || 'Ontcijferd! 🕵️‍♀️' : 'Draai aan het wiel tot de boodschap leesbaar wordt'}
      </p>
      {solved && <Confetti />}
    </div>
  )
}

// Kaartquiz: een kaartje van Vlaanderen met een wit bolletje op elke plek (places: [{ name, lat, lon, label }]).
// Tik een bolletje aan en druk op Indienen. Fout: dat bolletje valt af en de foto (wrong) verschijnt even.
// label = waar de naam staat t.o.v. het bolletje: 'right' (standaard), 'left', 'top' of 'bottom'.
const MAP_LABELS = [
  { text: 'Noordzee', lat: 51.36, lon: 3.0, className: 'is-sea' },
  { text: 'Nederland', lat: 51.3, lon: 3.58, className: 'is-country' },
  { text: 'West-Vlaanderen', lat: 50.865, lon: 3.0, className: 'is-province' },
  { text: 'Oost-Vlaanderen', lat: 50.875, lon: 3.83, className: 'is-province' },
]

// Steden ter oriëntatie (klein en grijs, niet aanklikbaar)
const MAP_TOWNS = [
  { name: 'Oostende', lat: 51.215, lon: 2.929 },
  { name: 'Blankenberge', lat: 51.313, lon: 3.133 },
  { name: 'Knokke', lat: 51.35, lon: 3.288 },
  { name: 'Torhout', lat: 51.066, lon: 3.1 },
  { name: 'Roeselare', lat: 50.944, lon: 3.124 },
  { name: 'Tielt', lat: 50.999, lon: 3.326 },
  { name: 'Eeklo', lat: 51.187, lon: 3.557 },
  { name: 'Deinze', lat: 50.983, lon: 3.533 },
  { name: 'Zelzate', lat: 51.199, lon: 3.808 },
  { name: 'Terneuzen', lat: 51.335, lon: 3.828 },
  { name: 'Lokeren', lat: 51.104, lon: 3.993 },
  { name: 'Wetteren', lat: 51.002, lon: 3.882 },
  { name: 'Aalst', lat: 50.938, lon: 4.039 },
  { name: 'Oudenaarde', lat: 50.845, lon: 3.605 },
]

// Snelwegbordjes: op het punt van de weg dat het dichtst bij `near` ligt
const MAP_SHIELDS = [
  { road: '40', label: 'E40', near: [51.165, 3.08] },
  { road: '17', label: 'E17', near: [50.92, 3.42] },
  { road: '34', label: 'E34', near: [51.2, 3.66] },
  { road: '403', label: 'E403', near: [51.12, 3.2] },
].flatMap(({ road, label, near }) => {
  const [tx, ty] = mapPoint(...near)
  const pts = MAP_ROADS.filter((r) => r.name === road).flatMap((r) =>
    r.d
      .split(/[MLZ]/)
      .filter(Boolean)
      .map((xy) => xy.split(' ').map(Number)),
  )
  if (!pts.length) return []
  const [x, y] = pts.reduce((a, b) => (Math.hypot(b[0] - tx, b[1] - ty) < Math.hypot(a[0] - tx, a[1] - ty) ? b : a))
  return [{ label, x, y }]
})

function MapQuizDoor({ question, places, answer, explanation, wrong }) {
  const [selected, setSelected] = useState(null)
  const [tried, setTried] = useState(() => new Set()) // foute plekken: die vallen af
  const [solved, setSolved] = useState(false)
  const [shake, setShake] = useState(0)
  const [oops, setOops] = useState(0)

  const submit = () => {
    if (selected === null || solved) return
    if (selected === answer) {
      setSolved(true)
      return
    }
    setTried((t) => new Set(t).add(selected))
    setSelected(null)
    setShake((k) => k + 1)
    if (wrong?.image) setOops((k) => k + 1)
  }

  const pct = (lat, lon) => {
    const [x, y] = mapPoint(lat, lon)
    return { left: `${(x / MAP_W) * 100}%`, top: `${(y / MAP_H) * 100}%` }
  }

  return (
    <div className="map-quiz">
      <p className="door-quiz-question">{question}</p>
      <div key={shake} className={`map-frame${shake ? ' is-wrong' : ''}`}>
        <svg className="map-svg" viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden="true">
          <defs>
            <linearGradient id="map-sea" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0" stopColor="#9fcbe3" />
              <stop offset="1" stopColor="#c4e2f0" />
            </linearGradient>
            <pattern id="map-waves" width="24" height="12" patternUnits="userSpaceOnUse">
              <path d="M0 8q6-5 12 0t12 0" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={MAP_W} height={MAP_H} fill="url(#map-sea)" />
          <rect width={MAP_W} height={MAP_H} fill="url(#map-waves)" />
          {MAP_REGIONS.map((r) => (
            <path
              key={r.name}
              d={r.d}
              className={`map-region${r.country === 'BEL' ? ' is-belgium' : ''}${
                r.name.endsWith('Vlaanderen') ? ' is-flanders' : ''
              }`}
            />
          ))}
          {MAP_RIVERS.map((r, i) => (
            <path key={i} d={r.d} className="map-river" />
          ))}
          {MAP_ROADS.map((r, i) => (
            <path key={`c${i}`} d={r.d} className={`map-road-casing${r.major ? '' : ' is-minor'}`} />
          ))}
          {MAP_ROADS.map((r, i) => (
            <path key={`r${i}`} d={r.d} className={`map-road${r.major ? '' : ' is-minor'}`} />
          ))}
          {MAP_SHIELDS.map((sh) => (
            <g key={sh.label} transform={`translate(${sh.x} ${sh.y})`} className="map-shield">
              <rect x={-sh.label.length * 3 - 3} y="-6" width={sh.label.length * 6 + 6} height="12" rx="2.5" />
              <text y="3.3">{sh.label}</text>
            </g>
          ))}
          {MAP_TOWNS.map((t) => {
            const [x, y] = mapPoint(t.lat, t.lon)
            return <circle key={t.name} cx={x} cy={y} r="2.2" className="map-town-dot" />
          })}
        </svg>
        {MAP_TOWNS.map((t) => (
          <span key={t.name} className="map-town" style={pct(t.lat, t.lon)} aria-hidden="true">
            {t.name}
          </span>
        ))}
        {MAP_LABELS.map((l) => (
          <span key={l.text} className={`map-label ${l.className}`} style={pct(l.lat, l.lon)} aria-hidden="true">
            {l.text}
          </span>
        ))}
        {places.map((p, i) => {
          const isOut = tried.has(i)
          const isRight = solved && i === answer
          return (
            <button
              key={p.name}
              type="button"
              className={`map-pin label-${p.label ?? 'right'}${selected === i && !solved ? ' is-selected' : ''}${
                isOut ? ' is-out' : ''
              }${isRight ? ' is-right' : ''}`}
              style={pct(p.lat, p.lon)}
              onClick={() => setSelected(i)}
              disabled={isOut || solved}
              aria-pressed={selected === i}
              aria-label={p.name}
            >
              {isRight ? (
                <span className="map-heart" aria-hidden="true">
                  ❤️
                </span>
              ) : (
                <span className="map-dot" aria-hidden="true" />
              )}
              <span className="map-pin-name" aria-hidden="true">
                {p.name}
              </span>
            </button>
          )
        })}
      </div>
      {!solved && (
        <button className="answer-submit map-submit" onClick={submit} disabled={selected === null}>
          {selected === null ? 'Kies een plek op de kaart' : `Indienen: ${places[selected].name}`}
        </button>
      )}
      <p className="door-quiz-feedback" role="status">
        {solved ? explanation || 'Juist!' : tried.size > 0 ? 'Helaas, probeer nog eens!' : ''}
      </p>
      {solved && <Confetti />}
      {oops > 0 && <WrongPopup key={oops} {...wrong} onClose={() => setOops(0)} />}
    </div>
  )
}

// Doolhof: sleep het sterretje met je vinger door een besneeuwd haagdoolhof naar het cadeautje.
// Achter de ster gaat een snoer kerstlichtjes branden (keer je terug, dan gaan ze weer uit), onderweg liggen
// drie hartjes. Bij het cadeautje springt het deksel eraf en verschijnt het briefje (caption), optioneel met foto.
// Het doolhof wordt berekend uit `seed`, zodat het elke keer hetzelfde is; `length` = [min, max] vakjes van
// het oplossingspad (7×7 met 19–25 vakjes ≈ 20 seconden); `branching` = hoeveel splitsingen (0 = bijna geen).
const MAZE_C = 40 // één vakje in SVG-eenheden
const MAZE_PAD = 8
const MAZE_LIGHTS = ['#ff4d4d', '#ffd84d', '#4dd2ff', '#7dff6b', '#ff7de9']

function mazeRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Gangen graven ('growing tree'): elk vakje is bereikbaar en er is precies één weg tussen twee vakjes.
// branching = 0: altijd verder vanaf het nieuwste vakje → lange kronkelgangen met weinig splitsingen.
// Hoger (bv. 0.25): soms verder vanaf een willekeurig ouder vakje → veel meer zijpaden en dus keuzes onderweg.
function carveMaze(size, seed, branching) {
  const rand = mazeRandom(seed)
  const links = Array.from({ length: size * size }, () => new Set())
  const seen = new Set([0])
  const active = [0]
  while (active.length) {
    const k = branching > 0 && rand() < branching ? Math.floor(rand() * active.length) : active.length - 1
    const cur = active[k]
    const r = Math.floor(cur / size)
    const c = cur % size
    const fresh = [
      r > 0 && cur - size,
      r < size - 1 && cur + size,
      c > 0 && cur - 1,
      c < size - 1 && cur + 1,
    ].filter((n) => n !== false && !seen.has(n))
    if (!fresh.length) {
      active.splice(k, 1)
      continue
    }
    const next = fresh[Math.floor(rand() * fresh.length)]
    links[cur].add(next)
    links[next].add(cur)
    seen.add(next)
    active.push(next)
  }
  return links
}

function mazePath(links, from, to) {
  const prev = new Map([[from, -1]])
  const queue = [from]
  while (queue.length) {
    const cur = queue.shift()
    if (cur === to) break
    for (const n of links[cur]) {
      if (!prev.has(n)) {
        prev.set(n, cur)
        queue.push(n)
      }
    }
  }
  const path = []
  for (let c = to; c !== -1; c = prev.get(c)) path.unshift(c)
  return path
}

// Hoe diep gaat de zijtak die bij `start` begint (zonder terug te gaan naar `from`), en welk vakje ligt het diepst?
function mazeBranch(links, start, from) {
  let best = { depth: 0, cell: start }
  const stack = [[start, from, 1]]
  while (stack.length) {
    const [cur, prev, d] = stack.pop()
    if (d > best.depth) best = { depth: d, cell: cur }
    for (const n of links[cur]) if (n !== prev) stack.push([n, cur, d + 1])
  }
  return best
}

// Van 300 kandidaten met een pad van de juiste lengte: het doolhof met de meeste splitsingen op de juiste weg,
// waarbij lange doodlopende zijgangen (de echte valkuilen) dubbel tellen
function buildMaze(size, seed, [min, max], branching) {
  let best = null
  for (let s = seed; s < seed + 300; s++) {
    const links = carveMaze(size, s, branching)
    const solution = mazePath(links, 0, size * size - 1)
    if (solution.length < min || solution.length > max) continue
    const onPath = new Set(solution)
    let score = 0
    for (const c of solution.slice(0, -1)) {
      for (const n of links[c]) if (!onPath.has(n)) score += mazeBranch(links, n, c).depth >= 5 ? 2 : 1
    }
    if (!best || score > best.score) best = { links, solution, score }
  }
  if (!best) {
    const links = carveMaze(size, seed, branching)
    best = { links, solution: mazePath(links, 0, size * size - 1) }
  }
  const { links, solution } = best
  return { links, solution, hearts: mazeHearts(links, solution) }
}

// De drie hartjes liggen als lokaas achteraan in doodlopende zijgangen (niet op de juiste weg, anders verklappen ze
// de route): in elk derde van de weg de diepste zijgang
function mazeHearts(links, solution) {
  const onPath = new Set(solution)
  const branches = solution.slice(0, -1).flatMap((c, i) =>
    [...links[c]].filter((n) => !onPath.has(n)).map((n) => ({ ...mazeBranch(links, n, c), third: Math.floor((3 * i) / solution.length) })),
  )
  const hearts = [0, 1, 2]
    .map((t) => branches.filter((b) => b.third === t).sort((a, b) => b.depth - a.depth)[0]?.cell)
    .filter((c) => c !== undefined)
  // Te weinig zijgangen in een derde (bv. een klein doolhof): aanvullen met de diepste andere
  for (const b of [...branches].sort((a, b) => b.depth - a.depth)) {
    if (hearts.length >= 3) break
    if (!hearts.includes(b.cell)) hearts.push(b.cell)
  }
  return hearts
}

const mazeXY = (i, size) => [((i % size) + 0.5) * MAZE_C, (Math.floor(i / size) + 0.5) * MAZE_C]

function mazeWalls(links, size) {
  const S = size * MAZE_C
  let d = `M0 0H${S}V${S}H0Z`
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) * MAZE_C
    const y = Math.floor(i / size) * MAZE_C
    if (i % size < size - 1 && !links[i].has(i + 1)) d += `M${x + MAZE_C} ${y}v${MAZE_C}`
    if (i < size * (size - 1) && !links[i].has(i + size)) d += `M${x} ${y + MAZE_C}h${MAZE_C}`
  }
  return d
}

const MAZE_STAR = Array.from({ length: 10 }, (_, k) => {
  const a = (Math.PI / 5) * k - Math.PI / 2
  const r = k % 2 ? 5.6 : 13
  return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`
}).join(' ')

const MAZE_HEART = 'M0 6C-9 0-8-8 0-4C8-8 9 0 0 6Z'

// Een paar sneeuwvlokjes op de grond (vaste plek, geen toeval bij elke render)
const mazeSnow = (size) =>
  Array.from({ length: size * 4 }, (_, i) => {
    const r = (n) => {
      const x = Math.sin(i * 91.7 + n * 47.3) * 9631.13
      return x - Math.floor(x)
    }
    return { x: r(1) * size * MAZE_C, y: r(2) * size * MAZE_C, r: 0.8 + r(3) * 1.6 }
  })

function MazeDoor({ intro, size = 7, seed = 14, length = [19, 25], branching = 0.25, image, alt, caption }) {
  const [maze] = useState(() => buildMaze(size, seed, length, branching))
  const [snow] = useState(() => mazeSnow(size))
  const { links, hearts } = maze
  const goal = size * size - 1
  const [pos, setPos] = useState(0)
  const [got, setGot] = useState(() => new Set())
  const [secs, setSecs] = useState(null)
  const [revealed, setRevealed] = useState(false)
  const [started, setStarted] = useState(false)
  const posRef = useRef(0)
  const startRef = useRef(null)
  const dragRef = useRef(false)
  const svgRef = useRef(null)
  const done = pos === goal
  const S = size * MAZE_C
  const W = S + 2 * MAZE_PAD

  // Eerst het deksel van het cadeautje zien wegspringen, dan pas het briefje
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setRevealed(true), reducedMotion() ? 0 : 900)
    return () => clearTimeout(t)
  }, [done])

  // Naar een vakje gaan, maar alleen als het vlakbij ligt (max. 3 stapjes door de gangen, voor een snelle vinger):
  // zo kan je niet door muren springen
  const go = (target) => {
    const from = posRef.current
    if (from === goal || target === from) return
    const path = mazePath(links, from, target)
    if (path.length > 4) return
    if (startRef.current === null) {
      startRef.current = performance.now()
      setStarted(true)
    }
    posRef.current = target
    setPos(target)
    const picked = path.filter((c) => hearts.includes(c))
    if (picked.length) setGot((g) => new Set([...g, ...picked]))
    if (target === goal) setSecs((performance.now() - startRef.current) / 1000)
  }

  const cellAt = (e) => {
    const box = svgRef.current.getBoundingClientRect()
    const ux = ((e.clientX - box.left) / box.width) * W - MAZE_PAD
    const uy = ((e.clientY - box.top) / box.height) * W - MAZE_PAD
    const clamp = (v) => Math.max(0, Math.min(size - 1, Math.floor(v / MAZE_C)))
    return clamp(uy) * size + clamp(ux)
  }

  const onPointerDown = (e) => {
    if (done) return
    dragRef.current = true
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // geweigerd (bv. een pen die al weg is): slepen werkt dan nog zolang de vinger op het doolhof blijft
    }
    go(cellAt(e))
  }
  const onPointerMove = (e) => {
    if (dragRef.current) go(cellAt(e))
  }
  const onPointerUp = () => {
    dragRef.current = false
  }
  const onKeyDown = (e) => {
    const step = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    if (links[posRef.current].has(posRef.current + step)) go(posRef.current + step)
  }

  // Het lichtsnoer: de enige weg van de start tot de ster, met een lampje op elk vakje en tussen elk vakje
  const trail = mazePath(links, 0, pos).map((i) => mazeXY(i, size))
  const bulbs = trail.flatMap(([x, y], k) => {
    if (k === 0) return [[x, y]]
    const [px, py] = trail[k - 1]
    return [
      [(x + px) / 2, (y + py) / 2],
      [x, y],
    ]
  })
  bulbs.pop() // onder de ster
  const [sx, sy] = mazeXY(pos, size)
  const [gx, gy] = mazeXY(goal, size)
  return (
    <div className="maze-door">
      {intro && <p className="door-quiz-question">{intro}</p>}
      <svg
        ref={svgRef}
        className={`maze${done ? ' is-done' : ''}`}
        viewBox={`${-MAZE_PAD} ${-MAZE_PAD} ${W} ${W}`}
        role="application"
        tabIndex={0}
        aria-label={`Doolhof. Sleep de ster naar het cadeautje, of gebruik de pijltjestoetsen.${done ? ' Gelukt!' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <defs>
          <radialGradient id="maze-glow">
            <stop offset="0" stopColor="#fff7c2" stopOpacity="0.95" />
            <stop offset="0.45" stopColor="#ffd84d" stopOpacity="0.45" />
            <stop offset="1" stopColor="#ffd84d" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="maze-floor" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f7fbff" />
            <stop offset="1" stopColor="#dde9f3" />
          </linearGradient>
          <filter id="maze-bulb-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="1.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x={-MAZE_PAD} y={-MAZE_PAD} width={W} height={W} rx="14" fill="#1f5130" />
        <rect x="0" y="0" width={S} height={S} rx="3" fill="url(#maze-floor)" />
        {snow.map((f, i) => (
          <circle key={i} cx={f.x} cy={f.y} r={f.r} fill="#c4d6e6" />
        ))}

        {/* Het lichtsnoer achter de ster */}
        {trail.length > 1 && (
          <polyline
            points={trail.map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke="#24452f"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        )}
        <g filter="url(#maze-bulb-glow)">
          {bulbs.map(([x, y], k) => (
            <circle
              key={k}
              className="maze-bulb"
              cx={x}
              cy={y}
              r="3.4"
              fill={MAZE_LIGHTS[k % MAZE_LIGHTS.length]}
              style={{ animationDelay: `${(k % 4) * -0.35}s` }}
            />
          ))}
        </g>

        {/* Hagen met sneeuw erop */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
          <path d={mazeWalls(links, size)} stroke="#1f5130" strokeWidth="8" />
          <path d={mazeWalls(links, size)} stroke="#2f7a4b" strokeWidth="4" />
          <path d={mazeWalls(links, size)} stroke="#fff" strokeWidth="2.6" strokeDasharray="0.1 7" />
        </g>

        {hearts.map((h) => {
          const [x, y] = mazeXY(h, size)
          return (
            <g key={h} transform={`translate(${x} ${y})`}>
              <path className={`maze-heart${got.has(h) ? ' is-got' : ''}`} d={MAZE_HEART} fill="#e0245e" />
            </g>
          )
        })}

        {/* Het cadeautje */}
        <g transform={`translate(${gx} ${gy + 3})`}>
          <g className="maze-gift">
            <rect x="-11" y="-6" width="22" height="15" rx="2" fill="#c0392b" />
            <rect x="-2.5" y="-6" width="5" height="15" fill="#d4af37" />
            <g className="maze-gift-lid">
              <rect x="-13" y="-11" width="26" height="6" rx="1.5" fill="#e74c3c" />
              <rect x="-2.5" y="-11" width="5" height="6" fill="#f1c40f" />
              <ellipse cx="-4.5" cy="-13" rx="4.5" ry="2.6" fill="none" stroke="#f1c40f" strokeWidth="2" />
              <ellipse cx="4.5" cy="-13" rx="4.5" ry="2.6" fill="none" stroke="#f1c40f" strokeWidth="2" />
            </g>
            {done && (
              <g className="maze-burst">
                {Array.from({ length: 8 }, (_, k) => (
                  <line
                    key={k}
                    x1="0"
                    y1="-14"
                    x2="0"
                    y2="-24"
                    stroke={MAZE_LIGHTS[k % MAZE_LIGHTS.length]}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    transform={`rotate(${k * 45} 0 -6)`}
                  />
                ))}
              </g>
            )}
          </g>
        </g>

        {/* De ster */}
        <g className="maze-star" style={{ transform: `translate(${sx}px, ${sy}px)` }}>
          {!started && <circle className="maze-ping" r="15" fill="none" stroke="#ffd84d" strokeWidth="2.5" />}
          <circle r="19" fill="url(#maze-glow)" />
          <polygon className="maze-star-shape" points={MAZE_STAR} fill="#ffd84d" stroke="#e0a800" strokeWidth="1.2" strokeLinejoin="round" />
        </g>
      </svg>

      <p className="door-quiz-feedback" role="status">
        {done
          ? `Gevonden in ${secs.toFixed(1).replace('.', ',')} seconden! ⏱️ ${got.size === hearts.length ? 'Én alle hartjes! ❤️' : `(${got.size}/${hearts.length} hartjes)`}`
          : started
            ? hearts.map((h) => (got.has(h) ? '❤️' : '🤍')).join(' ')
            : `${isTouch() ? 'Sleep' : 'Sleep met de muis'} de ster ⭐ naar het cadeautje 🎁`}
      </p>

      {revealed && (
        <div className="maze-reveal">
          {image && (
            <figure className="door-photo">
              <img src={image} alt={alt ?? ''} />
            </figure>
          )}
          {caption && <p className="maze-note">{caption}</p>}
        </div>
      )}
      {done && <Confetti />}
    </div>
  )
}

// Grijpmachine in 3D. Poging 1 en 2 mislukken altijd, vanaf poging 3 wint ze met het groene dinootje.
// Alles wat beweegt zit in src/claw/clawMachine.js; dat wordt pas geladen als dit kaartje opengaat.
const CLAW_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

function ClawDoor({ intro, image, alt, caption }) {
  // load | coin (wacht op een kus) | busy | play | won | flash | open
  const [phase, setPhase] = useState('load')
  const [started, setStarted] = useState(false)
  const [tries, setTries] = useState(0)
  const [message, setMessage] = useState('')
  const [target, setTarget] = useState(null)
  const [kiss, setKiss] = useState(false)
  const [knob, setKnob] = useState([0, 0])
  const canvasRef = useRef(null)
  const machine = useRef(null)

  useEffect(() => {
    let alive = true
    import('../claw/clawMachine.js')
      .then(({ createClawMachine }) => {
        if (!alive) return
        machine.current = createClawMachine(canvasRef.current, { onTarget: setTarget, reduced: reducedMotion() })
        setPhase('coin')
      })
      .catch(() => {
        // Geen 3D of geen verbinding: dan krijgt ze haar prijs gewoon
        if (!alive) return
        setMessage('De machine is stuk, maar je prijs ligt al klaar!')
        setPhase('won')
      })
    return () => {
      alive = false
      machine.current?.dispose()
      machine.current = null
    }
  }, [])

  const start = async () => {
    setPhase('busy')
    setKiss(true)
    playSound('kiss')
    await new Promise((resolve) => setTimeout(resolve, 900))
    setKiss(false)
    setStarted(true)
    await machine.current?.start(setMessage)
    setPhase('play')
  }

  const steer = (x, z) => {
    setKnob([x, z])
    machine.current?.steer(x, z)
  }

  const grab = async () => {
    if (phase !== 'play') return
    setPhase('busy')
    setKnob([0, 0])
    setTries(tries + 1)
    const won = await machine.current.grab(tries + 1, setMessage)
    setPhase(won ? 'won' : 'play')
  }

  const open = async () => {
    setPhase('flash')
    await machine.current?.open()
    setPhase('open')
  }

  const drag = (e) => {
    if (phase !== 'play' || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left - box.width / 2) / (box.width * 0.36)
    const z = (e.clientY - box.top - box.height / 2) / (box.height * 0.36)
    const length = Math.max(1, Math.hypot(x, z))
    steer(x / length, z / length)
  }

  if (phase === 'open')
    return (
      <>
        <div className="claw-photo">
          <PhotoDoor image={image} alt={alt} caption={caption} />
        </div>
        <Confetti />
      </>
    )

  return (
    <div className="claw-door">
      <div className={`claw-stage${phase === 'flash' ? ' is-flash' : ''}`}>
        <canvas
          ref={canvasRef}
          data-target={target ?? ''}
          role="img"
          aria-label="Grijpmachine vol knuffels, met in het midden een groen dinootje"
        />
        {kiss && (
          <span className="claw-kiss" aria-hidden="true">
            💋
          </span>
        )}
      </div>
      <p className="claw-message" role="status">
        {message || (phase === 'load' ? 'De machine wordt binnengerold…' : intro)}
      </p>
      {phase === 'won' || phase === 'flash' ? (
        <button className="claw-wide" onClick={open} disabled={phase === 'flash'}>
          Knuffel je prijs 💚
        </button>
      ) : !started ? (
        <button className="claw-wide" onClick={start} disabled={phase !== 'coin'}>
          Werp een kus in 💋
        </button>
      ) : (
        <div className="claw-controls">
          <div
            className="claw-stick"
            role="application"
            tabIndex={0}
            aria-label="Joystick: sleep, of gebruik de pijltjestoetsen"
            aria-disabled={phase !== 'play'}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag(e)
            }}
            onPointerMove={drag}
            onLostPointerCapture={() => steer(0, 0)}
            onKeyDown={(e) => {
              if (!CLAW_KEYS[e.key]) return
              e.preventDefault()
              if (phase === 'play') steer(...CLAW_KEYS[e.key])
            }}
            onKeyUp={() => steer(0, 0)}
            onBlur={() => steer(0, 0)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span className="claw-knob" style={{ transform: `translate(${knob[0] * 22}px, ${knob[1] * 22}px)` }} />
          </div>
          <button className="claw-grab" onClick={grab} disabled={phase !== 'play'}>
            GRIJP!
          </button>
        </div>
      )}
    </div>
  )
}

const RENDERERS = {
  text: TextDoor,
  photo: PhotoDoor,
  quiz: QuizDoor,
  puzzle: PuzzleDoor,
  shoe: ShoeDoor,
  snow: SnowDoor,
  lock: LockDoor,
  answer: AnswerDoor,
  video: VideoDoor,
  letter: LetterDoor,
  zoom: ZoomDoor,
  capsule: CapsuleDoor,
  memory: MemoryDoor,
  guess: GuessDoor,
  maze: MazeDoor,
  map: MapQuizDoor,
  cipher: CipherDoor,
  date: DateGuessDoor,
  hangman: HangmanDoor,
  lovetest: LoveTestDoor,
  claw: ClawDoor,
}

function DoorContent({ content, shoeOpened, onShoeOpened }) {
  const Renderer = content && RENDERERS[content.type]
  if (!Renderer) return <p className="door-text">Wat hier in zit, volgt binnenkort…</p>
  return <Renderer {...content} shoeOpened={shoeOpened} onShoeOpened={onShoeOpened} />
}

export default DoorContent
