// Het Sinterklaas-schoentje (een rode laars met witte bontrand), getekend in het vak van SHOE_VIEWBOX.
// Wordt gebruikt in luikje 6 (groot, met springend snoepgoed) en onder de kerstboom (klein).
//
// Het snoepgoed piept eerst uit de schoen. Elk snoepje weet waar het naartoe springt (tx, ty) als het
// schoentje opengaat; de animatie zelf staat in DoorModal.css (.shoe-door.is-popping).

const Mandarin = () => (
  <g>
    <circle r="15" fill="#f39c12" />
    <circle cx="-5" cy="-5" r="4.5" fill="#f8c471" opacity="0.8" />
    <path d="M0 -14 q 3 -6 9 -5" fill="none" stroke="#5b3a24" strokeWidth="2" strokeLinecap="round" />
    <ellipse cx="8" cy="-18" rx="7" ry="3.5" fill="#2e7d4f" transform="rotate(-20 8 -18)" />
  </g>
)

const Coin = () => (
  <g>
    <circle r="10" fill="#f4d03f" stroke="#c9a227" strokeWidth="2" />
    <circle r="5.5" fill="none" stroke="#c9a227" strokeWidth="1.2" />
  </g>
)

// Speculaasje in de vorm van een mannetje
const Speculaas = () => (
  <g>
    <path d="M0 -16 a 6 6 0 0 1 6 6 l 7 4 l -3 5 l -4 -2 v 6 l 4 13 h -6 l -4 -9 l -4 9 h -6 l 4 -13 v -6 l -4 2 l -3 -5 l 7 -4 a 6 6 0 0 1 6 -6 Z"
      fill="#c0803f" stroke="#8a5426" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="-2" cy="-10" r="1" fill="#8a5426" />
    <circle cx="2" cy="-10" r="1" fill="#8a5426" />
    <circle cx="0" cy="0" r="1.2" fill="#8a5426" />
    <circle cx="0" cy="5" r="1.2" fill="#8a5426" />
  </g>
)

// Chocoladeletter, of een chocoladehartje als er geen letter is opgegeven
const Chocolate = ({ letter }) =>
  letter ? (
    <text x="0" y="16" textAnchor="middle" fontSize="44" fontWeight="bold" fontFamily="Georgia, 'Times New Roman', serif"
      fill="#6b3f22" stroke="#3e2416" strokeWidth="1.5" paintOrder="stroke">
      {letter}
    </text>
  ) : (
    <g>
      <path d="M0 15 C -26 0 -16 -20 0 -8 C 16 -20 26 0 0 15 Z" fill="#6b3f22" stroke="#3e2416" strokeWidth="1.5" />
      <path d="M-9 -6 q -5 1 -6 6" fill="none" stroke="#9a6438" strokeWidth="2" strokeLinecap="round" />
    </g>
  )

// x, y = waar het snoepje in de schoen zit; tx, ty = hoe ver het springt; rot = scheef na de landing
export const SHOE_VIEWBOX = '0 -40 320 265'

const TREATS = [
  { id: 'coin2', x: 90, y: 50, tx: 200, ty: 18, rot: 30, delay: 0.2, Art: Coin },
  { id: 'speculaas', x: 110, y: 40, tx: 66, ty: -40, rot: 12, delay: 0.1, Art: Speculaas },
  { id: 'chocolate', x: 120, y: 44, tx: 124, ty: -26, rot: -8, delay: 0.05, Art: Chocolate },
  { id: 'mandarin', x: 96, y: 44, tx: -56, ty: -30, rot: 20, delay: 0, Art: Mandarin },
  { id: 'coin1', x: 128, y: 48, tx: -16, ty: -58, rot: -15, delay: 0.15, Art: Coin },
]

