import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Helpers om de SVG-scènes op elk scherm (iPhone, iPad, MacBook, desktop) goed in beeld te brengen.
// Elke scène kiest zelf welk stuk zeker zichtbaar moet zijn ("must"); de viewBox wordt daar rond gelegd
// met exact dezelfde verhouding als het scherm.

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const getAspect = () => window.innerWidth / window.innerHeight

// Verhouding breedte/hoogte van het scherm, bijgewerkt bij draaien of resizen
export function useAspect() {
  const [aspect, setAspect] = useState(getAspect)
  useEffect(() => {
    const onResize = () => setAspect(getAspect())
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])
  return aspect
}

// Staand of bijna vierkant scherm (gsm rechtop, iPad rechtop)
export const isPortrait = (aspect) => aspect < 1.2

// Touchscherm zonder muis: "tik" in plaats van "klik"
export const isTouch = () => window.matchMedia('(hover: none)').matches

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

// Berekent een viewBox met de verhouding van het scherm die `cover` zo goed mogelijk vult,
// maar `must` altijd volledig toont.
export function frame(aspect, must, cover = must) {
  let w, h
  if (aspect >= cover.w / cover.h) {
    w = cover.w
    h = w / aspect
  } else {
    h = cover.h
    w = h * aspect
  }
  if (w < must.w || h < must.h) {
    const k = Math.max(must.w / w, must.h / h)
    w *= k
    h *= k
  }
  const x = clamp(cover.x + cover.w / 2 - w / 2, must.x + must.w - w, must.x)
  const y = clamp(cover.y + cover.h / 2 - h / 2, must.y + must.h - h, must.y)
  return { x, y, w, h }
}

export const setViewBox = (svg, v) => svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`)

// Zelfde curve als easeInOutCubic, maar dan als CSS-easing
const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)'

// Houdt de viewBox van een svg gelijk aan `target`.
// Verandert `mode` (bv. in- of uitzoomen), dan zoomt het beeld vloeiend naar het nieuwe kader;
// bij een andere schermgrootte springt hij meteen.
//
// Het zoomen gebeurt met een CSS-transform op de svg in plaats van elk beeldje de viewBox aan te passen:
// zo schuift de grafische kaart een kant-en-klaar beeld en moet de browser de scène niet telkens
// opnieuw tekenen. Tijdens de animatie staat de viewBox op het grootste (uitgezoomde) kader,
// en pas op het einde wordt de echte viewBox gezet. Het ingezoomde kader kan buiten het uitgezoomde vallen:
// daarom moet de svg tijdens .is-zooming overflow: visible hebben (zie LivingRoom.css).
export function useViewBox(ref, target, mode, duration = 1600) {
  const current = useRef(null)
  const lastMode = useRef(mode)
  const { x, y, w, h } = target

  useLayoutEffect(() => {
    const svg = ref.current
    if (!svg) return
    const to = { x, y, w, h }
    const from = current.current
    const animate = from && mode !== lastMode.current && !reducedMotion() && Math.abs(from.w / to.w - 1) > 0.01
    lastMode.current = mode
    current.current = to
    if (!animate) {
      setViewBox(svg, to)
      return
    }

    // Het punt dat in beide kaders op dezelfde plek van het scherm staat: daarrond zoomen we
    const zoomIn = to.w < from.w
    const big = zoomIn ? from : to
    const small = zoomIn ? to : from
    const k = big.w / small.w
    const fx = (small.x * big.w - big.x * small.w) / (big.w - small.w)
    const fy = (small.y * big.h - big.y * small.h) / (big.h - small.h)

    setViewBox(svg, big)
    const box = svg.getBoundingClientRect()
    const f = new DOMPoint(fx, fy).matrixTransform(svg.getScreenCTM())
    svg.style.transformOrigin = `${f.x - box.left}px ${f.y - box.top}px`
    svg.classList.add('is-zooming')
    const anim = svg.animate(
      [{ transform: `scale(${zoomIn ? 1 : k})` }, { transform: `scale(${zoomIn ? k : 1})` }],
      { duration, easing: EASE_IN_OUT, fill: 'forwards' },
    )
    const done = () => {
      svg.classList.remove('is-zooming')
      svg.style.transformOrigin = ''
      anim.cancel()
    }
    anim.onfinish = () => {
      setViewBox(svg, to)
      done()
    }
    return () => {
      if (anim.playState === 'finished') return
      // Onderbroken (bv. meteen terug uitzoomen): onthoud wat er nu in beeld is en ga van daar verder
      const s = new DOMMatrix(getComputedStyle(svg).transform).a || 1
      const v = { x: fx - (fx - big.x) / s, y: fy - (fy - big.y) / s, w: big.w / s, h: big.h / s }
      current.current = v
      setViewBox(svg, v)
      done()
    }
  }, [ref, x, y, w, h, mode, duration])
}
