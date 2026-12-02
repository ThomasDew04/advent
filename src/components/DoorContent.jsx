import { useEffect, useState } from 'react'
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

const RENDERERS = {
  text: TextDoor,
  photo: PhotoDoor,
  quiz: QuizDoor,
}

function DoorContent({ content }) {
  const Renderer = content && RENDERERS[content.type]
  if (!Renderer) return <p className="door-text">Wat hier in zit, volgt binnenkort…</p>
  return <Renderer {...content} />
}

export default DoorContent