// Wortel voor het paard van de Sint, in de lege laars
const Carrot = () => (
  <g>
    <path d="M116 30 q -12 -14 -8 -27 M116 30 q 0 -18 7 -26 M116 30 q 9 -12 19 -15" fill="none" stroke="#2e7d4f" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M107 31 Q 116 25 126 31 L 114 86 Z" fill="#e67e22" />
    <path d="M110 42 l 6 1 M112 54 l 6 1 M113 66 l 5 1" stroke="#b9621a" strokeWidth="2" strokeLinecap="round" />
  </g>
)

// filled = vol snoepgoed (vanaf 6 december); anders de lege laars met een wortel (schoen gezet op 5 december)
export function ShoeArt({ letter, filled = true }) {
  return (
    <g className="shoe-body">
      {/* Binnenkant van de schoen */}
      <ellipse cx="109" cy="62" rx="36" ry="9" fill="#3b1410" />

      {/* Wortel voor het paard, of het snoepgoed dat uit de schoen piept */}
      {!filled && <Carrot />}
      {filled && TREATS.map(({ id, x, y, tx, ty, rot, delay, Art }) => (
        <g key={id} transform={`translate(${x} ${y})`}>
          <g
            className="shoe-treat"
            style={{ '--tx': `${tx}px`, '--ty': `${ty}px`, '--rot': `${rot}deg`, '--delay': `${delay}s` }}
          >
            <Art letter={letter} />
          </g>
        </g>
      ))}

      {/* Laars: schacht en voet in rood leer, met een donkerdere achterkant */}
      <path d="M76 86 L 74 168 Q 72 196 86 200 H 272 Q 292 200 290 184 Q 286 164 250 157 Q 200 149 170 140 Q 150 132 147 110 L 144 86 Z" fill="#b03a2e" />
      <path d="M76 86 L 74 168 Q 72 196 86 200 H 96 Q 84 184 86 86 Z" fill="#922b21" />
      <path d="M214 152 Q 256 158 280 172 Q 290 180 290 190 Q 260 186 230 186 Q 226 166 214 152 Z" fill="#c0392b" />
      <ellipse cx="256" cy="170" rx="16" ry="4.5" fill="#fff" opacity="0.3" transform="rotate(14 256 170)" />
      {/* Riempje met een gouden gesp over de wreef */}
      <path d="M142 130 L 198 148 L 193 161 L 137 144 Z" fill="#5e2a20" />
      <rect x="158" y="137" width="17" height="15" rx="2" fill="none" stroke="#d4af37" strokeWidth="3.5" transform="rotate(18 166 144)" />
      {/* Hartje op de schacht */}
      <path d="M112 142 C 98 133 102 121 112 128 C 122 121 126 133 112 142 Z" fill="#f5b7b1" />
      {/* Hak en zool */}
      <path d="M76 198 H 120 V 218 Q 120 222 116 222 H 80 Q 76 222 76 218 Z" fill="#3a2418" />
      <path d="M116 198 H 276 Q 294 198 292 208 Q 290 214 280 214 H 116 Z" fill="#3a2418" />
      {/* Witte bontrand bovenaan, met pluizige randjes */}
      <path d="M73 62 A 36 9 0 0 0 145 62 L 149 88 Q 110 97 71 88 Z" fill="#fbfbfb" />
      {[75, 86, 97, 109, 121, 132, 143].map((x, i) => (
        <circle key={x} cx={x} cy={89 + (i % 2) * 2 - Math.abs(x - 109) * 0.03} r="6.5" fill="#fbfbfb" />
      ))}
      {[74, 147].map((x) => (
        <circle key={x} cx={x} cy="74" r="6" fill="#fbfbfb" />
      ))}
      <path d="M80 80 q 4 -3 8 0 M100 84 q 4 -3 8 0 M122 83 q 4 -3 8 0 M138 76 q 3 -3 6 0" fill="none" stroke="#dfe6ee" strokeWidth="1.5" strokeLinecap="round" />
      {/* Rand rond de opening */}
      <path d="M73 62 A 36 9 0 0 0 145 62" fill="none" stroke="#e3e9f0" strokeWidth="4" strokeLinecap="round" />
    </g>
  )
}
