// Heeft ze haar schoen al gezet (knop op het kaartje van 5 december)? En al uitgepakt (kaartje van 6 december)?
// Wordt in de browser onthouden. Om opnieuw te testen: ?reset aan de URL toevoegen (wist dit ook).

const KEY = 'advent-shoe'
const OPENED_KEY = 'advent-shoe-opened'

if (new URLSearchParams(window.location.search).has('reset')) {
  localStorage.removeItem(KEY)
  localStorage.removeItem(OPENED_KEY)
}

export const isShoeSet = () => localStorage.getItem(KEY) === '1'

export const setShoe = () => localStorage.setItem(KEY, '1')

// Uitgepakt: dan verdwijnt het schoentje onder de boom
export const isShoeOpened = () => localStorage.getItem(OPENED_KEY) === '1'

export const markShoeOpened = () => localStorage.setItem(OPENED_KEY, '1')
