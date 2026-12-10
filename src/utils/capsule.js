// Tijdcapsule (luikje 10): kladversie en "al verzegeld" worden in de browser onthouden,
// zodat haar berichtje nooit verloren gaat als het versturen even mislukt.
// Het berichtje zelf staat versleuteld op Netlify (zie netlify/functions/capsule.mjs).
// Om opnieuw te testen: ?reset aan de URL toevoegen (wist dit ook).

const DRAFT_KEY = 'advent-capsule-draft'
const SENT_KEY = 'advent-capsule-sent'
const LETTER_KEY = 'advent-letter-read' // brief uit de tijdcapsule (luikje 24) al eens opengemaakt

if (new URLSearchParams(window.location.search).has('reset')) {
  localStorage.removeItem(DRAFT_KEY)
  localStorage.removeItem(SENT_KEY)
  localStorage.removeItem(LETTER_KEY)
}

export const getDraft = () => localStorage.getItem(DRAFT_KEY) ?? ''
export const saveDraft = (text) => (text ? localStorage.setItem(DRAFT_KEY, text) : localStorage.removeItem(DRAFT_KEY))

export const sentCount = () => Number(localStorage.getItem(SENT_KEY)) || 0
export const markSent = () => localStorage.setItem(SENT_KEY, String(sentCount() + 1))

export const isLetterRead = () => localStorage.getItem(LETTER_KEY) === '1'
export const markLetterRead = () => localStorage.setItem(LETTER_KEY, '1')

export async function sendCapsule(message) {
  const res = await fetch('/api/capsule', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
  })
  if (!res.ok) throw new Error(`Versturen mislukt (${res.status})`)
  return res.json()
}
