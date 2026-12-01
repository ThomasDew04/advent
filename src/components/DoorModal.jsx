import { useEffect, useRef } from 'react'
import DoorContent from './DoorContent.jsx'
import { DAYS } from '../content/days.js'
import './DoorModal.css'

function DoorModal({ day, onClose }) {
  const closeRef = useRef(null)
  const content = DAYS[day]

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  // Luikje met inhoud maar zonder titel: geen titel tonen. Luikje zonder inhoud: "Luikje N".
  const title = content ? content.title : `Luikje ${day}`

  return (
    <div className="door-backdrop" onClick={onClose}>
      <div
        className={`door-card door-card--${content?.type ?? 'empty'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'door-title' : undefined}
        aria-label={title ? undefined : `${day} december`}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="door-date">{day} december</p>
        {title && <h2 id="door-title">{title}</h2>}
        <div className="door-body">
          <DoorContent content={content} />
        </div>
        <button ref={closeRef} className="door-close" onClick={onClose}>
          Sluiten
        </button>
      </div>
    </div>
  )
}

export default DoorModal
