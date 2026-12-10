import { useEffect, useRef } from 'react'
import DoorContent from './DoorContent.jsx'
import { DAYS } from '../content/days.js'
import './DoorModal.css'

function DoorModal({ day, onClose, shoeSet, onSetShoe, shoeOpened, onShoeOpened }) {
  const closeRef = useRef(null)
  const content = DAYS[day]

  useEffect(() => {
    // Focus op "Sluiten" (handig met het toetsenbord), maar niet ernaartoe scrollen:
    // een lang kaartje moet bovenaan beginnen
    closeRef.current?.focus({ preventScroll: true })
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
          <DoorContent content={content} shoeOpened={shoeOpened} onShoeOpened={onShoeOpened} />
        </div>
        {/* Op 5 december: je schoen zetten voor de Sint. Daarna staat hij (leeg, met een wortel) onder de boom. */}
        {content?.setShoe &&
          (shoeSet ? (
            <p className="set-shoe-done" role="status">
              👢 Je schoen staat klaar onder de kerstboom!
            </p>
          ) : (
            <button className="set-shoe" onClick={onSetShoe}>
              👢 Zet je schoen voor Sinterklaas
            </button>
          ))}
        <button ref={closeRef} className="door-close" onClick={onClose}>
          Sluiten
        </button>
      </div>
    </div>
  )
}

export default DoorModal
